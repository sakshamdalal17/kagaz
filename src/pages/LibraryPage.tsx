import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { BookOpen, Feather, Search, SearchX, Upload, X } from 'lucide-react';
import { DocCard } from '../components/DocCard';
import { DeleteDocDialog } from '../components/DeleteDocDialog';
import { useLibrary } from '../context/LibraryContext';
import type { DocMeta } from '../types';
import { cx } from '../lib/utils';
import { countsByFilter, matchesFilter, SHELF_FILTERS, type ShelfFilter } from '../lib/categories';

interface ShellContext {
  openFilePicker: () => void;
  setPasteOpen: (open: boolean) => void;
}

type SortKey = 'recent' | 'added' | 'title' | 'progress';

const SORTS: Array<{ id: SortKey; label: string }> = [
  { id: 'recent', label: 'Recently opened' },
  { id: 'added', label: 'Recently added' },
  { id: 'title', label: 'Title A–Z' },
  { id: 'progress', label: 'Closest to finished' },
];

export function LibraryPage() {
  const { openFilePicker, setPasteOpen } = useOutletContext<ShellContext>();
  const { docs, ready, toggleFavorite } = useLibrary();
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('recent');
  const [deleteTarget, setDeleteTarget] = useState<DocMeta | null>(null);

  const counts = useMemo(() => countsByFilter(docs), [docs]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = docs.filter((d) => {
      if (!matchesFilter(d, filter)) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.author || '').toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q) ||
        (d.sourceName || '').toLowerCase().includes(q)
      );
    });
    return [...filtered].sort((a, b) => {
      if (sort === 'recent') return (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0) || b.createdAt - a.createdAt;
      if (sort === 'added') return b.createdAt - a.createdAt;
      if (sort === 'title') return a.title.localeCompare(b.title);
      return (b.progress || 0) - (a.progress || 0);
    });
  }, [docs, filter, query, sort]);

  const hasActiveFilter = filter !== 'all' || query.trim().length > 0;

  return (
    <div className="library-page page-enter">
      <header className="page-head">
        <div>
          <p className="eyebrow">Your library</p>
          <h1 className="page-title">The shelf</h1>
          <p className="page-sub">
            {docs.length} {docs.length === 1 ? 'title' : 'titles'} on this device. Everything is stored locally and ready offline.
          </p>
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
        <div className="doc-grid library-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton skeleton-card" />
          ))}
        </div>
      ) : docs.length === 0 ? (
        <section className="empty-state">
          <div className="empty-art">
            <BookOpen size={38} />
          </div>
          <h2>Nothing on the shelf yet</h2>
          <p>Import a PDF, EPUB, plain text or Markdown file, or an image. You can also paste text onto a fresh handmade page.</p>
          <div className="empty-hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={openFilePicker}>
              <Upload size={18} />
              Import files
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => setPasteOpen(true)}>
              <Feather size={18} />
              Paste text
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className="library-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles, authors, notes…"
                aria-label="Search your library"
              />
              {query && (
                <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                  <X size={15} />
                </button>
              )}
            </div>
            <label className="sort-select">
              <span className="sr-only">Sort library</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort library">
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    Sort: {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="chip-row library-chips" role="tablist" aria-label="Filter library">
            {SHELF_FILTERS.filter((f) => f.id === 'all' || f.id === 'favorite' || (counts[f.id] || 0) > 0).map((f) => (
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

          <p className="result-count" aria-live="polite">
            Showing {list.length} of {docs.length} {docs.length === 1 ? 'title' : 'titles'}
            {query.trim() ? ` for “${query.trim()}”` : ''}
          </p>

          {list.length ? (
            <div className="doc-grid library-grid">
              {list.map((doc) => (
                <DocCard
                  key={doc.id}
                  doc={doc}
                  onToggleFavorite={(d) => void toggleFavorite(d.id)}
                  onDelete={(d) => setDeleteTarget(d)}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state empty-state-small">
              <div className="empty-art">
                <SearchX size={32} />
              </div>
              <h2>No pages match that search</h2>
              <p>Try a shorter word, or clear the filters to see everything on your shelf.</p>
              {hasActiveFilter && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setFilter('all');
                    setQuery('');
                  }}
                >
                  Clear search &amp; filters
                </button>
              )}
            </div>
          )}
        </>
      )}

      <DeleteDocDialog doc={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
}
