// Generates Kagaz's Android launcher icons (adaptive foreground + legacy) and
// splash screens with zero native dependencies. Run after `npx cap add android`:
//   node scripts/make-android-icons.mjs
// The logo mark is rasterised from the same vector shapes as the PWA icons
// (scripts/make-icons.mjs) and written as PNG using only Node's zlib.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const resDir = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
if (!fs.existsSync(resDir)) {
  console.error('android/ project not found. Run `npx cap add android` first.');
  process.exit(1);
}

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
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Vector shapes in the logo's 48-unit coordinate space (mirrors make-icons.mjs)
// ---------------------------------------------------------------------------

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const C = {
  terracotta: rgb('#BF5738'),
  stroke: rgb('#8F3B22'),
  pageLeft: rgb('#F7EBD5'),
  pageRight: rgb('#F1DCB9'),
  lines: rgb('#BF5738'),
  gold: rgb('#E8B75D'),
  cream: [0xf3, 0xee, 0xe4],
};

function insideRoundRect(x, y, rx0, ry0, w, h, r) {
  if (x < rx0 || y < ry0 || x > rx0 + w || y > ry0 + h) return false;
  const cx = Math.min(Math.max(x, rx0 + r), rx0 + w - r);
  const cy = Math.min(Math.max(y, ry0 + r), ry0 + h - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function insideCircle(x, y, cx, cy, r) {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function cubicYAtX(p0, p1, p2, p3, x) {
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

/** Book mark in 48-space, shifted down slightly so it sits centred on 24,24. */
function sampleContent(x, y) {
  const cy = y - 1.2;
  if (insideLeftPage(x, cy)) return [C.pageLeft[0], C.pageLeft[1], C.pageLeft[2], 255];
  if (insideRightPage(x, cy)) return [C.pageRight[0], C.pageRight[1], C.pageRight[2], 255];
  if (insideCapsule(x, cy, 24, 16.5, 24, 35.5, 0.85)) return [C.lines[0], C.lines[1], C.lines[2], 255];
  for (const [ax, ay, bx, by] of LINES) {
    if (insideCapsule(x, cy, ax, ay, bx, by, 0.8)) {
      const a = 0.8;
      return [C.lines[0] * a, C.lines[1] * a, C.lines[2] * a, 255 * a];
    }
  }
  if (insideCircle(x, cy, 35.2, 12.8, 3.5)) return [C.gold[0], C.gold[1], C.gold[2], 255];
  return null;
}

function over(dst, src) {
  const sa = src[3] / 255;
  const inv = 1 - sa;
  dst[0] = src[0] + dst[0] * inv;
  dst[1] = src[1] + dst[1] * inv;
  dst[2] = src[2] + dst[2] * inv;
  dst[3] = src[3] + dst[3] * inv;
}

/** Rasterises a square RGBA tile given a sampler (x, y in 48-space) -> [r,g,b,a] premultiplied. */
function raster(size, sampler, SS = 4) {
  const tile = Buffer.alloc(size * size * 4);
  const inv = 48 / size;
  const n = SS * SS;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const s = sampler((px + (sx + 0.5) / SS) * inv, (py + (sy + 0.5) / SS) * inv);
          r += s[0];
          g += s[1];
          b += s[2];
          a += s[3];
        }
      }
      const aOut = a / n;
      const idx = (py * size + px) * 4;
      tile[idx + 3] = Math.round(Math.min(255, aOut));
      if (aOut > 0.5) {
        // r/g/b are premultiplied sums; un-premultiply by the summed alpha.
        tile[idx] = Math.round(Math.min(255, (255 * r) / a));
        tile[idx + 1] = Math.round(Math.min(255, (255 * g) / a));
        tile[idx + 2] = Math.round(Math.min(255, (255 * b) / a));
      }
    }
  }
  return tile;
}

/** Full rounded-square plate icon (legacy launcher). */
function samplePlate(x, y) {
  if (!insideRoundRect(x, y, 0, 0, 48, 48, 14)) return [0, 0, 0, 0];
  const [br, bg, bb] = C.terracotta;
  const out = [br, bg, bb, 255];
  if (!insideRoundRect(x, y, 2, 2, 44, 44, 12)) {
    const a = 0.35;
    out[0] = C.stroke[0] * a + br * (1 - a);
    out[1] = C.stroke[1] * a + bg * (1 - a);
    out[2] = C.stroke[2] * a + bb * (1 - a);
  }
  const content = sampleContent(x, y);
  if (content) over(out, content);
  return out;
}

