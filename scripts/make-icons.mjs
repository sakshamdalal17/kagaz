// Generates Kagaz's PWA icons with zero native dependencies: the logo mark is
// rasterised from vector shapes (supersampled for smooth edges) and written as
// PNG using only Node's zlib.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------------------
// PNG encoding
// ---------------------------------------------------------------------------

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Vector shapes in the logo's 48-unit coordinate space
// ---------------------------------------------------------------------------

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

const C = {
  terracotta: rgb('#BF5738'),
  stroke: rgb('#8F3B22'),
  pageLeft: rgb('#F7EBD5'),
  pageRight: rgb('#F1DCB9'),
  lines: rgb('#BF5738'),
  gold: rgb('#E8B75D'),
};

function insideRoundRect(x, y, rx0, ry0, w, h, r) {
  if (x < rx0 || y < ry0 || x > rx0 + w || y > ry0 + h) return false;
  const cx = Math.min(Math.max(x, rx0 + r), rx0 + w - r);
  const cy = Math.min(Math.max(y, ry0 + r), ry0 + h - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function cubicYAtX(p0, p1, p2, p3, x) {
  // x is monotonic along these curves, so a binary search on t is safe.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 22; i++) {
    const t = (lo + hi) / 2;
    const mt = 1 - t;
    const bx = mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0];
    if (bx < x) lo = t;
    else hi = t;
  }
  const t = (lo + hi) / 2;
  const mt = 1 - t;
  return mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1];
}

const LEFT_TOP = [[11.5, 15.5], [15.6, 13.6], [20.0, 13.9], [23.8, 16.3]];
const LEFT_BOTTOM = [[11.5, 34.7], [15.6, 32.8], [20.0, 33.1], [23.8, 35.5]];
const RIGHT_TOP = [[24.2, 16.3], [28.0, 13.9], [32.4, 13.6], [36.5, 15.5]];
const RIGHT_BOTTOM = [[24.2, 35.5], [28.3, 33.6], [32.7, 33.9], [36.5, 34.7]];

function insideLeftPage(x, y) {
  if (x < 11.5 || x > 23.8) return false;
  return y >= cubicYAtX(...LEFT_TOP, x) && y <= cubicYAtX(...LEFT_BOTTOM, x);
}

function insideRightPage(x, y) {
  if (x < 24.2 || x > 36.5) return false;
  return y >= cubicYAtX(...RIGHT_TOP, x) && y <= cubicYAtX(...RIGHT_BOTTOM, x);
}

function insideCapsule(x, y, ax, ay, bx, by, half) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = x - ax;
  const wy = y - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? Math.min(1, Math.max(0, (wx * vx + wy * vy) / len2)) : 0;
  const dx = wx - vx * t;
  const dy = wy - vy * t;
  return dx * dx + dy * dy <= half * half;
}

const LINES = [
  [15.5, 21.4, 20.4, 21.5],
  [15.5, 25.2, 20.4, 25.3],
  [27.7, 21.6, 32.7, 21.7],
  [27.7, 25.4, 32.7, 25.5],
];

// Accumulates premultiplied colour for one sample point in 48-space.
function samplePlate(x, y, opaquePlate) {
  const inOuter = insideRoundRect(x, y, 0, 0, 48, 48, 14);
  if (!inOuter) return opaquePlate ? [C.terracotta[0], C.terracotta[1], C.terracotta[2], 255] : [0, 0, 0, 0];
  const inInner = insideRoundRect(x, y, 2, 2, 44, 44, 12);
  const [br, bg, bb] = C.terracotta;
  if (inInner) return [br, bg, bb, 255];
  // 2px ring stroke: #8F3B22 at 35% over the terracotta plate.
  const a = 0.35;
  return [C.stroke[0] * a + br * (1 - a), C.stroke[1] * a + bg * (1 - a), C.stroke[2] * a + bb * (1 - a), 255];
}

function sampleContent(x, y) {
  // Returns premultiplied colour + alpha, or null when nothing is drawn.
  if (insideLeftPage(x, y)) return [C.pageLeft[0], C.pageLeft[1], C.pageLeft[2], 255];
  if (insideRightPage(x, y)) return [C.pageRight[0], C.pageRight[1], C.pageRight[2], 255];
  if (insideCapsule(x, y, 24, 16.5, 24, 35.5, 0.7)) return [C.lines[0], C.lines[1], C.lines[2], 255];
  for (const [ax, ay, bx, by] of LINES) {
    if (insideCapsule(x, y, ax, ay, bx, by, 0.65)) {
      const a = 0.8;
      return [C.lines[0] * a, C.lines[1] * a, C.lines[2] * a, 255 * a];
    }
  }
  const dx = x - 35.2;
  const dy = y - 12.8;
  if (dx * dx + dy * dy <= 3.1 * 3.1) return [C.gold[0], C.gold[1], C.gold[2], 255];
  return null;
}

