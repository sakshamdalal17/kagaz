export interface OcrProgress {
  progress: number;
  label: string;
}

function assetUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`, document.baseURI).href;
}

const STATUS_LABELS: Record<string, string> = {
  'loading tesseract core': 'Waking up the text reader',
  'initializing tesseract': 'Waking up the text reader',
  'loading language traineddata': 'Loading English vocabulary',
  'initializing api': 'Preparing the page',
  'recognizing text': 'Reading the image',
};

let ocrQueue: Promise<unknown> = Promise.resolve();

/**
 * Runs fully offline OCR against an image Blob using bundled Tesseract assets.
 * Jobs are serialized so two image imports never fight over the same worker assets.
 */
export function runOcr(blob: Blob, onProgress?: (p: OcrProgress) => void): Promise<string> {
  const job = ocrQueue.then(async () => {
    onProgress?.({ progress: 0.02, label: 'Preparing the page' });
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      workerPath: assetUrl('tesseract/worker.min.js'),
      corePath: assetUrl('tesseract/core'),
      langPath: assetUrl('tesseract/lang'),
      // A same-origin worker (instead of a blob: wrapper) stays inside the
      // service worker's scope, so precached OCR assets are served offline.
      workerBlobURL: false,
      gzip: true,
      logger: (m: { status?: string; progress?: number }) => {
        const status = m.status || '';
        const label = STATUS_LABELS[status] || 'Reading the image';
        const progress = typeof m.progress === 'number' ? m.progress : 0;
        onProgress?.({ progress: Math.max(0.02, Math.min(0.99, progress)), label });
      },
    });
    try {
      const result = await worker.recognize(blob);
      const text = (result.data.text || '')
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      onProgress?.({ progress: 1, label: 'Done' });
      return text;
    } finally {
      await worker.terminate().catch(() => undefined);
    }
  });
  ocrQueue = job.catch(() => undefined);
  return job;
}
