export type ConversionEngine = 'browser' | 'server-ffmpeg';

export type MediaCategory =
  | 'image'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'audio'
  | 'video'
  | 'archive'
  | 'unknown';

export interface TargetOption {
  format: string;
  engine: ConversionEngine;
  note?: string;
}

export const FORMAT_CATEGORIES: Record<string, MediaCategory> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  gif: 'image',
  bmp: 'image',
  tiff: 'image',
  tif: 'image',
  heic: 'image',
  svg: 'image',

  pdf: 'document',
  docx: 'document',
  doc: 'document',
  txt: 'document',
  rtf: 'document',
  odt: 'document',

  xlsx: 'spreadsheet',
  xls: 'spreadsheet',
  csv: 'spreadsheet',
  ods: 'spreadsheet',

  pptx: 'presentation',
  ppt: 'presentation',
  odp: 'presentation',

  mp3: 'audio',
  wav: 'audio',
  flac: 'audio',
  ogg: 'audio',

  mp4: 'video',
  webm: 'video',
  mov: 'video',
  avi: 'video',

  zip: 'archive',
  '7z': 'archive',
  tar: 'archive',
  gz: 'archive',
};

// Honest, technically verified conversion pairs (NO fake JPG->SVG or unsupported targets!)
export const CONVERSION_MATRIX: Record<string, TargetOption[]> = {
  png: [
    { format: 'jpg', engine: 'browser' },
    { format: 'webp', engine: 'browser' },
    { format: 'bmp', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],
  jpg: [
    { format: 'png', engine: 'browser' },
    { format: 'webp', engine: 'browser' },
    { format: 'bmp', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],
  jpeg: [
    { format: 'png', engine: 'browser' },
    { format: 'webp', engine: 'browser' },
    { format: 'bmp', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],
  webp: [
    { format: 'png', engine: 'browser' },
    { format: 'jpg', engine: 'browser' },
    { format: 'bmp', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],
  gif: [
    { format: 'png', engine: 'browser', note: 'First frame only (animation not preserved)' },
    { format: 'jpg', engine: 'browser', note: 'First frame only (animation not preserved)' },
    { format: 'webp', engine: 'browser', note: 'First frame only' },
  ],
  bmp: [
    { format: 'png', engine: 'browser' },
    { format: 'jpg', engine: 'browser' },
    { format: 'webp', engine: 'browser' },
  ],
  svg: [
    { format: 'png', engine: 'browser' },
    { format: 'jpg', engine: 'browser' },
    { format: 'webp', engine: 'browser' },
  ],

  txt: [
    { format: 'pdf', engine: 'browser' },
    { format: 'docx', engine: 'browser' },
  ],
  docx: [
    { format: 'txt', engine: 'browser' },
    { format: 'pdf', engine: 'browser', note: 'Basic layout export; complex styling may simplify' },
  ],
  pdf: [
    { format: 'txt', engine: 'browser', note: 'Extracts embedded text; scanned PDFs require OCR' },
  ],
  rtf: [
    { format: 'txt', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],

  xlsx: [
    { format: 'csv', engine: 'browser' },
    { format: 'ods', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],
  xls: [
    { format: 'xlsx', engine: 'browser' },
    { format: 'csv', engine: 'browser' },
    { format: 'ods', engine: 'browser' },
  ],
  csv: [
    { format: 'xlsx', engine: 'browser' },
    { format: 'ods', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],
  ods: [
    { format: 'xlsx', engine: 'browser' },
    { format: 'csv', engine: 'browser' },
    { format: 'pdf', engine: 'browser' },
  ],

  mp3: [
    { format: 'wav', engine: 'server-ffmpeg' },
    { format: 'ogg', engine: 'server-ffmpeg' },
    { format: 'flac', engine: 'server-ffmpeg' },
  ],
  wav: [
    { format: 'mp3', engine: 'server-ffmpeg' },
    { format: 'flac', engine: 'server-ffmpeg' },
    { format: 'ogg', engine: 'server-ffmpeg' },
  ],
  flac: [
    { format: 'mp3', engine: 'server-ffmpeg' },
    { format: 'wav', engine: 'server-ffmpeg' },
    { format: 'ogg', engine: 'server-ffmpeg' },
  ],
  ogg: [
    { format: 'mp3', engine: 'server-ffmpeg' },
    { format: 'wav', engine: 'server-ffmpeg' },
    { format: 'flac', engine: 'server-ffmpeg' },
  ],

  mov: [
    { format: 'mp4', engine: 'server-ffmpeg' },
    { format: 'webm', engine: 'server-ffmpeg' },
  ],
  avi: [
    { format: 'mp4', engine: 'server-ffmpeg' },
    { format: 'webm', engine: 'server-ffmpeg' },
  ],
  webm: [
    { format: 'mp4', engine: 'server-ffmpeg' },
  ],
  mp4: [
    { format: 'webm', engine: 'server-ffmpeg' },
    { format: 'mp3', engine: 'server-ffmpeg' },
    { format: 'wav', engine: 'server-ffmpeg' },
  ],
};

// Formats recognized for explanation when LibreOffice/libheif/libtiff is needed
export const SERVER_ENGINE_NOTES: Record<string, string> = {
  heic: 'HEIC decoding requires native libheif/Pillow support on a Python FastAPI server.',
  tiff: 'Multi-page TIFF decoding requires server-side Pillow/OpenCV processing.',
  tif: 'Multi-page TIFF decoding requires server-side Pillow/OpenCV processing.',
  doc: 'Legacy .DOC conversion requires LibreOffice headless on the server.',
  odt: 'ODT layout conversion requires LibreOffice headless on the server.',
  pptx: 'PPTX visual slide export requires LibreOffice headless (outline preview is available in the Viewer).',
  ppt: 'Legacy .PPT conversion requires LibreOffice headless on the server.',
  odp: 'ODP presentation conversion requires LibreOffice headless on the server.',
  '7z': '7-Zip archive extraction/creation requires 7z CLI on the server.',
};

export function getNormalizedExtension(fileName: string): string {
  const parts = fileName.split('.');
  if (parts.length < 2) return '';
  return parts[parts.length - 1].toLowerCase().trim();
}

export function getFileCategory(fileName: string): MediaCategory {
  const ext = getNormalizedExtension(fileName);
  return FORMAT_CATEGORIES[ext] || 'unknown';
}

export function getTargetOptions(sourceExt: string): TargetOption[] {
  return CONVERSION_MATRIX[sourceExt.toLowerCase()] || [];
}

export const MAX_CLIENT_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB
