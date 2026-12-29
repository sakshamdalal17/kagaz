import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Loader2, Minus, Plus, RotateCcw } from 'lucide-react';
import { TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import type { DocMeta, Highlight, HighlightColor, NormalizedRect, PdfHighlight, VocabEntry } from '../types';
import { closePdf, extractPdfPageText, openPdf } from '../lib/pdf';
import { buildChunksFromTexts } from '../lib/ttsChunks';
import { clamp, cx, sentenceAround } from '../lib/utils';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import { ReaderShell, type ReaderAdapter, type SearchHit, type TocEntry } from './ReaderShell';
import { useNarrator } from './useNarrator';
import { HighlightPopover, type PopoverRect, type PopoverSaveState } from './HighlightPopover';

interface PdfReaderProps {
  doc: DocMeta;
  assetBlob: Blob;
  highlights: Highlight[];
  onHighlightsAdded: (highlights: Highlight[]) => void;
  focusVocabId?: string | null;
}

interface PageDim {
  width: number;
  height: number;
}

interface PdfSelectionDraft {
  term: string;
  pages: Array<{ pageIndex: number; rects: NormalizedRect[] }>;
  color: HighlightColor;
  rect: PopoverRect;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;
const HIGHLIGHT_COLORS: HighlightColor[] = ['amber', 'rose', 'sage', 'sky'];
const FIT_MAX_WIDTH = 1040;

const round4 = (n: number) => Math.round(n * 10000) / 10000;

function initialPageFor(doc: DocMeta, total: number, highlights: Highlight[], focusVocabId?: string | null): number {
  if (total <= 0) return 0;
  if (focusVocabId) {
    const hl = highlights.find((h): h is PdfHighlight => h.surface === 'pdf' && h.vocabId === focusVocabId);
    if (hl) return clamp(hl.pageIndex, 0, total - 1);
  }
  if (typeof doc.pdfPage === 'number') return clamp(doc.pdfPage, 0, total - 1);
  if (total > 1 && doc.progress > 0) {
    return clamp(Math.round(doc.progress * total) - 1, 0, total - 1);
  }
  return 0;
}

/** Draws one PDF page to a canvas at the requested CSS scale, lazily and cancellably. */
function PdfPageCanvas({
  pdfDoc,
  pageIndex,
  scale,
  cssWidth,
  cssHeight,
}: {
  pdfDoc: PDFDocumentProxy;
  pageIndex: number;
  scale: number;
  cssWidth: number;
  cssHeight: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderedScale, setRenderedScale] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    (async () => {
      try {
        const page = await pdfDoc.getPage(pageIndex + 1);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
        const budget = 16_000_000; // avoid gigantic canvases on very large zoomed pages
        const dpr = Math.max(1, Math.min(baseDpr, Math.sqrt(budget / Math.max(1, viewport.width * viewport.height))));
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        task = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await task.promise;
        if (!cancelled) setRenderedScale(scale);
      } catch (err) {
        const name = (err as { name?: string } | null)?.name;
        if (!cancelled && name !== 'RenderingCancelledException') console.warn('PDF page render failed', err);
      }
    })();
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        /* the task may already be finished */
      }
    };
  }, [pdfDoc, pageIndex, scale]);

  return (
    <canvas
      ref={canvasRef}
      className={cx('pdf-canvas', renderedScale !== null && 'is-ready')}
      data-rendered-scale={renderedScale ?? undefined}
      style={{ width: `${cssWidth}px`, height: `${cssHeight}px` }}
      aria-hidden="true"
    />
  );
}

/** Invisible, selectable text positioned over the canvas by pdf.js. */
function PdfTextLayer({
  pdfDoc,
  pageIndex,
  scale,
}: {
  pdfDoc: PDFDocumentProxy;
  pageIndex: number;
  scale: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let layer: TextLayer | null = null;
    container.replaceChildren();
    (async () => {
      try {
        const page = await pdfDoc.getPage(pageIndex + 1);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const textContent = await page.getTextContent();
        if (cancelled) return;
        container.replaceChildren();
        layer = new TextLayer({ textContentSource: textContent, container, viewport });
        await layer.render();
        if (cancelled) {
          layer.cancel();
          container.replaceChildren();
        }
      } catch (err) {
        if (!cancelled) console.warn('PDF text layer failed', err);
      }
    })();
    return () => {
      cancelled = true;
      try {
        layer?.cancel();
      } catch {
        /* ignore */
      }
      container.replaceChildren();
    };
  }, [pdfDoc, pageIndex, scale]);

  return <div ref={containerRef} className="textLayer" />;
}

