import { createPortal } from "react-dom";
import { AlertCircle, X } from "lucide-react";

type LumenAlertModalProps = {
  title: string;
  message: string;
  onClose: () => void;
};

export default function LumenAlertModal({ title, message, onClose }: LumenAlertModalProps) {
  return createPortal(
    <div className="lumen-alert-overlay" role="presentation" onClick={onClose}>
      <section className="lumen-alert-card" role="alertdialog" aria-modal="true" aria-labelledby="lumen-alert-title" aria-describedby="lumen-alert-message" onClick={event => event.stopPropagation()}>
        <button className="lumen-alert-close" type="button" onClick={onClose} aria-label="Close notification"><X size={17} /></button>
        <span className="lumen-alert-icon"><AlertCircle size={22} /></span>
        <h2 id="lumen-alert-title">{title}</h2>
        <p id="lumen-alert-message">{message}</p>
        <button className="lumen-alert-dismiss" type="button" onClick={onClose}>Got it</button>
      </section>
    </div>,
    document.body
  );
}
