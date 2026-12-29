import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Feather, Loader2, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import type { PaperStyle } from '../types';
import { countWords, cx } from '../lib/utils';

const PAPERS: Array<{ id: PaperStyle; label: string; note: string }> = [
  { id: 'handmade', label: 'Handmade', note: 'Deckled cream sheets with stitched binding' },
  { id: 'ruled', label: 'Ruled', note: 'Everyday notebook paper with a red margin' },
  { id: 'parchment', label: 'Parchment', note: 'Aged, golden, and a little ceremonial' },
  { id: 'newsprint', label: 'Newsprint', note: 'Ink-friendly broadsheet texture' },
  { id: 'classic', label: 'Classic', note: 'Quiet ivory with clean edges' },
];

interface PasteTextModalProps {
  open: boolean;
  onClose: () => void;
}

export function PasteTextModal({ open, onClose }: PasteTextModalProps) {
  const { createNote, settings } = useLibrary();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [text, setText] = useState('');
  const [paper, setPaper] = useState<PaperStyle>(settings.defaultPaper);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle('');
      setAuthor('');
      setText('');
      setPaper(settings.defaultPaper);
      setBusy(false);
    }
  }, [open, settings.defaultPaper]);

  const words = useMemo(() => countWords(text), [text]);

  const handleSave = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const doc = await createNote({ title, author, text, paper });
      toast('Your page is ready to read.', 'success');
      onClose();
      navigate(`/read/${doc.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create the page.', 'error');
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      size="lg"
      title="Paste text onto a blank page"
      subtitle="An article, a chapter, a recipe, your own notes — we’ll compose the pages for you."
      closeOnBackdrop={!busy}
    >
      <div className="paste-form">
        <div className="paste-meta-grid">
          <label className="field">
            <span className="field-label">Page title</span>
            <input
              className="input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Pasted page"
              maxLength={90}
              disabled={busy}
            />
          </label>
          <label className="field">
            <span className="field-label">
              Author <span className="field-optional">optional</span>
            </span>
            <input
              className="input"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Who wrote it?"
              maxLength={70}
              disabled={busy}
            />
          </label>
        </div>

        <label className="field">
          <span className="field-label flex-between">
            <span>Your text</span>
            <span className="field-count">
              {words.toLocaleString()} {words === 1 ? 'word' : 'words'}
            </span>
          </span>
          <textarea
            className="textarea paste-textarea"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Paste or type your text here…\n\nBlank lines start new paragraphs. Every page is laid out like a real sheet of paper.'}
            rows={10}
            disabled={busy}
          />
        </label>

        <div className="field">
          <span className="field-label">Choose a paper</span>
          <div className="paper-picker" role="radiogroup" aria-label="Paper style">
            {PAPERS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={paper === p.id}
                className={cx('paper-option', paper === p.id && 'is-active')}
                onClick={() => setPaper(p.id)}
                disabled={busy}
                title={p.note}
              >
                <span className={cx('paper-swatch', `swatch-${p.id}`)} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="paper-option-label">{p.label}</span>
              </button>
            ))}
          </div>
          <p className="field-hint">{PAPERS.find((p) => p.id === paper)?.note}. You can change it any time while reading.</p>
        </div>

        <div className="paste-tip">
          <Sparkles size={16} />
          <span>
            While reading, select any word or phrase and highlight it — Kagaz automatically looks up the meaning and files it in your
            Wordbook.
          </span>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={!text.trim() || busy}>
            {busy ? <Loader2 size={17} className="spin" /> : <Feather size={17} />}
            {busy ? 'Composing pages…' : 'Create & read'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