function over(dst, src) {
  // premultiplied "source over"
  const sa = src[3] / 255;
  const inv = 1 - sa;
  dst[0] = src[0] + dst[0] * inv;
  dst[1] = src[1] + dst[1] * inv;
  dst[2] = src[2] + dst[2] * inv;
  dst[3] = src[3] + dst[3] * inv;
}

function samplePoint(x, y, maskable) {
  if (!maskable) {
    const out = samplePlate(x, y, false);
    const content = sampleContent(x, y);
    if (content) over(out, content);
    return out;
  }
  // Maskable: full-bleed terracotta background, content scaled into the safe zone.
  const out = [C.terracotta[0], C.terracotta[1], C.terracotta[2], 255];
  const sx = (x - 24) / 0.72 + 24;
  const sy = (y - 24) / 0.72 + 24;
  const plate = samplePlate(sx, sy, true);
  // The scaled plate's rounded corners blend into the full-bleed background.
  out[0] = plate[0];
  out[1] = plate[1];
  out[2] = plate[2];
  const content = sampleContent(sx, sy);
  if (content) over(out, content);
  return out;
}

function renderIcon(size, maskable) {
  const SS = 6;
  const rgba = Buffer.alloc(size * size * 4);
  const inv = 48 / size;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) * inv;
          const y = (py + (sy + 0.5) / SS) * inv;
          const s = samplePoint(x, y, maskable);
          r += s[0];
          g += s[1];
          b += s[2];
          a += s[3];
        }
      }
      const n = SS * SS;
      const aOut = a / n;
      const idx = (py * size + px) * 4;
      if (aOut > 0.5) {
        // r/g/b are premultiplied sums; un-premultiply by the summed alpha.
        rgba[idx] = Math.round(Math.min(255, (255 * r) / a));
        rgba[idx + 1] = Math.round(Math.min(255, (255 * g) / a));
        rgba[idx + 2] = Math.round(Math.min(255, (255 * b) / a));
        rgba[idx + 3] = Math.round(Math.min(255, aOut));
      }
    }
  }
  return rgba;
}

function writeIcon(name, size, maskable) {
  const started = Date.now();
  const rgba = renderIcon(size, maskable);
  const png = encodePng(size, size, rgba);
  const file = path.join(outDir, name);
  fs.writeFileSync(file, png);
  console.log(`  ${name} — ${size}×${size}, ${(png.length / 1024).toFixed(1)} KB (${Date.now() - started} ms)`);
}

console.log('Drawing Kagaz icons…');
writeIcon('icon-192.png', 192, false);
writeIcon('icon-512.png', 512, false);
writeIcon('icon-maskable-512.png', 512, true);

// Hand-tuned favicon mirroring the in-app LogoMark.
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none">
  <rect x="1" y="1" width="46" height="46" rx="13" fill="#BF5738"/>
  <rect x="1" y="1" width="46" height="46" rx="13" stroke="#8F3B22" stroke-opacity=".35" stroke-width="2"/>
  <path d="M11.5 15.5c4.1-1.9 8.5-1.6 12.3.8v19.2c-3.8-2.4-8.2-2.7-12.3-.8V15.5Z" fill="#F7EBD5"/>
  <path d="M24.2 16.3c3.8-2.4 8.2-2.7 12.3-.8v19.2c-4.1-1.9-8.5-1.6-12.3.8V16.3Z" fill="#F1DCB9"/>
  <path d="M24 16.5v19" stroke="#BF5738" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M15.5 21.4c1.7-.4 3.3-.4 4.9.1M15.5 25.2c1.7-.4 3.3-.4 4.9.1M27.7 21.6c1.7-.5 3.4-.4 5 .1M27.7 25.4c1.7-.5 3.4-.4 5 .1" stroke="#BF5738" stroke-width="1.3" stroke-linecap="round" opacity=".8"/>
  <circle cx="35.2" cy="12.8" r="3.1" fill="#E8B75D"/>
</svg>
`;
fs.writeFileSync(path.join(outDir, 'favicon.svg'), favicon);
console.log('  favicon.svg');
console.log('Done.');
