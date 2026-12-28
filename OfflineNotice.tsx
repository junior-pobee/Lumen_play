import { CameraOff, Wifi } from "lucide-react";

export default function OfflineNotice({ title = "You're offline", detail = "Connect to the internet to load this content." }: { title?: string; detail?: string }) {
  return (
    <section className="lp-offline-notice" role="status" aria-live="polite">
      <div className="lp-offline-camera"><CameraOff size={38} strokeWidth={1.55} /><span><Wifi size={16} /></span></div>
      <div className="lp-offline-kicker">LUMEN PLAY · OFFLINE MODE</div>
      <h2>{title}</h2>
      <p>{detail}</p>
      <div className="lp-offline-status"><i /> No internet connection</div>
    </section>
  );
}
