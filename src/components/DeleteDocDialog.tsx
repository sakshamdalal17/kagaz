import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import type { DocMeta } from '../types';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';

interface DeleteDocDialogProps {
  doc: DocMeta | null;
  onClose: () => void;
}

export function DeleteDocDialog({ doc, onClose }: DeleteDocDialogProps) {
  const { deleteDoc } = useLibrary();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const handleDelete = async () => {
    if (!doc || busy) return;
    setBusy(true);
    try {
      await deleteDoc(doc.id);
      toast(`“${doc.title}” was removed from your library.`, 'success');
      onClose();
    } catch {
      toast('Could not remove that item. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!doc}
      onClose={() => {
        if (!busy) onClose();
      }}
      title="Remove from your library?"
      size="sm"
      closeOnBackdrop={!busy}
    >
      <div className="confirm-body">
        <span className="confirm-icon">
          <Trash2 size={21} />
        </span>
        <p>
          <strong>“{doc?.title}”</strong> and its highlights and bookmarks will be removed from this device. Words already saved in your
          Wordbook will stay there.
        </p>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Keep it
        </button>
        <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={busy}>
          {busy ? <Loader2 size={17} className="spin" /> : <Trash2 size={16} />}
          Remove
        </button>
      </div>
    </Modal>
  );
}
