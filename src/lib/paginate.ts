import type { Anchor, Block, BlockType, Section } from '../types';

export type ReaderFont = 'serif' | 'display' | 'sans';

export const READER_FONTS: Record<ReaderFont, { label: string; stack: string }> = {
  serif: { label: 'Literary', stack: '"Newsreader Variable", "Iowan Old Style", Georgia, serif' },
  display: { label: 'Modern', stack: '"Fraunces Variable", "Newsreader Variable", Georgia, serif' },
  sans: { label: 'Clean', stack: '"DM Sans Variable", system-ui, -apple-system, sans-serif' },
};

export const BASE_FONT_SIZE = 19;

export interface Typography {
  font: ReaderFont;
  fontScale: number;
  lineHeight: number;
}

export interface PagePiece {
  blockIndex: number;
  /** Raw character offsets inside the original block text. */
  start: number;
  end: number;
  type: BlockType;
  text: string;
  continued: boolean;
}

export interface PageSlice {
  sectionIndex: number;
  pieces: PagePiece[];
}

export interface PageInfo {
  pageIndex: number;
  sectionIndex: number;
  sectionTitle: string;
  pageInSection: number;
  pagesInSection: number;
  startsSection: boolean;
  endsSection: boolean;
}

export interface PaginationResult {
  pages: PageInfo[];
  slices: PageSlice[];
  sectionStartPage: number[];
  sectionPageCount: number[];
  locate: (anchor?: Anchor) => number;
}

const SPLITTABLE = new Set<BlockType>(['p', 'lead', 'quote', 'list']);
const HEADINGS = new Set<BlockType>(['h1', 'h2', 'h3', 'kicker', 'masthead']);

function inlineStyleFor(el: HTMLElement, type: BlockType, continued: boolean): string {
  let cls = `blk blk-${type}`;
  if (continued) cls += ' cont';
  return cls;
}

function displayType(type: BlockType, continued: boolean): BlockType {
  if (!continued) return type;
  return type === 'lead' ? 'p' : type;
}

/** Find the largest end offset (word boundary) such that the piece fits `available` px. */
function findSplitEnd(
  block: Block,
  text: string,
  baseOffset: number,
  firstCont: boolean,
  available: number,
  measureEl: (type: BlockType, text: string, continued: boolean) => { h: number; mb: number },
): number {
  // Token ends: index just after each word (including trailing whitespace).
  const ends: number[] = [];
  const re = /\S+\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) ends.push(m.index + m[0].length);
  if (!ends.length) return -1;

  let lo = 0;
  let hi = ends.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const end = ends[mid];
    const pieceText = text.slice(0, end).trimEnd();
    const continued = firstCont;
    const { h, mb } = measureEl(displayType(block.type, continued), pieceText, continued);
    if (h + mb <= available + 0.5) {
      best = end;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (best < 0) return -1;
  // Don't leave only trailing whitespace for the continuation.
  if (best >= text.length - 1 || !text.slice(best).trim()) return Math.min(best, text.length);
  void baseOffset;
  return best;
}

export function findPageForAnchor(slices: PageSlice[], anchor?: Anchor): number {
  if (!slices.length) return 0;
  if (!anchor) return 0;
  let fallback = -1;
  for (let p = 0; p < slices.length; p++) {
    const slice = slices[p];
    if (slice.sectionIndex < anchor.sectionIndex) continue;
    if (slice.sectionIndex > anchor.sectionIndex) {
      return fallback >= 0 ? fallback : p;
    }
    if (fallback < 0) fallback = p;
    for (const piece of slice.pieces) {
      if (piece.blockIndex > anchor.blockIndex) return p;
      if (piece.blockIndex === anchor.blockIndex && piece.end > anchor.charOffset) return p;
    }
  }
  return fallback >= 0 ? fallback : 0;
}

/**
 * Measures the real typography in a hidden DOM host and flows every section into
 * fixed-size pages. Returns page slices that both the renderer and the narrator use,
 * so text-to-speech can start on the page you are looking at and turn pages in sync.
 */
