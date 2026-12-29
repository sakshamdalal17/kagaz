import type { PageSlice } from './paginate';

export interface SpeechChunk {
  id: number;
  pageIndex: number;
  sectionIndex?: number;
  blockIndex?: number;
  /** Offsets relative to the block (reflow) or to the whole OCR text (image). */
  start: number;
  end: number;
  text: string;
}

interface RelativePiece {
  start: number;
  end: number;
  text: string;
}

const MAX_CHUNK = 168;

function trimRange(text: string, start: number, end: number): { s: number; e: number } {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return { s, e };
}

function splitLongRange(text: string, start: number, end: number, out: RelativePiece[]): void {
  let s = start;
  while (s < end) {
    while (s < end && /\s/.test(text[s])) s++;
    if (s >= end) break;
    if (end - s <= MAX_CHUNK) {
      const { s: ts, e: te } = trimRange(text, s, end);
      if (te > ts) out.push({ start: ts, end: te, text: text.slice(ts, te).replace(/\s+/g, ' ') });
      break;
    }
    const limit = s + MAX_CHUNK;
    const windowText = text.slice(s, limit);
    let cut = -1;
    const patterns = [/[.!?…]["'”’)\]]*\s+/g, /[,;:—–]\s+/g, /\s+/g];
    for (const re of patterns) {
      let m: RegExpExecArray | null;
      let last = -1;
      while ((m = re.exec(windowText))) last = m.index + m[0].length;
      if (last > 0) {
        cut = s + last;
        break;
      }
    }
    if (cut <= s) cut = Math.min(end, limit);
    const { s: ts, e: te } = trimRange(text, s, Math.min(cut, end));
    if (te > ts) out.push({ start: ts, end: te, text: text.slice(ts, te).replace(/\s+/g, ' ') });
    s = Math.max(cut, s + 1);
  }
}

/**
 * Splits raw text into sentence-sized utterances (short enough for reliable
 * speech synthesis and responsive pause/resume) while keeping exact source offsets.
 */
export function splitTextForSpeech(raw: string): RelativePiece[] {
  const text = raw;
  const out: RelativePiece[] = [];
  if (!text.trim()) return out;
  const sentenceRe = /[^.!?…\n]+(?:[.!?…]+["'”’)\]]*|$)/g;
  let m: RegExpExecArray | null;
  while ((m = sentenceRe.exec(text))) {
    const rawStart = m.index;
    const rawEnd = m.index + m[0].length;
    if (rawEnd <= rawStart) {
      sentenceRe.lastIndex++;
      continue;
    }
    const { s, e } = trimRange(text, rawStart, rawEnd);
    if (e <= s) continue;
    const piece = text.slice(s, e);
    if (!/[\p{L}\p{N}]/u.test(piece)) continue;
    if (piece.length <= MAX_CHUNK) {
      out.push({ start: s, end: e, text: piece.replace(/\s+/g, ' ') });
    } else {
      splitLongRange(text, s, e, out);
    }
  }
  // Fallback for text without ordinary sentence punctuation.
  if (!out.length) splitLongRange(text, 0, text.length, out);
  return out.filter((p) => p.text.trim().length > 0);
}

export function buildChunksFromSlices(slices: PageSlice[]): SpeechChunk[] {
  const chunks: SpeechChunk[] = [];
  let id = 0;
  slices.forEach((slice, pageIndex) => {
    for (const piece of slice.pieces) {
      if (piece.type === 'divider' || !piece.text.trim()) continue;
      for (const part of splitTextForSpeech(piece.text)) {
        chunks.push({
          id: id++,
          pageIndex,
          sectionIndex: slice.sectionIndex,
          blockIndex: piece.blockIndex,
          start: piece.start + part.start,
          end: piece.start + part.end,
          text: part.text,
        });
      }
    }
  });
  return chunks;
}

export function buildChunksFromTexts(texts: string[]): SpeechChunk[] {
  const chunks: SpeechChunk[] = [];
  let id = 0;
  texts.forEach((text, pageIndex) => {
    for (const part of splitTextForSpeech(text || '')) {
      chunks.push({ id: id++, pageIndex, start: part.start, end: part.end, text: part.text });
    }
  });
  return chunks;
}

export function buildChunksFromSingleText(text: string): SpeechChunk[] {
  let id = 0;
  return splitTextForSpeech(text || '').map((part) => ({
    id: id++,
    pageIndex: 0,
    start: part.start,
    end: part.end,
    text: part.text,
  }));
}
