import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  Anchor,
  Bookmark,
  BookmarkInput,
  CoverStyle,
  DayStat,
  DocMeta,
  Highlight,
  HighlightDraft,
  ImportTask,
  Settings,
  VocabEntry,
} from '../types';
import {
  deleteAsset,
  getDB,
  loadSettings,
  putAsset,
  saveSettings,
} from '../lib/db';
import { buildDemoDocs } from '../lib/demoContent';
import { inspectPdf } from '../lib/pdf';
import {
  makeImageThumb,
  parseEpub,
  parsePastedText,
  parseTextDocument,
  blobToDataUrl,
} from '../lib/parsers';
import { lookupTerm } from '../lib/lookup';
import {
  countWords,
  kindFromFormat,
  localDateKey,
  normalizeTerm,
  titleFromFilename,
  uid,
} from '../lib/utils';

export const DEFAULT_SETTINGS: Settings = {
  name: 'Reader',
  dailyGoalMin: 20,
  defaultPaper: 'handmade',
  theme: 'light',
  seeded: false,
};

const COVERS: CoverStyle[] = ['forest', 'terracotta', 'midnight', 'mustard', 'ocean', 'rose', 'moss'];
const COVER_FOR_KIND: Partial<Record<DocMeta['kind'], CoverStyle>> = {
  newspaper: 'ledger',
  note: 'mustard',
  image: 'midnight',
};

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickCover(id: string, kind: DocMeta['kind']): CoverStyle {
  const fixed = COVER_FOR_KIND[kind];
  if (fixed) return fixed;
  return COVERS[hashString(id) % COVERS.length];
}

function extensionOf(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif']);

interface ImportResult {
  doc: DocMeta;
  assetBlob?: Blob;
}

async function buildImportedDoc(file: File, settings: Settings): Promise<ImportResult> {
  const ext = extensionOf(file.name);
  const baseTitle = titleFromFilename(file.name);
  const id = uid('doc');
  const now = Date.now();
  const common = {
    id,
    createdAt: now,
    size: file.size,
    sourceName: file.name,
    paper: settings.defaultPaper,
    cover: pickCover(id, 'book'),
    progress: 0,
  };

  if (ext === 'pdf') {
    if (file.size > 250 * 1024 * 1024) throw new Error('This PDF is larger than 250 MB.');
    const info = await inspectPdf(file);
    return {
      doc: {
        ...common,
        title: info.title && info.title.length > 1 ? info.title : baseTitle,
        author: undefined,
        kind: 'pdf',
        format: 'pdf',
        paper: 'handmade',
        cover: 'terracotta',
        coverThumb: info.coverThumb,
        totalPages: info.numPages,
        pdfToc: info.toc.length ? info.toc : undefined,
        pdfPage: 0,
      },
      assetBlob: file,
    };
  }

  if (ext === 'epub') {
    const parsed = await parseEpub(await file.arrayBuffer(), baseTitle);
    const firstWords = countWords(parsed.sections.map((s) => s.blocks.map((b) => b.text).join(' ')).join(' '));
    return {
      doc: {
        ...common,
        title: parsed.title || baseTitle,
        author: parsed.author,
        description: parsed.description || `${firstWords.toLocaleString()} words · ${parsed.sections.length} chapters`,
        kind: 'book',
        format: 'epub',
        cover: pickCover(id + (parsed.title || baseTitle), 'book'),
        coverThumb: parsed.coverThumb,
        paper: 'handmade',
        sections: parsed.sections,
      },
    };
  }

  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    const format = ext === 'txt' ? 'txt' : 'md';
    const text = await file.text();
    if (text.length > 6_000_000) throw new Error('This text file is too large to paginate comfortably (limit ~6 million characters).');
    const parsed = parseTextDocument(text, format, baseTitle);
    const firstWords = countWords(text);
    return {
      doc: {
        ...common,
        title: parsed.title || baseTitle,
        description: `${firstWords.toLocaleString()} words · ${parsed.sections.length} section${parsed.sections.length === 1 ? '' : 's'}`,
        kind: 'book',
        format,
        cover: pickCover(id + (parsed.title || baseTitle), 'book'),
        paper: format === 'txt' ? 'ruled' : 'handmade',
        sections: parsed.sections,
      },
    };
  }

  if (IMAGE_EXTENSIONS.has(ext)) {
    if (file.size > 80 * 1024 * 1024) throw new Error('This image is larger than 80 MB.');
    // Validate that the browser can decode it.
    const thumb = await makeImageThumb(file, 640, 0.82);
    if (!thumb) throw new Error('This image could not be opened. Try JPG, PNG, WEBP, or GIF.');
    return {
      doc: {
        ...common,
        title: baseTitle,
        description: 'Image page — extract its text to search, highlight, or listen.',
        kind: 'image',
        format: 'image',
        cover: pickCover(id, 'image'),
        coverThumb: thumb,
        paper: 'handmade',
        totalPages: 1,
        pdfPage: 0,
      },
      assetBlob: file,
    };
  }

  throw new Error('Unsupported file type. Try PDF, EPUB, TXT, Markdown, or an image.');
}

