import { supabase } from "./supabaseClient";

export async function sendChatPushNotification(messageType: "private" | "group", messageId: string) {
  if (!messageId) return;
  try {
    await supabase.functions.invoke("send-chat-push", {
      body: { message_type: messageType, message_id: messageId }
    });
  } catch {
    return;
  }
}
