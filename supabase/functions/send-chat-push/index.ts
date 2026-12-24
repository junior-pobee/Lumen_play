import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function response(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return response({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !anonKey || !serviceKey) return response({ error: "Push service is not configured." }, 503);

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return response({ error: "Invalid session." }, 401);

  let input: { message_type?: string; message_id?: string };
  try {
    input = await req.json();
  } catch {
    return response({ error: "Invalid request body." }, 400);
  }

  const messageType = input.message_type;
  const messageId = input.message_id;
  if (!messageId || !["private", "group"].includes(messageType || "")) return response({ error: "A valid message type and ID are required." }, 400);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: credentialRows, error: credentialError } = await admin.rpc("get_lumen_play_push_vapid_credentials");
  const credentials = Array.isArray(credentialRows) ? credentialRows[0] : credentialRows;
  if (credentialError || !credentials?.public_key || !credentials?.private_key || !credentials?.subject) {
    return response({ error: "Push credentials are unavailable." }, 503);
  }

  let recipientIds: string[] = [];
  let senderId = "";
  let senderName = "A creator";
  let targetName = "Lumen Play";

  if (messageType === "private") {
    const { data: message, error } = await admin
      .from("direct_messages")
      .select("id,conversation_id,sender_id")
      .eq("id", messageId)
      .maybeSingle();
    if (error || !message || message.sender_id !== authData.user.id) return response({ error: "Message not found or not authorized." }, 403);
    const { data: conversation } = await admin
      .from("direct_conversations")
      .select("user_one,user_two")
      .eq("id", message.conversation_id)
      .maybeSingle();
    if (!conversation || ![conversation.user_one, conversation.user_two].includes(authData.user.id)) return response({ error: "Conversation not found." }, 403);
    senderId = message.sender_id;
    recipientIds = [conversation.user_one, conversation.user_two].filter(id => id !== senderId);
    targetName = "Private message";
  } else {
    const { data: message, error } = await admin
      .from("creator_group_messages")
      .select("id,group_id,sender_id")
      .eq("id", messageId)
      .maybeSingle();
    if (error || !message || message.sender_id !== authData.user.id) return response({ error: "Message not found or not authorized." }, 403);
    const { data: membership } = await admin
      .from("creator_group_members")
      .select("user_id")
      .eq("group_id", message.group_id)
      .eq("user_id", authData.user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!membership) return response({ error: "You are not an active member of this group." }, 403);
    const { data: members } = await admin
      .from("creator_group_members")
      .select("user_id")
      .eq("group_id", message.group_id)
      .eq("is_active", true);
    senderId = message.sender_id;
    recipientIds = (members || []).map(member => member.user_id).filter(id => id !== senderId);
    const { data: group } = await admin.from("creator_groups").select("name").eq("id", message.group_id).maybeSingle();
    targetName = group?.name || "Creator group";
  }

  if (!recipientIds.length) return response({ sent: 0 });

  const { data: preferenceRows, error: preferenceError } = await admin
    .from("lumen_play_settings")
    .select("user_id,preferences")
    .in("user_id", recipientIds);
  if (preferenceError) return response({ error: "Could not load notification preferences." }, 500);
  const preferencesByUser = new Map((preferenceRows || []).map(item => [item.user_id, item.preferences || {}]));
  recipientIds = recipientIds.filter(id => {
    const preferences = preferencesByUser.get(id) || {};
    const notificationPreferences = preferences.notifications || {};
    if (notificationPreferences.quietMode === true) return false;
    if (messageType === "private" && notificationPreferences.messages === false) return false;
    if (messageType === "group" && notificationPreferences.groups === false) return false;
    return true;
  });
  if (!recipientIds.length) return response({ sent: 0, reason: "notifications_disabled" });

  const { data: senderProfile } = await admin
    .from("profiles")
    .select("display_name,username")
    .eq("id", senderId)
    .maybeSingle();
  senderName = senderProfile?.display_name || senderProfile?.username || "A creator";

  const { data: subscriptions, error: subscriptionError } = await admin
    .from("lumen_play_push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth")
    .in("user_id", recipientIds);
  if (subscriptionError) return response({ error: "Could not load notification devices." }, 500);
  if (!subscriptions?.length) return response({ sent: 0 });

  webpush.setVapidDetails(credentials.subject, credentials.public_key, credentials.private_key);
  const payload = JSON.stringify({
    title: messageType === "private" ? senderName : targetName,
    body: messageType === "private" ? "You received a new message." : senderName + " sent a message in " + targetName + ".",
    url: "/Lumen_play/",
    tag: messageType + "-" + messageId
  });

  let sent = 0;
  const staleIds: string[] = [];
  await Promise.all(subscriptions.map(async item => {
    try {
      await webpush.sendNotification({
        endpoint: item.endpoint,
        keys: { p256dh: item.p256dh, auth: item.auth }
      }, payload, { TTL: 60 * 60 });
      sent += 1;
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) staleIds.push(item.id);
    }
  }));

  if (staleIds.length) await admin.from("lumen_play_push_subscriptions").delete().in("id", staleIds);
  return response({ sent, devices: subscriptions.length });
});