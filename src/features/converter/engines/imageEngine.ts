import DOMPurify from 'dompurify';
import { jsPDF } from 'jspdf';

export interface ImageConvertOptions {
  targetFormat: 'png' | 'jpg' | 'webp' | 'bmp' | 'pdf';
  quality: number; // 0.1 to 1.0
  backgroundColor: string; // used for non-alpha formats like JPG/BMP
  keepOriginalSize: boolean;
  width?: number;
  height?: number;
}

export interface ConvertedOutput {
  blob: Blob;
  fileName: string;
  width?: number;
  height?: number;
  warning?: string;
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover'],
  });
}

function encodeBmp24(imageData: ImageData): Blob {
  const { width, height, data } = imageData;
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // bottom-up
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true);
  view.setInt32(42, 2835, true);

  let offset = 54;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      view.setUint8(offset + x * 3, data[idx + 2]); // B
      view.setUint8(offset + x * 3 + 1, data[idx + 1]); // G
      view.setUint8(offset + x * 3 + 2, data[idx]); // R
    }
    offset += rowSize;
  }

  return new Blob([buffer], { type: 'image/bmp' });
}

async function loadImageElement(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  let url: string;
  if (isSvg) {
    const rawText = await file.text();
    const safeSvg = sanitizeSvgMarkup(rawText);
    const svgBlob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
    url = URL.createObjectURL(svgBlob);
  } else {
    url = URL.createObjectURL(file);
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image. The file may be corrupted or unsupported in this browser.'));
    };
    img.src = url;
  });
}

export async function convertImageFile(
  file: File,
  options: ImageConvertOptions,
  onProgress?: (pct: number) => void
): Promise<ConvertedOutput> {
  onProgress?.(15);
  const { img, revoke } = await loadImageElement(file);
  onProgress?.(45);

  try {
    const naturalW = img.naturalWidth || 1024;
    const naturalH = img.naturalHeight || 1024;
    const targetW =
      options.keepOriginalSize || !options.width ? naturalW : Math.max(16, Math.min(8192, options.width));
    const targetH =
      options.keepOriginalSize || !options.height
        ? Math.round((targetW / naturalW) * naturalH)
        : Math.max(16, Math.min(8192, options.height));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');

    const needsBackground =
      options.targetFormat === 'jpg' ||
      options.targetFormat === 'bmp' ||
      options.targetFormat === 'pdf';

    if (needsBackground) {
      ctx.fillStyle = options.backgroundColor || '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);
    onProgress?.(75);

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    const isGif = file.name.toLowerCase().endsWith('.gif');
    const warning = isGif
      ? 'Only the first frame of the GIF was exported; animation is not preserved.'
      : undefined;

    if (options.targetFormat === 'bmp') {
      const imageData = ctx.getImageData(0, 0, targetW, targetH);
      const blob = encodeBmp24(imageData);
      onProgress?.(100);
      return { blob, fileName: `${baseName}.bmp`, width: targetW, height: targetH, warning };
    }

    if (options.targetFormat === 'pdf') {
      const dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.5, options.quality));
      const orientation = targetW > targetH ? 'landscape' : 'portrait';
      const pdf = new jsPDF({
        orientation,
        unit: 'px',
        format: [targetW, targetH],
      });
      pdf.addImage(dataUrl, 'JPEG', 0, 0, targetW, targetH);
      const blob = pdf.output('blob');
      onProgress?.(100);
      return { blob, fileName: `${baseName}.pdf`, width: targetW, height: targetH, warning };
    }

    const mimeMap = {
      png: 'image/png',
      jpg: 'image/jpeg',
      webp: 'image/webp',
    };
    const mime = mimeMap[options.targetFormat];

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result) reject(new Error(`Failed to encode ${options.targetFormat.toUpperCase()}.`));
          else resolve(result);
        },
        mime,
        options.targetFormat === 'png' ? undefined : Math.max(0.1, Math.min(1, options.quality))
      );
    });

    onProgress?.(100);
    return {
      blob,
      fileName: `${baseName}.${options.targetFormat}`,
      width: targetW,
      height: targetH,
      warning,
    };
  } finally {
    revoke();
  }
}