export function paginateSections(
  sections: Section[],
  contentW: number,
  contentH: number,
  typo: Typography,
): PaginationResult {
  if (typeof document === 'undefined' || contentW < 40 || contentH < 40) {
    return {
      pages: [],
      slices: [],
      sectionStartPage: [],
      sectionPageCount: [],
      locate: () => 0,
    };
  }
  const fontSize = BASE_FONT_SIZE * typo.fontScale;
  const lineH = fontSize * typo.lineHeight;

  const host = document.createElement('div');
  host.className = 'typo kagaz-measure';
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = `${contentW}px`;
  host.style.fontFamily = READER_FONTS[typo.font].stack;
  host.style.fontSize = `${fontSize}px`;
  host.style.lineHeight = `${typo.lineHeight}`;
  host.style.visibility = 'hidden';
  host.style.pointerEvents = 'none';

  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  host.appendChild(el);
  document.body.appendChild(host);

  const measure = (type: BlockType, text: string, continued: boolean): { h: number; mb: number } => {
    el.className = inlineStyleFor(el, type, continued);
    el.textContent = type === 'divider' ? '' : text || '\u200b';
    const rect = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const mb = Number.parseFloat(cs.marginBottom) || 0;
    return { h: type === 'divider' ? Math.max(rect.height, Number.parseFloat(cs.minHeight) || 0) : rect.height, mb };
  };

  const slices: PageSlice[] = [];
  const pages: PageInfo[] = [];
  const sectionStartPage: number[] = [];
  const sectionPageCount: number[] = [];

  try {
    for (let s = 0; s < sections.length; s++) {
      const section = sections[s];
      const sectionSlices: PageSlice[] = [];
      let pieces: PagePiece[] = [];
      let y = 0;
      const EPS = 0.5;
      const startPage = slices.length;

      const flushPage = () => {
        if (!pieces.length) return;
        sectionSlices.push({ sectionIndex: s, pieces });
        pieces = [];
        y = 0;
      };

      const blocks = section.blocks.filter((blk) => blk.type === 'divider' || (blk.text && blk.text.trim().length > 0));

      for (let bi = 0; bi < blocks.length; bi++) {
        const block = blocks[bi];
        if (block.type === 'divider') {
          const m = measure('divider', '', false);
          if (y + m.h + m.mb > contentH + EPS && pieces.length) flushPage();
          pieces.push({ blockIndex: bi, start: 0, end: 0, type: 'divider', text: '', continued: false });
          y += m.h + m.mb;
          continue;
        }

        let offset = 0;
        let firstPiece = true;
        let guard = 0;
        while (offset < block.text.length && guard++ < 5000) {
          const remaining = block.text.slice(offset);
          const isCont = !firstPiece;
          const type = displayType(block.type, isCont);
          // A block that starts with leading spaces should not happen after normalization, but trim edges safely.
          const trimmedStart = remaining.replace(/^\s+/, '');
          const leadingTrim = remaining.length - trimmedStart.length;
          if (leadingTrim > 0) offset += leadingTrim;
          const textLeft = block.text.slice(offset);
          if (!textLeft) break;
          const probe = measure(type, textLeft, isCont);
          const blockHeight = probe.h + probe.mb;
          const spaceLeft = contentH - y;
          const canSplit = SPLITTABLE.has(block.type);

          // Keep headings with a little of the following text so they don't sit orphaned at a page bottom.
          if (HEADINGS.has(block.type) && blockHeight + lineH * 1.9 > spaceLeft + EPS && pieces.length) {
            flushPage();
            continue;
          }

          if (blockHeight <= spaceLeft + EPS) {
            pieces.push({ blockIndex: bi, start: offset, end: block.text.length, type, text: textLeft, continued: isCont });
            y += blockHeight;
            offset = block.text.length;
            firstPiece = false;
            continue;
          }

          // The whole remaining block does not fit in the space left on this page.
          if (canSplit) {
            const minimumUseful = lineH * (block.type === 'list' ? 1.5 : 2.1);
            if (spaceLeft < minimumUseful && pieces.length) {
              flushPage();
              continue;
            }
            // If the piece would be tiny across a full page, still split at full-page capacity.
            const splitEnd = findSplitEnd(block, textLeft, offset, isCont, spaceLeft, measure);
            if (splitEnd > 0 && splitEnd < textLeft.length) {
              let pieceText = textLeft.slice(0, splitEnd);
              const consumed = offset + splitEnd;
              pieceText = pieceText.trimEnd();
              if (pieceText) {
                pieces.push({ blockIndex: bi, start: offset, end: consumed, type, text: pieceText, continued: isCont });
              }
              offset = consumed;
              firstPiece = false;
              flushPage();
              continue;
            }
            if (splitEnd >= textLeft.length) {
              // Trimmed text fit where the untrimmed probe did not.
              pieces.push({ blockIndex: bi, start: offset, end: offset + textLeft.length, type, text: textLeft.trimEnd(), continued: isCont });
              offset += textLeft.length;
              firstPiece = false;
              continue;
            }
            // Could not place even one word on this page.
            if (pieces.length) {
              flushPage();
              continue;
            }
            // Fresh empty page and a single word is taller than the page: force placement to guarantee progress.
            pieces.push({ blockIndex: bi, start: offset, end: offset + textLeft.length, type, text: textLeft, continued: isCont });
            y += blockHeight;
            offset += textLeft.length;
            firstPiece = false;
            continue;
          }

          // Non-splittable block that doesn't fit in the remaining space.
          if (pieces.length) {
            flushPage();
            continue;
          }
          // Entirely taller than one page on an empty page: place it on this page to guarantee progress.
          pieces.push({ blockIndex: bi, start: offset, end: offset + textLeft.length, type, text: textLeft, continued: isCont });
          y += blockHeight;
          offset += textLeft.length;
          firstPiece = false;
        }
      }
      flushPage();
      if (!sectionSlices.length) {
        sectionSlices.push({ sectionIndex: s, pieces: [{ blockIndex: 0, start: 0, end: 0, type: 'p', text: '', continued: false }] });
      }
      sectionStartPage.push(startPage);
      sectionPageCount.push(sectionSlices.length);
      for (let pi = 0; pi < sectionSlices.length; pi++) {
        slices.push(sectionSlices[pi]);
      }
    }
  } finally {
    host.remove();
  }

  for (let p = 0; p < slices.length; p++) {
    const sl = slices[p];
    const pagesInSection = sectionPageCount[sl.sectionIndex];
    const pageInSection = p - sectionStartPage[sl.sectionIndex];
    pages.push({
      pageIndex: p,
      sectionIndex: sl.sectionIndex,
      sectionTitle: sections[sl.sectionIndex]?.title || '',
      pageInSection,
      pagesInSection,
      startsSection: pageInSection === 0,
      endsSection: pageInSection === pagesInSection - 1,
    });
  }

  return {
    pages,
    slices,
    sectionStartPage,
    sectionPageCount,
    locate: (anchor?: Anchor) => findPageForAnchor(slices, anchor),
  };
}
