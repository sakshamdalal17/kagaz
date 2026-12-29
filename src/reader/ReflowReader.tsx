import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Highlighter, Loader2, Sparkles, X } from 'lucide-react';
import type { Anchor, Highlight, HighlightColor, PaperStyle, TextHighlight, VocabEntry } from '../types';
import type { ReaderAdapter, SearchHit, TocEntry } from './ReaderShell';
import { ReaderShell } from './ReaderShell';
import { useNarrator } from './useNarrator';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import {
  BASE_FONT_SIZE,
  paginateSections,
  READER_FONTS,
  type PaginationResult,
  type PagePiece,
  type ReaderFont,
  type Typography,
} from '../lib/paginate';
import { buildChunksFromSlices } from '../lib/ttsChunks';
import { clamp, cx, sentenceAround } from '../lib/utils';

interface ReflowReaderProps {
  doc: import('../types').DocMeta;
  highlights: Highlight[];
  onHighlightsAdded: (highlights: Highlight[]) => void;
  focusVocabId?: string | null;
}

interface SelectionDraft {
  term: string;
  sectionIndex: number;
  parts: Array<{ blockIndex: number; start: number; end: number }>;
  context: string;
  color: HighlightColor;
  rect: { top: number; bottom: number; left: number; width: number; height: number };
}

const HIGHLIGHT_COLORS: HighlightColor[] = ['amber', 'rose', 'sage', 'sky'];
const TYPO_STORAGE_KEY = 'kagaz.reflow.typography';

function loadTypography(): Typography {
  try {
    const raw = localStorage.getItem(TYPO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Typography>;
      const font: ReaderFont = parsed.font === 'display' || parsed.font === 'sans' ? parsed.font : 'serif';
      const fontScale = clamp(Number(parsed.fontScale) || 1, 0.8, 1.6);
      const lineHeight = clamp(Number(parsed.lineHeight) || 1.75, 1.4, 2.1);
      return { font, fontScale, lineHeight };
    }
  } catch {
    /* ignore corrupted storage */
  }
  return { font: 'serif', fontScale: 1, lineHeight: 1.75 };
}

function progressForPage(page: number, total: number): number {
  return total > 1 ? clamp((page + 1) / total, 0, 1) : 0;
}

function anchorForPage(result: PaginationResult, pageIndex: number): Anchor {
  const slice = result.slices[pageIndex];
  if (!slice) return { sectionIndex: 0, blockIndex: 0, charOffset: 0 };
  const piece = slice.pieces.find((p) => p.type !== 'divider' && p.text.trim()) || slice.pieces[0];
  return { sectionIndex: slice.sectionIndex, blockIndex: piece?.blockIndex ?? 0, charOffset: piece?.start ?? 0 };
}

function blockClass(piece: PagePiece): string {
  return cx('blk', `blk-${piece.type}`, piece.continued && 'cont');
}

function checkFocus(vocabId: string | undefined, focusVocabId: string | null | undefined): boolean {
  return !!focusVocabId && vocabId === focusVocabId;
}

