import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Headphones,
  List,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { Bookmark as BookmarkType, DocMeta, PaperStyle } from '../types';
import type { ReaderFont, Typography } from '../lib/paginate';
import { READER_FONTS } from '../lib/paginate';
import type { Narrator } from './useNarrator';
import { useLibrary } from '../context/LibraryContext';
import { clamp, cx, PAPER_LABEL } from '../lib/utils';
import { useToast } from '../context/ToastContext';

export interface TocEntry {
  title: string;
  pageIndex: number;
  depth?: number;
}

export interface SearchHit {
  id: string;
  pageIndex: number;
  title?: string;
  snippet: string;
  jump: () => void;
}

export interface ReflowAppearance {
  paper: PaperStyle;
  setPaper: (paper: PaperStyle) => void;
  typography: Typography;
  setFont: (font: ReaderFont) => void;
  setScale: (scale: number) => void;
  setLineHeight: (lineHeight: number) => void;
}

export interface ReaderAdapter {
  kind: 'reflow' | 'pdf' | 'image';
  totalPages: number;
  currentPage: number;
  progress: number;
  locationLabel?: string;
  toc: TocEntry[];
  bookmarked: boolean;
  toggleBookmark: () => void;
  locateBookmark: (bookmark: BookmarkType) => number;
  goToPage: (pageIndex: number, reason?: 'user' | 'listen') => void;
  prev: () => void;
  next: () => void;
  reflow?: ReflowAppearance;
  zoom?: number;
  zoomBy?: (delta: number) => void;
  resetZoom?: () => void;
  search: (query: string) => Promise<SearchHit[]> | SearchHit[];
  extraControl?: ReactNode;
}

interface ReaderShellProps {
  doc: DocMeta;
  adapter: ReaderAdapter;
  narrator: Narrator;
  children: ReactNode;
}

type Panel = 'toc' | 'search' | 'appearance' | null;

const PAPERS: PaperStyle[] = ['handmade', 'ruled', 'parchment', 'newsprint', 'classic'];
const FONTS: ReaderFont[] = ['serif', 'display', 'sans'];
const LINE_HEIGHTS = [
  { value: 1.5, label: 'Compact' },
  { value: 1.75, label: 'Cosy' },
  { value: 2.0, label: 'Airy' },
];

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function highlightSnippet(snippet: string, query: string): ReactNode {
  const q = query.trim();
  if (!q) return snippet;
  const idx = snippet.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return snippet;
  return (
    <>
      {snippet.slice(0, idx)}
      <mark>{snippet.slice(idx, idx + q.length)}</mark>
      {snippet.slice(idx + q.length)}
    </>
  );
}

