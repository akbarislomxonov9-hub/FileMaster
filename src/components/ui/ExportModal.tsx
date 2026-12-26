import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';
import { useLanguage } from '../../features/language/LanguageContext';

export interface ExportFormatOption {
  value: string;
  label: string;
  supportsQuality?: boolean;
  supportsTransparency?: boolean;
}

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  defaultFileName: string;
  formats: ExportFormatOption[];
  defaultFormat?: string;
  defaultWidth?: number;
  defaultHeight?: number;
  showDimensions?: boolean;
  onExport: (params: {
    fileName: string;
    format: string;
    quality: number;
    width?: number;
    height?: number;
    background?: string;
    transparent?: boolean;
  }) => Promise<void> | void;
}

export function ExportModal({
  open,
  onClose,
  title,
  defaultFileName,
  formats,
  defaultFormat,
  defaultWidth,
  defaultHeight,
  showDimensions = false,
  onExport,
}: ExportModalProps) {
  const { language } = useLanguage();
  const [fileName, setFileName] = useState(defaultFileName);
  const [format, setFormat] = useState(defaultFormat || formats[0]?.value || '');
  const [quality, setQuality] = useState(92);
  const [width, setWidth] = useState(defaultWidth || 0);
  const [height, setHeight] = useState(defaultHeight || 0);
  const [transparent, setTransparent] = useState(true);
  const [background, setBackground] = useState('#FFFFFF');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setFileName(defaultFileName);
      setFormat(defaultFormat || formats[0]?.value || '');
      setWidth(defaultWidth || 0);
      setHeight(defaultHeight || 0);
    }
  }, [open, defaultFileName, defaultFormat, formats, defaultWidth, defaultHeight]);

  const activeFormat = formats.find((f) => f.value === format);

  const l = {
    title:
      title ||
      (language === 'uz' ? 'Faylni eksport qilish' : language === 'ru' ? 'Экспорт файла' : 'Export File'),
    name: language === 'uz' ? 'Fayl nomi' : language === 'ru' ? 'Имя файла' : 'File Name',
    fmt: language === 'uz' ? 'Format' : language === 'ru' ? 'Формат' : 'Format',
    qual: language === 'uz' ? 'Sifat' : language === 'ru' ? 'Качество' : 'Quality',
    w: language === 'uz' ? 'Kenglik (px)' : language === 'ru' ? 'Ширина (px)' : 'Width (px)',
    h: language === 'uz' ? 'Balandlik (px)' : language === 'ru' ? 'Высота (px)' : 'Height (px)',
    trans:
      language === 'uz'
        ? 'Shaffof fon'
        : language === 'ru'
          ? 'Прозрачный фон'
          : 'Transparent background',
    bg: language === 'uz' ? 'Fon rangi' : language === 'ru' ? 'Цвет фона' : 'Background',
    freeNote:
      language === 'uz'
        ? '100% bepul · Suv belgisisiz (watermark yo‘q) · Lokal eksport'
        : language === 'ru'
          ? '100% бесплатно · Без водяных знаков · Локальный экспорт'
          : '100% Free · No watermark · Direct download',
    cancel: language === 'uz' ? 'Bekor qilish' : language === 'ru' ? 'Отмена' : 'Cancel',
    download: language === 'uz' ? 'Yuklab olish' : language === 'ru' ? 'Скачать' : 'Download',
  };

  const handleConfirm = async () => {
    setBusy(true);
    try {
      const cleanName = (fileName.trim() || 'export').replace(/\.[^.]+$/, '');
      await onExport({
        fileName: `${cleanName}.${format}`,
        format,
        quality: quality / 100,
        width: width > 0 ? width : undefined,
        height: height > 0 ? height : undefined,
        background,
        transparent,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={l.title} size="md">
      <div className="space-y-4 text-sm">
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            {l.name}
          </label>
          <input
            type="text"
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            className="h-10 w-full rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            {l.fmt}
          </label>
          <div className="flex flex-wrap gap-2">
            {formats.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFormat(opt.value)}
                className={`h-9 rounded-[9px] px-3.5 text-xs font-mono-tabular font-medium cursor-pointer border transition-colors ${
                  format === opt.value
                    ? 'bg-[var(--accent-primary)] text-white border-transparent'
                    : 'bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {activeFormat?.supportsQuality && (
          <div>
            <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1.5">
              <span>{l.qual}</span>
              <span className="font-mono-tabular">{quality}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>
        )}

        {showDimensions && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {l.w}
              </label>
              <input
                type="number"
                min={16}
                max={8192}
                value={width || ''}
                onChange={(e) => setWidth(Number(e.target.value) || 0)}
                className="h-10 w-full rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs font-mono-tabular text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {l.h}
              </label>
              <input
                type="number"
                min={16}
                max={8192}
                value={height || ''}
                onChange={(e) => setHeight(Number(e.target.value) || 0)}
                className="h-10 w-full rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs font-mono-tabular text-[var(--text-primary)]"
              />
            </div>
          </div>
        )}

        {activeFormat?.supportsTransparency && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <span>{l.trans}</span>
            </label>
            {!transparent && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">{l.bg}</span>
                <input
                  type="color"
                  value={background}
                  onChange={(e) => setBackground(e.target.value)}
                  className="h-8 w-10 rounded-[7px] cursor-pointer bg-transparent border border-[var(--border-subtle)]"
                />
              </div>
            )}
          </div>
        )}

        <p className="text-xs text-[var(--status-success)] pt-1">{l.freeNote}</p>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>
            {l.cancel}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => void handleConfirm()}
          >
            {l.download}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
