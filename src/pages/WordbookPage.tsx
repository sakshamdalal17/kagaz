import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  ExternalLink,
  GraduationCap,
  Highlighter,
  PencilLine,
  Quote,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import type { VocabEntry, VocabType } from '../types';
import { cx } from '../lib/utils';

type Filter = 'all' | VocabType;

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'word', label: 'Words' },
  { id: 'phrase', label: 'Phrases' },
  { id: 'idiom', label: 'Idioms' },
];

const TYPE_LABEL: Record<VocabType, string> = {
  word: 'Word',
  phrase: 'Phrase',
  idiom: 'Idiom',
};

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function sourceLabel(entry: VocabEntry): string {
  if (entry.source === 'dictionaryapi') return 'Free Dictionary API';
  if (entry.source === 'wiktionary') return 'Wiktionary';
  if (entry.source === 'local') return 'Kagaz glossary';
  return 'Saved with context';
}

export function WordbookPage() {
  const { vocab, docs, updateVocabNote, deleteVocab } = useLibrary();
  const { toast } = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [noteTarget, setNoteTarget] = useState<VocabEntry | null>(null);
  const [noteText, setNoteText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<VocabEntry | null>(null);
  const [busy, setBusy] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewWords, setReviewWords] = useState<VocabEntry[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewDone, setReviewDone] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: vocab.length, word: 0, phrase: 0, idiom: 0 };
    vocab.forEach((v) => {
      c[v.type]++;
    });
    return c;
  }, [vocab]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...vocab]
      .filter((v) => {
        if (filter !== 'all' && v.type !== filter) return false;
        if (!q) return true;
        return (
          v.term.toLowerCase().includes(q) ||
          v.meaning.toLowerCase().includes(q) ||
          v.senses.some((s) => s.definition.toLowerCase().includes(q)) ||
          (v.context || '').toLowerCase().includes(q) ||
          (v.docTitle || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [vocab, filter, query]);

  const docIds = useMemo(() => new Set(docs.map((d) => d.id)), [docs]);
  const savedThisWeek = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return vocab.filter((v) => v.createdAt >= cutoff).length;
  }, [vocab]);

  const demoBook = docs.find((d) => d.id === 'demo-art-of-noticing') || docs.find((d) => d.sections?.length);

  const openNote = (entry: VocabEntry) => {
    setNoteTarget(entry);
    setNoteText(entry.userNote || '');
  };

  const saveNote = async () => {
    if (!noteTarget || busy) return;
    setBusy(true);
    try {
      await updateVocabNote(noteTarget.id, noteText);
      toast('Note saved.', 'success');
      setNoteTarget(null);
    } catch {
      toast('Could not save that note.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true);
    try {
      await deleteVocab(deleteTarget.id);
      toast(`“${deleteTarget.term}” was removed from your Wordbook.`, 'success');
      setDeleteTarget(null);
    } catch {
      toast('Could not remove that entry.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const startReview = () => {
    if (!vocab.length) return;
    setReviewWords(filtered.length ? filtered : vocab);
    setReviewIndex(0);
    setRevealed(false);
    setReviewDone(false);
    setReviewedCount(0);
    setReviewOpen(true);
  };

  const advanceReview = (knew: boolean) => {
    void knew;
    setReviewedCount((c) => c + 1);
    if (reviewIndex + 1 >= reviewWords.length) {
      setReviewDone(true);
    } else {
      setReviewIndex((i) => i + 1);
      setRevealed(false);
    }
  };

  const speakTerm = (entry: VocabEntry) => {
    if (!('speechSynthesis' in window)) {
      toast('Speech is not available in this browser.', 'error');
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(entry.term);
    u.lang = 'en-US';
    u.rate = 0.9;
    synth.speak(u);
  };

  const current = reviewWords[reviewIndex];

  return (
    <div className="wordbook-page page-enter">
      <header className="page-head">
        <div>
          <p className="eyebrow">Wordbook</p>
          <h1 className="page-title">Words you stopped to notice.</h1>
          <p className="page-sub">
            Every highlight is looked up and filed here automatically — words, phrases, and idioms, with the sentence where you found them.
          </p>
        </div>
        <div className="home-head-actions">
          <button type="button" className="btn btn-primary" onClick={startReview} disabled={!vocab.length}>
            <GraduationCap size={18} />
            Review {filtered.length ? `${filtered.length} ` : ''}
            {filtered.length === 1 ? 'word' : 'words'}
          </button>
        </div>
      </header>

      {vocab.length === 0 ? (
        <section className="empty-state wb-empty">
          <div className="wb-empty-art" aria-hidden="true">
            <span className="wb-paper wb-paper-back" />
            <span className="wb-paper wb-paper-front">
              <Highlighter size={30} />
              <i />
              <i />
              <i />
            </span>
            <Sparkles size={22} className="wb-spark" />
          </div>
          <h2>Your Wordbook is waiting for its first word</h2>
          <p>
            Open any page, select a word, phrase, or idiom, and press <strong>Highlight &amp; define</strong>. Kagaz searches for the meaning
            automatically and keeps it here to revisit — with the sentence you found it in.
          </p>
          <div className="empty-hero-actions">
            {demoBook && (
              <Link to={`/read/${demoBook.id}`} className="btn btn-primary btn-lg">
                <BookOpen size={18} />
                Open a sample book
              </Link>
            )}
            <Link to="/library" className="btn btn-ghost btn-lg">
              Go to library <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section className="wb-overview" aria-label="Wordbook overview">
            <div className="wb-overview-card">
              <span className="wb-overview-label">Saved entries</span>
              <strong>{vocab.length}</strong>
              <span className="wb-overview-sub">{savedThisWeek} added this week</span>
            </div>
            <div className="wb-overview-card">
              <span className="wb-overview-label">Single words</span>
              <strong>{counts.word}</strong>
              <span className="wb-overview-sub">Looked up automatically</span>
            </div>
            <div className="wb-overview-card">
              <span className="wb-overview-label">Phrases &amp; idioms</span>
              <strong>{counts.phrase + counts.idiom}</strong>
              <span className="wb-overview-sub">{counts.idiom} idiom{counts.idiom === 1 ? '' : 's'} spotted</span>
            </div>
            <div className="wb-overview-quote">
              <Quote size={18} />
              <p>Revisit a few cards whenever you like — recognition grows each time you do.</p>
            </div>
          </section>

          <div className="library-toolbar wb-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search words, meanings, phrases, books…"
                aria-label="Search your wordbook"
              />
              {query && (
                <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="chip-row library-chips" role="tablist" aria-label="Filter wordbook">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={cx('chip', filter === f.id && 'is-active')}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
                <span className="chip-count">{counts[f.id]}</span>
              </button>
            ))}
          </div>

          {filtered.length ? (
            <div className="wb-grid">
              {filtered.map((entry) => {
                const openSource = entry.docId && docIds.has(entry.docId);
                return (
                  <article key={entry.id} className="wb-card" data-color={entry.color || 'amber'}>
                    <div className="wb-card-top">
                      <span className={`wb-type wb-type-${entry.type}`}>
                        {entry.type === 'idiom' ? <Sparkles size={13} /> : entry.type === 'phrase' ? <Quote size={13} /> : <BookOpen size={13} />}
                        {TYPE_LABEL[entry.type]}
                      </span>
                      <span className="wb-date">{formatDate(entry.createdAt)}</span>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm wb-delete"
                        onClick={() => setDeleteTarget(entry)}
                        aria-label={`Remove ${entry.term} from Wordbook`}
                        title="Remove entry"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div className="wb-term-row">
                      <h2 className="wb-term">{entry.term}</h2>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => speakTerm(entry)}
                        aria-label={`Pronounce ${entry.term}`}
                        title="Hear pronunciation"
                      >
                        <Volume2 size={16} />
                      </button>
                    </div>
                    {entry.phonetic && <p className="wb-phonetic">{entry.phonetic}</p>}

                    {entry.senses.length > 0 ? (
                      <ol className="wb-senses">
                        {entry.senses.slice(0, 2).map((sense, idx) => (
                          <li key={idx}>
                            {sense.pos && <span className="wb-pos">{sense.pos}</span>}
                            <span className="wb-def">{sense.definition}</span>
                            {idx === 0 && sense.example && <span className="wb-example">“{sense.example}”</span>}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="wb-fallback">{entry.meaning}</p>
                    )}
                    {entry.senses.length > 2 && (
                      <p className="wb-more">+ {entry.senses.length - 2} more {entry.senses.length - 2 === 1 ? 'meaning' : 'meanings'} in review</p>
                    )}

                    {entry.userNote && (
                      <div className="wb-mynote">
                        <PencilLine size={14} />
                        <p>{entry.userNote}</p>
                      </div>
                    )}

                    {entry.context && (
                      <blockquote className="wb-context">
                        <Quote size={14} />
                        <p>{entry.context}</p>
                        {entry.docTitle && <cite>— {entry.docTitle}</cite>}
                      </blockquote>
                    )}

                    <div className="wb-card-foot">
                      <span className="wb-source" title={`Meaning source: ${sourceLabel(entry)}`}>
                        {entry.lookupCount > 1 ? `Seen ${entry.lookupCount}× · ` : ''}
                        {sourceLabel(entry)}
                      </span>
                      <div className="wb-foot-actions">
                        <button type="button" className="wb-foot-btn" onClick={() => openNote(entry)}>
                          <PencilLine size={14} />
                          {entry.userNote ? 'Edit note' : 'Add note'}
                        </button>
                        {openSource && (
                          <Link to={`/read/${entry.docId}?hl=${entry.id}`} className="wb-foot-btn">
                            <ExternalLink size={14} />
                            In context
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state empty-state-small">
              <div className="empty-art">
                <Search size={30} />
              </div>
              <h2>No entries match</h2>
              <p>Try a different word or clear the filters to see every saved meaning.</p>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setFilter('all');
                  setQuery('');
                }}
              >
                Show all entries
              </button>
            </div>
          )}
        </>
      )}

      <Modal
        open={!!noteTarget}
        onClose={() => !busy && setNoteTarget(null)}
        title={noteTarget ? `Your note for “${noteTarget.term}”` : 'Your note'}
        subtitle="A memory hook, an example from your own life, or why the word caught your eye."
        size="md"
      >
        <label className="field">
          <span className="field-label">Personal note</span>
          <textarea
            className="textarea"
            rows={5}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="e.g. The baker used this word while talking about bread…"
            maxLength={600}
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setNoteTarget(null)} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={saveNote} disabled={busy}>
            <Check size={17} />
            Save note
          </button>
        </div>
      </Modal>

      <Modal open={!!deleteTarget} onClose={() => !busy && setDeleteTarget(null)} title="Remove this entry?" size="sm">
        <div className="confirm-body">
          <span className="confirm-icon">
            <Trash2 size={21} />
          </span>
          <p>
            <strong>“{deleteTarget?.term}”</strong> will be removed from your Wordbook, along with the highlights linked to it. Other
            entries and your pages are untouched.
          </p>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setDeleteTarget(null)} disabled={busy}>
            Keep it
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmDelete} disabled={busy}>
            <Trash2 size={16} />
            Remove entry
          </button>
        </div>
      </Modal>

      <Modal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Wordbook review"
        subtitle={reviewWords.length ? `${reviewWords.length} ${reviewWords.length === 1 ? 'card' : 'cards'} to revisit` : undefined}
        size="md"
        className="review-modal"
      >
        {reviewWords.length > 0 && !reviewDone && current ? (
          <div className="review">
            <div className="review-progress">
              <div className="review-bar" aria-hidden="true">
                <span style={{ width: `${((reviewIndex + (revealed ? 0.5 : 0)) / reviewWords.length) * 100}%` }} />
              </div>
              <span>
                Card {reviewIndex + 1} of {reviewWords.length}
              </span>
            </div>
            <div className="review-card" data-color={current.color || 'amber'}>
              <span className={`wb-type wb-type-${current.type}`}>{TYPE_LABEL[current.type]}</span>
              <h3 className="review-term">{current.term}</h3>
              {current.phonetic && <p className="wb-phonetic">{current.phonetic}</p>}
              {!revealed ? (
                <>
                  {current.context && (
                    <blockquote className="wb-context review-context">
                      <Quote size={14} />
                      <p>{current.context}</p>
                    </blockquote>
                  )}
                  <p className="review-hint">What does it mean here? Try to recall it before turning the card over.</p>
                  <button type="button" className="btn btn-primary btn-lg review-reveal" onClick={() => setRevealed(true)}>
                    Show meaning
                  </button>
                </>
              ) : (
                <>
                  {current.senses.length > 0 ? (
                    <ol className="wb-senses review-senses">
                      {current.senses.map((sense, idx) => (
                        <li key={idx}>
                          {sense.pos && <span className="wb-pos">{sense.pos}</span>}
                          <span className="wb-def">{sense.definition}</span>
                          {idx === 0 && sense.example && <span className="wb-example">“{sense.example}”</span>}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="wb-fallback">{current.meaning}</p>
                  )}
                  {current.userNote && (
                    <div className="wb-mynote">
                      <PencilLine size={14} />
                      <p>{current.userNote}</p>
                    </div>
                  )}
                  <div className="review-actions">
                    <button type="button" className="btn btn-ghost review-again" onClick={() => advanceReview(false)}>
                      <RotateCcw size={16} />
                      Review again
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => advanceReview(true)}>
                      <Check size={17} />
                      Got it
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="review-done">
            <span className="review-done-icon">
              <Sparkles size={26} />
            </span>
            <h3>You revisited {reviewedCount} {reviewedCount === 1 ? 'word' : 'words'}.</h3>
            <p>A few minutes of review is worth more than a shelf of good intentions. Come back whenever you find another word worth keeping.</p>
            <div className="modal-actions centered">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setReviewIndex(0);
                  setRevealed(false);
                  setReviewDone(false);
                  setReviewedCount(0);
                }}
              >
                <RotateCcw size={16} />
                Go again
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setReviewOpen(false)}>
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
