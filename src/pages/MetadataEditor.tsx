import { CheckCircle2, Download, ShieldAlert, Tags, Trash2, Upload } from 'lucide-react';
import exifr from 'exifr';
import { PDFDocument } from 'pdf-lib';
import { useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { ExportModal } from '../components/ui/ExportModal';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';

interface MetadataEntry {
  key: string;
  value: string;
  isPrivacy: boolean;
}

const PRIVACY_KEY_RE = /gps|lat|lon|altitude|serial|bodyserial|lensserial|owner|artist|author|copyright|creator/i;

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function MetadataEditor() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<'image' | 'pdf' | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [entries, setEntries] = useState<MetadataEntry[]>([]);
  const [pdfFields, setPdfFields] = useState({ title: '', author: '', subject: '', keywords: '' });
  const [busy, setBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const privacyCount = entries.filter((e) => e.isPrivacy).length;

  const handleLoad = async (selected: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setEntries([]);
    setBusy(true);

    const isPdf = selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
    try {
      if (isPdf) {
        setKind('pdf');
        setPreviewUrl(null);
        const buf = await selected.arrayBuffer();
        const pdf = await PDFDocument.load(buf, { ignoreEncryption: false });
        const fields = {
          title: pdf.getTitle() || '',
          author: pdf.getAuthor() || '',
          subject: pdf.getSubject() || '',
          keywords: pdf.getKeywords() || '',
        };
        setPdfFields(fields);
        const list: MetadataEntry[] = Object.entries(fields)
          .filter(([, v]) => v)
          .map(([k, v]) => ({ key: k, value: v, isPrivacy: k === 'author' }));
        const creator = pdf.getCreator();
        const producer = pdf.getProducer();
        if (creator) list.push({ key: 'creator', value: creator, isPrivacy: false });
        if (producer) list.push({ key: 'producer', value: producer, isPrivacy: false });
        setEntries(list);
      } else {
        setKind('image');
        const url = URL.createObjectURL(selected);
        setPreviewUrl(url);
        const raw = await exifr.parse(selected, { gps: true, tiff: true, exif: true }).catch(() => null);
        if (raw && typeof raw === 'object') {
          const parsed: MetadataEntry[] = [];
          for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
            if (v === undefined || v === null) continue;
            const text =
              v instanceof Date
                ? v.toISOString()
                : typeof v === 'object'
                  ? JSON.stringify(v)
                  : String(v);
            parsed.push({
              key: k,
              value: text.slice(0, 160),
              isPrivacy: PRIVACY_KEY_RE.test(k),
            });
          }
          parsed.sort((a, b) => Number(b.isPrivacy) - Number(a.isPrivacy));
          setEntries(parsed);
        }
      }
    } catch (err) {
      notify({
        type: 'error',
        title: selected.name,
        message: err instanceof Error ? err.message : 'Could not read metadata',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSavePdf = async (clearAll = false) => {
    if (!file || kind !== 'pdf') return;
    setBusy(true);
    try {
      const pdf = await PDFDocument.load(await file.arrayBuffer());
      pdf.setTitle(clearAll ? '' : pdfFields.title);
      pdf.setAuthor(clearAll ? '' : pdfFields.author);
      pdf.setSubject(clearAll ? '' : pdfFields.subject);
      pdf.setKeywords(clearAll ? [] : pdfFields.keywords.split(',').map((s) => s.trim()).filter(Boolean));
      if (clearAll) {
        pdf.setCreator('');
        pdf.setProducer('');
      }
      const bytes = await pdf.save();
      const base = file.name.replace(/\.pdf$/i, '') || 'document';
      const suffix = clearAll ? '-clean.pdf' : '-meta.pdf';
      triggerDownload(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), `${base}${suffix}`);
      notify({
        type: 'success',
        title: tr('Yangi PDF saqlandi', 'Новый PDF сохранён', 'Clean PDF saved'),
        message: tr(
          'Asl fayl o‘zgarmadi; yangilangan nusxa yuklab olindi.',
          'Исходный файл не изменён; скачана новая копия.',
          'Original file untouched; updated copy downloaded.'
        ),
      });
    } catch (err) {
      notify({
        type: 'error',
        title: tr('PDF saqlanmadi', 'Ошибка сохранения PDF', 'Save failed'),
        message: err instanceof Error ? err.message : 'Failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportCleanImage = async (params: {
    fileName: string;
    format: string;
    quality: number;
  }) => {
    if (!file || !previewUrl) return;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = previewUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    if (params.format === 'jpg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const mime =
      params.format === 'png' ? 'image/png' : params.format === 'webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Export failed'))),
        mime,
        params.format === 'png' ? undefined : params.quality
      );
    });
    triggerDownload(blob, params.fileName);
    notify({
      type: 'success',
      title: tr('Metadata tozalandi', 'Метаданные удалены', 'Metadata stripped'),
      message: tr(
        'EXIF/GPS yozuvlarisiz yangi nusxa yuklab olindi.',
        'Скачана новая копия без EXIF/GPS данных.',
        'Downloaded a fresh copy without EXIF or GPS tags.'
      ),
    });
  };

  return (
    <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Metadata Editor
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              'Rasmlardagi EXIF/GPS ma’lumotlarini ko‘rish va tozalash · PDF metama’lumotlarini tahrirlash (100% bepul).',
              'Просмотр и очистка EXIF/GPS из фото · Редактирование метаданных PDF.',
              'Inspect and strip private EXIF/GPS tags from images or edit PDF metadata locally without altering originals.'
            )}
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/tiff,application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleLoad(f);
            e.target.value = '';
          }}
        />
        <Button variant="primary" size="sm" loading={busy} leftIcon={<Upload className="h-4 w-4" />} onClick={() => inputRef.current?.click()}>
          {tr('Rasm yoki PDF ochish', 'Открыть фото или PDF', 'Open Image or PDF')}
        </Button>
      </div>

      {!file ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleLoad(f);
          }}
          className="rounded-[22px] border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-12 text-center space-y-4"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <Tags className="h-7 w-7" />
          </div>
          <p className="font-display text-lg font-medium text-[var(--text-primary)]">
            {tr('EXIF / GPS / PDF ma’lumotlarini tekshirish uchun fayl tashlang', 'Перетащите фото или PDF для анализа метаданных', 'Drop an image or PDF to inspect metadata')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
          <aside className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-4">
            <p className="text-xs font-medium text-[var(--text-primary)] truncate">{file.name}</p>
            {previewUrl && (
              <div className="rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                <img src={previewUrl} alt={file.name} className="block w-full h-auto max-h-[260px] object-contain" />
              </div>
            )}

            {privacyCount > 0 ? (
              <div className="flex items-start gap-2 rounded-[12px] border border-[var(--status-error)]/40 bg-[var(--status-error)]/10 p-3 text-xs text-[var(--text-primary)]">
                <ShieldAlert className="h-4 w-4 text-[var(--status-error)] shrink-0 mt-0.5" />
                <span>
                  {tr(
                    `Diqqat: ${privacyCount} ta maxfiy teg (GPS / muallif / qurilma) topildi.`,
                    `Внимание: найдено приватных тегов (GPS/автор): ${privacyCount}.`,
                    `Privacy notice: found ${privacyCount} sensitive tag(s) (location/author/device).`
                  )}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-[12px] border border-[var(--status-success)]/40 bg-[var(--status-success)]/10 p-3 text-xs text-[var(--text-primary)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)] shrink-0" />
                <span>
                  {tr('GPS joylashuv ma’lumotlari topilmadi.', 'GPS-координаты не найдены.', 'No GPS location tags detected.')}
                </span>
              </div>
            )}

            {kind === 'image' ? (
              <Button variant="primary" className="w-full" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setExportOpen(true)}>
                {tr('Tozalangan nusxani saqlash', 'Скачать без метаданных', 'Download Clean Copy')}
              </Button>
            ) : (
              <div className="space-y-2.5 text-xs">
                {(['title', 'author', 'subject', 'keywords'] as const).map((field) => (
                  <div key={field}>
                    <label className="block text-[var(--text-secondary)] mb-1 capitalize">{field}</label>
                    <input
                      type="text"
                      value={pdfFields[field]}
                      onChange={(e) => setPdfFields((p) => ({ ...p, [field]: e.target.value }))}
                      className="h-9 w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                ))}
                <div className="flex gap-2 pt-2">
                  <Button variant="primary" size="sm" className="flex-1" loading={busy} leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => void handleSavePdf(false)}>
                    {tr('Saqlash', 'Сохранить', 'Save PDF')}
                  </Button>
                  <Button variant="secondary" size="sm" loading={busy} onClick={() => void handleSavePdf(true)}>
                    {tr('Tozalash', 'Очистить', 'Strip All')}
                  </Button>
                </div>
              </div>
            )}
          </aside>

          <section className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {tr('Aniqlangan yozuvlar', 'Найденные теги', 'Detected Metadata')} ({entries.length})
              </h2>
            </div>
            {entries.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] p-10 text-center">
                {tr('Bu faylda EXIF/metadata teglari topilmadi.', 'В этом файле метаданные отсутствуют.', 'No readable metadata tags found in this file.')}
              </p>
            ) : (
              <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {entries.map((e, i) => (
                      <tr key={`${e.key}_${i}`} className={e.isPrivacy ? 'bg-[var(--status-error)]/5' : ''}>
                        <td className="px-4 py-2.5 font-medium text-[var(--text-primary)] w-48">
                          {e.key}
                          {e.isPrivacy && (
                            <span className="ml-2 text-[10px] font-semibold text-[var(--status-error)]">
                              PRIVACY
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono-tabular text-[var(--text-secondary)] break-all">
                          {e.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        defaultFileName={`${(file?.name || 'image').replace(/\.[^.]+$/, '')}-clean`}
        formats={[
          { value: 'jpg', label: 'JPG', supportsQuality: true },
          { value: 'png', label: 'PNG' },
          { value: 'webp', label: 'WEBP', supportsQuality: true },
        ]}
        onExport={handleExportCleanImage}
      />
    </div>
  );
}
