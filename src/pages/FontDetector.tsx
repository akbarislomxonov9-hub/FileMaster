import { Copy, Info, Search, Type, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import { inspectPdfMetadata } from '../features/pdf/pdfEngine';

export default function FontDetector() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [fileName, setFileName] = useState<string | null>(null);
  const [fonts, setFonts] = useState<string[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [query, setQuery] = useState('');
  const [isImageNotice, setIsImageNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const filteredFonts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? fonts.filter((f) => f.toLowerCase().includes(q)) : fonts;
  }, [fonts, query]);

  const handleFile = async (file: File) => {
    setFileName(file.name);
    setFonts([]);
    setPageCount(0);
    setIsImageNotice(false);

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setIsImageNotice(true);
      return;
    }

    setBusy(true);
    try {
      const info = await inspectPdfMetadata(await file.arrayBuffer());
      setPageCount(info.meta.pageCount);
      setFonts(info.fonts);
    } catch (err) {
      notify({
        type: 'error',
        title: file.name,
        message: err instanceof Error ? err.message : 'PDF font scan failed',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[980px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Font Detector
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              'PDF hujjatlar ichidagi haqiqiy o‘rnatilgan (embedded) shriftlar ro‘yxatini aniqlash — 100% bepul.',
              'Извлечение реальных встроенных шрифтов из PDF-документов.',
              'Extract real embedded font names directly from PDF files locally.'
            )}
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
        />
        <Button variant="primary" size="sm" loading={busy} leftIcon={<Upload className="h-4 w-4" />} onClick={() => inputRef.current?.click()}>
          {tr('PDF ochish', 'Открыть PDF', 'Open PDF')}
        </Button>
      </div>

      {!fileName ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
          className="rounded-[22px] border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-12 text-center space-y-4"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <Type className="h-7 w-7" />
          </div>
          <p className="font-display text-lg font-medium text-[var(--text-primary)]">
            {tr('Shriftlarni aniqlash uchun PDF tashlang', 'Перетащите PDF для списка шрифтов', 'Drop a PDF file to detect embedded fonts')}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {tr('Dastlabki 8 sahifadagi barcha haqiqiy PDF shriftlari brauzerda o‘qiladi.', 'Сканируются встроенные шрифты первых 8 страниц PDF.', 'Scans embedded font descriptors from the first 8 pages.')}
          </p>
        </div>
      ) : isImageNotice ? (
        <div className="flex items-start gap-3 rounded-[16px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-5 text-sm">
          <Info className="h-5 w-5 text-[var(--status-warning)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium text-[var(--text-primary)]">
              {tr('Rasm fayllardan shriftni aniq topib bo‘lmaydi', 'Точное определение шрифта по растру недоступно', 'Exact font detection from raster images is not supported')}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {tr(
                'PNG/JPG/WEBP fayllarda matn piksellar ko‘rinishida bo‘ladi. Pullik tashqi shrift bazalari ishlatilmagani uchun soxta taxminlar berilmaydi. Iltimos, asl PDF faylni yuklang.',
                'В PNG/JPG текст представлен пикселями. Мы не выдаём ложные догадки без платных внешних баз. Загрузите PDF-файл.',
                'Raster images flatten text into pixels. To avoid inaccurate guesses without external commercial databases, Font Detector reads real font metadata from PDF files.'
              )}
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{fileName}</p>
              <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
                {pageCount} {tr('sahifa', 'стр.', 'pages')} · {fonts.length} {tr('ta shrift', 'шрифтов', 'fonts')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr('Qidirish…', 'Поиск…', 'Filter fonts…')}
                  className="h-9 rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] pl-8 pr-3 text-xs text-[var(--text-primary)]"
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={!fonts.length}
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={async () => {
                  await navigator.clipboard.writeText(fonts.join('\n'));
                  notify({
                    type: 'success',
                    title: tr('Ro‘yxat nusxalandi', 'Список скопирован', 'Copied'),
                    message: `${fonts.length} fonts`,
                  });
                }}
              >
                {tr('Nusxa', 'Копия', 'Copy All')}
              </Button>
            </div>
          </div>

          {filteredFonts.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              {tr('O‘rnatilgan shriftlar topilmadi (PDF skanerlangan rasm bo‘lishi mumkin).', 'Встроенные шрифты не найдены (возможно, это скан).', 'No embedded fonts detected (this PDF may contain scanned images).')}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredFonts.map((font) => (
                <button
                  key={font}
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(font);
                    notify({ type: 'success', title: font, message: tr('Nusxalandi', 'Скопировано', 'Copied') });
                  }}
                  className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/50 px-3.5 py-3 text-left hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer"
                >
                  <span className="font-mono-tabular text-xs font-medium text-[var(--text-primary)] truncate">
                    {font}
                  </span>
                  <Copy className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
