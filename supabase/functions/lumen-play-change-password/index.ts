import { createClient } from "npm:@supabase/supabase-js@2.89.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond({ error: "Sign in again and try once more." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return respond({ error: "Password service is not configured." }, 500);

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = await req.json();
  } catch {
    return respond({ error: "Enter your current and new passwords." }, 400);
  }

  const currentPassword = body.currentPassword || "";
  const newPassword = body.newPassword || "";
  if (!currentPassword || newPassword.length < 8) return respond({ error: "Your new password must be at least 8 characters." }, 400);
  if (currentPassword === newPassword) return respond({ error: "Choose a new password that is different from your current one." }, 400);

  const token = authorization.slice("Bearer ".length);
  const verifyClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const passwordClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: userData, error: userError } = await verifyClient.auth.getUser(token);
  if (userError || !userData.user?.id || !userData.user.email) return respond({ error: "Your session could not be verified. Sign in again." }, 401);

  const { error: passwordCheckError } = await passwordClient.auth.signInWithPassword({
    email: userData.user.email,
    password: currentPassword
  });
  if (passwordCheckError) return respond({ error: "Your current password is incorrect." }, 400);

  const { data: reservation, error: reservationError } = await adminClient.rpc("reserve_lumen_play_password_change", {
    p_user_id: userData.user.id
  });
  if (reservationError) return respond({ error: "Password change could not be checked. Please try again." }, 500);
  if (reservation?.status === "busy") return respond({ error: "A password change is already being processed. Please wait and try again." }, 409);
  if (reservation?.status === "locked") {
    return respond({
      error: "You have used both password changes. You can change your password again after the two-month lock ends.",
      lockedUntil: reservation.locked_until
    }, 429);
  }
  if (reservation?.status !== "reserved" || !reservation.token) return respond({ error: "Password change could not be reserved. Please try again." }, 500);

  const reservationToken = reservation.token;
  const { error: updateError } = await adminClient.auth.admin.updateUserById(userData.user.id, { password: newPassword });
  if (updateError) {
    await adminClient.rpc("rollback_lumen_play_password_change", {
      p_user_id: userData.user.id,
      p_token: reservationToken
    });
    return respond({ error: updateError.message || "Your password could not be updated." }, 400);
  }

  const { data: finalized, error: finalizeError } = await adminClient.rpc("finalize_lumen_play_password_change", {
    p_user_id: userData.user.id,
    p_token: reservationToken
  });
  if (finalizeError || finalized !== true) {
    return respond({ error: "Your password was changed, but the usage record needs attention. Contact support before another change." }, 500);
  }

  return respond({
    success: true,
    changesUsed: reservation.changes_used,
    lockedUntil: reservation.locked_until
  });
});