import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { PdfTocItem } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjsLib };
export type { PDFDocumentProxy, PDFPageProxy };

/** pdf.js v6 destroys a document through its loading task. */
export async function closePdf(doc: PDFDocumentProxy | null | undefined): Promise<void> {
  if (!doc) return;
  try {
    await doc.loadingTask.destroy();
  } catch {
    /* the document may already be closed */
  }
}

export async function openPdf(blob: Blob): Promise<PDFDocumentProxy> {
  const data = new Uint8Array(await blob.arrayBuffer());
  const task = pdfjsLib.getDocument({ data });
  task.onPassword = (updatePassword: (password: string) => void, reason: number) => {
    const message =
      reason === 1 ? 'This PDF is password-protected. Enter its password:' : 'That password was not correct. Try again:';
    const password = window.prompt(message);
    if (password === null) {
      void task.destroy().catch(() => undefined);
    } else {
      updatePassword(password);
    }
  };
  return task.promise;
}

export interface PdfPageTextItem {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
}

/** Turns pdf.js text items into reading-order text with sensible line breaks. */
export function itemsToText(items: PdfPageTextItem[]): string {
  let out = '';
  let lastY: number | null = null;
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    const y = item.transform?.[5];
    if (lastY != null && typeof y === 'number' && Math.abs(y - lastY) > 3) {
      if (!out.endsWith('\n')) out += '\n';
    } else if (
      out &&
      !/\s$/.test(out) &&
      item.str &&
      !/^[,.;:!?%)\]}]/.test(item.str) &&
      !/\n$/.test(out)
    ) {
      out += ' ';
    }
    out += item.str;
    if (item.hasEOL) out += '\n';
    if (typeof y === 'number') lastY = y;
  }
  return out
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export async function extractPdfPageText(page: PDFPageProxy): Promise<string> {
  const content = await page.getTextContent();
  return itemsToText(content.items as PdfPageTextItem[]);
}

/** Extracts PDF outline entries as flat TOC items with resolved page indices. */
export async function extractPdfOutline(doc: PDFDocumentProxy): Promise<PdfTocItem[]> {
  try {
    const outline = await doc.getOutline();
    if (!outline || !outline.length) return [];
    const result: PdfTocItem[] = [];
    const resolveDest = async (dest: string | unknown[] | null): Promise<number | null> => {
      try {
        const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
        if (!Array.isArray(explicit) || !explicit.length) return null;
        const target = explicit[0];
        if (typeof target === 'number') return target;
        if (target && typeof target === 'object') {
          const idx = await doc.getPageIndex(target as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
          return idx;
        }
        return null;
      } catch {
        return null;
      }
    };
    const walk = async (items: typeof outline, depth: number) => {
      for (const item of items) {
        if (result.length >= 250) return;
        const pageIndex = await resolveDest((item.dest as string | unknown[] | null) ?? null);
        if (pageIndex != null && pageIndex >= 0 && pageIndex < doc.numPages) {
          result.push({ title: item.title || 'Untitled', pageIndex, depth });
        }
        if (item.items?.length) await walk(item.items, depth + 1);
      }
    };
    await walk(outline, 0);
    return result;
  } catch {
    return [];
  }
}

export interface PdfInspection {
  coverThumb?: string;
  title?: string;
  numPages: number;
  toc: PdfTocItem[];
}

/** Opens a PDF once to gather metadata, outline, page count and a cover thumbnail. */
export async function inspectPdf(blob: Blob, targetWidth = 420): Promise<PdfInspection> {
  const doc = await openPdf(blob);
  try {
    let title: string | undefined;
    try {
      const meta = await doc.getMetadata();
      const info = meta.info as { Title?: string } | undefined;
      if (info?.Title && info.Title.trim()) title = info.Title.trim();
    } catch {
      /* metadata is optional */
    }
    const toc = await extractPdfOutline(doc);
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = targetWidth / base.width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    let coverThumb: string | undefined;
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      coverThumb = canvas.toDataURL('image/jpeg', 0.82);
    }
    return { coverThumb, title, numPages: doc.numPages, toc };
  } finally {
    await closePdf(doc);
  }
}

/** Renders page 1 to a small JPEG data URL for the library cover. */
export async function renderPdfCover(blob: Blob, targetWidth = 420): Promise<{ coverThumb?: string; title?: string; numPages: number }> {
  const info = await inspectPdf(blob, targetWidth);
  return { coverThumb: info.coverThumb, title: info.title, numPages: info.numPages };
}