interface LibraryContextValue {
  ready: boolean;
  docs: DocMeta[];
  vocab: VocabEntry[];
  bookmarks: Bookmark[];
  settings: Settings;
  stats: Record<string, DayStat>;
  importTask: ImportTask | null;
  todaySeconds: number;
  weekSeconds: number;
  streakDays: number;
  importFiles: (files: File[] | FileList) => Promise<{ added: DocMeta[]; errors: string[] }>;
  createNote: (input: { title: string; author?: string; text: string; paper?: Settings['defaultPaper'] }) => Promise<DocMeta>;
  deleteDoc: (id: string) => Promise<void>;
  updateDoc: (id: string, patch: Partial<DocMeta>) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  markOpened: (id: string) => Promise<void>;
  restoreDemo: () => Promise<void>;
  resetAllData: () => Promise<void>;
  saveHighlightAndLookup: (draft: HighlightDraft) => Promise<{ vocab: VocabEntry; highlights: Highlight[]; isNew: boolean }>;
  deleteVocab: (id: string) => Promise<void>;
  updateVocabNote: (id: string, note: string) => Promise<void>;
  addBookmark: (docId: string, input: BookmarkInput) => Promise<Bookmark>;
  removeBookmark: (id: string) => Promise<void>;
  recordReading: (docId: string, seconds: number) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [vocab, setVocab] = useState<VocabEntry[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<Record<string, DayStat>>({});
  const [importTask, setImportTask] = useState<ImportTask | null>(null);

  const docsRef = useRef(docs);
  const vocabRef = useRef(vocab);
  const settingsRef = useRef(settings);
  const statsRef = useRef(stats);
  docsRef.current = docs;
  vocabRef.current = vocab;
  settingsRef.current = settings;
  statsRef.current = stats;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const db = await getDB();
        const saved = await loadSettings();
        let current: Settings = { ...DEFAULT_SETTINGS, ...(saved || {}) };
        if (!current.seeded) {
          const demo = buildDemoDocs();
          for (const doc of demo) {
            if (!(await db.get('docs', doc.id))) await db.put('docs', doc);
          }
          current = { ...current, seeded: true };
          await saveSettings(current);
        }
        const [allDocs, allVocab, allBookmarks, allStats] = await Promise.all([
          db.getAll('docs'),
          db.getAll('vocab'),
          db.getAll('bookmarks'),
          db.getAll('stats'),
        ]);
        if (cancelled) return;
        setDocs(allDocs);
        setVocab(allVocab);
        setBookmarks(allBookmarks);
        setStats(Object.fromEntries(allStats.map((s) => [s.date, s])));
        setSettings(current);
      } catch (err) {
        console.error('Failed to open the reading room database', err);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', settings.theme === 'dark' ? '#171512' : '#f3eee4');
  }, [settings.theme]);

  const importFiles = useCallback(async (files: File[] | FileList) => {
    const list = Array.from(files);
    const added: DocMeta[] = [];
    const errors: string[] = [];
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      setImportTask({
        label: list.length > 1 ? `Importing ${i + 1} of ${list.length}` : 'Preparing your pages',
        detail: file.name,
        progress: i / list.length,
      });
      try {
        if (file.size === 0) throw new Error('This file is empty.');
        const { doc, assetBlob } = await buildImportedDoc(file, settingsRef.current);
        const db = await getDB();
        if (assetBlob) await putAsset(doc.id, assetBlob);
        await db.put('docs', doc);
        setDocs((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
        added.push(doc);
      } catch (err) {
        console.error('Import failed', file.name, err);
        const message = err instanceof Error ? err.message : 'Could not open this file.';
        errors.push(`${file.name}: ${message}`);
      }
    }
    setImportTask(null);
    return { added, errors };
  }, []);

  const createNote = useCallback(
    async (input: { title: string; author?: string; text: string; paper?: Settings['defaultPaper'] }) => {
      const text = input.text.replace(/\r\n?/g, '\n').trim();
      if (!text) throw new Error('Paste some text first.');
      const id = uid('note');
      const sections = parsePastedText(text, input.title.trim() || 'Pasted page');
      const title = input.title.trim() || 'Pasted page';
      const doc: DocMeta = {
        id,
        title,
        author: input.author?.trim() || undefined,
        kind: 'note',
        format: 'text',
        createdAt: Date.now(),
        size: new Blob([text]).size,
        paper: input.paper || settingsRef.current.defaultPaper,
        cover: pickCover(id + title, 'note'),
        description: `${countWords(text).toLocaleString()} words · pasted page`,
        sections,
        progress: 0,
      };
      const db = await getDB();
      await db.put('docs', doc);
      setDocs((prev) => [doc, ...prev]);
      return doc;
    },
    [],
  );

  const deleteDoc = useCallback(async (id: string) => {
    const db = await getDB();
    const hls = await db.getAllFromIndex('highlights', 'byDoc', id);
    const bms = await db.getAllFromIndex('bookmarks', 'byDoc', id);
    const tx = db.transaction(['docs', 'assets', 'highlights', 'bookmarks'], 'readwrite');
    await Promise.all([
      tx.objectStore('docs').delete(id),
      tx.objectStore('assets').delete(id),
      ...hls.map((h) => tx.objectStore('highlights').delete(h.id)),
      ...bms.map((b) => tx.objectStore('bookmarks').delete(b.id)),
      tx.done,
    ]);
    setDocs((prev) => prev.filter((d) => d.id !== id));
    setBookmarks((prev) => prev.filter((b) => b.docId !== id));
  }, []);

  const updateDoc = useCallback(async (id: string, patch: Partial<DocMeta>) => {
    const db = await getDB();
    const existing = await db.get('docs', id);
    if (!existing) return;
    const next = { ...existing, ...patch };
    await db.put('docs', next);
    setDocs((prev) => prev.map((d) => (d.id === id ? next : d)));
  }, []);

  const toggleFavorite = useCallback(async (id: string) => {
    const db = await getDB();
    const existing = await db.get('docs', id);
    if (!existing) return;
    const next = { ...existing, favorite: !existing.favorite };
    await db.put('docs', next);
    setDocs((prev) => prev.map((d) => (d.id === id ? next : d)));
  }, []);

  const markOpened = useCallback(async (id: string) => {
    const db = await getDB();
    const existing = await db.get('docs', id);
    if (!existing) return;
    const next = { ...existing, lastOpenedAt: Date.now() };
    await db.put('docs', next);
    setDocs((prev) => prev.map((d) => (d.id === id ? next : d)));
  }, []);

  const restoreDemo = useCallback(async () => {
    const db = await getDB();
    const demo = buildDemoDocs();
    for (const doc of demo) await db.put('docs', doc);
    setDocs((prev) => {
      const map = new Map(prev.map((d) => [d.id, d]));
      demo.forEach((d) => map.set(d.id, d));
      return Array.from(map.values());
    });
  }, []);

  const resetAllData = useCallback(async () => {
    const db = await getDB();
    const stores = ['docs', 'assets', 'highlights', 'bookmarks', 'vocab', 'stats', 'settings'] as const;
    const tx = db.transaction(stores, 'readwrite');
    await Promise.all([...stores.map((s) => tx.objectStore(s).clear()), tx.done]);
    const demo = buildDemoDocs();
    for (const doc of demo) await db.put('docs', doc);
    const next: Settings = { ...DEFAULT_SETTINGS, seeded: true, name: settingsRef.current.name, theme: settingsRef.current.theme };
    await saveSettings(next);
    setDocs(demo);
    setVocab([]);
    setBookmarks([]);
    setStats({});
    setSettings(next);
  }, []);

  const saveHighlightAndLookup = useCallback(async (draft: HighlightDraft) => {
    const term = draft.term.replace(/\s+/g, ' ').trim();
    if (!term) throw new Error('Select a word or phrase first.');
    const normalized = normalizeTerm(term) || term.toLowerCase();
    const existing = vocabRef.current.find((v) => v.normalized === normalized);
    const shouldLookup = !existing || existing.senses.length === 0;
    const result = shouldLookup ? await lookupTerm(term) : null;
    const now = Date.now();
    let entry: VocabEntry;
    let isNew = false;

    if (existing) {
      entry = {
        ...existing,
        color: draft.color || existing.color,
        updatedAt: now,
        lookupCount: (existing.lookupCount || 1) + 1,
      };
      if (result && result.found) {
        entry.type = result.type;
        entry.phonetic = result.phonetic || existing.phonetic;
        entry.senses = result.senses;
        entry.meaning = result.meaning;
        entry.source = result.source;
        entry.sourceUrl = result.sourceUrl;
      }
      if (!entry.context && draft.context) entry.context = draft.context;
    } else if (result) {
      isNew = true;
      entry = {
        id: uid('vocab'),
        term: result.term || term,
        normalized,
        type: result.type,
        phonetic: result.phonetic,
        senses: result.senses,
        meaning: result.meaning,
        source: result.source,
        sourceUrl: result.sourceUrl,
        color: draft.color,
        context: draft.context,
        docId: draft.docId,
        docTitle: draft.docTitle,
        createdAt: now,
        updatedAt: now,
        lookupCount: 1,
      };
    } else {
      throw new Error('Could not prepare this word.');
    }

    const highlights: Highlight[] = [];
    const base = {
      docId: draft.docId,
      color: draft.color,
      vocabId: entry.id,
      term,
      createdAt: now,
    };
    if (draft.surface === 'text' && draft.parts) {
      for (const part of draft.parts) {
        if (part.end <= part.start) continue;
        highlights.push({
          ...base,
          id: uid('hl'),
          surface: 'text',
          sectionIndex: draft.sectionIndex ?? 0,
          blockIndex: part.blockIndex,
          start: part.start,
          end: part.end,
        });
      }
    } else if (draft.surface === 'pdf' && draft.rects) {
      const rects = draft.rects.filter((r) => r.w > 0.001 && r.h > 0.001);
      if (rects.length) {
        highlights.push({ ...base, id: uid('hl'), surface: 'pdf', pageIndex: draft.pageIndex ?? 0, rects });
      }
    } else if (draft.surface === 'image' && draft.start != null && draft.end != null) {
      highlights.push({ ...base, id: uid('hl'), surface: 'image', start: draft.start, end: draft.end });
    }
    if (!highlights.length) throw new Error('That selection could not be highlighted. Try selecting again.');

    const db = await getDB();
    const tx = db.transaction(['highlights', 'vocab'], 'readwrite');
    for (const hl of highlights) tx.objectStore('highlights').put(hl);
    tx.objectStore('vocab').put(entry);
    await tx.done;

    setVocab((prev) => {
      const rest = prev.filter((v) => v.id !== entry.id);
      return [entry, ...rest];
    });
    return { vocab: entry, highlights, isNew };
  }, []);

  const deleteVocab = useCallback(async (id: string) => {
    const db = await getDB();
    const all = await db.getAll('highlights');
    const linked = all.filter((h) => h.vocabId === id);
    const tx = db.transaction(['vocab', 'highlights'], 'readwrite');
    tx.objectStore('vocab').delete(id);
    for (const h of linked) tx.objectStore('highlights').delete(h.id);
    await tx.done;
    setVocab((prev) => prev.filter((v) => v.id !== id));
  }, []);

  const updateVocabNote = useCallback(async (id: string, note: string) => {
    const db = await getDB();
    const existing = await db.get('vocab', id);
    if (!existing) return;
    const next = { ...existing, userNote: note.trim() || undefined, updatedAt: Date.now() };
    await db.put('vocab', next);
    setVocab((prev) => prev.map((v) => (v.id === id ? next : v)));
  }, []);

  const addBookmark = useCallback(async (docId: string, input: BookmarkInput) => {
    const bookmark: Bookmark = {
      id: uid('bm'),
      docId,
      createdAt: Date.now(),
      label: input.label,
      anchor: input.anchor,
      pdfPage: input.pdfPage,
    };
    const db = await getDB();
    await db.put('bookmarks', bookmark);
    setBookmarks((prev) => [bookmark, ...prev]);
    return bookmark;
  }, []);

  const removeBookmark = useCallback(async (id: string) => {
    const db = await getDB();
    await db.delete('bookmarks', id);
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const recordReading = useCallback(async (docId: string, seconds: number) => {
    if (seconds <= 0) return;
    const key = localDateKey();
    const prevDay = statsRef.current[key]?.seconds || 0;
    const nextDay: DayStat = { date: key, seconds: prevDay + seconds };
    const db = await getDB();
    await db.put('stats', nextDay);
    const existing = await db.get('docs', docId);
    if (existing) {
      const nextDoc = { ...existing, readSeconds: (existing.readSeconds || 0) + seconds };
      await db.put('docs', nextDoc);
      setDocs((prev) => prev.map((d) => (d.id === docId ? { ...d, readSeconds: nextDoc.readSeconds } : d)));
    }
    setStats((prev) => ({ ...prev, [key]: nextDay }));
  }, []);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    await saveSettings(next);
  }, []);

  const derived = useMemo(() => {
    const today = localDateKey();
    const todaySeconds = stats[today]?.seconds || 0;
    let weekSeconds = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      weekSeconds += stats[localDateKey(d)]?.seconds || 0;
    }
    let streakDays = 0;
    const cursor = new Date();
    if (!(stats[localDateKey(cursor)]?.seconds > 0)) cursor.setDate(cursor.getDate() - 1);
    for (let i = 0; i < 3660; i++) {
      const key = localDateKey(cursor);
      if ((stats[key]?.seconds || 0) > 0) {
        streakDays++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return { todaySeconds, weekSeconds, streakDays };
  }, [stats]);

  const value: LibraryContextValue = {
    ready,
    docs,
    vocab,
    bookmarks,
    settings,
    stats,
    importTask,
    ...derived,
    importFiles,
    createNote,
    deleteDoc,
    updateDoc,
    toggleFavorite,
    markOpened,
    restoreDemo,
    resetAllData,
    saveHighlightAndLookup,
    deleteVocab,
    updateVocabNote,
    addBookmark,
    removeBookmark,
    recordReading,
    updateSettings,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider');
  return ctx;
}

// Re-exported for callers that only need document creation helpers.
export { kindFromFormat, blobToDataUrl };