/** Adds the live narration highlight to the same interval pass as saved highlights. */
function renderAnnotatedPiece(
  piece: PagePiece,
  marks: TextHighlight[] | undefined,
  ttsRange: { start: number; end: number } | null,
  focusVocabId?: string | null,
): React.ReactNode {
  const text = piece.text;
  const len = text.length;
  if (!len) return null;
  interface Interval {
    start: number;
    end: number;
    mark?: TextHighlight;
    tts?: boolean;
  }
  const intervals: Interval[] = [];
  const pieceStart = piece.start;
  if (marks) {
    for (const m of marks) {
      const s = Math.max(m.start, pieceStart);
      const e = Math.min(m.end, pieceStart + len);
      if (e > s) intervals.push({ start: s - pieceStart, end: e - pieceStart, mark: m });
    }
  }
  if (ttsRange && ttsRange.end > ttsRange.start) {
    intervals.push({ start: ttsRange.start, end: ttsRange.end, tts: true });
  }
  const boundaries = new Set<number>([0, len]);
  intervals.forEach((iv) => {
    boundaries.add(clamp(iv.start, 0, len));
    boundaries.add(clamp(iv.end, 0, len));
  });
  const points = Array.from(boundaries).sort((a, b) => a - b);
  const nodes: React.ReactNode[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (b <= a) continue;
    const covering = intervals.filter((iv) => iv.start <= a && iv.end >= b);
    const hl = covering.find((iv) => iv.mark)?.mark;
    const tts = covering.some((iv) => iv.tts);
    const segment = text.slice(a, b);
    if (!hl && !tts) {
      nodes.push(segment);
      continue;
    }
    nodes.push(
      <span
        key={`${a}-${hl?.id || 'x'}-${tts ? 't' : ''}`}
        className={cx(
          hl && 'hl-mark',
          hl && `hl-${hl.color}`,
          tts && 'tts-active',
          hl && checkFocus(hl.vocabId, focusVocabId) && 'is-focus',
        )}
        data-hl-id={hl?.id}
        data-vocab-id={hl?.vocabId}
      >
        {segment}
      </span>,
    );
  }
  return nodes;
}

function lengthBefore(block: HTMLElement, container: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(block);
  range.setEnd(container, offset);
  return range.toString().length;
}