export function ReaderShell({ doc, adapter, narrator, children }: ReaderShellProps) {
  const navigate = useNavigate();
  const { bookmarks, removeBookmark } = useLibrary();
  const { toast } = useToast();
  const [panel, setPanel] = useState<Panel>(null);
  const [tocTab, setTocTab] = useState<'contents' | 'bookmarks'>('contents');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [pageInput, setPageInput] = useState(String(adapter.currentPage + 1));
  const searchSeq = useRef(0);
  const activeTocRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const docBookmarks = useMemo(
    () => bookmarks.filter((b) => b.docId === doc.id).sort((a, b) => b.createdAt - a.createdAt),
    [bookmarks, doc.id],
  );

  useEffect(() => {
    document.body.classList.add('reader-open');
    return () => document.body.classList.remove('reader-open');
  }, []);

  useEffect(() => {
    setPageInput(String(adapter.currentPage + 1));
  }, [adapter.currentPage]);

  const closePanel = useCallback(() => setPanel(null), []);

  const togglePanel = (next: Exclude<Panel, null>) => {
    setPanel((prev) => (prev === next ? null : next));
  };

  // Search with a short debounce, ignoring stale responses.
  useEffect(() => {
    if (panel !== 'search') return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const results = await adapter.search(q);
        if (seq === searchSeq.current) setSearchResults(results.slice(0, 100));
      } catch {
        if (seq === searchSeq.current) setSearchResults([]);
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchQuery, panel, adapter.search]);

  useEffect(() => {
    if (panel === 'search') {
      const timer = window.setTimeout(() => searchInputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [panel]);

  useEffect(() => {
    if (panel === 'toc' && tocTab === 'contents') {
      activeTocRef.current?.scrollIntoView({ block: 'center' });
    }
  }, [panel, tocTab, adapter.currentPage]);

  // Keyboard shortcuts: arrows turn pages, Esc closes whatever is open.
  const keyState = useRef({ adapter, narrator, panel, closePanel });
  keyState.current = { adapter, narrator, panel, closePanel };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = keyState.current;
      if (e.key === 'Escape') {
        if (st.panel) {
          st.closePanel();
          return;
        }
        if (st.narrator.open) {
          st.narrator.close();
          return;
        }
        return;
      }
      if (isTypingTarget(e.target)) return;
      const active = document.activeElement as HTMLElement | null;
      if (active?.closest('.modal-backdrop, .selection-popover')) return;
      if (e.key === 'ArrowLeft') {
        if (!st.panel) {
          e.preventDefault();
          st.adapter.prev();
        }
      } else if (e.key === 'ArrowRight') {
        if (!st.panel) {
          e.preventDefault();
          st.adapter.next();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submitPageInput = () => {
    const n = Number.parseInt(pageInput, 10);
    if (!Number.isFinite(n)) {
      setPageInput(String(adapter.currentPage + 1));
      return;
    }
    const clamped = clamp(n, 1, Math.max(1, adapter.totalPages));
    adapter.goToPage(clamped - 1, 'user');
    setPageInput(String(clamped));
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const handleToggleBookmark = () => {
    const was = adapter.bookmarked;
    adapter.toggleBookmark();
    toast(was ? 'Bookmark removed from this page.' : 'Bookmark added. Find it under Contents.', 'success');
  };

  const openToc = (tab: 'contents' | 'bookmarks' = 'contents') => {
    setTocTab(tab);
    setPanel((prev) => (prev === 'toc' && tocTab === tab ? null : 'toc'));
  };

  const navigateTo = (pageIndex: number) => {
    adapter.goToPage(pageIndex, 'user');
    setPanel(null);
  };

  const pct = Math.round(clamp(adapter.progress, 0, 1) * 100);
  const total = Math.max(1, adapter.totalPages);
  const activeVoiceName = narrator.voices.find((v) => v.voiceURI === narrator.voiceURI)?.name || 'Device voice';
  const dockPct =
    narrator.activeIndex != null
      ? ((narrator.activeIndex + 1) / Math.max(1, narrator.totalChunks)) * 100
      : narrator.finished
        ? 100
        : 0;
  const dockTitle =
    narrator.status === 'playing'
      ? 'Reading aloud'
      : narrator.status === 'paused'
        ? 'Paused'
        : narrator.finished
          ? 'Finished'
          : narrator.error
            ? 'Couldn’t play'
            : 'Ready to read';
  const dockMainLabel =
    narrator.status === 'playing' ? 'Pause' : narrator.status === 'paused' ? 'Resume' : narrator.finished ? 'Play again' : 'Play';
  const subBase = doc.author
    ? doc.author
    : doc.kind === 'pdf'
      ? 'PDF document'
      : doc.kind === 'image'
        ? 'Image page'
        : doc.kind === 'note'
          ? 'Pasted page'
          : doc.format === 'epub'
            ? 'EPUB edition'
            : doc.format === 'md'
              ? 'Markdown notes'
              : doc.format === 'txt'
                ? 'Text file'
                : 'Book';
  const subLocation = adapter.locationLabel && adapter.locationLabel !== subBase ? adapter.locationLabel : '';

  return (
    <div className={cx('reader-root', `reader-${adapter.kind}`)} data-panel={panel || undefined}>
      <header className="reader-top">
        <div className="reader-top-left">
          <button type="button" className="reader-back" onClick={() => navigate('/library')} aria-label="Back to library" title="Back to library">
            <ArrowLeft size={20} />
          </button>
          <div className="reader-title-block">
            <h1 className="reader-title">{doc.title}</h1>
            <p className="reader-sub">
              {subBase}
              {subLocation ? ` · ${subLocation}` : ''}
            </p>
          </div>
        </div>

        <div className="reader-top-progress" aria-label={`${pct}% read`}>
          <span>{pct}%</span>
        </div>

        <div className="reader-tools" role="toolbar" aria-label="Reading tools">
          <button
            type="button"
            className={cx('tool-btn', panel === 'toc' && 'is-active')}
            onClick={() => openToc('contents')}
            aria-label="Contents and bookmarks"
            title="Contents"
          >
            <List size={18} />
            <span>Contents</span>
          </button>
          <button
            type="button"
            className={cx('tool-btn', panel === 'search' && 'is-active')}
            onClick={() => togglePanel('search')}
            aria-label="Search inside this document"
            title="Search"
          >
            <Search size={18} />
            <span>Search</span>
          </button>
          <button
            type="button"
            className={cx('tool-btn tool-icon-only', adapter.bookmarked && 'is-active is-bookmarked')}
            onClick={handleToggleBookmark}
            aria-label={adapter.bookmarked ? 'Remove bookmark from this page' : 'Bookmark this page'}
            aria-pressed={adapter.bookmarked}
            title={adapter.bookmarked ? 'Bookmarked' : 'Bookmark this page'}
          >
            {adapter.bookmarked ? <BookmarkCheck size={19} /> : <Bookmark size={19} />}
          </button>
          <button
            type="button"
            className={cx('tool-btn tool-listen', narrator.open && 'is-active')}
            onClick={() => narrator.openAndPlay()}
            aria-label="Listen to this page"
            title="Listen"
          >
            <Headphones size={18} />
            <span>Listen</span>
          </button>
          <button
            type="button"
            className={cx('tool-btn', panel === 'appearance' && 'is-active')}
            onClick={() => togglePanel('appearance')}
            aria-label="Page appearance"
            title="Appearance"
          >
            <Type size={18} />
            <span>Appearance</span>
          </button>
        </div>
        <div className="reader-progress" aria-hidden="true">
          <span style={{ width: `${Math.max(pct, 1.5)}%` }} />
        </div>
      </header>

      <div className="reader-stage">{children}</div>

      <footer className="reader-footer">
        {narrator.open ? (
          <>
            {narrator.error && (
              <div className="dock-error" role="alert">
                {narrator.error}
              </div>
            )}
            <div className="listen-dock" data-status={narrator.status} data-finished={narrator.finished || undefined}>
              <button
                type="button"
                className="dock-stop"
                onClick={() => narrator.stop()}
                disabled={narrator.status === 'idle' && !narrator.finished}
                aria-label="Stop listening"
                title="Stop"
              >
                <Square size={13} fill="currentColor" />
                <span>Stop</span>
              </button>
              <button
                type="button"
                className="dock-play"
                onClick={() => narrator.togglePlayPause()}
                aria-label={dockMainLabel}
                title={dockMainLabel}
              >
                {narrator.status === 'playing' ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                <span>{dockMainLabel}</span>
              </button>
              <div className="dock-info">
                <div className="dock-info-top">
                  <div className="dock-wave" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                  <strong>{dockTitle}</strong>
                  <span className="dock-meta">
                    {narrator.activeIndex != null
                      ? `Sentence ${narrator.activeIndex + 1} of ${Math.max(1, narrator.totalChunks)}`
                      : narrator.totalChunks > 0
                        ? `${narrator.totalChunks} sentences ready`
                        : 'No readable text yet'}
                  </span>
                </div>
                <div className="dock-progress" aria-hidden="true">
                  <span style={{ width: `${dockPct}%` }} />
                </div>
              </div>
              <label className="dock-select dock-speed">
                <span className="sr-only">Reading speed</span>
                <select value={narrator.rate} onChange={(e) => narrator.setRate(Number(e.target.value))} aria-label="Reading speed">
                  {[0.75, 1, 1.25, 1.5, 1.75].map((r) => (
                    <option key={r} value={r}>
                      {r}×
                    </option>
                  ))}
                </select>
              </label>
              <label className="dock-select dock-voice" title={`Voice: ${activeVoiceName}`}>
                <span className="sr-only">Reading voice</span>
                <select value={narrator.voiceURI} onChange={(e) => narrator.setVoiceURI(e.target.value)} aria-label="Reading voice">
                  {narrator.voices.length === 0 && <option value="">Default voice</option>}
                  {narrator.voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="dock-close" onClick={() => narrator.close()} aria-label="Close listen mode" title="Close">
                <X size={17} />
              </button>
            </div>
          </>
        ) : (
          <div className="page-controls-wrap">
            <div className="page-controls">
              <button
                type="button"
                className="page-arrow"
                onClick={() => adapter.prev()}
                disabled={adapter.currentPage <= 0}
                aria-label="Previous page"
                title="Previous page (←)"
              >
                <ChevronLeft size={20} />
              </button>
              <div className="page-count">
                <span className="page-word">Page</span>
                <input
                  className="page-input"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
                  onBlur={submitPageInput}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitPageInput();
                    if (e.key === 'Escape') setPageInput(String(adapter.currentPage + 1));
                  }}
                  inputMode="numeric"
                  aria-label="Go to page"
                />
                <span className="page-of">of {total}</span>
              </div>
              <button
                type="button"
                className="page-arrow"
                onClick={() => adapter.next()}
                disabled={adapter.currentPage >= adapter.totalPages - 1}
                aria-label="Next page"
                title="Next page (→)"
              >
                <ChevronRight size={20} />
              </button>
              {adapter.extraControl && (
                <>
                  <span className="page-divider" aria-hidden="true" />
                  {adapter.extraControl}
                </>
              )}
            </div>
          </div>
        )}
      </footer>

      {panel === 'toc' && (
        <>
          <div className="panel-scrim" onClick={closePanel} role="presentation" />
          <aside className="side-panel toc-panel" aria-label="Contents and bookmarks">
            <div className="side-panel-head">
              <div>
                <p className="panel-eyebrow">Jump around</p>
                <h2>Contents</h2>
              </div>
              <button type="button" className="icon-btn" onClick={closePanel} aria-label="Close contents">
                <X size={19} />
              </button>
            </div>
            <div className="panel-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tocTab === 'contents'}
                className={cx('panel-tab', tocTab === 'contents' && 'is-active')}
                onClick={() => setTocTab('contents')}
              >
                Chapters <span>{adapter.toc.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tocTab === 'bookmarks'}
                className={cx('panel-tab', tocTab === 'bookmarks' && 'is-active')}
                onClick={() => setTocTab('bookmarks')}
              >
                Bookmarks <span>{docBookmarks.length}</span>
              </button>
            </div>
            <div className="side-panel-body">
              {tocTab === 'contents' ? (
                adapter.toc.length ? (
                  <ol className="toc-list">
                    {adapter.toc.map((entry, idx) => {
                      const active = entry.pageIndex === adapter.currentPage;
                      return (
                        <li key={`${entry.title}-${entry.pageIndex}-${idx}`}>
                          <button
                            ref={active ? activeTocRef : undefined}
                            type="button"
                            className={cx('toc-item', active && 'is-active')}
                            style={{ paddingLeft: `${14 + Math.min(entry.depth || 0, 4) * 14}px` }}
                            onClick={() => navigateTo(entry.pageIndex)}
                          >
                            <span className="toc-title">{entry.title}</span>
                            <span className="toc-page">{entry.pageIndex + 1}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="panel-empty">No chapters were found in this document.</p>
                )
              ) : docBookmarks.length ? (
                <ul className="bookmark-list">
                  {docBookmarks.map((bm) => (
                    <li key={bm.id} className="bookmark-item">
                      <button
                        type="button"
                        className="bookmark-main"
                        onClick={() => navigateTo(clamp(adapter.locateBookmark(bm), 0, Math.max(0, adapter.totalPages - 1)))}
                      >
                        <BookmarkCheck size={16} />
                        <span>
                          <strong>{bm.label}</strong>
                          <small>
                            Page {clamp(adapter.locateBookmark(bm), 0, Math.max(0, adapter.totalPages - 1)) + 1} ·{' '}
                            {new Date(bm.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => void removeBookmark(bm.id)}
                        aria-label={`Remove bookmark ${bm.label}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="panel-empty bookmark-empty">
                  <Bookmark size={26} />
                  <p>No bookmarks yet.</p>
                  <span>Tap the ribbon icon in the top bar to mark the page you’re on.</span>
                </div>
              )}
            </div>
          </aside>
        </>
      )}

      {panel === 'search' && (
        <>
          <div className="panel-scrim" onClick={closePanel} role="presentation" />
          <aside className="side-panel search-panel" aria-label="Search inside this document">
            <div className="side-panel-head">
              <div>
                <p className="panel-eyebrow">Find a passage</p>
                <h2>Search</h2>
              </div>
              <button type="button" className="icon-btn" onClick={closePanel} aria-label="Close search">
                <X size={19} />
              </button>
            </div>
            <div className="panel-search-box">
              <Search size={17} />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search words or phrases…"
                aria-label="Search inside this document"
              />
              {searching && <Loader2 size={17} className="spin" />}
              {!searching && searchQuery && (
                <button type="button" className="search-clear" onClick={() => setSearchQuery('')} aria-label="Clear search">
                  <X size={14} />
                </button>
              )}
            </div>
            <div className="side-panel-body">
              {searchQuery.trim().length < 2 ? (
                <p className="panel-empty">Type at least two letters to search every page of this document.</p>
              ) : searching ? (
                <p className="panel-empty">
                  <Loader2 size={17} className="spin" /> Searching…
                </p>
              ) : searchResults.length ? (
                <>
                  <p className="search-summary">
                    {searchResults.length >= 100 ? 'First 100' : searchResults.length} {searchResults.length === 1 ? 'match' : 'matches'} for “
                    {searchQuery.trim()}”
                  </p>
                  <ul className="search-results">
                    {searchResults.map((hit) => (
                      <li key={hit.id}>
                        <button
                          type="button"
                          className="search-result"
                          onClick={() => {
                            hit.jump();
                            setPanel(null);
                          }}
                        >
                          <span className="search-result-meta">
                            <strong>{hit.title || `Page ${hit.pageIndex + 1}`}</strong>
                            <small>Page {hit.pageIndex + 1}</small>
                          </span>
                          <span className="search-result-snippet">{highlightSnippet(hit.snippet, searchQuery)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="panel-empty">No matches for “{searchQuery.trim()}”. Try a shorter phrase or check the spelling.</p>
              )}
            </div>
          </aside>
        </>
      )}

      {panel === 'appearance' && (
        <>
          <div className="popover-scrim" onClick={closePanel} role="presentation" />
          <aside className="appearance-pop" aria-label="Page appearance">
            <div className="appearance-head">
              <div>
                <p className="panel-eyebrow">Make yourself comfortable</p>
                <h2>Appearance</h2>
              </div>
              <button type="button" className="icon-btn" onClick={closePanel} aria-label="Close appearance">
                <X size={18} />
              </button>
            </div>

            {adapter.reflow ? (
              <>
                <div className="appearance-group">
                  <span className="appearance-label">Paper</span>
                  <div className="appearance-papers">
                    {PAPERS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={cx('appearance-paper', adapter.reflow!.paper === p && 'is-active')}
                        onClick={() => adapter.reflow!.setPaper(p)}
                        aria-pressed={adapter.reflow!.paper === p}
                        title={PAPER_LABEL[p]}
                      >
                        <span className={cx('paper-swatch', `swatch-${p}`)} aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                        <span>{PAPER_LABEL[p]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="appearance-group">
                  <span className="appearance-label">Typeface</span>
                  <div className="segmented">
                    {FONTS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={cx('segmented-btn', adapter.reflow!.typography.font === f && 'is-active')}
                        onClick={() => adapter.reflow!.setFont(f)}
                        aria-pressed={adapter.reflow!.typography.font === f}
                      >
                        {READER_FONTS[f].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="appearance-row">
                  <div className="appearance-group">
                    <span className="appearance-label">Text size</span>
                    <div className="stepper">
                      <button
                        type="button"
                        onClick={() => adapter.reflow!.setScale(adapter.reflow!.typography.fontScale - 0.05)}
                        disabled={adapter.reflow!.typography.fontScale <= 0.8}
                        aria-label="Decrease text size"
                      >
                        <Minus size={15} />
                      </button>
                      <span>{Math.round(adapter.reflow!.typography.fontScale * 100)}%</span>
                      <button
                        type="button"
                        onClick={() => adapter.reflow!.setScale(adapter.reflow!.typography.fontScale + 0.05)}
                        disabled={adapter.reflow!.typography.fontScale >= 1.6}
                        aria-label="Increase text size"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="appearance-group">
                    <span className="appearance-label">Line spacing</span>
                    <div className="stepper">
                      <button
                        type="button"
                        onClick={() => adapter.reflow!.setLineHeight(adapter.reflow!.typography.lineHeight - 0.1)}
                        disabled={adapter.reflow!.typography.lineHeight <= 1.4}
                        aria-label="Tighter line spacing"
                      >
                        <Minus size={15} />
                      </button>
                      <span>{adapter.reflow!.typography.lineHeight.toFixed(1)}</span>
                      <button
                        type="button"
                        onClick={() => adapter.reflow!.setLineHeight(adapter.reflow!.typography.lineHeight + 0.1)}
                        disabled={adapter.reflow!.typography.lineHeight >= 2.1}
                        aria-label="Looser line spacing"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="appearance-hints" aria-hidden="true">
                  {LINE_HEIGHTS.map((l) => (
                    <span key={l.value}>{l.label}</span>
                  ))}
                </div>
                <p className="appearance-note">Pages reflow like a real book — your place is kept as the type changes.</p>
              </>
            ) : (
              <>
                <div className="appearance-group">
                  <span className="appearance-label">Zoom</span>
                  <div className="zoom-row">
                    <button type="button" className="zoom-btn" onClick={() => adapter.zoomBy?.(-0.25)} aria-label="Zoom out">
                      <Minus size={16} />
                    </button>
                    <strong>{Math.round((adapter.zoom || 1) * 100)}%</strong>
                    <button type="button" className="zoom-btn" onClick={() => adapter.zoomBy?.(0.25)} aria-label="Zoom in">
                      <Plus size={16} />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => adapter.resetZoom?.()}>
                      <RotateCcw size={14} />
                      Fit
                    </button>
                  </div>
                </div>
                <p className="appearance-note">
                  {adapter.kind === 'pdf'
                    ? 'PDF pages keep their original print layout, so paper and type controls live with the document. Zoom in for fine print or small newspaper columns.'
                    : 'This image page keeps its original look. Zoom in to read handwriting or fine print, then extract its text to listen or highlight.'}
                </p>
              </>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
