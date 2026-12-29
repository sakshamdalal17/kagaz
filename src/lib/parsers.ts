import JSZip from 'jszip';
import type { Block, BlockType, Section } from '../types';
import { titleFromFilename } from './utils';

const block = (type: BlockType, text: string): Block => ({ type, text });

function stripInlineMarkdown(input: string): string {
  return input
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isChapterish(line: string): boolean {
  const t = line.trim();
  if (t.length < 3 || t.length > 70) return false;
  return /^(chapter|part|book|section|act)\s+([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.test(
    t,
  );
}

/**
 * Lightweight markdown / plain-text parser.
 * Markdown h1 starts a new section; plain text splits on "Chapter …" lines when present.
 */
export function parseTextDocument(
  raw: string,
  format: 'txt' | 'md' | 'text',
  fallbackTitle: string,
): { title?: string; sections: Section[] } {
  const text = raw.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').trim();
  if (!text) throw new Error('There is no text to read.');
  const lines = text.split('\n');
  const sections: Section[] = [];
  let detectedTitle: string | undefined;

  if (format === 'md') {
    let blocks: Block[] = [];
    let title = fallbackTitle;
    let sectionIndex = 0;
    const flush = () => {
      if (blocks.length) {
        sections.push({ id: `sec-${sectionIndex++}`, title, blocks });
        blocks = [];
      }
    };
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) {
        i++;
        continue;
      }
      const heading = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(trimmed);
      if (heading) {
        const level = heading[1].length;
        const label = stripInlineMarkdown(heading[2]);
        if (level === 1) {
          flush();
          title = label;
          if (!detectedTitle) detectedTitle = label;
          blocks.push(block('kicker', sectionIndex === 0 ? 'Chapter One' : `Chapter ${sectionIndex + 1}`));
          blocks.push(block('h1', label));
        } else {
          blocks.push(block(level === 2 ? 'h2' : 'h3', label));
        }
        i++;
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        blocks.push(block('divider', ''));
        i++;
        continue;
      }
      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        blocks.push(block('quote', stripInlineMarkdown(quoteLines.join(' '))));
        continue;
      }
      if (/^([-*+]|\d+[.)])\s+/.test(trimmed)) {
        const listLines: string[] = [];
        while (i < lines.length && /^([-*+]|\d+[.)])\s+/.test(lines[i].trim())) {
          listLines.push(stripInlineMarkdown(lines[i].trim().replace(/^([-*+]|\d+[.)])\s+/, '')));
          i++;
        }
        blocks.push(block('list', listLines.join('\n')));
        continue;
      }
      const para: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (!t || /^#{1,4}\s/.test(t) || /^>\s?/.test(t) || /^([-*+]|\d+[.)])\s+/.test(t)) break;
        para.push(t);
        i++;
      }
      const joined = stripInlineMarkdown(para.join(' '));
      if (joined) blocks.push(block(blocks.length === 0 ? 'lead' : 'p', joined));
    }
    flush();
    if (!sections.length) throw new Error('There is no readable text in this file.');
    return { title: detectedTitle, sections };
  }

  // Plain text: detect chapter headings, otherwise keep a single flowing section.
  const chapterStarts: number[] = [];
  lines.forEach((line, idx) => {
    if (isChapterish(line)) chapterStarts.push(idx);
  });

  const pushParagraphs = (chunk: string[], target: Block[]) => {
    let para: string[] = [];
    let first = true;
    const flushPara = () => {
      const joined = para.join(' ').replace(/\s+/g, ' ').trim();
      if (joined) {
        target.push(block(first && target.length === 0 ? 'lead' : 'p', joined));
        first = false;
      }
      para = [];
    };
    for (const line of chunk) {
      const t = line.trim();
      if (!t || /^[-*_]{3,}$/.test(t)) {
        flushPara();
        if (/^[-*_]{3,}$/.test(t)) target.push(block('divider', ''));
      } else if (t.startsWith('> ')) {
        flushPara();
        target.push(block('quote', t.slice(2).trim()));
      } else {
        para.push(t);
      }
    }
    flushPara();
  };

  if (chapterStarts.length > 0) {
    const pre = lines.slice(0, chapterStarts[0]);
    const hasPre = pre.join('').trim().length > 0;
    chapterStarts.forEach((start, idx) => {
      const end = idx + 1 < chapterStarts.length ? chapterStarts[idx + 1] : lines.length;
      const title = lines[start].trim();
      const body = lines.slice(start + 1, end);
      const blocks: Block[] = [block('kicker', `Chapter ${idx + 1}`), block('h1', title)];
      pushParagraphs(body, blocks);
      sections.push({ id: `sec-${idx}`, title, blocks });
    });
    if (hasPre) {
      const preBlocks: Block[] = [];
      pushParagraphs(pre, preBlocks);
      if (preBlocks.length) sections.unshift({ id: 'sec-pre', title: fallbackTitle, blocks: preBlocks });
    }
  } else {
    const blocks: Block[] = [];
    pushParagraphs(lines, blocks);
    sections.push({ id: 'sec-0', title: fallbackTitle, blocks });
  }
  if (!sections.length) throw new Error('There is no readable text in this file.');
  return { title: detectedTitle, sections };
}

