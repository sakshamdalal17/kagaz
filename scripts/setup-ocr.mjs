// Copies Tesseract worker/core files and fetches the English model so OCR can
// run fully offline (web PWA + Android asset bundle).
import { createWriteStream, existsSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'tesseract');
const coreDir = join(out, 'core');
const langDir = join(out, 'lang');
mkdirSync(coreDir, { recursive: true });
mkdirSync(langDir, { recursive: true });

const tesseractDist = join(root, 'node_modules', 'tesseract.js', 'dist');
const coreSrc = join(root, 'node_modules', 'tesseract.js-core');

if (!existsSync(tesseractDist)) {
  console.log('[setup:ocr] Dependencies not installed yet — skipping OCR asset copy.');
  process.exit(0);
}

copyFileSync(join(tesseractDist, 'worker.min.js'), join(out, 'worker.min.js'));

// LSTM-only cores are selected by Tesseract depending on CPU features.
const cores = [
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
];
for (const file of cores) {
  const src = join(coreSrc, file);
  if (existsSync(src)) copyFileSync(src, join(coreDir, file));
}

const model = join(langDir, 'eng.traineddata.gz');
if (!existsSync(model) || statSync(model).size < 1_000_000) {
  const urls = [
    'https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz',
    'https://raw.githubusercontent.com/naptha/tessdata/gh-pages/4.0.0/eng.traineddata.gz',
  ];
  let ok = false;
  for (const url of urls) {
    try {
      console.log('[setup:ocr] Downloading English OCR model (~10 MB)…');
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(model));
      ok = true;
      break;
    } catch (err) {
      console.warn(`[setup:ocr] ${url} failed: ${err.message}`);
    }
  }
  if (!ok) console.warn('[setup:ocr] English OCR model not downloaded. Image OCR will need network or a re-run of npm run setup:ocr.');
}

console.log('[setup:ocr] OCR assets ready in public/tesseract');