/** Legacy round icon: circular plate with the mark scaled slightly inward. */
function sampleRound(x, y) {
  if (!insideCircle(x, y, 24, 24, 24)) return [0, 0, 0, 0];
  const out = [C.terracotta[0], C.terracotta[1], C.terracotta[2], 255];
  const sx = (x - 24) / 0.84 + 24;
  const sy = (y - 24) / 0.84 + 24;
  const content = sampleContent(sx, sy);
  if (content) over(out, content);
  return out;
}

/** Adaptive-icon foreground: transparent, mark inside the 66dp safe zone. */
function sampleForeground(x, y) {
  const content = sampleContent(x, y);
  return content || [0, 0, 0, 0];
}

function write(file, png) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png);
}

// ---------------------------------------------------------------------------
// Launcher icons
// ---------------------------------------------------------------------------

const DENSITIES = [
  ['mdpi', 1],
  ['hdpi', 1.5],
  ['xhdpi', 2],
  ['xxhdpi', 3],
  ['xxxhdpi', 4],
];

console.log('Drawing Kagaz Android icons…');
for (const [density, scale] of DENSITIES) {
  const dir = path.join(resDir, `mipmap-${density}`);
  const legacy = Math.round(48 * scale);
  const fg = Math.round(108 * scale);
  write(path.join(dir, 'ic_launcher.png'), encodePng(legacy, legacy, raster(legacy, samplePlate)));
  write(path.join(dir, 'ic_launcher_round.png'), encodePng(legacy, legacy, raster(legacy, sampleRound)));
  write(path.join(dir, 'ic_launcher_foreground.png'), encodePng(fg, fg, raster(fg, sampleForeground, 3)));
  console.log(`  mipmap-${density}: legacy ${legacy}px, foreground ${fg}px`);
}

// Adaptive icon background colour.
write(
  path.join(resDir, 'values', 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#BF5738</color>
</resources>
`,
);

// Adaptive icon XML: viewport must match the 108dp canvas so the safe zone is honoured.
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
write(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptive);
write(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptive);

// ---------------------------------------------------------------------------
// Splash screens: warm cream paper with the Kagaz mark in the middle.
// ---------------------------------------------------------------------------

function makeSplash(w, h) {
  const buf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = C.cream[0];
    buf[i * 4 + 1] = C.cream[1];
    buf[i * 4 + 2] = C.cream[2];
    buf[i * 4 + 3] = 255;
  }
  const icon = Math.max(72, Math.round(Math.min(w, h) * 0.3));
  const tile = raster(icon, samplePlate, 3);
  const ox = Math.floor((w - icon) / 2);
  const oy = Math.floor((h - icon) / 2);
  for (let y = 0; y < icon; y++) {
    for (let x = 0; x < icon; x++) {
      const s = (y * icon + x) * 4;
      const a = tile[s + 3] / 255;
      if (a <= 0) continue;
      const d = ((oy + y) * w + ox + x) * 4;
      buf[d] = Math.round(tile[s] * a + buf[d] * (1 - a));
      buf[d + 1] = Math.round(tile[s + 1] * a + buf[d + 1] * (1 - a));
      buf[d + 2] = Math.round(tile[s + 2] * a + buf[d + 2] * (1 - a));
      buf[d + 3] = 255;
    }
  }
  return encodePng(w, h, buf);
}

for (const dir of fs.readdirSync(resDir)) {
  if (!/^drawable/.test(dir)) continue;
  const file = path.join(resDir, dir, 'splash.png');
  if (!fs.existsSync(file)) continue;
  const old = fs.readFileSync(file);
  const w = old.readUInt32BE(16);
  const h = old.readUInt32BE(20);
  if (w < 64 || h < 64 || w > 4000 || h > 4000) continue;
  write(file, makeSplash(w, h));
  console.log(`  ${dir}/splash.png ${w}×${h}`);
}

console.log('Done.');