/** Convert a user-pasted page to a flowing note. */
export function parsePastedText(raw: string, title: string): Section[] {
  const text = raw.replace(/\r\n?/g, '\n').trim();
  const { sections } = parseTextDocument(text, 'txt', title || 'Pasted page');
  // Pasted notes flow best without synthetic chapter headings.
  if (sections.length === 1) {
    return sections.map((s, i) => ({
      id: `paste-${i}`,
      title: title || 'Pasted page',
      blocks: s.blocks.map((blk, idx) => ({
        type: idx === 0 && blk.type === 'lead' ? 'lead' : blk.type,
        text: blk.text,
      })),
    }));
  }
  return sections;
}

// ---------------------------------------------------------------------------
// EPUB
// ---------------------------------------------------------------------------

function resolveHref(baseDir: string, href: string): string {
  const clean = href.split('#')[0];
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    /* keep as-is */
  }
  const parts = `${baseDir}/${decoded}`.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function dirName(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

function normalizeSpace(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function inlineText(el: Element): string {
  return normalizeSpace(el.textContent || '');
}

const SKIP_TAGS = new Set(['script', 'style', 'svg', 'nav', 'head', 'noscript', 'template', 'audio', 'video', 'canvas']);
const WRAP_TAGS = new Set([
  'div',
  'section',
  'article',
  'main',
  'header',
  'footer',
  'aside',
  'body',
  'figure',
  'figcaption',
  'details',
  'summary',
]);
const HEADING_MAP: Record<string, BlockType> = {
  h1: 'h2',
  h2: 'h2',
  h3: 'h3',
  h4: 'h3',
  h5: 'h3',
  h6: 'h3',
};

function walkEpubBody(root: Element, out: Block[]): void {
  for (const node of Array.from(root.children)) {
    const tag = node.tagName.toLowerCase();
    if (SKIP_TAGS.has(tag)) continue;
    if (tag in HEADING_MAP) {
      const text = inlineText(node);
      if (text) out.push(block(HEADING_MAP[tag], text));
      continue;
    }
    if (tag === 'p') {
      const text = inlineText(node);
      if (text) out.push(block(out.length === 0 ? 'lead' : 'p', text));
      continue;
    }
    if (tag === 'blockquote') {
      const text = inlineText(node);
      if (text) out.push(block('quote', text));
      continue;
    }
    if (tag === 'pre') {
      const text = (node.textContent || '').trim();
      if (text) out.push(block('p', text));
      continue;
    }
    if (tag === 'hr') {
      out.push(block('divider', ''));
      continue;
    }
    if (tag === 'ul' || tag === 'ol') {
      const items: string[] = [];
      const collect = (list: Element) => {
        for (const li of Array.from(list.children)) {
          if (li.tagName.toLowerCase() !== 'li') continue;
          // Avoid duplicating nested lists in the parent item text.
          const clone = li.cloneNode(true) as Element;
          clone.querySelectorAll('ul, ol').forEach((n) => n.remove());
          const text = inlineText(clone);
          if (text) items.push(text);
          li.querySelectorAll(':scope > ul, :scope > ol').forEach((nested) => collect(nested));
        }
      };
      collect(node);
      if (items.length) out.push(block('list', items.join('\n')));
      continue;
    }
    if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr'));
      for (const row of rows) {
        const text = normalizeSpace(
          Array.from(row.querySelectorAll('th, td'))
            .map((c) => inlineText(c))
            .filter(Boolean)
            .join('  ·  '),
        );
        if (text) out.push(block('p', text));
      }
      continue;
    }
    if (tag === 'img') {
      continue;
    }
    if (WRAP_TAGS.has(tag)) {
      // If a wrapper has no block-level children, treat its whole text as a paragraph.
      const hasBlockChild = !!node.querySelector('p, div, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, section, article');
      if (hasBlockChild) {
        if (tag === 'figcaption') {
          const text = inlineText(node);
          if (text) out.push(block('caption', text));
        } else {
          walkEpubBody(node, out);
        }
      } else {
        const text = inlineText(node);
        if (text) out.push(block(out.length === 0 ? 'lead' : 'p', text));
      }
    }
  }
}

function parseXml(text: string, mime: DOMParserSupportedType = 'application/xml'): Document {
  const doc = new DOMParser().parseFromString(text, mime);
  return doc;
}

function readNavTitles(navDoc: Document, navPath: string): Map<string, string> {
  const map = new Map<string, string>();
  const navs = Array.from(navDoc.querySelectorAll('nav'));
  const toc =
    navs.find((n) => (n.getAttribute('epub:type') || n.getAttribute('type') || '').includes('toc')) || navs[0];
  if (!toc) return map;
  const base = dirName(navPath);
  toc.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const label = inlineText(a);
    if (href && label) {
      const resolved = resolveHref(base, href);
      if (!map.has(resolved)) map.set(resolved, label);
    }
  });
  return map;
}

