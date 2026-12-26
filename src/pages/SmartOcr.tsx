import {
  AlertTriangle,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  ScanText,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useMemo, useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';
import { Button } from '../components/ui/Button';
import { ExportModal } from '../components/ui/ExportModal';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface OcrBox {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface OcrQueueItem {
  id: string;
  name: string;
  sourceLabel: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  status: 'queued' | 'processing' | 'done' | 'error';
  progress: number;
  text: string;
  confidence: number;
  boxes: OcrBox[];
  warning?: string;
  error?: string;
}

const OCR_LANGS = [
  { code: 'uzb', label: 'O‘zbekcha (Lotin)' },
  { code: 'uzb_cyrl', label: 'Ўзбекча (Кирилл)' },
  { code: 'rus', label: 'Русский' },
  { code: 'eng', label: 'English' },
  { code: 'tur', label: 'Türkçe' },
  { code: 'deu', label: 'Deutsch' },
  { code: 'fra', label: 'Français' },
  { code: 'spa', label: 'Español' },
];

function detectTableRows(text: string): string[][] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows = lines
    .filter((l) => l.includes('|') || l.includes('\t') || /\s{2,}/.test(l))
    .map((l) =>
      l
        .split(/\s*\|\s*|\t+|\s{2,}/)
        .map((cell) => cell.trim())
        .filter(Boolean)
    )
    .filter((cells) => cells.length >= 2);
  return rows.length >= 2 ? rows : [];
}

function rowsToCsv(rows: string[][]): string {
  return rows
    .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function pdfToPageDataUrls(file: File): Promise<Array<{ name: string; url: string; w: number; h: number }>> {
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  const maxPages = Math.min(doc.numPages, 10);
  const out: Array<{ name: string; url: string; w: number; h: number }> = [];
  for (let p = 1; p <= maxPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
    out.push({
      name: `${file.name} — p.${p}`,
      url: canvas.toDataURL('image/png'),
      w: canvas.width,
      h: canvas.height,
    });
  }
  return out;
}

async function loadImageDims(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 600 });
    img.onerror = () => resolve({ w: 800, h: 600 });
    img.src = url;
  });
}

function extractBoxesFromResult(data: unknown): OcrBox[] {
  const boxes: OcrBox[] = [];
  const d = data as {
    words?: Array<{ text?: string; confidence?: number; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
    blocks?: Array<{
      paragraphs?: Array<{
        lines?: Array<{
          words?: Array<{ text?: string; confidence?: number; bbox?: { x0: number; y0: number; x1: number; y1: number } }>;
        }>;
      }>;
    }>;
  };

  if (Array.isArray(d?.words) && d.words.length > 0) {
    for (const w of d.words) {
      if (w.bbox && w.text?.trim()) {
        boxes.push({ text: w.text, confidence: w.confidence || 0, ...w.bbox });
      }
    }
    return boxes;
  }

  for (const block of d?.blocks || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        for (const w of line.words || []) {
          if (w.bbox && w.text?.trim()) {
            boxes.push({ text: w.text, confidence: w.confidence || 0, ...w.bbox });
          }
        }
      }
    }
  }
  return boxes;
}

