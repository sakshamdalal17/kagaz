import type { DocKind, PaperStyle } from '../types';

export function uid(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function relativeDate(ts?: number): string {
  if (!ts) return 'Not opened yet';
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Good night';
}

export function longDate(d = new Date()): string {
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export const KIND_LABEL: Record<DocKind, string> = {
  book: 'Book',
  newspaper: 'Newspaper',
  note: 'Note',
  pdf: 'PDF',
  image: 'Image',
};

export const PAPER_LABEL: Record<PaperStyle, string> = {
  handmade: 'Handmade',
  ruled: 'Ruled',
  parchment: 'Parchment',
  newsprint: 'Newsprint',
  classic: 'Classic',
};

export function kindFromFormat(format: string): DocKind {
  if (format === 'pdf') return 'pdf';
  if (format === 'image') return 'image';
  if (format === 'text') return 'note';
  return 'book';
}

export function normalizeTerm(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}')]+$/gu, '')
    .trim()
    .toLowerCase();
}

export function countWords(text: string): number {
  const m = text.trim().match(/[\p{L}\p{N}'’-]+/gu);
  return m ? m.length : 0;
}

export function titleFromFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return base.replace(/\b\w/g, (c) => c.toUpperCase()) || 'Untitled';
}

export function stripHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

/** Get the sentence around [start, end) inside `text`, used as wordbook context. */
export function sentenceAround(text: string, start: number, end: number, max = 260): string {
  if (!text) return '';
  let s = Math.min(start, text.length - 1);
  let e = Math.min(end, text.length);
  while (s > 0 && !/[.!?…\n]/.test(text[s - 1])) s--;
  while (e < text.length && !/[.!?…\n]/.test(text[e])) e++;
  if (e < text.length && /[.!?…]/.test(text[e])) e++;
  let out = text.slice(s, e).replace(/\s+/g, ' ').trim();
  if (out.length > max) {
    const startInOut = Math.max(0, start - s);
    const from = Math.max(0, startInOut - Math.floor(max / 2));
    out = `${from > 0 ? '…' : ''}${out.slice(from, from + max).trim()}${from + max < out.length ? '…' : ''}`;
  }
  return out;
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
