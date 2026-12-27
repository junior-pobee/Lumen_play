import { createPortal } from "react-dom";
import { Check, Plus, Share2, X } from "lucide-react";

export default function InstallGuide({ onClose }: { onClose: () => void }) {
  return createPortal(
    <div className="lp-install-guide-overlay" role="presentation" onClick={onClose}>
      <section className="lp-install-guide" role="dialog" aria-modal="true" aria-labelledby="lp-install-guide-title" onClick={event => event.stopPropagation()}>
        <button type="button" className="lp-install-guide-close" onClick={onClose} aria-label="Close installation guide"><X size={19} /></button>
        <div className="lp-install-guide-mark"><Plus size={25} /></div>
        <span className="lp-install-guide-eyebrow">IPHONE & IPAD INSTALLATION</span>
        <h2 id="lp-install-guide-title">Add Lumen Play to your Home Screen</h2>
        <p className="lp-install-guide-intro">Apple uses Safari’s Share menu for installation. Follow these steps to add Lumen Play like an app.</p>
        <ol className="lp-install-guide-steps">
          <li><span className="lp-install-guide-step-icon"><span>1</span></span><div><b>Open Lumen Play in Safari</b><p>If you opened this page in another browser or inside another app, open the same Lumen Play address in Safari.</p></div></li>
          <li><span className="lp-install-guide-step-icon"><Share2 size={19} /></span><div><b>Tap the Share button</b><p>In Safari, tap the Share icon — the square with an arrow pointing upward.</p></div></li>
          <li><span className="lp-install-guide-step-icon"><span>3</span></span><div><b>Choose “Add to Home Screen”</b><p>Scroll through the Share menu if you do not see this option straight away.</p></div></li>
          <li><span className="lp-install-guide-step-icon"><Check size={19} /></span><div><b>Tap “Add”</b><p>Confirm by tapping Add at the top of the screen. Lumen Play will appear on your Home Screen.</p></div></li>
        </ol>
        <button type="button" className="lp-install-guide-done" onClick={onClose}>Got it</button>
      </section>
    </div>,
    document.body
  );
}
