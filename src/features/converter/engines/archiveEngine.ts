import JSZip from 'jszip';

export const MAX_ARCHIVE_ENTRIES = 250;
export const MAX_ARCHIVE_TOTAL_BYTES = 150 * 1024 * 1024;

export interface ArchiveEntryInfo {
  path: string;
  name: string;
  ext: string;
  size: number;
  isDir: boolean;
  unsafePath?: boolean;
}

export function isPathUnsafe(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return true;
  const segments = normalized.split('/');
  return segments.some((seg) => seg === '..');
}

export async function createZipFromFiles(
  files: File[],
  zipName = 'filemaster-bundle.zip',
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  files.forEach((file) => {
    const safeName = file.name.replace(/[/\\:*?"<>|]+/g, '_');
    zip.file(safeName, file);
  });

  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => onProgress?.(Math.round(meta.percent))
  );
  return { blob, fileName: zipName };
}

export async function inspectZipArchive(file: File): Promise<{
  entries: ArchiveEntryInfo[];
  truncated: boolean;
  unsafeCount: number;
  zip: JSZip;
}> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const keys = Object.keys(zip.files);
  const entries: ArchiveEntryInfo[] = [];
  let unsafeCount = 0;
  let totalEstimated = 0;

  for (const key of keys.slice(0, MAX_ARCHIVE_ENTRIES)) {
    const obj = zip.files[key];
    const unsafe = isPathUnsafe(obj.name);
    if (unsafe) unsafeCount++;
    const cleanName = obj.name.split('/').filter(Boolean).pop() || obj.name;
    const ext = obj.dir ? '' : (cleanName.split('.').pop() || '').toUpperCase();
    // JSZip internal _data carries uncompressedSize when available
    const metaSize =
      (obj as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    totalEstimated += metaSize;

    entries.push({
      path: obj.name,
      name: cleanName,
      ext,
      size: metaSize,
      isDir: obj.dir,
      unsafePath: unsafe,
    });

    if (totalEstimated > MAX_ARCHIVE_TOTAL_BYTES) {
      break;
    }
  }

  return {
    entries,
    truncated: keys.length > MAX_ARCHIVE_ENTRIES || totalEstimated > MAX_ARCHIVE_TOTAL_BYTES,
    unsafeCount,
    zip,
  };
}

export async function extractZipEntrySafe(zip: JSZip, entryPath: string): Promise<Blob> {
  if (isPathUnsafe(entryPath)) {
    throw new Error('Blocked unsafe archive entry path.');
  }
  const fileObj = zip.file(entryPath);
  if (!fileObj) {
    throw new Error('Entry not found in archive.');
  }
  const blob = await fileObj.async('blob');
  if (blob.size > 50 * 1024 * 1024) {
    throw new Error('Single archive entry exceeds 50 MB safe extraction limit.');
  }
  return blob;
}

// Lightweight read-only TAR entry inspector
export function parseTarEntries(buffer: ArrayBuffer): ArchiveEntryInfo[] {
  const bytes = new Uint8Array(buffer);
  const entries: ArchiveEntryInfo[] = [];
  const decoder = new TextDecoder('utf-8');
  let offset = 0;

  while (offset + 512 <= bytes.length && entries.length < MAX_ARCHIVE_ENTRIES) {
    const header = bytes.subarray(offset, offset + 512);
    const isEmpty = header.every((b) => b === 0);
    if (isEmpty) break;

    const rawName = decoder.decode(header.subarray(0, 100)).replace(/\0.*$/, '');
    const sizeOctal = decoder.decode(header.subarray(124, 136)).replace(/\0.*$/, '').trim();
    const typeFlag = String.fromCharCode(header[156] || 48);
    const size = Number.parseInt(sizeOctal || '0', 8) || 0;
    const isDir = typeFlag === '5' || rawName.endsWith('/');
    const cleanName = rawName.split('/').filter(Boolean).pop() || rawName;

    entries.push({
      path: rawName,
      name: cleanName,
      ext: isDir ? '' : (cleanName.split('.').pop() || '').toUpperCase(),
      size,
      isDir,
      unsafePath: isPathUnsafe(rawName),
    });

    const dataBlocks = Math.ceil(size / 512) * 512;
    offset += 512 + dataBlocks;
  }

  return entries;
}

export async function decompressGzipBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Your browser does not support native GZIP decompression.');
  }
  const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
