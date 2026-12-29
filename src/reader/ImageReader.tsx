import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  AlertTriangle,
  FileText,
  Image as ImageIcon,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanText,
  Sparkles,
} from 'lucide-react';
import type { DocMeta, Highlight, HighlightColor, ImageHighlight, VocabEntry } from '../types';
import { runOcr, type OcrProgress } from '../lib/ocr';
import { buildChunksFromSingleText } from '../lib/ttsChunks';
import { clamp, cx, sentenceAround } from '../lib/utils';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import { ReaderShell, type ReaderAdapter, type SearchHit, type TocEntry } from './ReaderShell';
import { useNarrator } from './useNarrator';
import { HighlightPopover, type PopoverRect, type PopoverSaveState } from './HighlightPopover';

interface ImageReaderProps {
  doc: DocMeta;
  assetBlob: Blob;
  highlights: Highlight[];
  onHighlightsAdded: (highlights: Highlight[]) => void;
  focusVocabId?: string | null;
}

interface ImageSelectionDraft {
  term: string;
  start: number;
  end: number;
  context: string;
  color: HighlightColor;
  rect: PopoverRect;
}

const IMAGE_MIN_ZOOM = 0.5;
const IMAGE_MAX_ZOOM = 4;
const FRAME_PAD = 8;

type OcrState = 'idle' | 'running' | 'done' | 'error';

/** Renders OCR text verbatim so character offsets always match the source string. */
function buildTextSegments(
  text: string,
  marks: ImageHighlight[],
  active: { start: number; end: number } | null,
  focusVocabId?: string | null,
): ReactNode[] {
  const len = text.length;
  if (!len) return [];
  const boundaries = new Set<number>([0, len]);
  for (const m of marks) {
    boundaries.add(clamp(m.start, 0, len));
    boundaries.add(clamp(m.end, 0, len));
  }
  if (active) {
    boundaries.add(clamp(active.start, 0, len));
    boundaries.add(clamp(active.end, 0, len));
  }
  const points = Array.from(boundaries).sort((a, b) => a - b);
  const nodes: ReactNode[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (b <= a) continue;
    const segment = text.slice(a, b);
    const hl = marks.find((m) => m.start <= a && m.end >= b);
    const tts = !!active && active.start <= a && active.end >= b;
    if (!hl && !tts) {
      nodes.push(segment);
      continue;
    }
    nodes.push(
      <span
        key={`${a}-${b}-${hl?.id || 'x'}-${tts ? 't' : ''}`}
        className={cx('hl-mark', hl && `hl-${hl.color}`, tts && 'tts-active', hl && hl.vocabId === focusVocabId && 'is-focus')}
        data-hl-id={hl?.id}
        data-vocab-id={hl?.vocabId}
      >
        {segment}
      </span>,
    );
  }
  return nodes;
}

