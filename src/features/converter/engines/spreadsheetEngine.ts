import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type { ConvertedOutput } from './imageEngine';

export interface SpreadsheetConvertOptions {
  targetFormat: 'xlsx' | 'csv' | 'ods' | 'pdf';
  sheetName?: string;
  delimiter?: ',' | ';' | '\t' | '|' | 'auto';
  encoding?: 'utf-8' | 'windows-1251';
}

export interface ParsedWorkbookInfo {
  sheetNames: string[];
  workbook: XLSX.WorkBook;
  detectedDelimiter?: string;
}

function detectDelimiter(sample: string): string {
  const candidates = [',', ';', '\t', '|'];
  const firstLines = sample.split(/\r?\n/).slice(0, 5).join('\n');
  let best = ',';
  let bestCount = -1;
  for (const cand of candidates) {
    const count = firstLines.split(cand).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = cand;
    }
  }
  return best;
}

export async function parseSpreadsheetFile(
  file: File,
  options?: { delimiter?: string; encoding?: 'utf-8' | 'windows-1251' }
): Promise<ParsedWorkbookInfo> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const buffer = await file.arrayBuffer();

  if (ext === 'csv') {
    const decoder = new TextDecoder(options?.encoding === 'windows-1251' ? 'windows-1251' : 'utf-8');
    const text = decoder.decode(buffer);
    const chosenDelimiter =
      !options?.delimiter || options.delimiter === 'auto'
        ? detectDelimiter(text)
        : options.delimiter;
    const workbook = XLSX.read(text, {
      type: 'string',
      FS: chosenDelimiter,
      raw: false,
    });
    return { sheetNames: workbook.SheetNames, workbook, detectedDelimiter: chosenDelimiter };
  }

  const workbook = XLSX.read(buffer, { type: 'array' });
  return { sheetNames: workbook.SheetNames, workbook };
}

export async function convertSpreadsheetFile(
  file: File,
  options: SpreadsheetConvertOptions,
  onProgress?: (pct: number) => void
): Promise<ConvertedOutput> {
  onProgress?.(20);
  const { workbook, sheetNames } = await parseSpreadsheetFile(file, {
    delimiter: options.delimiter,
    encoding: options.encoding,
  });
  onProgress?.(55);

  if (sheetNames.length === 0) {
    throw new Error('The spreadsheet contains no readable sheets.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'spreadsheet';
  const activeSheetName =
    options.sheetName && sheetNames.includes(options.sheetName)
      ? options.sheetName
      : sheetNames[0];
  const sheet = workbook.Sheets[activeSheetName];

  if (options.targetFormat === 'csv') {
    const delim =
      !options.delimiter || options.delimiter === 'auto' ? ',' : options.delimiter;
    const csvText = XLSX.utils.sheet_to_csv(sheet, { FS: delim });
    const blob = new Blob([`\uFEFF${csvText}`], { type: 'text/csv;charset=utf-8' });
    onProgress?.(100);
    return {
      blob,
      fileName: `${baseName}.csv`,
      warning:
        sheetNames.length > 1
          ? `Exported sheet "${activeSheetName}". CSV stores a single sheet at a time.`
          : undefined,
    };
  }

  if (options.targetFormat === 'xlsx') {
    const out = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    onProgress?.(100);
    return {
      blob: new Blob([out], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      fileName: `${baseName}.xlsx`,
    };
  }

  if (options.targetFormat === 'ods') {
    const out = XLSX.write(workbook, { bookType: 'ods', type: 'array' }) as ArrayBuffer;
    onProgress?.(100);
    return {
      blob: new Blob([out], { type: 'application/vnd.oasis.opendocument.spreadsheet' }),
      fileName: `${baseName}.ods`,
    };
  }

  // PDF tabular export
  const rows = XLSX.utils.sheet_to_json<Array<string | number>>(sheet, {
    header: 1,
    defval: '',
  });
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 32;
  const maxCols = Math.min(10, Math.max(1, ...rows.map((r) => r.length)));
  const colWidth = (pageWidth - margin * 2) / maxCols;
  const rowHeight = 18;
  let y = margin + 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`${baseName} — ${activeSheetName}`, margin, margin);
  doc.setFontSize(8);

  rows.slice(0, 400).forEach((row, rIdx) => {
    if (y > pageHeight - margin) {
      doc.addPage();
      y = margin + 16;
    }
    doc.setFont('helvetica', rIdx === 0 ? 'bold' : 'normal');
    for (let c = 0; c < maxCols; c++) {
      const cell = String(row[c] ?? '').slice(0, 26);
      doc.text(cell, margin + c * colWidth + 2, y);
    }
    y += rowHeight;
  });

  onProgress?.(100);
  return {
    blob: doc.output('blob'),
    fileName: `${baseName}.pdf`,
    warning: rows.length > 400 ? 'Preview PDF includes the first 400 rows.' : undefined,
  };
}
