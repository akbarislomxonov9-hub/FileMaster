import JSZip from 'jszip';

export interface ClientSignatureInfo {
  detectedMime: string;
  detectedExt: string;
  label: string;
  mismatchWarning?: string;
}

export async function sniffClientFileSignature(file: File): Promise<ClientSignatureInfo> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const slice = file.slice(0, 32);
  const buffer = await slice.arrayBuffer();
  const b = new Uint8Array(buffer);

  const startsWith = (bytes: number[]) =>
    b.length >= bytes.length && bytes.every((val, idx) => b[idx] === val);
  const ascii = (start: number, len: number) =>
    String.fromCharCode(...b.slice(start, Math.min(b.length, start + len)));

  let info: ClientSignatureInfo = {
    detectedMime: file.type || 'application/octet-stream',
    detectedExt: ext,
    label: file.type || ext.toUpperCase() || 'Unknown',
  };

  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    info = { detectedMime: 'image/png', detectedExt: 'png', label: 'PNG signature' };
  } else if (startsWith([0xff, 0xd8, 0xff])) {
    info = { detectedMime: 'image/jpeg', detectedExt: 'jpg', label: 'JPEG signature' };
  } else if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') {
    info = { detectedMime: 'image/gif', detectedExt: 'gif', label: 'GIF signature' };
  } else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    info = { detectedMime: 'image/webp', detectedExt: 'webp', label: 'WEBP signature' };
  } else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') {
    info = { detectedMime: 'audio/wav', detectedExt: 'wav', label: 'WAV/RIFF signature' };
  } else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'AVI ') {
    info = { detectedMime: 'video/x-msvideo', detectedExt: 'avi', label: 'AVI signature' };
  } else if (ascii(0, 4) === '%PDF') {
    info = { detectedMime: 'application/pdf', detectedExt: 'pdf', label: 'PDF signature' };
  } else if (ascii(0, 4) === 'fLaC') {
    info = { detectedMime: 'audio/flac', detectedExt: 'flac', label: 'FLAC signature' };
  } else if (ascii(0, 4) === 'OggS') {
    info = { detectedMime: 'audio/ogg', detectedExt: 'ogg', label: 'OGG signature' };
  } else if (ascii(0, 3) === 'ID3' || (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) {
    info = { detectedMime: 'audio/mpeg', detectedExt: 'mp3', label: 'MP3/ID3 signature' };
  } else if (startsWith([0x1a, 0x45, 0xdf, 0xa3])) {
    info = { detectedMime: 'video/webm', detectedExt: 'webm', label: 'WebM/Matroska signature' };
  } else if (ascii(4, 4) === 'ftyp') {
    const brand = ascii(8, 4);
    if (brand.startsWith('qt')) {
      info = { detectedMime: 'video/quicktime', detectedExt: 'mov', label: 'QuickTime MOV signature' };
    } else if (brand.startsWith('heic') || brand.startsWith('heix') || brand.startsWith('mif1')) {
      info = { detectedMime: 'image/heic', detectedExt: 'heic', label: 'HEIC signature' };
    } else {
      info = { detectedMime: 'video/mp4', detectedExt: 'mp4', label: 'MP4 ISO BMFF signature' };
    }
  } else if (startsWith([0x50, 0x4b, 0x03, 0x04])) {
    const zipSub = ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'zip'].includes(ext) ? ext : 'zip';
    info = {
      detectedMime: file.type || 'application/zip',
      detectedExt: zipSub,
      label: `ZIP/OOXML container (${zipSub.toUpperCase()})`,
    };
  } else if (startsWith([0x42, 0x4d])) {
    info = { detectedMime: 'image/bmp', detectedExt: 'bmp', label: 'BMP signature' };
  } else if (startsWith([0x1f, 0x8b])) {
    info = { detectedMime: 'application/gzip', detectedExt: 'gz', label: 'GZIP signature' };
  } else if (startsWith([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    info = { detectedMime: 'application/x-7z-compressed', detectedExt: '7z', label: '7-Zip signature' };
  }

  const normalizedExt = ext === 'jpeg' ? 'jpg' : ext;
  const normalizedDetected = info.detectedExt === 'jpeg' ? 'jpg' : info.detectedExt;
  if (
    normalizedExt &&
    normalizedDetected &&
    normalizedExt !== normalizedDetected &&
    !['svg', 'txt', 'csv', 'rtf', 'tar', 'xls', 'doc', 'ppt'].includes(normalizedExt)
  ) {
    info.mismatchWarning = `File extension (.${ext}) differs from detected signature (.${info.detectedExt}).`;
  }

  return info;
}

export interface PptxSlidePreview {
  slideNumber: number;
  title: string;
  paragraphs: string[];
}

export async function parsePptxSlides(file: File): Promise<PptxSlidePreview[]> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const slideKeys = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = Number.parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = Number.parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  const slides: PptxSlidePreview[] = [];
  const parser = new DOMParser();

  for (const key of slideKeys.slice(0, 60)) {
    const xmlStr = await zip.files[key].async('text');
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
    const pNodes = Array.from(xmlDoc.getElementsByTagName('a:p'));
    const lines: string[] = [];

    for (const p of pNodes) {
      const textNodes = Array.from(p.getElementsByTagName('a:t'));
      const text = textNodes.map((n) => n.textContent || '').join('').trim();
      if (text) lines.push(text);
    }

    const slideNum = Number.parseInt(key.match(/slide(\d+)\.xml/i)?.[1] || String(slides.length + 1), 10);
    slides.push({
      slideNumber: slideNum,
      title: lines[0] || `Slide ${slideNum}`,
      paragraphs: lines.slice(1),
    });
  }

  return slides;
}