export function ImageReader({ doc, assetBlob, highlights, onHighlightsAdded, focusVocabId }: ImageReaderProps) {
  const { updateDoc, saveHighlightAndLookup, addBookmark, removeBookmark, bookmarks } = useLibrary();
  const { toast } = useToast();

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [paneSize, setPaneSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);

  const [ocrText, setOcrText] = useState(doc.ocrText || '');
  const [ocrState, setOcrState] = useState<OcrState>(doc.ocrText ? 'done' : 'idle');
  const [ocrProgress, setOcrProgress] = useState<OcrProgress>({ progress: 0, label: 'Preparing the page' });
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [textOpen, setTextOpen] = useState<boolean>(() => !!doc.ocrText && (!!focusVocabId || window.innerWidth > 980));

  const [draft, setDraft] = useState<ImageSelectionDraft | null>(null);
  const [saveState, setSaveState] = useState<PopoverSaveState>('idle');
  const [result, setResult] = useState<VocabEntry | null>(null);
  const [resultIsNew, setResultIsNew] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const textBodyRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const ocrTextRef = useRef(ocrText);
  const draftRef = useRef<ImageSelectionDraft | null>(null);
  const saveStateRef = useRef<PopoverSaveState>('idle');
  const mountedRef = useRef(true);
  const autoRanRef = useRef(false);
  const pendingScrollRatioRef = useRef<number | null>(null);
  const ocrStateRef = useRef<OcrState>(ocrState);

  ocrTextRef.current = ocrText;
  draftRef.current = draft;
  saveStateRef.current = saveState;
  ocrStateRef.current = ocrState;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Object URL for the stored image.
  useEffect(() => {
    const url = URL.createObjectURL(assetBlob);
    setObjectUrl(url);
    setNatural(null);
    return () => URL.revokeObjectURL(url);
  }, [assetBlob]);

  // Decode the image off-DOM to learn its natural size. The framed <img> only
  // renders once the size is known, so it cannot be relied on to trigger onLoad.
  useEffect(() => {
    if (!objectUrl) return;
    let cancelled = false;
    const probe = new Image();
    const settle = () => {
      if (!cancelled && probe.naturalWidth > 0) setNatural({ w: probe.naturalWidth, h: probe.naturalHeight });
    };
    probe.onload = settle;
    probe.src = objectUrl;
    if (probe.complete) settle();
    return () => {
      cancelled = true;
      probe.onload = null;
    };
  }, [objectUrl]);

  // Measure the image viewport so "fit" always fits the visible pane.
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setPaneSize((prev) => (Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1 ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [objectUrl]);

  // ---------------------------------------------------------------------------
  // OCR
  // ---------------------------------------------------------------------------
  const runExtraction = useCallback(
    async (manual: boolean) => {
      if (ocrStateRef.current === 'running') return;
      ocrStateRef.current = 'running';
      setOcrState('running');
      setOcrError(null);
      setOcrProgress({ progress: 0.02, label: 'Preparing the page' });
      try {
        const text = await runOcr(assetBlob, (p) => {
          if (mountedRef.current) setOcrProgress(p);
        });
        if (!mountedRef.current) return;
        setOcrText(text);
        ocrTextRef.current = text;
        ocrStateRef.current = 'done';
        setOcrState('done');
        if (text.trim()) {
          await updateDoc(doc.id, { ocrText: text });
          setTextOpen(true);
          toast('Text is ready. Select any phrase to highlight, or press Listen.', 'success');
        } else {
          toast('No readable text was found in this image.', 'info');
          if (manual) setTextOpen(true);
        }
      } catch (err) {
        console.error('OCR failed', err);
        if (!mountedRef.current) return;
        ocrStateRef.current = 'error';
        setOcrState('error');
        setOcrError(err instanceof Error ? err.message : 'The text reader could not finish this image.');
        toast('Could not extract text from this image.', 'error');
      }
    },
    [assetBlob, doc.id, toast, updateDoc],
  );

  // If text was already extracted (saved on the document) keep it; otherwise read
  // the image in the background so Listen and search are ready right away.
  useEffect(() => {
    if (doc.ocrText && !ocrTextRef.current) {
      setOcrText(doc.ocrText);
      ocrTextRef.current = doc.ocrText;
      setOcrState('done');
      ocrStateRef.current = 'done';
      return;
    }
    if (autoRanRef.current || ocrStateRef.current !== 'idle' || ocrTextRef.current) return;
    autoRanRef.current = true;
    void runExtraction(false);
  }, [doc.ocrText, runExtraction]);

  // ---------------------------------------------------------------------------
  // Zoom
  // ---------------------------------------------------------------------------
  const zoomBy = useCallback((delta: number) => {
    setZoom((z) => clamp(Math.round((z + delta) * 100) / 100, IMAGE_MIN_ZOOM, IMAGE_MAX_ZOOM));
  }, []);
  const resetZoom = useCallback(() => setZoom(1), []);

  // ---------------------------------------------------------------------------
  // Navigation, bookmarks, search
  // ---------------------------------------------------------------------------
  const closePopover = useCallback(() => {
    saveStateRef.current = 'idle';
    draftRef.current = null;
    setDraft(null);
    setSaveState('idle');
    setResult(null);
    setResultIsNew(false);
  }, []);

  const docBookmarks = useMemo(() => bookmarks.filter((b) => b.docId === doc.id), [bookmarks, doc.id]);

  const toggleBookmark = useCallback(() => {
    if (docBookmarks.length) docBookmarks.forEach((b) => void removeBookmark(b.id));
    else void addBookmark(doc.id, { label: 'Image page', pdfPage: 0 });
  }, [addBookmark, doc.id, docBookmarks, removeBookmark]);

  const noop = useCallback(() => undefined, []);

  const search = useCallback((query: string): SearchHit[] => {
    const q = query.trim().toLowerCase();
    const text = ocrTextRef.current;
    if (!q || !text) return [];
    const lower = text.toLowerCase();
    const flat = text.replace(/\s+/g, ' ');
    const results: SearchHit[] = [];
    let from = 0;
    while (results.length < 60) {
      const idx = lower.indexOf(q, from);
      if (idx < 0) break;
      const start = Math.max(0, idx - 44);
      const end = Math.min(text.length, idx + q.length + 68);
      const snippet = `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${end < text.length ? '…' : ''}`;
      const ratio = idx / Math.max(1, text.length);
      results.push({
        id: `img-${idx}`,
        pageIndex: 0,
        title: 'Image text',
        snippet,
        jump: () => {
          pendingScrollRatioRef.current = ratio;
          setTextOpen(true);
        },
      });
      void flat;
      from = idx + Math.max(1, q.length);
    }
    return results;
  }, []);

  // Scroll the OCR panel to the part of the text a search hit pointed at.
  useEffect(() => {
    if (!textOpen) return;
    const ratio = pendingScrollRatioRef.current;
    if (ratio == null) return;
    pendingScrollRatioRef.current = null;
    const timer = window.setTimeout(() => {
      const scroller = textBodyRef.current?.closest('.ocr-scroll') as HTMLElement | null;
      if (!scroller) return;
      scroller.scrollTo({ top: ratio * Math.max(0, scroller.scrollHeight - scroller.clientHeight), behavior: 'smooth' });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [textOpen, ocrText]);

  // ---------------------------------------------------------------------------
  // Narration
  // ---------------------------------------------------------------------------
  const chunks = useMemo(() => (ocrText ? buildChunksFromSingleText(ocrText) : []), [ocrText]);
  const narrator = useNarrator({ chunks, currentPage: 0, goToPage: noop });
  const activeChunk = narrator.activeChunk;

  // ---------------------------------------------------------------------------
  // Selection → automatic lookup → highlight + Wordbook
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let timer = 0;
    const evaluate = () => {
      if (saveStateRef.current !== 'idle') return;
      const sel = window.getSelection();
      const body = textBodyRef.current;
      const text = ocrTextRef.current;
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !body || !text) {
        if (draftRef.current) {
          draftRef.current = null;
          setDraft(null);
        }
        return;
      }
      const range = sel.getRangeAt(0);
      if (!body.contains(range.startContainer) || !body.contains(range.endContainer)) return;
      const term = range.toString().replace(/\s+/g, ' ').trim();
      if (!/[\p{L}\p{N}]/u.test(term)) return;
      const pre = range.cloneRange();
      pre.selectNodeContents(body);
      pre.setEnd(range.startContainer, range.startOffset);
      const start = clamp(pre.toString().length, 0, text.length);
      const end = clamp(start + range.toString().length, start, text.length);
      if (end <= start) return;
      const context = sentenceAround(text, start, end);
      const rects = range.getClientRects();
      const r = rects.length ? rects[0] : range.getBoundingClientRect();
      if (!r || (r.width === 0 && r.height === 0)) return;
      draftRef.current = {
        term: term || text.slice(start, end).trim(),
        start,
        end,
        context,
        color: draftRef.current?.color || 'amber',
        rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height },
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
        surface: 'image',
        docId: doc.id,
        docTitle: doc.title,
        term: d.term,
        context: d.context,
        color: d.color,
        start: d.start,
        end: d.end,
      });
      if (!mountedRef.current) return;
      onHighlightsAdded(res.highlights);
      setResult(res.vocab);
      setResultIsNew(res.isNew);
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

  // Bring a highlighted word (from the Wordbook's "In context") into view.
  useEffect(() => {
    if (!focusVocabId || !textOpen || !ocrText) return;
    const timer = window.setTimeout(() => {
      const body = textBodyRef.current;
      const scroller = body?.closest('.ocr-scroll') as HTMLElement | null;
      const target = body?.querySelector(`[data-vocab-id="${focusVocabId}"]`) as HTMLElement | null;
      if (scroller && target) {
        scroller.scrollTo({ top: Math.max(0, target.offsetTop - scroller.clientHeight * 0.4), behavior: 'smooth' });
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [focusVocabId, textOpen, ocrText, highlights]);

  // ---------------------------------------------------------------------------
  // Derived rendering data
  // ---------------------------------------------------------------------------
  const marks = useMemo(() => highlights.filter((h): h is ImageHighlight => h.surface === 'image'), [highlights]);

  // Leave room for the scroll padding on each side plus the frame mat.
  const safePaneW = Math.max(1, paneSize.w - (paneSize.w < 640 ? 28 : 56) - FRAME_PAD * 2);
  const safePaneH = Math.max(1, paneSize.h - (paneSize.h < 760 ? 100 : 56) - FRAME_PAD * 2);
  const fitScale = natural && paneSize.w > 0 ? Math.min(safePaneW / natural.w, safePaneH / natural.h) : 0;
  const displayW = natural ? Math.max(1, Math.round(natural.w * fitScale * zoom)) : 0;
  const displayH = natural ? Math.max(1, Math.round(natural.h * fitScale * zoom)) : 0;
  const frameW = displayW + FRAME_PAD * 2;
  const frameH = displayH + FRAME_PAD * 2;
  const wordCount = useMemo(() => (ocrText.trim() ? ocrText.trim().split(/\s+/).length : 0), [ocrText]);

  const tocEntries: TocEntry[] = useMemo(() => [{ title: doc.title || 'Image page', pageIndex: 0 }], [doc.title]);

  const adapter: ReaderAdapter = {
    kind: 'image',
    totalPages: 1,
    currentPage: 0,
    progress: 0,
    locationLabel: 'Image page',
    toc: tocEntries,
    bookmarked: docBookmarks.length > 0,
    toggleBookmark,
    locateBookmark: () => 0,
    goToPage: noop,
    prev: noop,
    next: noop,
    zoom,
    zoomBy,
    resetZoom,
    search,
    extraControl: (
      <button
        type="button"
        className={cx('image-text-toggle', textOpen && 'is-active')}
        onClick={() => setTextOpen((v) => !v)}
        aria-pressed={textOpen}
        title={textOpen ? 'Show the image' : 'Show text from the image'}
      >
        {textOpen ? <ImageIcon size={15} /> : <FileText size={15} />}
        <span>{textOpen ? 'View image' : 'Read text'}</span>
      </button>
    ),
  };

  const ocrRunning = ocrState === 'running';
  const pct = Math.round(clamp(ocrProgress.progress, 0, 1) * 100);
  const frameStyle = { width: `${frameW}px`, height: `${frameH}px` } as CSSProperties;
  const bodyStyle = { fontSize: '17px', lineHeight: 1.7 } as CSSProperties;

  return (
    <>
      <ReaderShell doc={doc} adapter={adapter} narrator={narrator}>
        <div className="image-reader" data-text={textOpen ? 'open' : 'closed'}>
          <div className="image-pane">
            {ocrRunning && !ocrText && (
              <div className="image-ocr-card" role="status" aria-live="polite">
                <span className="image-ocr-icon">
                  <ScanText size={20} />
                </span>
                <div className="image-ocr-copy">
                  <strong>{ocrProgress.label || 'Reading the image'}</strong>
                  <div className="image-ocr-bar" aria-hidden="true">
                    <span style={{ width: `${Math.max(6, pct)}%` }} />
                  </div>
                  <small>{pct}% · happens right on your device</small>
                </div>
              </div>
            )}

            <div className="image-canvas" ref={canvasRef}>
              {objectUrl ? (
                natural ? (
                  <div className="image-frame" style={frameStyle}>
                    <img
                      src={objectUrl}
                      alt={doc.title}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 0) setNatural({ w: img.naturalWidth, h: img.naturalHeight });
                      }}
                    />
                  </div>
                ) : (
                  <div className="image-loading" role="status">
                    <Loader2 size={24} className="spin" />
                    <span>Unrolling the image…</span>
                  </div>
                )
              ) : (
                <div className="image-loading" role="status">
                  <Loader2 size={24} className="spin" />
                  <span>Unrolling the image…</span>
                </div>
              )}
            </div>

            <div className="image-zoom-hud" role="group" aria-label="Zoom image">
              <button
                type="button"
                className="zoom-inline-btn"
                onClick={() => zoomBy(-0.25)}
                disabled={zoom <= IMAGE_MIN_ZOOM + 0.001}
                aria-label="Zoom out"
              >
                <Minus size={15} />
              </button>
              <span className="zoom-inline-value">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="zoom-inline-btn"
                onClick={() => zoomBy(0.25)}
                disabled={zoom >= IMAGE_MAX_ZOOM - 0.001}
                aria-label="Zoom in"
              >
                <Plus size={15} />
              </button>
              {Math.abs(zoom - 1) > 0.01 && (
                <button type="button" className="zoom-inline-reset" onClick={resetZoom} aria-label="Fit image to screen" title="Fit to screen">
                  <RotateCcw size={14} />
                </button>
              )}
            </div>
          </div>

          <aside className="ocr-panel" aria-label="Text from this image" aria-hidden={!textOpen}>
            <header className="ocr-panel-head">
              <div>
                <p className="panel-eyebrow">Extracted text</p>
                <h2>{ocrRunning ? 'Reading the image…' : ocrText ? 'Highlight or listen to this text' : 'Find the words in this image'}</h2>
              </div>
              {ocrRunning && <Loader2 size={18} className="spin" />}
            </header>

            {ocrRunning && !ocrText ? (
              <div className="ocr-progress" role="status" aria-live="polite">
                <span className="ocr-progress-icon">
                  <ScanText size={24} />
                </span>
                <strong>{ocrProgress.label}</strong>
                <div className="image-ocr-bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(6, pct)}%` }} />
                </div>
                <small>
                  {pct}% · Kagaz reads the image offline on your device, then lets you highlight phrases and listen to them.
                </small>
              </div>
            ) : ocrState === 'error' && !ocrText ? (
              <div className="ocr-empty ocr-empty-error" role="alert">
                <span className="ocr-empty-icon">
                  <AlertTriangle size={24} />
                </span>
                <h3>The text reader stopped</h3>
                <p>{ocrError || 'This image could not be read right now. Try again in a moment.'}</p>
                <button type="button" className="btn btn-primary" onClick={() => void runExtraction(true)}>
                  <RefreshCw size={16} />
                  Try again
                </button>
              </div>
            ) : ocrText ? (
              <div className="ocr-scroll">
                <div className="ocr-body typo" ref={textBodyRef} data-reading-surface="text" style={bodyStyle}>
                  {buildTextSegments(
                    ocrText,
                    marks,
                    activeChunk ? { start: activeChunk.start, end: activeChunk.end } : null,
                    focusVocabId,
                  )}
                </div>
                <p className="ocr-hint">
                  <Sparkles size={14} />
                  Select any word or phrase above, then press <em>Highlight &amp; define</em>.
                </p>
              </div>
            ) : (
              <div className="ocr-empty">
                <span className="ocr-empty-icon">
                  <ScanText size={26} />
                </span>
                <h3>No text extracted yet</h3>
                <p>Kagaz can read printed words from this image on your device — then you can search them, highlight them, and listen to them.</p>
                <button type="button" className="btn btn-primary" onClick={() => void runExtraction(true)}>
                  <ScanText size={16} />
                  Extract text
                </button>
              </div>
            )}

            <footer className="ocr-panel-foot">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void runExtraction(true)}
                disabled={ocrRunning}
              >
                {ocrRunning ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
                {ocrText ? 'Read the image again' : 'Extract text'}
              </button>
              {ocrText ? (
                <span className="ocr-count">
                  {wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'} found
                </span>
              ) : null}
            </footer>
          </aside>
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
