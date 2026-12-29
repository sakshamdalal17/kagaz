import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useLibrary } from '../context/LibraryContext';
import { getAssetBlob, loadHighlightsForDoc } from '../lib/db';
import type { Highlight } from '../types';
import { ReflowReader } from '../reader/ReflowReader';
import { PdfReader } from '../reader/PdfReader';
import { ImageReader } from '../reader/ImageReader';

const DEFAULT_TITLE = 'Kagaz — a quieter place to read';

function ReaderBoot({ label, title }: { label: string; title?: string }) {
  return (
    <div className="reader-boot" role="status" aria-live="polite">
      <div className="reader-boot-card">
        <Logo />
        <div className="reader-boot-status">
          <Loader2 size={20} className="spin" />
          <span>{label}</span>
        </div>
        {title && <p className="reader-boot-title">{title}</p>}
        <Link to="/library" className="reader-boot-back">
          <ArrowLeft size={15} />
          Back to library
        </Link>
      </div>
    </div>
  );
}

function ReaderMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="reader-boot">
      <div className="reader-boot-card reader-boot-message" role="alert">
        <Link to="/" className="reader-boot-logo" aria-label="Kagaz home">
          <Logo />
        </Link>
        <span className="reader-boot-icon">
          <AlertTriangle size={26} />
        </span>
        <h1>{title}</h1>
        <p>{body}</p>
        <Link to="/library" className="btn btn-primary">
          <ArrowLeft size={16} />
          Back to library
        </Link>
      </div>
    </div>
  );
}

interface AssetState {
  state: 'idle' | 'loading' | 'ready' | 'missing' | 'error';
  blob: Blob | null;
}

export function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const hlParam = searchParams.get('hl');
  const docId = id || '';
  const { docs, ready, markOpened, recordReading } = useLibrary();
  const doc = useMemo(() => docs.find((d) => d.id === docId), [docs, docId]);

  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [highlightsReady, setHighlightsReady] = useState(false);
  const [asset, setAsset] = useState<AssetState>({ state: 'idle', blob: null });
  const openedRef = useRef<string | null>(null);

  // Mark the document as opened once per visit.
  useEffect(() => {
    if (!doc) return;
    if (openedRef.current === doc.id) return;
    openedRef.current = doc.id;
    void markOpened(doc.id);
  }, [doc, markOpened]);

  // Page title while reading.
  useEffect(() => {
    if (!doc) return;
    document.title = `${doc.title} — Kagaz`;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [doc?.title]);

  // Saved highlights for this document.
  useEffect(() => {
    if (!docId) return;
    let cancelled = false;
    setHighlightsReady(false);
    setHighlights([]);
    loadHighlightsForDoc(docId)
      .then((list) => {
        if (cancelled) return;
        setHighlights(list);
        setHighlightsReady(true);
      })
      .catch((err) => {
        console.error('Could not load highlights', err);
        if (cancelled) return;
        setHighlights([]);
        setHighlightsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [docId]);

  // Imported PDFs and images live in the assets store.
  const needsAsset = doc?.kind === 'pdf' || doc?.kind === 'image';
  const targetDocId = doc?.id;
  useEffect(() => {
    if (!targetDocId || !needsAsset) {
      setAsset({ state: 'idle', blob: null });
      return;
    }
    let cancelled = false;
    setAsset({ state: 'loading', blob: null });
    getAssetBlob(targetDocId)
      .then((blob) => {
        if (cancelled) return;
        if (blob) setAsset({ state: 'ready', blob });
        else setAsset({ state: 'missing', blob: null });
      })
      .catch((err) => {
        console.error('Could not load document asset', err);
        if (!cancelled) setAsset({ state: 'error', blob: null });
      });
    return () => {
      cancelled = true;
    };
  }, [targetDocId, needsAsset]);

  // Reading timer: every ten seconds of visible reading counts, with a partial
  // flush when leaving the page or switching tabs.
  const recordRef = useRef(recordReading);
  recordRef.current = recordReading;
  const activeDocId = doc?.id;
  useEffect(() => {
    if (!activeDocId) return;
    let last = Date.now();
    const flush = () => {
      const now = Date.now();
      const delta = Math.floor((now - last) / 1000);
      if (delta >= 1) {
        last += delta * 1000;
        void recordRef.current(activeDocId, delta);
      }
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') flush();
      else last = Date.now();
    }, 10_000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
      else last = Date.now();
    };
    const onPageHide = () => flush();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      if (document.visibilityState === 'visible') flush();
    };
  }, [activeDocId]);

  const handleHighlightsAdded = useCallback((added: Highlight[]) => {
    setHighlights((prev) => {
      const seen = new Set(prev.map((h) => h.id));
      const fresh = added.filter((h) => !seen.has(h.id));
      return fresh.length ? [...prev, ...fresh] : prev;
    });
  }, []);

  if (!ready) {
    return <ReaderBoot label="Setting up your reading room…" />;
  }

  if (!doc) {
    return (
      <ReaderMessage
        title="We couldn’t find that page"
        body="It may have been removed from your library, or the link is out of date. Your other books are waiting on the shelf."
      />
    );
  }

  const readerKey = `${doc.id}:${hlParam || ''}`;
  const focusId = hlParam;
  const common = {
    doc,
    highlights,
    onHighlightsAdded: handleHighlightsAdded,
    focusVocabId: focusId,
  };

  if (doc.kind === 'pdf' || doc.kind === 'image') {
    if (asset.state === 'missing' || asset.state === 'error') {
      return (
        <ReaderMessage
          title={doc.kind === 'pdf' ? 'The PDF file is missing' : 'The image file is missing'}
          body="Kagaz keeps imported files on this device. Import the original file again to bring it back to your shelf."
        />
      );
    }
    if (asset.state !== 'ready' || !asset.blob || !highlightsReady) {
      return (
        <ReaderBoot
          label={doc.kind === 'pdf' ? 'Opening your PDF…' : 'Unrolling your image…'}
          title={doc.title}
        />
      );
    }
    return doc.kind === 'pdf' ? (
      <PdfReader key={readerKey} {...common} assetBlob={asset.blob} />
    ) : (
      <ImageReader key={readerKey} {...common} assetBlob={asset.blob} />
    );
  }

  if (!highlightsReady) {
    return <ReaderBoot label="Settling your pages…" title={doc.title} />;
  }

  if (!doc.sections || doc.sections.length === 0) {
    return (
      <ReaderMessage
        title="This page has no readable text"
        body="The document seems to be empty. Try importing it again, or paste its text onto a fresh page."
      />
    );
  }

  return <ReflowReader key={readerKey} {...common} />;
}
