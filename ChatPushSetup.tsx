import { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { supabase } from "./supabaseClient";

const VAPID_PUBLIC_KEY = "BEpsaur9UZfDkZ0Pj4ZWMMPz5dDiuxuENw37vCwQkdjQ1iGV5Vb11snGE76H8zpIZkf943PWZHoWKg1NeJc_bLg";

function decodeApplicationServerKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from(raw, character => character.charCodeAt(0));
}

export default function ChatPushSetup() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    async function checkSubscription() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
      try {
        const registration = await navigator.serviceWorker.getRegistration("/Lumen_play/");
        const subscription = await registration?.pushManager.getSubscription();
        if (alive) setEnabled(!!subscription && Notification.permission === "granted");
      } catch {
        if (alive) setEnabled(false);
      }
    }
    void checkSubscription();
    return () => { alive = false; };
  }, []);

  async function toggleNotifications() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (enabled) {
        const registration = await navigator.serviceWorker.getRegistration("/Lumen_play/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          const { error } = await supabase.rpc("remove_lumen_play_push_subscription", { subscription_endpoint: subscription.endpoint });
          if (error) throw error;
          await subscription.unsubscribe();
        }
        setEnabled(false);
        setNotice("Phone notifications are turned off on this device.");
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("This browser does not support phone notifications. Install Lumen Play as an app and try again.");
      }
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Sign in to enable phone notifications.");
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted.");
      const registration = await navigator.serviceWorker.register("/Lumen_play/sw.js", { scope: "/Lumen_play/", updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeApplicationServerKey(VAPID_PUBLIC_KEY)
        });
      }
      const serialized = subscription.toJSON();
      if (!serialized.endpoint || !serialized.keys?.p256dh || !serialized.keys?.auth) throw new Error("Your device did not return a valid push subscription.");
      const { error } = await supabase.rpc("register_lumen_play_push_subscription", {
        subscription_endpoint: serialized.endpoint,
        subscription_p256dh: serialized.keys.p256dh,
        subscription_auth: serialized.keys.auth,
        subscription_device_label: navigator.userAgent.slice(0, 180)
      });
      if (error) throw error;
      setEnabled(true);
      setNotice("Phone notifications are enabled on this device.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Phone notifications could not be enabled.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat-push-setup">
      <button type="button" className={"chat-notification-button chat-push-button" + (enabled ? " is-enabled" : "")} onClick={() => void toggleNotifications()} disabled={busy} title={enabled ? "Turn off phone notifications" : "Enable phone notifications"}>
        {enabled ? <BellRing size={16} /> : <Bell size={16} />}
        <span>{busy ? (enabled ? "Turning off…" : "Enabling…") : enabled ? "Phone alerts on" : "Enable phone alerts"}</span>
      </button>
      {notice && <span className="chat-push-notice" role="status">{notice}</span>}
    </div>
  );
}

export async function removeCurrentDevicePushSubscription() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/Lumen_play/");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await supabase.rpc("remove_lumen_play_push_subscription", { subscription_endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  } catch {
    return;
  }
}
