import { Download, Share2, Smartphone, SquarePlus } from 'lucide-react';
import { Modal } from './Modal';

interface InstallModalProps {
  open: boolean;
  onClose: () => void;
}

export function InstallModal({ open, onClose }: InstallModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keep Kagaz on your home screen"
      subtitle="It installs like an app, opens full screen, and works offline once loaded."
      size="md"
    >
      <div className="install-guide">
        <div className="install-step">
          <span className="install-step-icon">
            <Smartphone size={19} />
          </span>
          <div>
            <h3>On Android (Chrome)</h3>
            <p>
              Tap the <strong>three-dot menu</strong> at the top right, then choose <strong>Add to Home screen</strong> or{' '}
              <strong>Install app</strong>. If your browser offers an install banner, you can simply tap <strong>Install</strong>.
            </p>
          </div>
        </div>
        <div className="install-step">
          <span className="install-step-icon">
            <Share2 size={19} />
          </span>
          <div>
            <h3>On iPhone or iPad (Safari)</h3>
            <p>
              Tap the <strong>Share</strong> button, scroll down, and choose <strong>Add to Home Screen</strong>.
            </p>
          </div>
        </div>
        <div className="install-step">
          <span className="install-step-icon">
            <SquarePlus size={19} />
          </span>
          <div>
            <h3>On a computer</h3>
            <p>
              Look for the install icon in the address bar in Chrome or Edge, or open the browser menu and choose{' '}
              <strong>Install Kagaz</strong>.
            </p>
          </div>
        </div>
        <div className="install-note">
          <Download size={16} />
          <span>Want a native APK? The project includes an Android wrapper — see the README for the one-command build.</span>
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </Modal>
  );
}
