import { useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Feather,
  Flame,
  Highlighter,
  Library,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { Cover } from '../components/Cover';
import { DocCard } from '../components/DocCard';
import { DeleteDocDialog } from '../components/DeleteDocDialog';
import { useLibrary } from '../context/LibraryContext';
import type { DocMeta } from '../types';
import { cx, formatBytes, greeting, longDate, relativeDate } from '../lib/utils';
import { matchesFilter, type ShelfFilter } from '../lib/categories';

interface ShellContext {
  openFilePicker: () => void;
  setPasteOpen: (open: boolean) => void;
}

const HOME_FILTERS: Array<{ id: ShelfFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'book', label: 'Books' },
  { id: 'newspaper', label: 'Newspapers' },
  { id: 'note', label: 'Notes' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'image', label: 'Images' },
];

export function HomePage() {
  const navigate = useNavigate();
  const { openFilePicker, setPasteOpen } = useOutletContext<ShellContext>();
  const { docs, vocab, settings, ready, todaySeconds, weekSeconds, streakDays, toggleFavorite, deleteDoc } = useLibrary();
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<DocMeta | null>(null);

  const continueDoc = useMemo(() => {
    if (!docs.length) return null;
    const opened = docs.filter((d) => d.lastOpenedAt).sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    if (opened.length) return opened[0];
    const started = docs.filter((d) => d.progress > 0.01).sort((a, b) => (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt));
    return started[0] || [...docs].sort((a, b) => b.createdAt - a.createdAt)[0];
  }, [docs]);

  const demoBook = useMemo(
    () => docs.find((d) => d.id === 'demo-art-of-noticing') || docs.find((d) => d.sections && d.sections.length > 0),
    [docs],
  );

  const filtered = useMemo(() => {
    return docs
      .filter((d) => matchesFilter(d, filter))
      .sort((a, b) => (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt));
  }, [docs, filter]);

  const visible = filtered.slice(0, 6);
  const counts = useMemo(() => {
    const c: Partial<Record<ShelfFilter, number>> = { all: docs.length };
    docs.forEach((d) => {
      c[d.kind] = (c[d.kind] || 0) + 1;
    });
    return c;
  }, [docs]);

  const name = settings.name?.trim() || 'Reader';
  const pct = continueDoc ? Math.round(continueDoc.progress * 100) : 0;
  const goalPct = Math.min(100, Math.round((todaySeconds / 60 / Math.max(1, settings.dailyGoalMin)) * 100));
  const minutesToday = Math.floor(todaySeconds / 60);
  const weekMinutes = Math.round(weekSeconds / 60);

  return (
    <div className="home page-enter">
      <header className="home-head">
        <div>
          <p className="eyebrow">{longDate()}</p>
          <h1 className="page-title">
            {greeting()}, {name}.
          </h1>
          <p className="page-sub">Your reading room is just as you left it.</p>
        </div>
        <div className="home-head-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setPasteOpen(true)}>
            <Feather size={17} />
            Paste text
          </button>
          <button type="button" className="btn btn-primary" onClick={openFilePicker}>
            <Upload size={17} />
            Import files
          </button>
        </div>
      </header>

      {!ready ? (
        <div className="home-skeleton">
          <div className="skeleton skeleton-hero" />
          <div className="skeleton-row">
            <div className="skeleton skeleton-stat" />
            <div className="skeleton skeleton-stat" />
            <div className="skeleton skeleton-stat" />
          </div>
        </div>
      ) : docs.length === 0 ? (
        <section className="empty-hero">
          <div className="empty-hero-art" aria-hidden="true">
            <span className="paper-stack p1" />
            <span className="paper-stack p2" />
            <span className="paper-stack p3">
              <BookOpen size={34} />
            </span>
          </div>
          <h2>Your reading room is empty — for now.</h2>
          <p>Bring in a PDF, an EPUB, a newspaper scan, or a photo. Or paste any text onto a blank handmade page.</p>
          <div className="empty-hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={openFilePicker}>
              <Upload size={18} />
              Import your first file
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => setPasteOpen(true)}>
              <Feather size={18} />
              Paste text on a page
            </button>
          </div>
        </section>
      ) : (
        <>
          {continueDoc && (
            <section className="continue-card" aria-labelledby="continue-title">
              <div className="continue-texture" aria-hidden="true" />
              <div className="continue-copy">
                <span className="continue-kicker">
                  <span className="pulse-dot" />
                  {continueDoc.progress > 0.01 ? 'Continue reading' : 'Start reading'}
                </span>
                <h2 id="continue-title">{continueDoc.title}</h2>
                <p className="continue-byline">
                  {continueDoc.author || (continueDoc.format === 'pdf' ? 'PDF document' : 'From your shelf')}
                  {continueDoc.description ? ` · ${continueDoc.description}` : ''}
                </p>
                <div className="continue-progress">
                  <div className="continue-bar" aria-hidden="true">
                    <span style={{ width: `${Math.max(pct, 3)}%` }} />
                  </div>
                  <span className="continue-pct">{pct > 0 ? `${pct}% read` : 'Not started yet'}</span>
                </div>
                <div className="continue-actions">
                  <button type="button" className="btn btn-paper btn-lg" onClick={() => navigate(`/read/${continueDoc.id}`)}>
                    <BookOpen size={18} />
                    {continueDoc.progress > 0.01 ? 'Open book' : 'Start reading'}
                    <ArrowRight size={17} />
                  </button>
                  <span className="continue-when">{relativeDate(continueDoc.lastOpenedAt)}</span>
                </div>
              </div>
              <div className="continue-art" aria-hidden="true">
                <span className="continue-tape" />
                <div className="continue-cover">
                  <Cover doc={continueDoc} size="hero" />
                </div>
                <span className="continue-leaf leaf-a" />
                <span className="continue-leaf leaf-b" />
              </div>
            </section>
          )}

          <section className="stats-row" aria-label="Reading statistics">
            <div className="stat-card">
              <span className="stat-icon stat-icon-flame">
                <Flame size={20} />
              </span>
              <div className="stat-copy">
                <span className="stat-label">Reading streak</span>
                <span className="stat-value">
                  {streakDays} <small>{streakDays === 1 ? 'day' : 'days'}</small>
                </span>
                <span className="stat-note">{streakDays > 0 ? 'Keep the page turning today.' : 'Read today to begin a streak.'}</span>
              </div>
            </div>
            <div className="stat-card">
              <span className="stat-icon stat-icon-target">
                <Target size={20} />
              </span>
              <div className="stat-copy">
                <span className="stat-label">This week</span>
                <span className="stat-value">
                  {weekMinutes} <small>min</small>
                </span>
                <div className="goal-line">
                  <div className="goal-bar" aria-hidden="true">
                    <span style={{ width: `${goalPct}%` }} />
                  </div>
                  <span className="stat-note">
                    {minutesToday}/{settings.dailyGoalMin} min today
                  </span>
                </div>
              </div>
            </div>
            <Link to="/wordbook" className="stat-card stat-card-link">
              <span className="stat-icon stat-icon-book">
                <BookMarked size={20} />
              </span>
              <div className="stat-copy">
                <span className="stat-label">Wordbook</span>
                <span className="stat-value">
                  {vocab.length} <small>{vocab.length === 1 ? 'entry' : 'entries'}</small>
                </span>
                <span className="stat-note">Meanings saved automatically.</span>
              </div>
              <ArrowRight size={17} className="stat-arrow" />
            </Link>
          </section>

          <section className="tip-strip">
            <span className="tip-icon">
              <Highlighter size={18} />
            </span>
            <p>
              <strong>A small trick while you read:</strong> select any word, phrase, or idiom and press{' '}
              <em>Highlight &amp; define</em>. Its meaning lands in your Wordbook, ready to revisit.
            </p>
            {demoBook && (
              <Link to={`/read/${demoBook.id}`} className="tip-link">
                <Sparkles size={15} />
                Try it on a sample
              </Link>
            )}
          </section>

          <section className="shelf-section">
            <div className="section-head">
              <div>
                <h2 className="section-title">On your shelves</h2>
                <p className="section-sub">
                  {docs.length} {docs.length === 1 ? 'title' : 'titles'} · {formatBytes(docs.reduce((sum, d) => sum + (d.size || 0), 0)) || '0 KB'} stored
                  on this device
                </p>
              </div>
              <Link to="/library" className="text-link">
                View all <ArrowRight size={15} />
              </Link>
            </div>
            <div className="chip-row" role="tablist" aria-label="Filter shelf">
              {HOME_FILTERS.filter((f) => f.id === 'all' || (counts[f.id] || 0) > 0).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  className={cx('chip', filter === f.id && 'is-active')}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  <span className="chip-count">{counts[f.id] || 0}</span>
                </button>
              ))}
            </div>
            {visible.length ? (
              <div className="doc-grid">
                {visible.map((doc) => (
                  <DocCard
                    key={doc.id}
                    doc={doc}
                    onToggleFavorite={(d) => void toggleFavorite(d.id)}
                    onDelete={(d) => setDeleteTarget(d)}
                  />
                ))}
                {docs.length < 5 && (
                  <button type="button" className="doc-card doc-card-add" onClick={openFilePicker}>
                    <span className="doc-add-icon">
                      <Upload size={24} />
                    </span>
                    <span className="doc-add-title">Add another</span>
                    <span className="doc-add-sub">PDF, EPUB, text or image</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="shelf-empty">
                <Library size={24} />
                <p>Nothing in “{HOME_FILTERS.find((f) => f.id === filter)?.label}” yet.</p>
                <button type="button" className="text-link" onClick={() => setFilter('all')}>
                  Show everything
                </button>
              </div>
            )}
          </section>
        </>
      )}

      <DeleteDocDialog doc={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
}
