import {
  AlertTriangle,
  Archive,
  CheckSquare,
  Download,
  FileArchive,
  FolderOpen,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import JSZip from 'jszip';
import { useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/ProgressBar';
import {
  decompressGzipBuffer,
  extractZipEntrySafe,
  inspectZipArchive,
  isPathUnsafe,
  MAX_ARCHIVE_ENTRIES,
  MAX_ARCHIVE_TOTAL_BYTES,
  parseTarEntries,
  type ArchiveEntryInfo,
} from '../features/converter/engines/archiveEngine';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import { formatBytes } from '../utils/formatters';

interface EditableZipEntry extends ArchiveEntryInfo {
  selected: boolean;
  customName?: string;
  addedFile?: File;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ArchiveStudio() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [archiveName, setArchiveName] = useState('filemaster-archive.zip');
  const [archiveKind, setArchiveKind] = useState<'zip' | 'tar' | 'gz' | '7z' | 'empty'>('empty');
  const [zipRef, setZipRef] = useState<JSZip | null>(null);
  const [entries, setEntries] = useState<EditableZipEntry[]>([]);
  const [compressionLevel, setCompressionLevel] = useState(6);
  const [truncated, setTruncated] = useState(false);
  const [unsafeCount, setUnsafeCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [gzipFile, setGzipFile] = useState<File | null>(null);

  const openInputRef = useRef<HTMLInputElement>(null);
  const addFilesInputRef = useRef<HTMLInputElement>(null);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => (e.customName || e.path).toLowerCase().includes(q));
  }, [entries, search]);

  const handleOpenArchive = async (file: File) => {
    const lower = file.name.toLowerCase();
    setNotice(null);
    setTruncated(false);
    setUnsafeCount(0);
    setZipRef(null);
    setGzipFile(null);
    setArchiveName(file.name);

    if (lower.endsWith('.7z')) {
      setArchiveKind('7z');
      setEntries([]);
      setNotice(
        tr(
          '7Z formati brauzerda bepul ochiq-kodli kutubxonalar orqali to‘liq qo‘llab-quvvatlanmaydi (va parolli arxivlar buzilmaydi). ZIP/TAR/GZ fayllardan foydalaning.',
          'Формат 7Z не поддерживается напрямую в браузере (взлом паролей не выполняется). Используйте ZIP, TAR или GZ.',
          '7Z extraction is not supported directly in browser without native binaries, and encrypted archives are never cracked. Please use ZIP, TAR, or GZ.'
        )
      );
      return;
    }

    setBusy(true);
    try {
      if (lower.endsWith('.zip')) {
        const res = await inspectZipArchive(file);
        setArchiveKind('zip');
        setZipRef(res.zip);
        setTruncated(res.truncated);
        setUnsafeCount(res.unsafeCount);
        setEntries(res.entries.map((e) => ({ ...e, selected: false })));
        if (res.truncated) {
          setNotice(
            tr(
              `Xavfsizlik cheklovi: ko‘pi bilan ${MAX_ARCHIVE_ENTRIES} ta fayl va ${Math.round(MAX_ARCHIVE_TOTAL_BYTES / 1024 / 1024)} MB ko‘rsatiladi.`,
              `Ограничение безопасности: показано до ${MAX_ARCHIVE_ENTRIES} записей.`,
              `Safety cap applied: showing up to ${MAX_ARCHIVE_ENTRIES} entries / ${Math.round(MAX_ARCHIVE_TOTAL_BYTES / 1024 / 1024)} MB.`
            )
          );
        }
      } else if (lower.endsWith('.tar')) {
        const buf = await file.arrayBuffer();
        const parsed = parseTarEntries(buf);
        setArchiveKind('tar');
        setEntries(parsed.map((e) => ({ ...e, selected: false })));
        setUnsafeCount(parsed.filter((e) => e.unsafePath).length);
      } else if (lower.endsWith('.gz') || lower.endsWith('.tgz')) {
        setGzipFile(file);
        const decompressed = await decompressGzipBuffer(file);
        if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) {
          const parsed = parseTarEntries(decompressed);
          setArchiveKind('tar');
          setEntries(parsed.map((e) => ({ ...e, selected: false })));
          setUnsafeCount(parsed.filter((e) => e.unsafePath).length);
        } else {
          setArchiveKind('gz');
          const outName = file.name.replace(/\.gz$/i, '') || 'decompressed.bin';
          setEntries([
            {
              path: outName,
              name: outName,
              ext: (outName.split('.').pop() || '').toUpperCase(),
              size: decompressed.byteLength,
              isDir: false,
              selected: false,
            },
          ]);
        }
      } else {
        await handleAddFiles([file]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Archive read error';
      const isEncrypted = /encrypt|password/i.test(msg);
      setNotice(
        isEncrypted
          ? tr(
              'Ushbu arxiv parol bilan himoyalangan. Parol buzish yoki chetlab o‘tish funksiyasi yo‘q.',
              'Этот архив защищён паролем. Взлом паролей не поддерживается.',
              'This archive is encrypted/password-protected. Password cracking is not supported.'
            )
          : msg
      );
      notify({ type: 'error', title: file.name, message: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleAddFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    if (archiveKind === 'empty' || archiveKind === 'tar' || archiveKind === 'gz' || archiveKind === '7z') {
      setArchiveKind('zip');
      setZipRef(null);
      setArchiveName('new-archive.zip');
    }
    const added: EditableZipEntry[] = arr.map((f) => {
      const safeName = f.name.replace(/[/\\:*?"<>|]+/g, '_');
      return {
        path: safeName,
        name: safeName,
        ext: (safeName.split('.').pop() || '').toUpperCase(),
        size: f.size,
        isDir: false,
        selected: false,
        addedFile: f,
      };
    });
    setEntries((prev) => [...prev, ...added].slice(0, MAX_ARCHIVE_ENTRIES));
  };

  const handleBuildAndDownloadZip = async () => {
    const fileEntries = entries.filter((e) => !e.isDir && !e.unsafePath);
    if (!fileEntries.length) return;
    setBusy(true);
    setProgress(5);
    try {
      const outZip = new JSZip();
      for (const entry of fileEntries) {
        const targetName = (entry.customName || entry.path).replace(/^\/+/, '');
        if (isPathUnsafe(targetName)) continue;
        if (entry.addedFile) {
          outZip.file(targetName, entry.addedFile);
        } else if (zipRef) {
          const blob = await extractZipEntrySafe(zipRef, entry.path);
          outZip.file(targetName, blob);
        }
      }
      const blob = await outZip.generateAsync(
        { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: compressionLevel } },
        (meta) => setProgress(Math.round(meta.percent))
      );
      const outName = archiveName.toLowerCase().endsWith('.zip') ? archiveName : `${archiveName}.zip`;
      triggerDownload(blob, outName);
      notify({
        type: 'success',
        title: tr('ZIP saqlandi', 'ZIP сохранён', 'ZIP saved'),
        message: `${outName} (${formatBytes(blob.size)})`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: tr('ZIP yaratilmadi', 'Ошибка создания ZIP', 'ZIP error'),
        message: err instanceof Error ? err.message : 'Failed',
      });
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const extractEntries = async (subset: EditableZipEntry[]) => {
    const filesOnly = subset.filter((e) => !e.isDir && !e.unsafePath);
    if (!filesOnly.length) return;
    setBusy(true);
    try {
      if (archiveKind === 'gz' && gzipFile) {
        const buf = await decompressGzipBuffer(gzipFile);
        triggerDownload(new Blob([buf]), filesOnly[0].name);
        return;
      }

      if (filesOnly.length === 1) {
        const item = filesOnly[0];
        if (item.addedFile) {
          triggerDownload(item.addedFile, item.customName || item.name);
        } else if (zipRef) {
          const blob = await extractZipEntrySafe(zipRef, item.path);
          triggerDownload(blob, (item.customName || item.name).split('/').pop() || item.name);
        }
        return;
      }

      for (const item of filesOnly.slice(0, 15)) {
        if (item.addedFile) {
          triggerDownload(item.addedFile, item.customName || item.name);
        } else if (zipRef) {
          const blob = await extractZipEntrySafe(zipRef, item.path);
          triggerDownload(blob, (item.customName || item.name).split('/').pop() || item.name);
        }
      }
      if (filesOnly.length > 15) {
        notify({
          type: 'info',
          title: tr('15 ta fayl yuklab olindi', 'Скачано 15 файлов', 'Extracted first 15 files'),
          message: tr(
            'Brauzer cheklovi sababli barcha fayllarni bitta ZIP sifatida saqlash tavsiya etiladi.',
            'Из-за ограничений браузера используйте ZIP-сборку для больших пачек.',
            'Use Save ZIP for batches larger than 15 files.'
          ),
        });
      }
    } catch (err) {
      notify({
        type: 'error',
        title: tr('Ajratib olishda xato', 'Ошибка распаковки', 'Extract error'),
        message: err instanceof Error ? err.message : 'Failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const selectedCount = entries.filter((e) => e.selected && !e.isDir).length;
  const totalSize = entries.reduce((acc, e) => acc + (e.size || 0), 0);

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Archive Studio
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              'ZIP yaratish, tahrirlash va xavfsiz ochish · TAR/GZ ko‘rish · 100% bepul va lokal.',
              'Создание, редактирование и безопасное извлечение ZIP · Просмотр TAR/GZ · 100% бесплатно.',
              'Create, edit, inspect, and safely extract ZIP archives · Read-only TAR/GZ inspection · 100% free.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={openInputRef}
            type="file"
            accept=".zip,.tar,.gz,.tgz,.7z"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleOpenArchive(f);
              e.target.value = '';
            }}
          />
          <input
            ref={addFilesInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleAddFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <Button variant="secondary" size="sm" leftIcon={<FolderOpen className="h-4 w-4" />} onClick={() => openInputRef.current?.click()}>
            {tr('Arxiv ochish', 'Открыть архив', 'Open Archive')}
          </Button>
          <Button variant="secondary" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => addFilesInputRef.current?.click()}>
            {tr('Fayl qo‘shish', 'Добавить файлы', 'Add Files')}
          </Button>
          {archiveKind === 'zip' && (
            <Button
              variant="primary"
              size="sm"
              loading={busy}
              disabled={!entries.some((e) => !e.isDir && !e.unsafePath)}
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => void handleBuildAndDownloadZip()}
            >
              {tr('ZIP saqlash', 'Сохранить ZIP', 'Save ZIP')}
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-4 py-3 text-xs text-[var(--text-primary)]">
          <AlertTriangle className="h-4 w-4 text-[var(--status-warning)] shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {unsafeCount > 0 && (
        <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--status-error)]/40 bg-[var(--status-error)]/10 px-4 py-3 text-xs text-[var(--text-primary)]">
          <ShieldCheck className="h-4 w-4 text-[var(--status-error)] shrink-0 mt-0.5" />
          <span>
            {tr(
              `${unsafeCount} ta xavfli yo‘l (path traversal) bloklandi.`,
              `Заблокировано небезопасных путей: ${unsafeCount}.`,
              `Blocked ${unsafeCount} unsafe archive path(s) (path traversal protection).`
            )}
          </span>
        </div>
      )}

      {entries.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer.files;
            if (!dropped?.length) return;
            if (dropped.length === 1 && /\.(zip|tar|gz|tgz|7z)$/i.test(dropped[0].name)) {
              void handleOpenArchive(dropped[0]);
            } else {
              void handleAddFiles(dropped);
            }
          }}
          className="rounded-[22px] border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-12 text-center space-y-4"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <Archive className="h-7 w-7" />
          </div>
          <div>
            <p className="font-display text-lg font-medium text-[var(--text-primary)]">
              {tr('ZIP / TAR / GZ tashlang yoki yangi arxiv yarating', 'Перетащите ZIP/TAR/GZ или добавьте файлы', 'Drop an archive or files to build a ZIP')}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {tr(
                `Xavfsizlik chegarasi: ${MAX_ARCHIVE_ENTRIES} fayl · ${Math.round(MAX_ARCHIVE_TOTAL_BYTES / 1024 / 1024)} MB maksimal hajm`,
                `Лимиты безопасности: ${MAX_ARCHIVE_ENTRIES} файлов · ${Math.round(MAX_ARCHIVE_TOTAL_BYTES / 1024 / 1024)} МБ`,
                `Safety limits: max ${MAX_ARCHIVE_ENTRIES} entries · ${Math.round(MAX_ARCHIVE_TOTAL_BYTES / 1024 / 1024)} MB uncompressed`
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button variant="primary" onClick={() => openInputRef.current?.click()} leftIcon={<Upload className="h-4 w-4" />}>
              {tr('Arxiv ochish', 'Открыть архив', 'Open Archive')}
            </Button>
            <Button variant="secondary" onClick={() => addFilesInputRef.current?.click()} leftIcon={<Plus className="h-4 w-4" />}>
              {tr('Yangi ZIP yaratish', 'Создать ZIP', 'Create New ZIP')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <FileArchive className="h-4 w-4 text-[var(--accent-primary)]" />
                <input
                  type="text"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  className="bg-transparent border-b border-transparent focus:border-[var(--accent-primary)] focus:outline-none px-1 py-0.5 text-xs font-medium"
                />
              </span>
              <span className="font-mono-tabular text-[var(--text-secondary)]">
                {entries.length} · {formatBytes(totalSize)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {archiveKind === 'zip' && (
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span>{tr('Siqish:', 'Сжатие:', 'Level:')}</span>
                  <input
                    type="range"
                    min={1}
                    max={9}
                    value={compressionLevel}
                    onChange={(e) => setCompressionLevel(Number(e.target.value))}
                    className="w-20 accent-[var(--accent-primary)]"
                  />
                  <span className="font-mono-tabular w-4">{compressionLevel}</span>
                </label>
              )}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('Qidirish…', 'Поиск…', 'Filter…')}
                className="h-8 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
              />
              {(archiveKind === 'zip' || archiveKind === 'gz') && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={selectedCount === 0 || busy}
                    onClick={() => void extractEntries(entries.filter((e) => e.selected))}
                  >
                    {tr('Tanlanganlarni ochish', 'Извлечь выбр.', 'Extract Selected')} ({selectedCount})
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void extractEntries(entries)}
                  >
                    {tr('Barchasini ochish', 'Извлечь всё', 'Extract All')}
                  </Button>
                </>
              )}
            </div>
          </div>

          {busy && progress > 0 && (
            <div className="px-4 py-2 border-b border-[var(--border-subtle)]">
              <ProgressBar value={progress} />
            </div>
          )}

          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5 w-10"></th>
                  <th className="px-2 py-2.5">{tr('Nomi / Yo‘li', 'Имя / Путь', 'Name / Path')}</th>
                  <th className="px-3 py-2.5 w-24">{tr('Turi', 'Тип', 'Type')}</th>
                  <th className="px-3 py-2.5 w-28">{tr('Hajmi', 'Размер', 'Size')}</th>
                  <th className="px-4 py-2.5 w-24 text-right">{tr('Amal', 'Действие', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredEntries.map((entry, idx) => (
                  <tr
                    key={`${entry.path}_${idx}`}
                    className={entry.unsafePath ? 'bg-[var(--status-error)]/10' : 'hover:bg-[var(--bg-secondary)]/40'}
                  >
                    <td className="px-4 py-2.5">
                      {!entry.isDir && !entry.unsafePath && (
                        <button
                          type="button"
                          onClick={() =>
                            setEntries((prev) =>
                              prev.map((e) => (e === entry ? { ...e, selected: !e.selected } : e))
                            )
                          }
                          className="text-[var(--text-secondary)] hover:text-[var(--accent-primary)] cursor-pointer"
                        >
                          {entry.selected ? <CheckSquare className="h-4 w-4 text-[var(--accent-primary)]" /> : <Square className="h-4 w-4" />}
                        </button>
                      )}
                    </td>
                    <td className="px-2 py-2.5">
                      {archiveKind === 'zip' && !entry.isDir && !entry.unsafePath ? (
                        <input
                          type="text"
                          value={entry.customName ?? entry.path}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEntries((prev) =>
                              prev.map((x) => (x === entry ? { ...x, customName: val } : x))
                            );
                          }}
                          className="w-full bg-transparent border-b border-transparent focus:border-[var(--accent-primary)] focus:outline-none text-[var(--text-primary)]"
                        />
                      ) : (
                        <span className={entry.unsafePath ? 'text-[var(--status-error)] line-through' : 'text-[var(--text-primary)]'}>
                          {entry.path}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[var(--text-secondary)]">
                      {entry.isDir ? 'DIR' : entry.ext || 'FILE'}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[var(--text-secondary)]">
                      {entry.isDir ? '—' : formatBytes(entry.size)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {!entry.isDir && !entry.unsafePath && (archiveKind === 'zip' || archiveKind === 'gz') && (
                          <button
                            type="button"
                            onClick={() => void extractEntries([entry])}
                            className="p-1.5 rounded-[7px] hover:bg-[var(--bg-secondary)] text-[var(--accent-primary)] cursor-pointer"
                            title={tr('Yuklab olish', 'Скачать', 'Extract')}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {archiveKind === 'zip' && (
                          <button
                            type="button"
                            onClick={() => setEntries((prev) => prev.filter((x) => x !== entry))}
                            className="p-1.5 rounded-[7px] hover:bg-[var(--bg-secondary)] text-[var(--status-error)] cursor-pointer"
                            title={tr('O‘chirish', 'Удалить', 'Remove')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {truncated && (
            <p className="px-4 py-2 text-[11px] text-[var(--status-warning)] border-t border-[var(--border-subtle)]">
              {tr('Ro‘yxat xavfsizlik cheklovi bilan qisqartirildi.', 'Список ограничен лимитом безопасности.', 'Listing truncated by safety cap.')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
