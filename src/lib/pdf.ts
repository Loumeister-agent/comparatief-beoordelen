// Pdf-bladen omzetten naar beelden met pdf.js. Alleen geladen als iemand een pdf kiest; alles komt uit de app zelf.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { MAX_SIDE, toJpeg } from './photos';

GlobalWorkerOptions.workerSrc = workerUrl;

// Kopieermachines gebruiken vaak JBIG2 of JPEG 2000; pdf.js leest die met deze bestanden. De licenties gaan mee.
const files = import.meta.glob<string>(
  ['/node_modules/pdfjs-dist/wasm/*.wasm', '/node_modules/pdfjs-dist/standard_fonts/*.{ttf,pfb}', '/node_modules/pdfjs-dist/{wasm,standard_fonts}/LICENSE*'],
  { query: '?url', import: 'default', eager: true },
);

class BundledFiles {
  async fetch({ filename }: { filename: string }) {
    const path = Object.keys(files).find(p => p.endsWith(`/${filename}`));
    if (!path) throw new Error(`Niet meegeleverd: ${filename}`);
    return new Uint8Array(await (await fetch(files[path])).arrayBuffer());
  }
}

export async function readPdf(file: File, onPage?: (page: number, total: number) => void): Promise<Blob[]> {
  const task = getDocument({
    data: await file.arrayBuffer(),
    WasmFactory: BundledFiles,
    StandardFontDataFactory: BundledFiles,
    useWorkerFetch: false,
    isEvalSupported: false,
  });
  try {
    const pdf = await task.promise;
    const pages: Blob[] = [];
    // Eén voor één: een groot blad kost tientallen MB werkgeheugen
    for (let n = 1; n <= pdf.numPages; n++) {
      onPage?.(n, pdf.numPages);
      const page = await pdf.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(width, height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      pages.push(await toJpeg(canvas));
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