function readNcxTitles(ncxDoc: Document, ncxPath: string): Map<string, string> {
  const map = new Map<string, string>();
  const base = dirName(ncxPath);
  ncxDoc.querySelectorAll('navPoint').forEach((point) => {
    const label = normalizeSpace(point.querySelector('navLabel > text, navLabel text')?.textContent || '');
    const src = point.querySelector('content')?.getAttribute('src') || '';
    if (label && src) {
      const resolved = resolveHref(base, src);
      if (!map.has(resolved)) map.set(resolved, label);
    }
  });
  return map;
}

export async function makeImageThumb(blob: Blob, maxEdge = 520, quality = 0.82): Promise<string | undefined> {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return undefined;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export interface ParsedEpub {
  title?: string;
  author?: string;
  description?: string;
  sections: Section[];
  coverThumb?: string;
}

export async function parseEpub(buffer: ArrayBuffer, fallbackTitle: string): Promise<ParsedEpub> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('This EPUB file could not be opened. It may be damaged.');
  }

  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) throw new Error('This EPUB is missing its container file.');
  const containerDoc = parseXml(await containerFile.async('string'));
  const rootPath = containerDoc.querySelector('rootfile')?.getAttribute('full-path');
  if (!rootPath) throw new Error('This EPUB has no package document.');
  const opfFile = zip.file(rootPath);
  if (!opfFile) throw new Error('This EPUB package document is missing.');
  const opfDir = dirName(rootPath);
  const opfDoc = parseXml(await opfFile.async('string'));

  const firstTitle = Array.from(opfDoc.getElementsByTagName('*')).find((el) => el.localName === 'title');
  const authorEl = Array.from(opfDoc.getElementsByTagName('*')).find((el) => el.localName === 'creator');
  const descEl = Array.from(opfDoc.getElementsByTagName('*')).find((el) => el.localName === 'description');
  const finalTitle = normalizeSpace(firstTitle?.textContent || '') || fallbackTitle;
  const author = normalizeSpace(authorEl?.textContent || '') || undefined;
  const description = descEl?.textContent ? stripTags(descEl.textContent) : undefined;

  interface ManifestItem {
    id: string;
    href: string;
    path: string;
    mediaType: string;
    properties: string;
  }
  const manifest = new Map<string, ManifestItem>();
  Array.from(opfDoc.getElementsByTagName('*'))
    .filter((el) => el.localName === 'item')
    .forEach((el) => {
      const id = el.getAttribute('id') || '';
      const href = el.getAttribute('href') || '';
      if (!id || !href) return;
      manifest.set(id, {
        id,
        href,
        path: resolveHref(opfDir, href),
        mediaType: el.getAttribute('media-type') || '',
        properties: el.getAttribute('properties') || '',
      });
    });

  // Cover image.
  let coverThumb: string | undefined;
  let coverId = Array.from(manifest.values()).find((m) => m.properties.split(/\s+/).includes('cover-image'))?.id;
  if (!coverId) {
    const metaCover = Array.from(opfDoc.getElementsByTagName('*')).find(
      (el) => el.localName === 'meta' && (el.getAttribute('name') || '').toLowerCase() === 'cover',
    );
    coverId = metaCover?.getAttribute('content') || undefined;
  }
  if (!coverId) {
    coverId = Array.from(manifest.values()).find((m) => /cover/i.test(m.id) && m.mediaType.startsWith('image/'))?.id;
  }
  if (coverId) {
    const item = manifest.get(coverId);
    const file = item ? zip.file(item.path) : null;
    if (file) {
      try {
        coverThumb = await makeImageThumb(await file.async('blob'), 520, 0.82);
      } catch {
        coverThumb = undefined;
      }
    }
  }

  // Table of contents titles (EPUB3 nav first, then EPUB2 NCX).
  let tocTitles = new Map<string, string>();
  const navItem = Array.from(manifest.values()).find((m) => m.properties.split(/\s+/).includes('nav'));
  if (navItem) {
    const navFile = zip.file(navItem.path);
    if (navFile) {
      const navText = await navFile.async('string');
      tocTitles = readNavTitles(parseXml(navText, 'text/html'), navItem.path);
    }
  }
  if (!tocTitles.size) {
    const spineEl = Array.from(opfDoc.getElementsByTagName('*')).find((el) => el.localName === 'spine');
    const tocId = spineEl?.getAttribute('toc');
    const ncxItem =
      (tocId && manifest.get(tocId)) ||
      Array.from(manifest.values()).find((m) => m.mediaType === 'application/x-dtbncx+xml');
    const ncxFile = ncxItem ? zip.file(ncxItem.path) : null;
    if (ncxItem && ncxFile) {
      tocTitles = readNcxTitles(parseXml(await ncxFile.async('string')), ncxItem.path);
    }
  }

  // Spine reading order.
  const spineEl = Array.from(opfDoc.getElementsByTagName('*')).find((el) => el.localName === 'spine');
  const spineIds = Array.from(spineEl?.children || [])
    .filter((el) => el.localName === 'itemref')
    .map((el) => el.getAttribute('idref') || '')
    .filter(Boolean);

  const sections: Section[] = [];
  let idx = 0;
  for (const idref of spineIds) {
    const item = manifest.get(idref);
    if (!item || !/html|xml/.test(item.mediaType)) continue;
    const file = zip.file(item.path);
    if (!file) continue;
    const html = await file.async('string');
    let doc = parseXml(html, 'application/xhtml+xml');
    if (doc.querySelector('parsererror')) doc = parseXml(html, 'text/html');
    const body = doc.querySelector('body') || doc.documentElement;

    const rawBlocks: Block[] = [];
    walkEpubBody(body, rawBlocks);
    if (!rawBlocks.some((blk) => blk.text.trim().length > 0)) continue;

    const firstHeading = rawBlocks.find((blk) => blk.type === 'h2' || blk.type === 'h3');
    let secTitle = tocTitles.get(item.path) || firstHeading?.text || '';
    if (!secTitle) {
      const firstText = rawBlocks.find((blk) => blk.text.trim())?.text || `Section ${idx + 1}`;
      secTitle = firstText.split(/\s+/).slice(0, 8).join(' ');
    }
    // If the chapter body repeats its title as its first heading, don't show it twice.
    let cleaned = rawBlocks;
    if (firstHeading && normalizeSpace(firstHeading.text).toLowerCase() === normalizeSpace(secTitle).toLowerCase()) {
      let removed = false;
      cleaned = rawBlocks.filter((blk) => {
        if (!removed && blk === firstHeading) {
          removed = true;
          return false;
        }
        return true;
      });
    }
    // Collapse consecutive blank dividers and trim leading/trailing dividers.
    cleaned = cleaned.filter((blk, i, arr) => !(blk.type === 'divider' && (i === 0 || arr[i - 1]?.type === 'divider')));
    while (cleaned.length && cleaned[cleaned.length - 1].type === 'divider') cleaned.pop();
    if (!cleaned.length) continue;

    sections.push({
      id: `epub-${idx++}`,
      title: secTitle,
      blocks: [block('h1', secTitle), ...cleaned],
    });
  }

  if (!sections.length) throw new Error('No readable chapters were found in this EPUB.');
  return { title: finalTitle, author, description, sections, coverThumb };
}

function stripTags(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return normalizeSpace(doc.body.textContent || '');
}

export function coverTitleFromFile(file: File): string {
  return titleFromFilename(file.name);
}

// Re-export for places that need raw text reading.
export async function fileToText(file: File): Promise<string> {
  return file.text();
}

export { blobToDataUrl };