export function PdfReader({ doc, assetBlob, highlights, onHighlightsAdded, focusVocabId }: PdfReaderProps) {
  const { updateDoc, saveHighlightAndLookup, addBookmark, removeBookmark, bookmarks } = useLibrary();
  const { toast } = useToast();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [dims, setDims] = useState<PageDim[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stageW, setStageW] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [near, setNear] = useState<Set<number>>(() => new Set());
  const [currentPage, setCurrentPage] = useState(0);
  const [pageTexts, setPageTexts] = useState<string[]>([]);
  const [draft, setDraft] = useState<PdfSelectionDraft | null>(null);
  const [saveState, setSaveState] = useState<PopoverSaveState>('idle');
  const [result, setResult] = useState<VocabEntry | null>(null);
  const [resultIsNew, setResultIsNew] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const dimsRef = useRef<PageDim[] | null>(null);
  const pageElsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const currentPageRef = useRef(0);
  const draftRef = useRef<PdfSelectionDraft | null>(null);
  const saveStateRef = useRef<PopoverSaveState>('idle');
  const highlightsRef = useRef(highlights);
  const initialPageRef = useRef<number | null>(null);
  const initialScrollDoneRef = useRef(false);
  const zoomAnchorRef = useRef<{ page: number; ratio: number } | null>(null);
  const suppressUntilRef = useRef(0);
  const pendingPersistRef = useRef<number | null>(null);
  const persistTimerRef = useRef(0);
  const scrollRafRef = useRef(0);
  const textCacheRef = useRef<Map<number, string>>(new Map());
  const textsRef = useRef<string[] | null>(null);
  const textsPromiseRef = useRef<Promise<string[]> | null>(null);
  const mountedRef = useRef(true);

  highlightsRef.current = highlights;
  dimsRef.current = dims;
  draftRef.current = draft;
  saveStateRef.current = saveState;
  currentPageRef.current = currentPage;

  // ---------------------------------------------------------------------------
  // Open the PDF and measure every page once.
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    setPdfDoc(null);
    setDims(null);
    setLoadError(null);
    setPageTexts([]);
    textsRef.current = null;
    textsPromiseRef.current = null;
    textCacheRef.current = new Map();
    initialPageRef.current = null;
    initialScrollDoneRef.current = false;
    zoomAnchorRef.current = null;
    pendingPersistRef.current = null;

    (async () => {
      try {
        const pdf = await openPdf(assetBlob);
        if (cancelled) {
          void closePdf(pdf);
          return;
        }
        const list: PageDim[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: 1 });
          list.push({ width: vp.width, height: vp.height });
          if (cancelled) {
            void closePdf(pdf);
            return;
          }
        }
        initialPageRef.current = initialPageFor(doc, list.length, highlightsRef.current, focusVocabId);
        pdfDocRef.current = pdf;
        setDims(list);
        setPdfDoc(pdf);
      } catch (err) {
        if (!cancelled) {
          console.error('Could not open PDF', err);
          setLoadError(
            err instanceof Error && err.message
              ? err.message
              : 'This PDF could not be opened. It may be damaged or password-protected.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      const pdf = pdfDocRef.current;
      pdfDocRef.current = null;
      if (pdf) void closePdf(pdf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetBlob]);

  // ---------------------------------------------------------------------------
  // Layout math: zoom 1 means fit-to-width.
  // ---------------------------------------------------------------------------
  const totalPages = dims?.length ?? 0;
  const reference = dims?.[0];
  const horizontalPad = stageW > 0 && stageW < 640 ? 20 : 56;
  const fitScale =
    reference && stageW > 0 ? Math.max(0.15, Math.min(stageW - horizontalPad, FIT_MAX_WIDTH) / reference.width) : 1;
  const scale = fitScale * zoom;
  const layerVars = useMemo(
    () =>
      ({
        '--scale-factor': String(scale),
        '--total-scale-factor': String(scale),
        '--user-unit': '1',
        '--scale-round-x': '1px',
        '--scale-round-y': '1px',
      }) as CSSProperties,
    [scale],
  );

  // Measure the scroll viewport.
  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const measure = () => {
      const w = root.clientWidth;
      setStageW((prev) => (Math.abs(prev - w) < 1 ? prev : w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [pdfDoc, dims]);

  // Track which pages sit near the viewport so only they render.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !dims) return;
    const visible = new Set<number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idx = Number((entry.target as HTMLElement).dataset.pageIndex);
          if (Number.isNaN(idx)) continue;
          if (entry.isIntersecting) visible.add(idx);
          else visible.delete(idx);
        }
        setNear(new Set(visible));
      },
      { root, rootMargin: '1100px 0px 1100px 0px', threshold: 0 },
    );
    pageElsRef.current.forEach((el, idx) => {
      if (idx < dims.length) io.observe(el);
    });
    return () => io.disconnect();
  }, [dims, pdfDoc]);

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------
  const flushPersist = useCallback(() => {
    window.clearTimeout(persistTimerRef.current);
    const p = pendingPersistRef.current;
    if (p == null) return;
    pendingPersistRef.current = null;
    const total = dimsRef.current?.length || 1;
    void updateDoc(doc.id, { pdfPage: p, progress: total > 1 ? clamp((p + 1) / total, 0, 1) : 0 });
  }, [doc.id, updateDoc]);

  const commitPage = useCallback(
    (pageIndex: number, immediate = false) => {
      pendingPersistRef.current = pageIndex;
      window.clearTimeout(persistTimerRef.current);
      if (immediate) flushPersist();
      else persistTimerRef.current = window.setTimeout(flushPersist, 450);
    },
    [flushPersist],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
      flushPersist();
    };
  }, [flushPersist]);

  // Keep the reader on the same page after zooming or resizing.
  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root || !dims || stageW <= 0 || !pdfDoc) return;
    if (!initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      const target = clamp(initialPageRef.current ?? 0, 0, dims.length - 1);
      currentPageRef.current = target;
      suppressUntilRef.current = performance.now() + 250;
      setCurrentPage(target);
      const el = pageElsRef.current.get(target);
      root.scrollTop = Math.max(0, (el?.offsetTop ?? 0) - 6);
      commitPage(target, true);
      return;
    }
    const anchor = zoomAnchorRef.current;
    zoomAnchorRef.current = null;
    const pageIdx = clamp(anchor ? anchor.page : currentPageRef.current, 0, dims.length - 1);
    const el = pageElsRef.current.get(pageIdx);
    if (!el) return;
    const ratio = anchor ? anchor.ratio : 0;
    suppressUntilRef.current = performance.now() + 250;
    root.scrollTop = Math.max(0, el.offsetTop + ratio * el.offsetHeight - (ratio > 0 ? 0 : 6));
  }, [dims, stageW, zoom, pdfDoc, commitPage]);

  // ---------------------------------------------------------------------------
  // Text extraction (search, narration, and highlight context all share this).
  // ---------------------------------------------------------------------------
  const extractAllTexts = useCallback((): Promise<string[]> => {
    if (textsRef.current) return Promise.resolve(textsRef.current);
    if (textsPromiseRef.current) return textsPromiseRef.current;
    const pdf = pdfDocRef.current;
    if (!pdf) return Promise.resolve([]);
    const job = (async () => {
      const arr: string[] = new Array(pdf.numPages).fill('');
      const cache = textCacheRef.current;
      for (let i = 1; i <= pdf.numPages; i++) {
        try {
          const page = await pdf.getPage(i);
          const text = await extractPdfPageText(page);
          arr[i - 1] = text;
          cache.set(i - 1, text);
        } catch {
          arr[i - 1] = '';
        }
      }
      textsRef.current = arr;
      if (mountedRef.current) setPageTexts(arr);
      return arr;
    })();
    textsPromiseRef.current = job;
    return job;
  }, []);

  useEffect(() => {
    if (!pdfDoc || !dims) return;
    void extractAllTexts();
  }, [pdfDoc, dims, extractAllTexts]);

  const chunks = useMemo(() => (pageTexts.length ? buildChunksFromTexts(pageTexts) : []), [pageTexts]);

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------
  const closePopover = useCallback(() => {
    saveStateRef.current = 'idle';
    draftRef.current = null;
    setDraft(null);
    setSaveState('idle');
    setResult(null);
    setResultIsNew(false);
  }, []);

  const goToPage = useCallback(
    (pageIndex: number, reason: 'user' | 'listen' = 'user') => {
      const total = dimsRef.current?.length || 0;
      if (!total) return;
      const target = clamp(pageIndex, 0, total - 1);
      const root = scrollRef.current;
      const el = pageElsRef.current.get(target);
      if (!root || !el) return;
      const distance = Math.abs(target - currentPageRef.current);
      suppressUntilRef.current = performance.now() + (reason === 'listen' ? 700 : 1000);
      root.scrollTo({
        top: Math.max(0, el.offsetTop - 6),
        behavior: reason === 'listen' || distance > 12 ? 'auto' : 'smooth',
      });
      if (target !== currentPageRef.current) {
        currentPageRef.current = target;
        setCurrentPage(target);
        if (saveStateRef.current !== 'saving') closePopover();
        window.getSelection()?.removeAllRanges();
      }
      commitPage(target, true);
    },
    [closePopover, commitPage],
  );

  const prev = useCallback(() => goToPage(currentPageRef.current - 1, 'user'), [goToPage]);
  const next = useCallback(() => goToPage(currentPageRef.current + 1, 'user'), [goToPage]);

  const handleScroll = useCallback(() => {
    scrollRafRef.current = 0;
    const root = scrollRef.current;
    const list = dimsRef.current;
    if (!root || !list || !list.length) return;
    if (performance.now() < suppressUntilRef.current) return;
    const marker = root.scrollTop + Math.min(root.clientHeight * 0.4, 380);
    let best = 0;
    pageElsRef.current.forEach((el, idx) => {
      if (el.offsetTop <= marker) best = idx;
    });
    if (root.scrollTop + root.clientHeight >= root.scrollHeight - 4) best = list.length - 1;
    if (best !== currentPageRef.current) {
      currentPageRef.current = best;
      setCurrentPage(best);
      if (saveStateRef.current !== 'saving') closePopover();
      commitPage(best);
    }
  }, [closePopover, commitPage]);

  const onScroll = useCallback(() => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(handleScroll);
  }, [handleScroll]);

  const setZoomAnchored = useCallback((compute: (z: number) => number) => {
    const root = scrollRef.current;
    const idx = currentPageRef.current;
    const el = pageElsRef.current.get(idx);
    if (root && el) {
      zoomAnchorRef.current = {
        page: idx,
        ratio: clamp((root.scrollTop + 6 - el.offsetTop) / Math.max(1, el.offsetHeight), 0, 1),
      };
    }
    setZoom((z) => clamp(compute(z), MIN_ZOOM, MAX_ZOOM));
  }, []);

  const zoomBy = useCallback(
    (delta: number) => {
      setZoomAnchored((z) => Math.round((z + delta) * 100) / 100);
    },
    [setZoomAnchored],
  );
  const resetZoom = useCallback(() => setZoomAnchored(() => 1), [setZoomAnchored]);

  // ---------------------------------------------------------------------------
  // Search & bookmarks
  // ---------------------------------------------------------------------------
  const search = useCallback(
    async (query: string): Promise<SearchHit[]> => {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      const texts = textsRef.current ?? (await extractAllTexts());
      const results: SearchHit[] = [];
      for (let p = 0; p < texts.length && results.length < 100; p++) {
        const text = texts[p];
        if (!text) continue;
        const lower = text.toLowerCase();
        let from = 0;
        while (results.length < 100) {
          const idx = lower.indexOf(q, from);
          if (idx < 0) break;
          const start = Math.max(0, idx - 44);
          const end = Math.min(text.length, idx + q.length + 68);
          const snippet = `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${end < text.length ? '…' : ''}`;
          const pi = p;
          results.push({
            id: `pdf-${pi}-${idx}`,
            pageIndex: pi,
            title: `Page ${pi + 1}`,
            snippet,
            jump: () => goToPage(pi, 'user'),
          });
          from = idx + Math.max(1, q.length);
        }
      }
      return results;
    },
    [extractAllTexts, goToPage],
  );

  const displayPage = totalPages ? clamp(currentPage, 0, totalPages - 1) : 0;

  const docBookmarks = useMemo(() => bookmarks.filter((b) => b.docId === doc.id), [bookmarks, doc.id]);
  const bookmarksOnPage = useMemo(
    () => docBookmarks.filter((b) => clamp(b.pdfPage ?? 0, 0, Math.max(0, totalPages - 1)) === displayPage),
    [docBookmarks, displayPage, totalPages],
  );

  const toggleBookmark = useCallback(() => {
    if (!totalPages) return;
    const page = clamp(currentPageRef.current, 0, totalPages - 1);
    const existing = docBookmarks.filter((b) => clamp(b.pdfPage ?? 0, 0, totalPages - 1) === page);
    if (existing.length) existing.forEach((b) => void removeBookmark(b.id));
    else void addBookmark(doc.id, { label: `Page ${page + 1}`, pdfPage: page });
  }, [addBookmark, doc.id, docBookmarks, removeBookmark, totalPages]);

  const tocEntries: TocEntry[] = useMemo(() => {
    if (!dims) return [];
    if (doc.pdfToc?.length) {
      const list: TocEntry[] = doc.pdfToc
        .filter((t) => t.pageIndex >= 0 && t.pageIndex < dims.length)
        .map((t) => ({ title: t.title, pageIndex: t.pageIndex, depth: t.depth }));
      if (!list.some((t) => t.pageIndex === 0)) list.unshift({ title: 'First page', pageIndex: 0 });
      return list;
    }
    return dims.slice(0, 400).map((_, i) => ({ title: `Page ${i + 1}`, pageIndex: i }));
  }, [doc.pdfToc, dims]);

  // ---------------------------------------------------------------------------
  // Selection → automatic lookup → highlight + Wordbook
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let timer = 0;
    const evaluate = () => {
      if (saveStateRef.current !== 'idle') return;
      const sel = window.getSelection();
      const root = scrollRef.current;
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !root) {
        if (draftRef.current) {
          draftRef.current = null;
          setDraft(null);
        }
        return;
      }
      const range = sel.getRangeAt(0);
      if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return;
      if (range.startContainer === range.endContainer && range.endOffset - range.startOffset < 1) return;
      const term = range.toString().replace(/\s+/g, ' ').trim();
      if (!/[\p{L}\p{N}]/u.test(term)) return;

      interface RawRect {
        left: number;
        top: number;
        right: number;
        bottom: number;
      }
      const rawRects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
      if (!rawRects.length) return;

      const pages: Array<{ pageIndex: number; rects: NormalizedRect[] }> = [];
      for (const [idx, el] of pageElsRef.current) {
        if (!range.intersectsNode(el)) continue;
        const pr = el.getBoundingClientRect();
        if (pr.width < 2 || pr.height < 2) continue;
        const pageRects: RawRect[] = [];
        for (const r of rawRects) {
          const left = Math.max(r.left, pr.left);
          const top = Math.max(r.top, pr.top);
          const right = Math.min(r.right, pr.right);
          const bottom = Math.min(r.bottom, pr.bottom);
          if (right - left > 1 && bottom - top > 1) {
            pageRects.push({ left: left - pr.left, top: top - pr.top, right: right - pr.left, bottom: bottom - pr.top });
          }
        }
        if (!pageRects.length) continue;
        // Merge fragments that sit on the same visual line so each line becomes one highlight box.
        pageRects.sort((a, b) => a.top - b.top || a.left - b.left);
        const merged: RawRect[] = [];
        for (const rc of pageRects) {
          const last = merged[merged.length - 1];
          if (last) {
            const overlap = Math.min(last.bottom, rc.bottom) - Math.max(last.top, rc.top);
            const minH = Math.min(last.bottom - last.top, rc.bottom - rc.top);
            const gap = rc.left - last.right;
            if (overlap > minH * 0.5 && gap < Math.max(16, minH * 1.4)) {
              last.left = Math.min(last.left, rc.left);
              last.right = Math.max(last.right, rc.right);
              last.top = Math.min(last.top, rc.top);
              last.bottom = Math.max(last.bottom, rc.bottom);
              continue;
            }
          }
          merged.push({ ...rc });
        }
        const rects: NormalizedRect[] = merged
          .map((rc) => ({
            x: round4(rc.left / pr.width),
            y: round4(rc.top / pr.height),
            w: round4((rc.right - rc.left) / pr.width),
            h: round4((rc.bottom - rc.top) / pr.height),
          }))
          .map((nr) => ({
            x: clamp(nr.x, 0, 0.9999),
            y: clamp(nr.y, 0, 0.9999),
            w: clamp(nr.w, 0, 1 - clamp(nr.x, 0, 0.9999)),
            h: clamp(nr.h, 0, 1 - clamp(nr.y, 0, 0.9999)),
          }))
          .filter((nr) => nr.w > 0.002 && nr.h > 0.002);
        if (rects.length) pages.push({ pageIndex: idx, rects });
      }
      if (!pages.length) return;
      pages.sort((a, b) => a.pageIndex - b.pageIndex);
      const first = rawRects[0];
      draftRef.current = {
        term,
        pages,
        color: draftRef.current?.color || 'amber',
        rect: { top: first.top, bottom: first.bottom, left: first.left, width: first.width, height: first.height },
      };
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
  }, []);

  // Dismiss a finished result card when clicking elsewhere.
  useEffect(() => {
    if (!draft || saveState !== 'done') return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) closePopover();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [draft, saveState, closePopover]);

  const buildContext = async (term: string, pageIndex: number): Promise<string | undefined> => {
    let text = textCacheRef.current.get(pageIndex);
    if (text == null) {
      try {
        const pdf = pdfDocRef.current;
        if (pdf) {
          const page = await pdf.getPage(pageIndex + 1);
          text = await extractPdfPageText(page);
          textCacheRef.current.set(pageIndex, text);
        }
      } catch {
        /* context is optional */
      }
    }
    if (!text) return undefined;
    const flat = text.replace(/\s+/g, ' ');
    const lower = flat.toLowerCase();
    const probe = term.length > 48 ? term.slice(0, 48) : term;
    let idx = lower.indexOf(probe.toLowerCase());
    let len = probe.length;
    if (idx < 0) {
      const firstWord = probe.split(' ').find((w) => w.length > 1) || probe;
      idx = lower.indexOf(firstWord.toLowerCase());
      len = firstWord.length;
    }
    if (idx < 0) return undefined;
    return sentenceAround(flat, idx, idx + len);
  };

  const handleHighlight = async () => {
    const d = draftRef.current;
    if (!d || saveStateRef.current === 'saving') return;
    saveStateRef.current = 'saving';
    setSaveState('saving');
    try {
      const context = await buildContext(d.term, d.pages[0].pageIndex);
      const added: Highlight[] = [];
      let lastResult: VocabEntry | null = null;
      let isNew = false;
      for (const pg of d.pages) {
        const res = await saveHighlightAndLookup({
          surface: 'pdf',
          docId: doc.id,
          docTitle: doc.title,
          term: d.term,
          context,
          color: d.color,
          pageIndex: pg.pageIndex,
          rects: pg.rects,
        });
        added.push(...res.highlights);
        lastResult = res.vocab;
        isNew = res.isNew;
      }
      if (!mountedRef.current) return;
      onHighlightsAdded(added);
      setResult(lastResult);
      setResultIsNew(isNew);
      saveStateRef.current = 'done';
      setSaveState('done');
      window.getSelection()?.removeAllRanges();
    } catch (err) {
      saveStateRef.current = 'idle';
      setSaveState('idle');
      draftRef.current = null;
      setDraft(null);
      toast(err instanceof Error ? err.message : 'Could not save that highlight.', 'error');
    }
  };

  const setDraftColor = (color: HighlightColor) => {
    setDraft((prev) => (prev ? { ...prev, color } : prev));
    if (draftRef.current) draftRef.current = { ...draftRef.current, color };
  };

  // ---------------------------------------------------------------------------
  // Derived rendering data
  // ---------------------------------------------------------------------------
  const marksByPage = useMemo(() => {
    const map = new Map<number, PdfHighlight[]>();
    for (const h of highlights) {
      if (h.surface !== 'pdf') continue;
      const list = map.get(h.pageIndex);
      if (list) list.push(h);
      else map.set(h.pageIndex, [h]);
    }
    return map;
  }, [highlights]);

  const narrator = useNarrator({ chunks, currentPage: displayPage, goToPage });
  const activeChunk = narrator.activeChunk;
  const narrationPage = activeChunk?.pageIndex ?? null;

  const adapter: ReaderAdapter = {
    kind: 'pdf',
    totalPages: Math.max(1, totalPages),
    currentPage: displayPage,
    progress: totalPages > 1 ? clamp((displayPage + 1) / totalPages, 0, 1) : 0,
    locationLabel: totalPages ? `Page ${displayPage + 1} of ${totalPages}` : undefined,
    toc: tocEntries,
    bookmarked: bookmarksOnPage.length > 0,
    toggleBookmark,
    locateBookmark: (bm) => clamp(bm.pdfPage ?? 0, 0, Math.max(0, totalPages - 1)),
    goToPage,
    prev,
    next,
    zoom,
    zoomBy,
    resetZoom,
    search,
    extraControl: (
      <div className="zoom-inline" role="group" aria-label="Zoom">
        <button
          type="button"
          className="zoom-inline-btn"
          onClick={() => zoomBy(-0.25)}
          disabled={zoom <= MIN_ZOOM + 0.001}
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus size={15} />
        </button>
        <span className="zoom-inline-value" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className="zoom-inline-btn"
          onClick={() => zoomBy(0.25)}
          disabled={zoom >= MAX_ZOOM - 0.001}
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus size={15} />
        </button>
        {Math.abs(zoom - 1) > 0.01 && (
          <button
            type="button"
            className="zoom-inline-reset"
            onClick={resetZoom}
            aria-label="Fit page to width"
            title="Fit to width"
          >
            <RotateCcw size={14} />
          </button>
        )}
      </div>
    ),
  };

  const stageWidth = reference ? Math.max(1, Math.floor(reference.width * scale)) : 0;

  return (
    <>
      <ReaderShell doc={doc} adapter={adapter} narrator={narrator}>
        <div className="pdf-stage">
          {loadError ? (
            <div className="pdf-state pdf-state-error" role="alert">
              <span className="pdf-state-icon">
                <AlertTriangle size={26} />
              </span>
              <h2>This PDF wouldn’t open</h2>
              <p>{loadError}</p>
              <Link to="/library" className="btn btn-ghost">
                Back to library
              </Link>
            </div>
          ) : !pdfDoc || !dims ? (
            <div className="pdf-state" role="status" aria-live="polite">
              <Loader2 size={26} className="spin" />
              <p>Opening your PDF…</p>
              <span>Large files take a moment to measure. Your page will appear as soon as it’s ready.</span>
            </div>
          ) : (
            <div className="pdf-scroll" ref={scrollRef} onScroll={onScroll} data-reading-surface="pdf">
              <div className="pdf-pages" style={{ width: `${stageWidth}px` }}>
                {dims.map((d, i) => {
                  const w = Math.max(1, Math.floor(d.width * scale));
                  const h = Math.max(1, Math.floor(d.height * scale));
                  const active = near.has(i);
                  const pageMarks = marksByPage.get(i);
                  return (
                    <div
                      key={i}
                      ref={(el) => {
                        if (el) pageElsRef.current.set(i, el);
                        else pageElsRef.current.delete(i);
                      }}
                      className={cx('pdf-page', active && 'is-active', narrationPage === i && 'is-narrating')}
                      data-page-index={i}
                      style={{ width: `${w}px`, height: `${h}px`, ...layerVars }}
                    >
                      {active ? (
                        <>
                          <PdfPageCanvas pdfDoc={pdfDoc} pageIndex={i} scale={scale} cssWidth={w} cssHeight={h} />
                          {pageMarks && pageMarks.length > 0 && (
                            <div className="pdf-hl-layer" aria-hidden="true">
                              {pageMarks.map((mark) =>
                                mark.rects.map((r, ri) => (
                                  <span
                                    key={`${mark.id}-${ri}`}
                                    className={cx(
                                      'pdf-hl',
                                      `pdf-hl-${mark.color}`,
                                      mark.vocabId === focusVocabId && 'is-focus',
                                    )}
                                    data-hl-id={mark.id}
                                    style={{
                                      left: `${r.x * 100}%`,
                                      top: `${r.y * 100}%`,
                                      width: `${r.w * 100}%`,
                                      height: `${r.h * 100}%`,
                                    }}
                                  />
                                )),
                              )}
                            </div>
                          )}
                          <PdfTextLayer pdfDoc={pdfDoc} pageIndex={i} scale={scale} />
                        </>
                      ) : (
                        <div className="pdf-page-placeholder" aria-hidden="true">
                          <span>{i + 1}</span>
                        </div>
                      )}
                      <span className="pdf-page-badge" aria-hidden="true">
                        {i + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </ReaderShell>

      {draft && (
        <HighlightPopover
          term={draft.term}
          color={draft.color}
          rect={draft.rect}
          saveState={saveState}
          result={result}
          resultIsNew={resultIsNew}
          onColor={setDraftColor}
          onSave={handleHighlight}
          onClose={closePopover}
          popoverRef={popoverRef}
        />
      )}
    </>
  );
}
