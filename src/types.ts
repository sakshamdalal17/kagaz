export type PaperStyle = 'handmade' | 'ruled' | 'parchment' | 'newsprint' | 'classic';
export type CoverStyle = 'forest' | 'terracotta' | 'midnight' | 'mustard' | 'ocean' | 'rose' | 'ledger' | 'moss';

export type DocFormat = 'text' | 'epub' | 'txt' | 'md' | 'pdf' | 'image';
export type DocKind = 'book' | 'newspaper' | 'note' | 'pdf' | 'image';

export type BlockType =
  | 'masthead'
  | 'kicker'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'byline'
  | 'lead'
  | 'p'
  | 'quote'
  | 'caption'
  | 'divider'
  | 'list';

export interface Block {
  type: BlockType;
  text: string;
}

export interface Section {
  id: string;
  title: string;
  blocks: Block[];
}

export interface Anchor {
  sectionIndex: number;
  blockIndex: number;
  charOffset: number;
}

export interface PdfTocItem {
  title: string;
  pageIndex: number;
  depth?: number;
}

export interface DocMeta {
  id: string;
  title: string;
  author?: string;
  kind: DocKind;
  format: DocFormat;
  createdAt: number;
  lastOpenedAt?: number;
  size?: number;
  sourceName?: string;
  paper: PaperStyle;
  cover: CoverStyle;
  coverThumb?: string;
  favorite?: boolean;
  isDemo?: boolean;
  description?: string;
  /** Reflowable documents (text / epub / txt / md). */
  sections?: Section[];
  /** Fixed-layout documents (pdf / image). */
  totalPages?: number;
  pdfToc?: PdfTocItem[];
  ocrText?: string;
  /** Last reading position. */
  progress: number;
  anchor?: Anchor;
  pdfPage?: number;
  readSeconds?: number;
}

export type HighlightColor = 'amber' | 'rose' | 'sage' | 'sky';
export type HighlightSurface = 'text' | 'pdf' | 'image';

interface HighlightBase {
  id: string;
  docId: string;
  color: HighlightColor;
  vocabId?: string;
  term: string;
  createdAt: number;
}

export interface TextHighlight extends HighlightBase {
  surface: 'text';
  sectionIndex: number;
  blockIndex: number;
  start: number;
  end: number;
}

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfHighlight extends HighlightBase {
  surface: 'pdf';
  pageIndex: number;
  rects: NormalizedRect[];
}

export interface ImageHighlight extends HighlightBase {
  surface: 'image';
  start: number;
  end: number;
}

export type Highlight = TextHighlight | PdfHighlight | ImageHighlight;

export type VocabType = 'word' | 'phrase' | 'idiom';
export type VocabSource = 'dictionaryapi' | 'wiktionary' | 'local' | 'context';

export interface Sense {
  pos?: string;
  definition: string;
  example?: string;
}

export interface VocabEntry {
  id: string;
  term: string;
  normalized: string;
  type: VocabType;
  phonetic?: string;
  senses: Sense[];
  /** One-line summary, or a contextual fallback when no dictionary entry exists. */
  meaning: string;
  source: VocabSource;
  sourceUrl?: string;
  color?: HighlightColor;
  context?: string;
  docId?: string;
  docTitle?: string;
  createdAt: number;
  updatedAt: number;
  lookupCount: number;
  userNote?: string;
}

export interface Bookmark {
  id: string;
  docId: string;
  createdAt: number;
  label: string;
  anchor?: Anchor;
  pdfPage?: number;
}

export interface BookmarkInput {
  label: string;
  anchor?: Anchor;
  pdfPage?: number;
}

export interface DayStat {
  date: string;
  seconds: number;
}

export interface Settings {
  name: string;
  dailyGoalMin: number;
  defaultPaper: PaperStyle;
  theme: 'light' | 'dark';
  seeded: boolean;
}

export interface HighlightDraft {
  surface: HighlightSurface;
  docId: string;
  docTitle: string;
  term: string;
  context?: string;
  color: HighlightColor;
  sectionIndex?: number;
  blockIndex?: number;
  parts?: Array<{ blockIndex: number; start: number; end: number }>;
  pageIndex?: number;
  rects?: NormalizedRect[];
  start?: number;
  end?: number;
}

export interface ImportTask {
  label: string;
  detail?: string;
  progress?: number | null;
}
