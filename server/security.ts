import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const WORKSPACE_ROOT = path.join(os.tmpdir(), 'filemaster-pro-workspace');
export const UPLOAD_DIR = path.join(WORKSPACE_ROOT, 'uploads');
export const OUTPUT_DIR = path.join(WORKSPACE_ROOT, 'outputs');
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB cap
export const FILE_TTL_MS = 15 * 60 * 1000; // Auto-delete after 15 minutes
export const MAX_ARCHIVE_ENTRIES = 250;
export const MAX_ARCHIVE_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;

export function ensureWorkspaceDirs(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

export function resolveSafePath(baseDir: string, fileName: string): string {
  const safeBase = path.resolve(baseDir);
  const candidate = path.resolve(safeBase, path.basename(fileName));
  if (!candidate.startsWith(safeBase + path.sep)) {
    throw new Error('Invalid file path');
  }
  return candidate;
}

export function sanitizeOriginalName(name: string): string {
  const base = path.basename(name || 'file').replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_');
  const trimmed = base.replace(/^\.+/, '').trim();
  return (trimmed || 'file').slice(0, 140);
}

export function generateFileId(): string {
  return crypto.randomUUID();
}

export function getExtension(name: string): string {
  const parts = sanitizeOriginalName(name).split('.');
  if (parts.length < 2) return '';
  return parts[parts.length - 1].toLowerCase().replace(/[^a-z0-9]/g, '');
}

export interface SignatureResult {
  detectedMime: string;
  detectedExt: string;
  label: string;
}

export function sniffFileSignature(buffer: Buffer, fallbackExt: string): SignatureResult {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { detectedMime: 'image/png', detectedExt: 'png', label: 'PNG Image' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { detectedMime: 'image/jpeg', detectedExt: 'jpg', label: 'JPEG Image' };
  }
  if (buffer.length >= 6 && (buffer.subarray(0, 6).toString('ascii') === 'GIF87a' || buffer.subarray(0, 6).toString('ascii') === 'GIF89a')) {
    return { detectedMime: 'image/gif', detectedExt: 'gif', label: 'GIF Image' };
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { detectedMime: 'image/webp', detectedExt: 'webp', label: 'WEBP Image' };
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WAVE') {
    return { detectedMime: 'audio/wav', detectedExt: 'wav', label: 'WAV Audio' };
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'AVI ') {
    return { detectedMime: 'video/x-msvideo', detectedExt: 'avi', label: 'AVI Video' };
  }
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF') {
    return { detectedMime: 'application/pdf', detectedExt: 'pdf', label: 'PDF Document' };
  }
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'fLaC') {
    return { detectedMime: 'audio/flac', detectedExt: 'flac', label: 'FLAC Audio' };
  }
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    return { detectedMime: 'audio/ogg', detectedExt: 'ogg', label: 'OGG Audio' };
  }
  if (buffer.length >= 3 && (buffer.subarray(0, 3).toString('ascii') === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0))) {
    return { detectedMime: 'audio/mpeg', detectedExt: 'mp3', label: 'MP3 Audio' };
  }
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { detectedMime: 'video/webm', detectedExt: 'webm', label: 'WebM / Matroska' };
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii');
    if (brand.startsWith('qt')) {
      return { detectedMime: 'video/quicktime', detectedExt: 'mov', label: 'QuickTime MOV' };
    }
    if (brand.startsWith('heic') || brand.startsWith('heix') || brand.startsWith('mif1')) {
      return { detectedMime: 'image/heic', detectedExt: 'heic', label: 'HEIC Image' };
    }
    return { detectedMime: 'video/mp4', detectedExt: 'mp4', label: 'MP4 Video' };
  }
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05)) {
    const mapZip: Record<string, string> = {
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      odt: 'application/vnd.oasis.opendocument.text',
      ods: 'application/vnd.oasis.opendocument.spreadsheet',
      odp: 'application/vnd.oasis.opendocument.presentation',
      zip: 'application/zip',
    };
    return {
      detectedMime: mapZip[fallbackExt] || 'application/zip',
      detectedExt: fallbackExt || 'zip',
      label: `${(fallbackExt || 'ZIP').toUpperCase()} Archive/Document`,
    };
  }
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    return { detectedMime: 'application/gzip', detectedExt: 'gz', label: 'GZIP Archive' };
  }
  if (buffer.length >= 6 && buffer.subarray(0, 6).equals(Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]))) {
    return { detectedMime: 'application/x-7z-compressed', detectedExt: '7z', label: '7-Zip Archive' };
  }
  if (buffer.length >= 2 && buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return { detectedMime: 'image/bmp', detectedExt: 'bmp', label: 'BMP Image' };
  }
  if (buffer.length >= 4 && ((buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a) || (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[3] === 0x2a))) {
    return { detectedMime: 'image/tiff', detectedExt: 'tiff', label: 'TIFF Image' };
  }
  return { detectedMime: 'application/octet-stream', detectedExt: fallbackExt, label: 'Binary / Text File' };
}

export const BLOCKED_EXTENSIONS = new Set([
  'exe', 'dll', 'bat', 'cmd', 'sh', 'ps1', 'vbs', 'js', 'mjs', 'cjs', 'php', 'py', 'rb', 'jar', 'msi', 'com', 'scr',
]);

export function readMagicHeader(filePath: string, bytes = 32): Buffer {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(bytes);
    const bytesRead = fs.readSync(fd, buffer, 0, bytes, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

export function cleanupExpiredFiles(dir: string, maxAgeMs = FILE_TTL_MS): void {
  if (!fs.existsSync(dir)) return;
  const now = Date.now();
  for (const name of fs.readdirSync(dir)) {
    try {
      const fullPath = resolveSafePath(dir, name);
      const stat = fs.statSync(fullPath);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(fullPath);
      }
    } catch {
      // ignore individual unlink races
    }
  }
}
