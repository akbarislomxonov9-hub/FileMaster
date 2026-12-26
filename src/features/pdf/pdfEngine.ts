import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfPageItem {
  id: string;
  sourceIndex: number; // index into loaded sources array
  originalPageIndex: number; // 0-based page index within source PDF
  rotation: number; // 0 | 90 | 180 | 270 added rotation
  selected: boolean;
  thumbUrl?: string;
}

export type PdfAnnotationType =
  | 'text'
  | 'highlight'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'note'
  | 'draw'
  | 'signature';

export interface PdfAnnotation {
  id: string;
  pageId: string;
  type: PdfAnnotationType;
  x: number; // normalized 0..1 of page width
  y: number; // normalized 0..1 from top of page
  w: number; // normalized width
  h: number; // normalized height
  color: string; // hex #rrggbb
  opacity: number; // 0.1..1
  strokeWidth: number;
  text?: string;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
  points?: Array<{ x: number; y: number }>; // normalized 0..1 for draw/signature
}

export interface PdfMetadataSummary {
  title?: string;
  author?: string;
  subject?: string;
  creator?: string;
  producer?: string;
  keywords?: string;
  creationDate?: string;
  modificationDate?: string;
  pageCount: number;
  isEncrypted?: boolean;
}

function hexToRgb01(hex: string) {
  const clean = hex.replace('#', '').padEnd(6, '0');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0
  );
}

export async function inspectPdfMetadata(
  bytes: ArrayBuffer,
  password?: string
): Promise<{ meta: PdfMetadataSummary; fonts: string[] }> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(0), password });
  const pdf = await loadingTask.promise;
  const infoWrap = await pdf.getMetadata().catch(() => null);
  const info = (infoWrap?.info || {}) as Record<string, unknown>;

  const fontNames = new Set<string>();
  const samplePages = Math.min(pdf.numPages, 8);
  for (let p = 1; p <= samplePages; p++) {
    const page = await pdf.getPage(p);
    await page.getOperatorList().catch(() => null);
    const commonObjs = page.commonObjs as unknown as {
      _objs?: Record<string, { data?: { name?: string } }>;
    };
    if (commonObjs?._objs) {
      for (const obj of Object.values(commonObjs._objs)) {
        const name = obj?.data?.name;
        if (typeof name === 'string' && name.trim()) {
          fontNames.add(name.replace(/^[A-Z]{6}\+/, ''));
        }
      }
    }
  }

  return {
    meta: {
      title: typeof info.Title === 'string' ? info.Title : undefined,
      author: typeof info.Author === 'string' ? info.Author : undefined,
      subject: typeof info.Subject === 'string' ? info.Subject : undefined,
      creator: typeof info.Creator === 'string' ? info.Creator : undefined,
      producer: typeof info.Producer === 'string' ? info.Producer : undefined,
      keywords: typeof info.Keywords === 'string' ? info.Keywords : undefined,
      creationDate: typeof info.CreationDate === 'string' ? info.CreationDate : undefined,
      modificationDate: typeof info.ModDate === 'string' ? info.ModDate : undefined,
      pageCount: pdf.numPages,
    },
    fonts: Array.from(fontNames).sort(),
  };
}

export async function renderPdfPageThumbnail(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber1Based: number,
  targetScale = 0.24
): Promise<string> {
  const page = await pdfDoc.getPage(pageNumber1Based);
  const vp = page.getViewport({ scale: targetScale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
  return canvas.toDataURL('image/jpeg', 0.7);
}

export async function renderPdfPageToBlob(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  pageNumber1Based: number,
  format: 'png' | 'jpg',
  scale = 2,
  quality = 0.9
): Promise<Blob> {
  const page = await pdfDoc.getPage(pageNumber1Based);
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');
  if (format === 'jpg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to render PDF page image.'))),
      format === 'png' ? 'image/png' : 'image/jpeg',
      format === 'jpg' ? quality : undefined
    );
  });
}

export async function buildEditedPdf(params: {
  sourceBuffers: ArrayBuffer[];
  pages: PdfPageItem[];
  annotations: PdfAnnotation[];
  useObjectStreams?: boolean;
}): Promise<Blob> {
  const loadedSources = await Promise.all(
    params.sourceBuffers.map((buf) => PDFDocument.load(buf.slice(0), { ignoreEncryption: false }))
  );

  const outPdf = await PDFDocument.create();
  const font = await outPdf.embedFont(StandardFonts.Helvetica);

  for (const item of params.pages) {
    const src = loadedSources[item.sourceIndex];
    if (!src) continue;
    const [copied] = await outPdf.copyPages(src, [item.originalPageIndex]);
    const existingRot = copied.getRotation().angle;
    copied.setRotation(degrees((existingRot + item.rotation) % 360));
    const page = outPdf.addPage(copied);

    const { width, height } = page.getSize();
    const pageAnns = params.annotations.filter((a) => a.pageId === item.id);

    for (const ann of pageAnns) {
      const col = hexToRgb01(ann.color);
      const px = ann.x * width;
      const pyFromBottom = height - ann.y * height;
      const pw = ann.w * width;
      const ph = ann.h * height;

      if (ann.type === 'text' || ann.type === 'note') {
        if (ann.type === 'note') {
          page.drawRectangle({
            x: px - 4,
            y: pyFromBottom - ph - 4,
            width: Math.max(90, pw),
            height: Math.max(28, ph + 8),
            color: rgb(1, 0.96, 0.65),
            opacity: 0.92,
            borderColor: rgb(0.85, 0.65, 0.1),
            borderWidth: 1,
          });
        }
        const safeText = (ann.text || '').replace(/[^\x20-\x7E\n]/g, '?');
        const fsSize = ann.fontSize || 14;
        page.drawText(safeText || 'Note', {
          x: px,
          y: pyFromBottom - fsSize,
          size: fsSize,
          font,
          color: ann.type === 'note' ? rgb(0.12, 0.12, 0.12) : col,
          opacity: ann.opacity,
        });
      } else if (ann.type === 'highlight') {
        page.drawRectangle({
          x: px,
          y: pyFromBottom - ph,
          width: Math.max(12, pw),
          height: Math.max(10, ph),
          color: col,
          opacity: Math.min(0.45, ann.opacity),
        });
      } else if (ann.type === 'rect') {
        page.drawRectangle({
          x: px,
          y: pyFromBottom - ph,
          width: Math.max(8, pw),
          height: Math.max(8, ph),
          borderColor: col,
          borderWidth: ann.strokeWidth,
          opacity: ann.opacity,
        });
      } else if (ann.type === 'circle') {
        page.drawEllipse({
          x: px + pw / 2,
          y: pyFromBottom - ph / 2,
          xScale: Math.max(4, pw / 2),
          yScale: Math.max(4, ph / 2),
          borderColor: col,
          borderWidth: ann.strokeWidth,
          opacity: ann.opacity,
        });
      } else if (ann.type === 'arrow') {
        page.drawLine({
          start: { x: px, y: pyFromBottom },
          end: { x: px + pw, y: pyFromBottom - ph },
          thickness: ann.strokeWidth,
          color: col,
          opacity: ann.opacity,
        });
      } else if ((ann.type === 'draw' || ann.type === 'signature') && ann.points && ann.points.length > 1) {
        for (let i = 1; i < ann.points.length; i++) {
          const prev = ann.points[i - 1];
          const curr = ann.points[i];
          page.drawLine({
            start: { x: prev.x * width, y: height - prev.y * height },
            end: { x: curr.x * width, y: height - curr.y * height },
            thickness: ann.strokeWidth,
            color: col,
            opacity: ann.opacity,
          });
        }
      }
    }
  }

  const saved = await outPdf.save({ useObjectStreams: params.useObjectStreams ?? true });
  return new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
}

export async function compressPdfByRasterizing(params: {
  sourceBuffers: ArrayBuffer[];
  pages: PdfPageItem[];
  quality: number; // 0.3..0.85
  scale: number; // 0.85..1.5
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const loadedPdfJs = await Promise.all(
    params.sourceBuffers.map((buf) => pdfjsLib.getDocument({ data: buf.slice(0) }).promise)
  );
  const outPdf = await PDFDocument.create();

  for (let i = 0; i < params.pages.length; i++) {
    const item = params.pages[i];
    const doc = loadedPdfJs[item.sourceIndex];
    if (!doc) continue;
    const blob = await renderPdfPageToBlob(
      doc,
      item.originalPageIndex + 1,
      'jpg',
      params.scale,
      params.quality
    );
    const imgBytes = await blob.arrayBuffer();
    const jpg = await outPdf.embedJpg(imgBytes);
    const page = outPdf.addPage([jpg.width, jpg.height]);
    page.drawImage(jpg, { x: 0, y: 0, width: jpg.width, height: jpg.height });
    if (item.rotation % 360 !== 0) {
      page.setRotation(degrees(item.rotation % 360));
    }
    params.onProgress?.(Math.round(((i + 1) / params.pages.length) * 100));
  }

  const bytes = await outPdf.save({ useObjectStreams: true });
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

export async function imagesToPdf(files: File[]): Promise<Blob> {
  const pdf = await PDFDocument.create();
  for (const file of files) {
    const buf = await file.arrayBuffer();
    const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    const embedded = isPng ? await pdf.embedPng(buf) : await pdf.embedJpg(buf);
    const page = pdf.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
  }
  const bytes = await pdf.save({ useObjectStreams: true });
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}