export function ReflowReader({ doc, highlights, onHighlightsAdded, focusVocabId }: ReflowReaderProps) {
  const { updateDoc, saveHighlightAndLookup, addBookmark, removeBookmark, bookmarks } = useLibrary();
  const { toast } = useToast();
  const sections = doc.sections || [];

  const [typo, setTypo] = useState<Typography>(loadTypography);
  const [paper, setPaperState] = useState<PaperStyle>(doc.paper || 'handmade');
  // `updateDoc` replaces the doc object (and its `sections` array) with a fresh copy from
  // IndexedDB, so the pagination effect must key off the document id rather than the
  // sections identity — otherwise every saved page turn would trigger a re-paginate loop.
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  const persistedPlaceRef = useRef({
    anchor: doc.anchor,
    progress: doc.progress,
  });
  const [contentSize, setContentSize] = useState({ w: 0, h: 0 });
  const [fontsReady, setFontsReady] = useState(false);
  const [pagination, setPagination] = useState<PaginationResult | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [draft, setDraft] = useState<SelectionDraft | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'done'>('idle');
  const [result, setResult] = useState<VocabEntry | null>(null);
  const [resultIsNew, setResultIsNew] = useState(false);

  const sheetRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pageFlowRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const paginationRef = useRef<PaginationResult | null>(null);
  const currentPageRef = useRef(currentPage);
  const typoRef = useRef(typo);
  const initializedRef = useRef(false);
  const anchorRef = useRef<Anchor | undefined>(undefined);
  const saveStateRef = useRef<'idle' | 'saving' | 'done'>('idle');
  const draftRef = useRef<SelectionDraft | null>(null);
  const prevPageRef = useRef(0);

  paginationRef.current = pagination;
  currentPageRef.current = currentPage;
  typoRef.current = typo;
  saveStateRef.current = saveState;
  draftRef.current = draft;

  const displayPage = pagination && pagination.pages.length ? Math.min(currentPage, pagination.pages.length - 1) : 0;
  const currentSlice = pagination?.slices[displayPage];
  const currentBlocks = currentSlice ? sections[currentSlice.sectionIndex]?.blocks || [] : [];
  const totalPages = Math.max(1, pagination?.pages.length || 1);

  // Persist reader typography for next time.
  useEffect(() => {
    try {
      localStorage.setItem(TYPO_STORAGE_KEY, JSON.stringify(typo));
    } catch {
      /* ignore */
    }
  }, [typo]);

  // Wait for bundled webfonts before measuring pages once.
  useEffect(() => {
    let alive = true;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.ready) {
      fonts.ready.then(() => {
        if (alive) setFontsReady(true);
      });
    } else {
      setFontsReady(true);
    }
    const fallback = window.setTimeout(() => {
      if (alive) setFontsReady(true);
    }, 1800);
    return () => {
      alive = false;
      window.clearTimeout(fallback);
    };
  }, []);

  // Measure the paper's live content box.
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      const h = el.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
      setContentSize((prev) => (Math.abs(prev.w - w) < 0.6 && Math.abs(prev.h - h) < 0.6 ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const focusAnchor = useMemo<Anchor | null>(() => {
    if (!focusVocabId) return null;
    const hl = highlights.find((h): h is TextHighlight => h.surface === 'text' && h.vocabId === focusVocabId);
    if (!hl) return null;
    return { sectionIndex: hl.sectionIndex, blockIndex: hl.blockIndex, charOffset: hl.start };
  }, [focusVocabId, highlights]);
  const focusAnchorRef = useRef(focusAnchor);
  focusAnchorRef.current = focusAnchor;

  // Compose pages whenever the paper size or typography changes.
  useLayoutEffect(() => {
    if (!fontsReady || contentSize.w < 40 || contentSize.h < 40) return;
    let cancelled = false;
    // A macrotask (rather than requestAnimationFrame) lets the "Composing your pages…"
    // state paint first and still runs when a background tab is occluded.
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      let next: PaginationResult;
      try {
        next = paginateSections(sectionsRef.current, contentSize.w, contentSize.h, typo);
      } catch (err) {
        console.error('Pagination failed', err);
        return;
      }
      if (cancelled) return;
      setPagination(next);
      const total = Math.max(1, next.pages.length);
      let target: number;
      if (!initializedRef.current) {
        initializedRef.current = true;
        const startAnchor = focusAnchorRef.current || doc.anchor;
        target = clamp(next.locate(startAnchor), 0, total - 1);
        setDirection('next');
      } else {
        target = clamp(next.locate(anchorRef.current), 0, total - 1);
      }
      const anchor = anchorForPage(next, target);
      const progress = progressForPage(target, total);
      anchorRef.current = anchor;
      prevPageRef.current = target;
      setCurrentPage(target);
      // Only write to the library when the resting place actually changed.
      const persisted = persistedPlaceRef.current;
      const sameAnchor =
        persisted.anchor &&
        anchor.sectionIndex === persisted.anchor.sectionIndex &&
        anchor.blockIndex === persisted.anchor.blockIndex &&
        anchor.charOffset === persisted.anchor.charOffset;
      if (!sameAnchor || persisted.progress !== progress) {
        persistedPlaceRef.current = { anchor, progress };
        void updateDoc(doc.id, { anchor, progress });
      }
    }, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, contentSize.w, contentSize.h, typo.font, typo.fontScale, typo.lineHeight, fontsReady, paper]);

  const closePopover = useCallback(() => {
    saveStateRef.current = 'idle';
    draftRef.current = null;
    setDraft(null);
    setSaveState('idle');
    setResult(null);
    setResultIsNew(false);
  }, []);

  const goToPage = useCallback(
    (pageIndex: number, _reason: 'user' | 'listen' = 'user') => {
      const pg = paginationRef.current;
      if (!pg || !pg.pages.length) return;
      const target = clamp(pageIndex, 0, pg.pages.length - 1);
      const from = currentPageRef.current;
      if (target === from) return;
      setDirection(target > from ? 'next' : 'prev');
      currentPageRef.current = target;
      setCurrentPage(target);
      const anchor = anchorForPage(pg, target);
      const progress = progressForPage(target, pg.pages.length);
      anchorRef.current = anchor;
      persistedPlaceRef.current = { anchor, progress };
      void updateDoc(doc.id, { anchor, progress });
      if (saveStateRef.current !== 'saving') closePopover();
      window.getSelection()?.removeAllRanges();
    },
    [closePopover, doc.id, updateDoc],
  );

  const prev = useCallback(() => goToPage(currentPageRef.current - 1, 'user'), [goToPage]);
  const next = useCallback(() => goToPage(currentPageRef.current + 1, 'user'), [goToPage]);

  const chunks = useMemo(() => buildChunksFromSlices(pagination?.slices || []), [pagination]);
  const narrator = useNarrator({ chunks, currentPage: displayPage, goToPage });

  const setPaper = useCallback(
    (nextPaper: PaperStyle) => {
      setPaperState(nextPaper);
      void updateDoc(doc.id, { paper: nextPaper });
    },
    [doc.id, updateDoc],
  );

  const search = useCallback(
    async (query: string): Promise<SearchHit[]> => {
      const pg = paginationRef.current;
      const q = query.trim().toLowerCase();
      if (!pg || !q) return [];
      const results: SearchHit[] = [];
      for (let pageIndex = 0; pageIndex < pg.slices.length && results.length < 100; pageIndex++) {
        const slice = pg.slices[pageIndex];
        for (const piece of slice.pieces) {
          if (!piece.text) continue;
          const lower = piece.text.toLowerCase();
          let from = 0;
          while (results.length < 100) {
            const idx = lower.indexOf(q, from);
            if (idx < 0) break;
            const raw = piece.text.replace(/\s+/g, ' ');
            const start = Math.max(0, idx - 48);
            const end = Math.min(raw.length, idx + q.length + 72);
            const snippet = `${start > 0 ? '…' : ''}${raw.slice(start, end).trim()}${end < raw.length ? '…' : ''}`;
            const pi = pageIndex;
            results.push({
              id: `${pi}-${piece.blockIndex}-${idx}`,
              pageIndex: pi,
              title: pg.pages[pi]?.sectionTitle,
              snippet,
              jump: () => goToPage(pi, 'user'),
            });
            from = idx + Math.max(1, q.length);
          }
        }
      }
      return results;
    },
    [goToPage],
  );

  const docBookmarks = useMemo(() => bookmarks.filter((b) => b.docId === doc.id), [bookmarks, doc.id]);
  const bookmarksOnPage = useMemo(() => {
    if (!pagination) return [];
    return docBookmarks.filter((b) => b.anchor && pagination.locate(b.anchor) === displayPage);
  }, [docBookmarks, pagination, displayPage]);

  const toggleBookmark = useCallback(() => {
    const pg = paginationRef.current;
    if (!pg) return;
    const page = clamp(currentPageRef.current, 0, pg.pages.length - 1);
    const existing = docBookmarks.filter((b) => b.anchor && pg.locate(b.anchor) === page);
    if (existing.length) {
      existing.forEach((b) => void removeBookmark(b.id));
    } else {
      const sectionTitle = pg.pages[page]?.sectionTitle || `Page ${page + 1}`;
      void addBookmark(doc.id, { label: sectionTitle, anchor: anchorForPage(pg, page) });
    }
  }, [addBookmark, doc.id, docBookmarks, removeBookmark]);

  // ---------------------------------------------------------------------------
  // Selection → automatic lookup → highlight + Wordbook
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let timer = 0;
    const evaluate = () => {
      if (saveStateRef.current !== 'idle') return;
      const sel = window.getSelection();
      const flow = pageFlowRef.current;
      const pg = paginationRef.current;
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !flow || !pg) {
        if (draftRef.current) {
          draftRef.current = null;
          setDraft(null);
        }
        return;
      }
      const range = sel.getRangeAt(0);
      if (!flow.contains(range.startContainer) || !flow.contains(range.endContainer)) return;
      const term = range.toString().replace(/\s+/g, ' ').trim();
      if (!/[\p{L}\p{N}]/u.test(term)) return;

      const pageIndex = currentPageRef.current;
      const slice = pg.slices[pageIndex];
      if (!slice) return;
      const rawBlocks = sections[slice.sectionIndex]?.blocks || [];
      const blockEls = Array.from(flow.querySelectorAll<HTMLElement>('[data-block-index]'));
      const partMap = new Map<number, { blockIndex: number; start: number; end: number }>();
      for (const el of blockEls) {
        if (!range.intersectsNode(el)) continue;
        const pieceIndex = Number(el.dataset.pieceIndex);
        const piece = slice.pieces[pieceIndex];
        if (!piece || piece.type === 'divider') continue;
        const blockIndex = piece.blockIndex;
        const raw = rawBlocks[blockIndex]?.text || '';
        const localStart = el.contains(range.startContainer) ? lengthBefore(el, range.startContainer, range.startOffset) : 0;
        const localEnd = el.contains(range.endContainer) ? lengthBefore(el, range.endContainer, range.endOffset) : el.textContent?.length || 0;
        const start = clamp(piece.start + localStart, piece.start, Math.min(piece.end, raw.length));
        const end = clamp(piece.start + localEnd, piece.start, Math.min(piece.end, raw.length));
        if (end > start) {
          const prev = partMap.get(blockIndex);
          partMap.set(blockIndex, {
            blockIndex,
            start: prev ? Math.min(prev.start, start) : start,
            end: prev ? Math.max(prev.end, end) : end,
          });
        }
      }
      const parts = Array.from(partMap.values()).sort((a, b) => a.blockIndex - b.blockIndex);
      if (!parts.length) return;
      const first = parts[0];
      const firstRaw = rawBlocks[first.blockIndex]?.text || '';
      const context = sentenceAround(firstRaw, first.start, first.end);

      const clientRects = range.getClientRects();
      const r = clientRects.length ? clientRects[0] : range.getBoundingClientRect();
      if (!r || (r.width === 0 && r.height === 0)) {
        const fallback = flow.getBoundingClientRect();
        draftRef.current = {
          term,
          sectionIndex: slice.sectionIndex,
          parts,
          context,
          color: draftRef.current?.color || 'amber',
          rect: { top: fallback.top + 80, bottom: fallback.top + 104, left: fallback.left + fallback.width / 2, width: 0, height: 24 },
        };
      } else {
        draftRef.current = {
          term,
          sectionIndex: slice.sectionIndex,
          parts,
          context,
          color: draftRef.current?.color || 'amber',
          rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height },
        };
      }
      setDraft(draftRef.current);
      setSaveState('idle');
      saveStateRef.current = 'idle';
      setResult(null);
    };
    const onSelectionChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(evaluate, 260);
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, [sections, displayPage, pagination]);

  // Dismiss a finished result card when clicking elsewhere.
  useEffect(() => {
    if (!draft || saveState !== 'done') return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) closePopover();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [draft, saveState, closePopover]);

  const handleHighlight = async () => {
    const d = draftRef.current;
    if (!d || saveStateRef.current === 'saving') return;
    saveStateRef.current = 'saving';
    setSaveState('saving');
    try {
      const res = await saveHighlightAndLookup({
        surface: 'text',
        docId: doc.id,
        docTitle: doc.title,
        term: d.term,
        context: d.context,
        color: d.color,
        sectionIndex: d.sectionIndex,
        parts: d.parts,
      });
      onHighlightsAdded(res.highlights);
      setResult(res.vocab);
      setResultIsNew(res.isNew);
      saveStateRef.current = 'done';
      setSaveState('done');
      window.getSelection()?.removeAllRanges();
    } catch (err) {
      saveStateRef.current = 'idle';
      setSaveState('idle');
      setDraft(null);
      draftRef.current = null;
      toast(err instanceof Error ? err.message : 'Could not save that highlight.', 'error');
    }
  };

  const setDraftColor = (color: HighlightColor) => {
    setDraft((prev) => (prev ? { ...prev, color } : prev));
    if (draftRef.current) draftRef.current = { ...draftRef.current, color };
  };

  const handlePopoverMouseDown = (e: ReactMouseEvent) => {
    // Keep the text selection alive while clicking color swatches, so the
    // selection-change listener does not dismiss the popover before onClick.
    if ((e.target as HTMLElement).closest('button, a')) e.preventDefault();
  };

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  const marksByBlock = useMemo(() => {
    const map = new Map<number, TextHighlight[]>();
    if (!currentSlice) return map;
    for (const h of highlights) {
      if (h.surface !== 'text' || h.sectionIndex !== currentSlice.sectionIndex) continue;
      const list = map.get(h.blockIndex);
      if (list) list.push(h);
      else map.set(h.blockIndex, [h]);
    }
    return map;
  }, [highlights, currentSlice]);

  const activeChunk = narrator.activeChunk;
  const tocEntries: TocEntry[] = useMemo(() => {
    if (!pagination) return [];
    return sections.map((section, idx) => ({
      title: section.title || `Section ${idx + 1}`,
      pageIndex: pagination.sectionStartPage[idx] ?? 0,
    }));
  }, [pagination, sections]);

  const adapter: ReaderAdapter = {
    kind: 'reflow',
    totalPages,
    currentPage: displayPage,
    progress: progressForPage(displayPage, totalPages),
    locationLabel: pagination?.pages[displayPage]?.sectionTitle,
    toc: tocEntries,
    bookmarked: bookmarksOnPage.length > 0,
    toggleBookmark,
    locateBookmark: (bm) => (bm.anchor && pagination ? pagination.locate(bm.anchor) : 0),
    goToPage,
    prev,
    next,
    reflow: {
      paper,
      setPaper,
      typography: typo,
      setFont: (font) => setTypo((t) => ({ ...t, font })),
      setScale: (fontScale) => setTypo((t) => ({ ...t, fontScale: clamp(Number(fontScale.toFixed(2)), 0.8, 1.6) })),
      setLineHeight: (lineHeight) => setTypo((t) => ({ ...t, lineHeight: clamp(Number(lineHeight.toFixed(2)), 1.4, 2.1) })),
    },
    search,
  };

  const sheetStyle = {
    fontFamily: READER_FONTS[typo.font].stack,
    fontSize: `${BASE_FONT_SIZE * typo.fontScale}px`,
    lineHeight: typo.lineHeight,
  } as CSSProperties;

  // Position the selection popover near the highlighted text, clamped to the viewport.
  let popoverStyle: CSSProperties | undefined;
  if (draft) {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const width = Math.min(342, vw - 20);
    const center = draft.rect.left + draft.rect.width / 2;
    const left = clamp(center - width / 2, 10, Math.max(10, vw - width - 10));
    const placeAbove = draft.rect.top > vh * 0.46;
    popoverStyle = placeAbove
      ? { left, width, bottom: Math.max(12, vh - draft.rect.top + 10) }
      : { left, width, top: Math.min(vh - 160, draft.rect.bottom + 10) };
  }

  const pageNo = displayPage + 1;

  return (
    <>
      <ReaderShell doc={doc} adapter={adapter} narrator={narrator}>
        <div className="reflow-stage">
          <div className="sheet" ref={sheetRef}>
            <div className={cx('sheet-paper', `paper-${paper}`)}>
              <span className="paper-grain" aria-hidden="true" />
              {paper === 'handmade' && (
                <>
                  <span className="paper-stitch" aria-hidden="true" />
                  <span className="paper-tape" aria-hidden="true" />
                </>
              )}
              {paper === 'ruled' && (
                <>
                  <span className="paper-holes" aria-hidden="true" />
                  <span className="paper-margin-line" aria-hidden="true" />
                  <span className="paper-binder-hole h1" aria-hidden="true" />
                  <span className="paper-binder-hole h2" aria-hidden="true" />
                  <span className="paper-binder-hole h3" aria-hidden="true" />
                </>
              )}
              {paper === 'parchment' && (
                <>
                  <span className="parchment-corner tl" aria-hidden="true" />
                  <span className="parchment-corner tr" aria-hidden="true" />
                  <span className="parchment-corner bl" aria-hidden="true" />
                  <span className="parchment-corner br" aria-hidden="true" />
                </>
              )}
              {paper === 'newsprint' && <span className="newsprint-fold" aria-hidden="true" />}

              <div className="sheet-content typo" ref={contentRef} style={sheetStyle}>
                {pagination && currentSlice ? (
                  <div
                    key={`${displayPage}-${pagination.slices.length}`}
                    ref={pageFlowRef}
                    className={cx('page-flow', `turn-${direction}`)}
                    data-reading-surface="text"
                  >
                    {currentSlice.pieces.map((piece, pieceIndex) => {
                      if (piece.type === 'divider') {
                        return (
                          <div key={`${piece.blockIndex}-${pieceIndex}`} className="blk blk-divider" aria-hidden="true">
                            <span>✦</span>
                          </div>
                        );
                      }
                      const marks = marksByBlock.get(piece.blockIndex);
                      let ttsRange: { start: number; end: number } | null = null;
                      if (
                        activeChunk &&
                        activeChunk.pageIndex === displayPage &&
                        activeChunk.sectionIndex === currentSlice.sectionIndex &&
                        activeChunk.blockIndex === piece.blockIndex
                      ) {
                        const s = clamp(activeChunk.start - piece.start, 0, piece.text.length);
                        const e = clamp(activeChunk.end - piece.start, 0, piece.text.length);
                        if (e > s) ttsRange = { start: s, end: e };
                      }
                      return (
                        <div
                          key={`${piece.blockIndex}-${pieceIndex}`}
                          className={blockClass(piece)}
                          data-block-index={piece.blockIndex}
                          data-piece-index={pieceIndex}
                        >
                          {renderAnnotatedPiece(piece, marks, ttsRange, focusVocabId)}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="sheet-loading">
                    <Loader2 size={22} className="spin" />
                    <span>Composing your pages…</span>
                  </div>
                )}
              </div>

              <div className="sheet-footer" aria-hidden="true">
                {pagination ? (
                  <span className="sheet-page-no">
                    {paper === 'newsprint' ? `— ${pageNo} —` : `· ${pageNo} ·`}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </ReaderShell>

      {draft &&
        popoverStyle &&
        createPortal(
          <div
            ref={popoverRef}
            className={cx('selection-popover', `pop-state-${saveState}`)}
            style={popoverStyle}
            onMouseDown={handlePopoverMouseDown}
            role="dialog"
            aria-label="Highlight selection"
          >
            {saveState === 'done' && result ? (
              <div className="pop-result">
                <div className="pop-result-head">
                  <span className="pop-saved">
                    <Check size={14} /> Saved to Wordbook
                  </span>
                  <button type="button" className="icon-btn icon-btn-sm" onClick={closePopover} aria-label="Close result">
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
                    {resultIsNew ? 'New entry' : 'Already in your Wordbook'} ·{' '}
                    {result.source === 'local' ? 'Kagaz glossary' : result.source === 'context' ? 'saved with context' : result.source === 'wiktionary' ? 'Wiktionary' : 'Free Dictionary'}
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
                    <span className="pop-eyebrow">
                      {saveState === 'saving' ? 'Looking up the meaning…' : 'Highlight & define'}
                    </span>
                    <strong className="pop-term">{draft.term.length > 60 ? `${draft.term.slice(0, 57)}…` : draft.term}</strong>
                  </div>
                  <button type="button" className="icon-btn icon-btn-sm" onClick={closePopover} aria-label="Cancel highlight">
                    <X size={15} />
                  </button>
                </div>
                <div className="pop-pick-bottom">
                  <div className="pop-colors" role="radiogroup" aria-label="Highlight colour">
                    {HIGHLIGHT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={draft.color === c}
                        aria-label={`${c} highlight`}
                        className={cx('pop-color', `pop-color-${c}`, draft.color === c && 'is-active')}
                        onClick={() => setDraftColor(c)}
                        disabled={saveState === 'saving'}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm pop-save-btn"
                    onClick={handleHighlight}
                    disabled={saveState === 'saving'}
                  >
                    {saveState === 'saving' ? <Loader2 size={15} className="spin" /> : <Highlighter size={15} />}
                    {saveState === 'saving' ? 'Finding meaning…' : 'Highlight & define'}
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
