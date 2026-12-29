import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Highlighter, Loader2, Sparkles, X } from 'lucide-react';
import type { RefObject, MouseEvent as ReactMouseEvent, CSSProperties } from 'react';
import type { HighlightColor, VocabEntry } from '../types';
import { clamp, cx } from '../lib/utils';

export interface PopoverRect {
  top: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
}

export type PopoverSaveState = 'idle' | 'saving' | 'done';

interface HighlightPopoverProps {
  term: string;
  color: HighlightColor;
  rect: PopoverRect;
  saveState: PopoverSaveState;
  result: VocabEntry | null;
  resultIsNew: boolean;
  onColor: (color: HighlightColor) => void;
  onSave: () => void;
  onClose: () => void;
  popoverRef: RefObject<HTMLDivElement | null>;
  hint?: string;
}

const COLORS: HighlightColor[] = ['amber', 'rose', 'sage', 'sky'];

export function sourceLabel(source: VocabEntry['source']): string {
  if (source === 'local') return 'Kagaz glossary';
  if (source === 'context') return 'saved with context';
  if (source === 'wiktionary') return 'Wiktionary';
  return 'Free Dictionary';
}

/**
 * Floating card shown after selecting text on PDF / image pages. It mirrors the
 * inline popover used by the reflow reader so highlighting feels identical everywhere.
 */
export function HighlightPopover({
  term,
  color,
  rect,
  saveState,
  result,
  resultIsNew,
  onColor,
  onSave,
  onClose,
  popoverRef,
  hint = 'Highlight & define',
}: HighlightPopoverProps) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const width = Math.min(342, vw - 20);
  const center = rect.left + rect.width / 2;
  const left = clamp(center - width / 2, 10, Math.max(10, vw - width - 10));
  const placeAbove = rect.top > vh * 0.46;
  const style: CSSProperties = placeAbove
    ? { left, width, bottom: Math.max(12, vh - rect.top + 10) }
    : { left, width, top: Math.min(vh - 160, rect.bottom + 10) };

  const handleMouseDown = (e: ReactMouseEvent) => {
    if ((e.target as HTMLElement).closest('button, a')) e.preventDefault();
  };

  return createPortal(
    <div
      ref={popoverRef}
      className={cx('selection-popover', `pop-state-${saveState}`)}
      style={style}
      onMouseDown={handleMouseDown}
      role="dialog"
      aria-label="Highlight selection"
    >
      {saveState === 'done' && result ? (
        <div className="pop-result">
          <div className="pop-result-head">
            <span className="pop-saved">
              <Check size={14} /> Saved to Wordbook
            </span>
            <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Close result">
              <X size={15} />
            </button>
          </div>
          <div className="pop-result-term">
            <strong>{result.term}</strong>
            <span className={`wb-type wb-type-${result.type}`}>{result.type}</span>
          </div>
          {result.phonetic && <p className="wb-phonetic">{result.phonetic}</p>}
          {result.senses.length > 0 ? (
            <ol className="pop-senses">
              {result.senses.slice(0, 2).map((sense, idx) => (
                <li key={idx}>
                  {sense.pos && <span className="wb-pos">{sense.pos}</span>}
                  <span>{sense.definition}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="pop-fallback">{result.meaning}</p>
          )}
          <div className="pop-result-foot">
            <span className="pop-source">
              {resultIsNew ? 'New entry' : 'Already in your Wordbook'} · {sourceLabel(result.source)}
            </span>
            <Link to="/wordbook" className="pop-link">
              Open Wordbook <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="pop-pick">
          <div className="pop-pick-top">
            <span className="pop-icon">
              <Sparkles size={15} />
            </span>
            <div className="pop-pick-copy">
              <span className="pop-eyebrow">{saveState === 'saving' ? 'Looking up the meaning…' : hint}</span>
              <strong className="pop-term">{term.length > 60 ? `${term.slice(0, 57)}…` : term}</strong>
            </div>
            <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Cancel highlight">
              <X size={15} />
            </button>
          </div>
          <div className="pop-pick-bottom">
            <div className="pop-colors" role="radiogroup" aria-label="Highlight colour">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={`${c} highlight`}
                  className={cx('pop-color', `pop-color-${c}`, color === c && 'is-active')}
                  onClick={() => onColor(c)}
                  disabled={saveState === 'saving'}
                />
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm pop-save-btn"
              onClick={onSave}
              disabled={saveState === 'saving'}
            >
              {saveState === 'saving' ? <Loader2 size={15} className="spin" /> : <Highlighter size={15} />}
              {saveState === 'saving' ? 'Finding meaning…' : hint}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
