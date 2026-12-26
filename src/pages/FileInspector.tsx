import { AlertTriangle, CheckCircle2, Copy, FileSearch, ShieldAlert, Upload } from 'lucide-react';
import exifr from 'exifr';
import { useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import { inspectPdfMetadata } from '../features/pdf/pdfEngine';
import { sniffClientFileSignature } from '../features/viewer/fileInspector';
import { formatBytes } from '../utils/formatters';

interface InspectionReport {
  fileName: string;
  extension: string;
  declaredMime: string;
  detectedMime: string;
  signatureLabel: string;
  mismatchWarning?: string;
  sizeBytes: number;
  lastModified: string;
  sha256: string;
  dimensions?: string;
  durationSec?: number;
  pageCount?: number;
  fonts?: string[];
  encoding?: string;
  exifSummary?: Array<{ key: string; value: string }>;
  health: 'ok' | 'warning' | 'error';
  healthNote: string;
}

async function computeSha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sniffTextEncoding(file: File): Promise<string> {
  const slice = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  if (slice.length >= 3 && slice[0] === 0xef && slice[1] === 0xbb && slice[2] === 0xbf) return 'UTF-8 (BOM)';
  if (slice.length >= 2 && slice[0] === 0xff && slice[1] === 0xfe) return 'UTF-16 LE';
  if (slice.length >= 2 && slice[0] === 0xfe && slice[1] === 0xff) return 'UTF-16 BE';
  let nullBytes = 0;
  let highBytes = 0;
  for (const b of slice) {
    if (b === 0) nullBytes++;
    if (b >= 128) highBytes++;
  }
  if (nullBytes > 2) return 'Binary';
  return highBytes > 0 ? 'UTF-8 / Extended' : 'ASCII / UTF-8';
}

export default function FileInspector() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [report, setReport] = useState<InspectionReport | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const inspectFile = async (file: File) => {
    setBusy(true);
    try {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const [sig, sha256, encoding] = await Promise.all([
        sniffClientFileSignature(file),
        computeSha256(file),
        sniffTextEncoding(file),
      ]);

      let dimensions: string | undefined;
      let durationSec: number | undefined;
      let pageCount: number | undefined;
      let fonts: string[] | undefined;
      let exifSummary: Array<{ key: string; value: string }> | undefined;
      let health: InspectionReport['health'] = 'ok';
      let healthNote = tr(
        'Fayl sarlavhasi va tuzilmasi o‘qishga yaroqli.',
        'Заголовок и структура файла читаются корректно.',
        'File signature and structure look readable.'
      );

      if (file.size === 0) {
        health = 'error';
        healthNote = tr('Fayl bo‘sh (0 bayt).', 'Файл пустой (0 байт).', 'File is empty (0 bytes).');
      } else if (sig.mismatchWarning) {
        health = 'warning';
        healthNote = sig.mismatchWarning;
      }

      if (sig.detectedMime.startsWith('image/') && !sig.detectedMime.includes('svg')) {
        const url = URL.createObjectURL(file);
        try {
          dimensions = await new Promise<string>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(`${img.naturalWidth} × ${img.naturalHeight} px`);
            img.onerror = () => reject(new Error('Image decode failed'));
            img.src = url;
          });
        } catch {
          health = 'error';
          healthNote = tr(
            'Tasvir dekodlanmadi — fayl buzilgan bo‘lishi mumkin.',
            'Изображение не декодируется — файл может быть повреждён.',
            'Image could not be decoded — file may be corrupted.'
          );
        } finally {
          URL.revokeObjectURL(url);
        }

        const exif = await exifr.parse(file, { gps: true }).catch(() => null);
        if (exif && typeof exif === 'object') {
          exifSummary = Object.entries(exif as Record<string, unknown>)
            .filter(([, v]) => v !== undefined && v !== null && typeof v !== 'object')
            .slice(0, 12)
            .map(([k, v]) => ({ key: k, value: String(v) }));
        }
      }

      if (sig.detectedMime.startsWith('video/') || sig.detectedMime.startsWith('audio/')) {
        const url = URL.createObjectURL(file);
        try {
          const media = document.createElement(sig.detectedMime.startsWith('video/') ? 'video' : 'audio');
          media.preload = 'metadata';
          await new Promise<void>((resolve) => {
            media.onloadedmetadata = () => {
              durationSec = Number.isFinite(media.duration) ? Math.round(media.duration * 10) / 10 : undefined;
              if (media instanceof HTMLVideoElement && media.videoWidth) {
                dimensions = `${media.videoWidth} × ${media.videoHeight} px`;
              }
              resolve();
            };
            media.onerror = () => resolve();
            media.src = url;
          });
        } finally {
          URL.revokeObjectURL(url);
        }
      }

      if (sig.detectedMime === 'application/pdf' || ext === 'pdf') {
        try {
          const pdfInfo = await inspectPdfMetadata(await file.arrayBuffer());
          pageCount = pdfInfo.meta.pageCount;
          fonts = pdfInfo.fonts;
        } catch {
          health = 'warning';
          healthNote = tr(
            'PDF metadata o‘qilmadi (parol bilan himoyalangan yoki buzilgan bo‘lishi mumkin).',
            'Не удалось прочитать метаданные PDF.',
            'Could not read PDF metadata (file may be encrypted or corrupted).'
          );
        }
      }

      setReport({
        fileName: file.name,
        extension: ext ? `.${ext}` : '—',
        declaredMime: file.type || 'application/octet-stream',
        detectedMime: sig.detectedMime,
        signatureLabel: sig.label,
        mismatchWarning: sig.mismatchWarning,
        sizeBytes: file.size,
        lastModified: new Date(file.lastModified).toLocaleString(),
        sha256,
        dimensions,
        durationSec,
        pageCount,
        fonts,
        encoding,
        exifSummary,
        health,
        healthNote,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            File Inspector
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              'Haqiqiy fayl signaturasi (magic bytes), MIME turi, SHA-256 hash, o‘lcham, shriftlar va sog‘lomlik tekshiruvi.',
              'Проверка сигнатуры файла (magic bytes), MIME, SHA-256, размеров, шрифтов и целостности.',
              'Inspect real file signatures (magic bytes), MIME type, SHA-256 checksum, dimensions, fonts, and health locally.'
            )}
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void inspectFile(f);
            e.target.value = '';
          }}
        />
        <Button variant="primary" size="sm" loading={busy} leftIcon={<Upload className="h-4 w-4" />} onClick={() => inputRef.current?.click()}>
          {tr('Fayl tanlash', 'Выбрать файл', 'Inspect File')}
        </Button>
      </div>

      {!report ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void inspectFile(f);
          }}
          className="rounded-[22px] border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-12 text-center space-y-4"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <FileSearch className="h-7 w-7" />
          </div>
          <p className="font-display text-lg font-medium text-[var(--text-primary)]">
            {tr('Tekshirish uchun istalgan faylni tashlang', 'Перетащите любой файл для анализа', 'Drop any file here to inspect')}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {tr('Fayl serverga yuborilmaydi — barchasi brauzeringizda tekshiriladi.', 'Файл не отправляется на сервер.', 'Zero uploads — inspected entirely in your browser.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            className={`flex items-start gap-3 rounded-[16px] border p-4 text-sm ${
              report.health === 'ok'
                ? 'border-[var(--status-success)]/40 bg-[var(--status-success)]/10'
                : report.health === 'warning'
                  ? 'border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10'
                  : 'border-[var(--status-error)]/40 bg-[var(--status-error)]/10'
            }`}
          >
            {report.health === 'ok' ? (
              <CheckCircle2 className="h-5 w-5 text-[var(--status-success)] shrink-0 mt-0.5" />
            ) : report.health === 'warning' ? (
              <AlertTriangle className="h-5 w-5 text-[var(--status-warning)] shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-[var(--status-error)] shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-medium text-[var(--text-primary)]">{report.fileName}</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{report.healthNote}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-3 text-xs">
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {tr('Asosiy ma’lumotlar', 'Основная информация', 'Core Properties')}
              </h2>
              {[
                [tr('Hajmi', 'Размер', 'Size'), `${formatBytes(report.sizeBytes)} (${report.sizeBytes.toLocaleString()} bytes)`],
                [tr('Kengaytma', 'Расширение', 'Extension'), report.extension],
                [tr('Signatura', 'Сигнатура', 'Magic Signature'), report.signatureLabel],
                [tr('Aniqlangan MIME', 'Определённый MIME', 'Detected MIME'), report.detectedMime],
                [tr('E’lon qilingan MIME', 'Заявленный MIME', 'Browser MIME'), report.declaredMime],
                [tr('Kodlash', 'Кодировка', 'Encoding'), report.encoding || '—'],
                [tr('O‘zgartirilgan', 'Изменён', 'Last Modified'), report.lastModified],
                report.dimensions ? [tr('O‘lchami', 'Разрешение', 'Dimensions'), report.dimensions] : null,
                report.durationSec !== undefined ? [tr('Davomiyligi', 'Длительность', 'Duration'), `${report.durationSec}s`] : null,
                report.pageCount !== undefined ? [tr('Sahifalar', 'Страницы', 'Pages'), String(report.pageCount)] : null,
              ]
                .filter((row): row is [string, string] => Boolean(row))
                .map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)]/60 pb-2 last:border-0 last:pb-0">
                    <span className="text-[var(--text-secondary)]">{label}</span>
                    <span className="font-mono-tabular text-[var(--text-primary)] text-right break-all">{val}</span>
                  </div>
                ))}
            </div>

            <div className="space-y-4">
              <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">SHA-256</h2>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(report.sha256);
                      notify({
                        type: 'success',
                        title: tr('SHA-256 nusxalandi', 'SHA-256 скопирован', 'Checksum copied'),
                        message: report.sha256.slice(0, 16) + '…',
                      });
                    }}
                    className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {tr('Nusxa', 'Копия', 'Copy')}
                  </button>
                </div>
                <p className="font-mono-tabular text-[11px] break-all rounded-[10px] bg-[var(--bg-secondary)] p-3 text-[var(--text-primary)]">
                  {report.sha256}
                </p>
              </div>

              {report.fonts && report.fonts.length > 0 && (
                <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-2 text-xs">
                  <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    {tr('PDF shriftlari', 'Шрифты PDF', 'Embedded PDF Fonts')} ({report.fonts.length})
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    {report.fonts.map((f) => (
                      <span key={f} className="rounded-[8px] bg-[var(--bg-secondary)] px-2.5 py-1 font-mono-tabular text-[11px] text-[var(--text-primary)]">
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {report.exifSummary && report.exifSummary.length > 0 && (
                <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-2 text-xs">
                  <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                    {tr('EXIF qisqacha', 'Краткий EXIF', 'EXIF Snapshot')}
                  </h2>
                  {report.exifSummary.map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)]/50 pb-1.5 last:border-0">
                      <span className="text-[var(--text-secondary)]">{item.key}</span>
                      <span className="font-mono-tabular text-[var(--text-primary)] truncate max-w-[180px]">{item.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
