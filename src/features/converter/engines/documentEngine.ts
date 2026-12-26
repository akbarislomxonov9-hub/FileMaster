import { Document, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ConvertedOutput } from './imageEngine';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function stripRtfToPlainText(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16))
    )
    .replace(/\{\\[^{}]*\}/g, '')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildPdfFromText(text: string, title?: string): Blob {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  if (title) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(title, margin, y);
    y += 26;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const lineHeight = 16;

  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const para of paragraphs) {
    const lines = doc.splitTextToSize(para || ' ', maxWidth) as string[];
    for (const line of lines) {
      if (y > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += lineHeight;
    }
  }

  return doc.output('blob');
}

async function buildDocxFromText(text: string): Promise<Blob> {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(
      (line) =>
        new Paragraph({
          children: [new TextRun(line)],
        })
    );
  const doc = new Document({
    sections: [{ properties: {}, children: paragraphs }],
  });
  return Packer.toBlob(doc);
}

export async function extractTextFromPdf(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ text: string; pageCount: number; likelyScanned: boolean }> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const total = pdf.numPages;
  const chunks: string[] = [];
  let charTotal = 0;

  for (let pageNum = 1; pageNum <= total; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    charTotal += text.length;
    chunks.push(`--- Page ${pageNum} ---\n${text}`);
    onProgress?.(Math.round((pageNum / total) * 95));
  }

  return {
    text: chunks.join('\n\n'),
    pageCount: total,
    likelyScanned: charTotal < Math.max(15, total * 4),
  };
}

export async function convertDocumentFile(
  file: File,
  targetFormat: 'txt' | 'pdf' | 'docx',
  onProgress?: (pct: number) => void
): Promise<ConvertedOutput> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'document';
  onProgress?.(15);

  if (ext === 'txt') {
    const text = await file.text();
    onProgress?.(55);
    if (targetFormat === 'pdf') {
      const blob = buildPdfFromText(text, baseName);
      onProgress?.(100);
      return { blob, fileName: `${baseName}.pdf` };
    }
    if (targetFormat === 'docx') {
      const blob = await buildDocxFromText(text);
      onProgress?.(100);
      return { blob, fileName: `${baseName}.docx` };
    }
  }

  if (ext === 'rtf') {
    const raw = await file.text();
    const text = stripRtfToPlainText(raw);
    onProgress?.(60);
    if (targetFormat === 'txt') {
      onProgress?.(100);
      return {
        blob: new Blob([text], { type: 'text/plain;charset=utf-8' }),
        fileName: `${baseName}.txt`,
      };
    }
    if (targetFormat === 'pdf') {
      onProgress?.(100);
      return {
        blob: buildPdfFromText(text, baseName),
        fileName: `${baseName}.pdf`,
        warning: 'RTF styling was simplified to plain text paragraphs for PDF export.',
      };
    }
  }

  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    onProgress?.(45);
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    const text = result.value || '';
    onProgress?.(75);
    if (targetFormat === 'txt') {
      onProgress?.(100);
      return {
        blob: new Blob([text], { type: 'text/plain;charset=utf-8' }),
        fileName: `${baseName}.txt`,
      };
    }
    if (targetFormat === 'pdf') {
      const blob = buildPdfFromText(text, baseName);
      onProgress?.(100);
      return {
        blob,
        fileName: `${baseName}.pdf`,
        warning: 'Complex DOCX tables, fonts, and embedded images are simplified in browser PDF export.',
      };
    }
  }

  if (ext === 'pdf' && targetFormat === 'txt') {
    const extracted = await extractTextFromPdf(file, onProgress);
    onProgress?.(100);
    return {
      blob: new Blob([extracted.text], { type: 'text/plain;charset=utf-8' }),
      fileName: `${baseName}.txt`,
      warning: extracted.likelyScanned
        ? 'Very little selectable text was found. This PDF appears to be scanned and will require OCR.'
        : undefined,
    };
  }

  throw new Error(`Conversion ${ext.toUpperCase()} -> ${targetFormat.toUpperCase()} is not supported in browser.`);
}