export default function SmartOcr() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [ocrLang, setOcrLang] = useState('uzb');
  const [items, setItems] = useState<OcrQueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [showBoxes, setShowBoxes] = useState(true);
  const [rightTab, setRightTab] = useState<'text' | 'table'>('text');
  const [exportOpen, setExportOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeItem = items.find((it) => it.id === activeId) || items[0] || null;
  const tableRows = useMemo(
    () => (activeItem?.text ? detectTableRows(activeItem.text) : []),
    [activeItem?.text]
  );

  const addFiles = async (fileList: FileList | File[]) => {
    const newItems: OcrQueueItem[] = [];
    for (const file of Array.from(fileList)) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      try {
        if (isPdf) {
          const pages = await pdfToPageDataUrls(file);
          for (const p of pages) {
            newItems.push({
              id: `ocr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              name: p.name,
              sourceLabel: 'PDF Page',
              imageUrl: p.url,
              imageWidth: p.w,
              imageHeight: p.h,
              status: 'queued',
              progress: 0,
              text: '',
              confidence: 0,
              boxes: [],
            });
          }
        } else if (file.type.startsWith('image/')) {
          const url = URL.createObjectURL(file);
          const dims = await loadImageDims(url);
          const lowResWarn =
            dims.w < 400 || dims.h < 200
              ? tr(
                  'Tasvir o‘lchami kichik — OCR aniqligi past bo‘lishi mumkin.',
                  'Низкое разрешение — точность OCR может быть ниже.',
                  'Low resolution detected — OCR accuracy may be reduced.'
                )
              : undefined;
          newItems.push({
            id: `ocr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            sourceLabel: (file.name.split('.').pop() || 'IMG').toUpperCase(),
            imageUrl: url,
            imageWidth: dims.w,
            imageHeight: dims.h,
            status: 'queued',
            progress: 0,
            text: '',
            confidence: 0,
            boxes: [],
            warning: lowResWarn,
          });
        }
      } catch (err) {
        notify({
          type: 'error',
          title: file.name,
          message: err instanceof Error ? err.message : 'Failed to load file',
        });
      }
    }
    if (newItems.length) {
      setItems((prev) => [...prev, ...newItems]);
      setActiveId((cur) => cur || newItems[0].id);
    }
  };

  const runBatchOcr = async () => {
    const queue = items.filter((it) => it.status === 'queued' || it.status === 'error');
    if (!queue.length || isRunning) return;
    setIsRunning(true);

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      let currentItemId = '';
      worker = await createWorker(ocrLang, 1, {
        logger: (m) => {
          if (currentItemId && typeof m.progress === 'number') {
            const pct = Math.round(m.progress * 100);
            setItems((prev) =>
              prev.map((it) => (it.id === currentItemId ? { ...it, progress: pct } : it))
            );
          }
        },
      });

      for (const entry of queue) {
        currentItemId = entry.id;
        setActiveId(entry.id);
        setItems((prev) =>
          prev.map((it) =>
            it.id === entry.id ? { ...it, status: 'processing', progress: 5, error: undefined } : it
          )
        );
        try {
          const result = await worker.recognize(entry.imageUrl);
          const text = (result.data.text || '').trim();
          const conf = Math.round(result.data.confidence || 0);
          const boxes = extractBoxesFromResult(result.data);
          const warning =
            conf < 65
              ? tr(
                  'Aniqlik 65% dan past — rasm xira yoki murakkab fonli bo‘lishi mumkin.',
                  'Точность ниже 65% — изображение может быть размытым.',
                  'Confidence below 65% — image may be blurry or low contrast.'
                )
              : entry.warning;

          setItems((prev) =>
            prev.map((it) =>
              it.id === entry.id
                ? { ...it, status: 'done', progress: 100, text, confidence: conf, boxes, warning }
                : it
            )
          );
        } catch (err) {
          setItems((prev) =>
            prev.map((it) =>
              it.id === entry.id
                ? {
                    ...it,
                    status: 'error',
                    progress: 0,
                    error: err instanceof Error ? err.message : 'OCR error',
                  }
                : it
            )
          );
        }
      }
      notify({
        type: 'success',
        title: tr('OCR yakunlandi', 'OCR завершено', 'OCR complete'),
        message: tr(
          `${queue.length} ta element qayta ishlandi.`,
          `Обработано элементов: ${queue.length}.`,
          `Processed ${queue.length} items locally.`
        ),
      });
    } catch (err) {
      notify({
        type: 'error',
        title: tr('OCR ishga tushmadi', 'Ошибка запуска OCR', 'OCR engine error'),
        message:
          err instanceof Error
            ? err.message
            : tr(
                'Til ma’lumotlarini yuklashda xatolik (internet ulanishini tekshiring).',
                'Не удалось загрузить языковой пакет.',
                'Failed to load language data.'
              ),
      });
    } finally {
      if (worker) await worker.terminate().catch(() => null);
      setIsRunning(false);
    }
  };

  const handleExport = async (params: { fileName: string; format: string }) => {
    if (!activeItem) return;
    const text = activeItem.text || '';

    if (params.format === 'txt') {
      triggerDownload(new Blob([text], { type: 'text/plain;charset=utf-8' }), params.fileName);
      return;
    }

    if (params.format === 'csv') {
      const csv = tableRows.length
        ? rowsToCsv(tableRows)
        : rowsToCsv(text.split(/\r?\n/).filter(Boolean).map((l) => [l]));
      triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), params.fileName);
      return;
    }

    if (params.format === 'docx') {
      const doc = new Document({
        sections: [
          {
            children: text.split(/\r?\n/).map(
              (line) => new Paragraph({ children: [new TextRun(line)] })
            ),
          },
        ],
      });
      const blob = await Packer.toBlob(doc);
      triggerDownload(blob, params.fileName);
      return;
    }

    if (params.format === 'pdf') {
      const pdf = new jsPDF();
      const lines = pdf.splitTextToSize(text.replace(/[^\x20-\x7E\n]/g, '?'), 180);
      pdf.text(lines, 14, 20);
      triggerDownload(pdf.output('blob'), params.fileName);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Smart OCR
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              'Bepul lokal Tesseract.js Web Worker orqali rasm va PDF sahifalaridan matn o‘qish (limit va to‘lovsiz).',
              'Бесплатное локальное распознавание текста (Tesseract.js) без лимитов и API-ключей.',
              'Free local Tesseract.js text recognition for images and PDF pages with no limits or paid APIs.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={ocrLang}
            onChange={(e) => setOcrLang(e.target.value)}
            disabled={isRunning}
            className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-primary)]"
          >
            {OCR_LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/bmp,application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <Button variant="secondary" size="sm" leftIcon={<Upload className="h-4 w-4" />} onClick={() => fileInputRef.current?.click()}>
            {tr('Fayl qo‘shish', 'Добавить файлы', 'Add Files')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={isRunning}
            disabled={!items.some((it) => it.status === 'queued' || it.status === 'error')}
            leftIcon={<ScanText className="h-4 w-4" />}
            onClick={() => void runBatchOcr()}
          >
            {tr('Matnni aniqlash', 'Распознать', 'Run OCR')}
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files);
          }}
          className="rounded-[22px] border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-12 text-center space-y-4"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <ScanText className="h-7 w-7" />
          </div>
          <div>
            <p className="font-display text-lg font-medium text-[var(--text-primary)]">
              {tr('Rasm yoki skanerlangan PDF tashlang', 'Перетащите изображение или PDF', 'Drop images or scanned PDFs here')}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              PNG · JPG · WEBP · BMP · PDF (10 {tr('betgacha', 'стр.', 'pages max')}) — O‘zbek, Rus, Ingliz, Turk, Nemis, Fransuz, Ispan
            </p>
          </div>
          <Button variant="primary" onClick={() => fileInputRef.current?.click()} leftIcon={<Upload className="h-4 w-4" />}>
            {tr('Fayl tanlash', 'Выбрать файлы', 'Browse Files')}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr_1fr] gap-4 items-start">
          <aside className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3 space-y-2">
            <p className="px-1 text-xs font-medium text-[var(--text-muted)]">
              {tr('Navbat', 'Очередь', 'Queue')} ({items.length})
            </p>
            <div className="space-y-1.5 max-h-[520px] overflow-y-auto">
              {items.map((it) => (
                <div
                  key={it.id}
                  onClick={() => setActiveId(it.id)}
                  className={`rounded-[10px] p-2.5 cursor-pointer border text-xs transition-colors ${
                    activeItem?.id === it.id
                      ? 'border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/10'
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-secondary)]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-[var(--text-primary)] truncate">{it.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setItems((prev) => prev.filter((x) => x.id !== it.id));
                      }}
                      className="text-[var(--text-muted)] hover:text-[var(--status-error)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>{it.status === 'done' ? `${it.confidence}%` : it.status}</span>
                    <span className="font-mono-tabular">{it.progress}%</span>
                  </div>
                  {it.status === 'processing' && <ProgressBar value={it.progress} className="mt-1.5" />}
                  {it.error && <p className="mt-1 text-[11px] text-[var(--status-error)]">{it.error}</p>}
                </div>
              ))}
            </div>
          </aside>

          <section className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                {activeItem?.name}
              </span>
              <button
                type="button"
                onClick={() => setShowBoxes((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showBoxes ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {tr('Ramkalar', 'Рамки', 'Boxes')}
              </button>
            </div>
            {activeItem && (
              <div className="relative rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                <img src={activeItem.imageUrl} alt={activeItem.name} className="block w-full h-auto" />
                {showBoxes && activeItem.boxes.length > 0 && (
                  <svg
                    viewBox={`0 0 ${activeItem.imageWidth} ${activeItem.imageHeight}`}
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  >
                    {activeItem.boxes.slice(0, 600).map((b, idx) => (
                      <rect
                        key={idx}
                        x={b.x0}
                        y={b.y0}
                        width={Math.max(1, b.x1 - b.x0)}
                        height={Math.max(1, b.y1 - b.y0)}
                        fill={b.confidence >= 70 ? 'rgba(48,214,154,0.14)' : 'rgba(255,184,77,0.2)'}
                        stroke={b.confidence >= 70 ? '#30d69a' : '#ffb84d'}
                        strokeWidth={Math.max(1, activeItem.imageWidth / 600)}
                      />
                    ))}
                  </svg>
                )}
              </div>
            )}
          </section>

          <section className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 bg-[var(--bg-secondary)]/70 p-1 rounded-[10px]">
                <button
                  type="button"
                  onClick={() => setRightTab('text')}
                  className={`h-8 rounded-[8px] px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    rightTab === 'text' ? 'bg-[var(--bg-card)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {tr('Matn', 'Текст', 'Text')}
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('table')}
                  className={`h-8 rounded-[8px] px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    rightTab === 'table' ? 'bg-[var(--bg-card)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  {tr('Jadval', 'Таблица', 'Table')} ({tableRows.length})
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!activeItem?.text}
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                  onClick={async () => {
                    if (!activeItem?.text) return;
                    await navigator.clipboard.writeText(activeItem.text);
                    notify({
                      type: 'success',
                      title: tr('Nusxalandi', 'Скопировано', 'Copied'),
                      message: tr('Matn clipboardga saqlandi.', 'Текст скопирован.', 'Text copied to clipboard.'),
                    });
                  }}
                >
                  {tr('Nusxa', 'Копия', 'Copy')}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!activeItem?.text}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => setExportOpen(true)}
                >
                  {tr('Eksport', 'Экспорт', 'Export')}
                </Button>
              </div>
            </div>

            {activeItem?.warning && (
              <div className="flex items-start gap-2 rounded-[10px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-2.5 text-xs text-[var(--text-primary)]">
                <AlertTriangle className="h-4 w-4 text-[var(--status-warning)] shrink-0 mt-0.5" />
                <span>{activeItem.warning}</span>
              </div>
            )}

            {activeItem?.status === 'done' && (
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{tr('Ishonchlilik', 'Точность', 'Confidence')}</span>
                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {activeItem.confidence}%
                </span>
              </div>
            )}

            {rightTab === 'text' ? (
              <textarea
                value={activeItem?.text || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!activeItem) return;
                  setItems((prev) =>
                    prev.map((it) => (it.id === activeItem.id ? { ...it, text: val } : it))
                  );
                }}
                placeholder={tr(
                  'OCR natijasi bu yerda paydo bo‘ladi va siz uni tahrirlashingiz mumkin…',
                  'Результат OCR появится здесь…',
                  'Extracted text will appear here for editing…'
                )}
                className="w-full h-[380px] rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-3 text-sm text-[var(--text-primary)] resize-y focus:border-[var(--accent-primary)] focus:outline-none"
              />
            ) : tableRows.length > 0 ? (
              <div className="overflow-auto max-h-[380px] rounded-[12px] border border-[var(--border-subtle)]">
                <table className="w-full text-xs text-left">
                  <tbody>
                    {tableRows.map((row, ri) => (
                      <tr key={ri} className="border-b border-[var(--border-subtle)]">
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-2 text-[var(--text-primary)] whitespace-nowrap">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)] py-12 text-center">
                {tr(
                  'Jadval tuzilmasi aniqlanmadi. Matnda ustunlar orasida | yoki bir nechta bo‘shliq bo‘lsa jadval ko‘rsatiladi.',
                  'Таблица не обнаружена. Используйте текст с разделителями | или табуляцией.',
                  'No table structure detected in this page.'
                )}
              </p>
            )}
          </section>
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        defaultFileName={(activeItem?.name || 'ocr-result').replace(/\.[^.]+$/, '')}
        formats={[
          { value: 'txt', label: 'TXT' },
          { value: 'docx', label: 'DOCX' },
          { value: 'pdf', label: 'PDF' },
          { value: 'csv', label: 'CSV' },
        ]}
        onExport={handleExport}
      />
    </div>
  );
}
