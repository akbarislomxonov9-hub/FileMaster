import {
  Archive,
  ArrowRight,
  Download,
  Eye,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  History,
  Info,
  Loader2,
  Play,
  Presentation,
  Settings2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { ProgressBar } from '../components/ui/ProgressBar';
import { createZipFromFiles } from '../features/converter/engines/archiveEngine';
import { convertDocumentFile } from '../features/converter/engines/documentEngine';
import { convertImageFile } from '../features/converter/engines/imageEngine';
import {
  checkServerCapabilities,
  runServerMediaConversion,
  type ServerCapabilities,
} from '../features/converter/engines/mediaClient';
import {
  convertSpreadsheetFile,
  parseSpreadsheetFile,
} from '../features/converter/engines/spreadsheetEngine';
import {
  CONVERSION_MATRIX,
  getFileCategory,
  getNormalizedExtension,
  getTargetOptions,
  MAX_CLIENT_UPLOAD_BYTES,
  SERVER_ENGINE_NOTES,
  type MediaCategory,
} from '../features/converter/formatMatrix';
import { useFileBridge } from '../features/files/FileBridgeContext';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import { sniffClientFileSignature } from '../features/viewer/fileInspector';
import { PART2_I18N } from '../i18n/part2';
import { formatBytes, formatTimestamp } from '../utils/formatters';

interface OutputResult {
  format: string;
  fileName: string;
  blob: Blob;
  url: string;
  outputSize: number;
  warning?: string;
}

interface QueueItem {
  id: string;
  file: File;
  ext: string;
  category: MediaCategory;
  signatureLabel: string;
  mismatchWarning?: string;
  previewUrl?: string;
  selectedTargets: string[];
  status: 'ready' | 'uploading' | 'processing' | 'completed' | 'failed';
  progress: number;
  error?: string;
  outputs: OutputResult[];
  // Per-file options
  qualityMode: 'low' | 'medium' | 'high' | 'custom';
  customQuality: number;
  keepOriginalSize: boolean;
  width?: number;
  height?: number;
  backgroundColor: string;
  sheetNames?: string[];
  selectedSheet?: string;
  delimiter: 'auto' | ',' | ';' | '\t' | '|';
  encoding: 'utf-8' | 'windows-1251';
  bitrateKbps: number;
  sampleRate: number;
  resolution: string;
  fps: number;
  includeAudio: boolean;
  expandedSettings: boolean;
}

function getCategoryIcon(category: MediaCategory) {
  switch (category) {
    case 'image':
      return FileImage;
    case 'spreadsheet':
      return FileSpreadsheet;
    case 'presentation':
      return Presentation;
    case 'audio':
      return FileAudio;
    case 'video':
      return FileVideo;
    case 'archive':
      return Archive;
    default:
      return FileText;
  }
}

function triggerDownload(url: string, fileName: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function Converter() {
  const { language } = useLanguage();
  const s = PART2_I18N[language].converter;
  const { navigate } = useNavigation();
  const { notify } = useNotifications();
  const {
    consumePendingConverterFiles,
    setPendingViewerFile,
    conversionHistory,
    recordConversion,
    clearConversionHistory,
  } = useFileBridge();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [busyBatch, setBusyBatch] = useState(false);
  const [busyZip, setBusyZip] = useState(false);
  const [showFormatsModal, setShowFormatsModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [serverCaps, setServerCaps] = useState<ServerCapabilities>({
    available: false,
    ffmpeg: false,
    maxUploadBytes: MAX_CLIENT_UPLOAD_BYTES,
    autoDeleteMinutes: 15,
  });

  useEffect(() => {
    checkServerCapabilities().then(setServerCaps);
  }, []);

  const ingestFiles = async (files: File[]) => {
    const newItems: QueueItem[] = [];

    for (const file of files) {
      if (file.size > MAX_CLIENT_UPLOAD_BYTES) {
        notify({ type: 'error', title: file.name, message: s.tooLarge });
        continue;
      }

      const ext = getNormalizedExtension(file.name);
      const category = getFileCategory(file.name);
      const targets = getTargetOptions(ext);
      const sig = await sniffClientFileSignature(file);

      let previewUrl: string | undefined;
      if (category === 'image' && !['heic', 'tiff', 'tif'].includes(ext)) {
        previewUrl = URL.createObjectURL(file);
      }

      let sheetNames: string[] | undefined;
      if (category === 'spreadsheet') {
        try {
          const parsed = await parseSpreadsheetFile(file);
          sheetNames = parsed.sheetNames;
        } catch {
          sheetNames = undefined;
        }
      }

      newItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        ext,
        category,
        signatureLabel: sig.label,
        mismatchWarning: sig.mismatchWarning,
        previewUrl,
        selectedTargets: targets.length > 0 ? [targets[0].format] : [],
        status: 'ready',
        progress: 0,
        outputs: [],
        qualityMode: 'high',
        customQuality: 85,
        keepOriginalSize: true,
        backgroundColor: '#FFFFFF',
        sheetNames,
        selectedSheet: sheetNames?.[0],
        delimiter: 'auto',
        encoding: 'utf-8',
        bitrateKbps: 192,
        sampleRate: 44100,
        resolution: 'original',
        fps: 30,
        includeAudio: true,
        expandedSettings: false,
      });
    }

    if (newItems.length > 0) {
      setQueue((prev) => [...newItems, ...prev]);
    }
  };

  useEffect(() => {
    const incoming = consumePendingConverterFiles();
    if (incoming.length > 0) {
      void ingestFiles(incoming);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    if (files.length > 0) void ingestFiles(files);
    event.target.value = '';
  };

  const updateItem = (id: string, patch: Partial<QueueItem>) => {
    setQueue((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        if (target.previewUrl) URL.revokeObjectURL(target.previewUrl);
        target.outputs.forEach((o) => URL.revokeObjectURL(o.url));
      }
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearQueue = () => {
    queue.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      item.outputs.forEach((o) => URL.revokeObjectURL(o.url));
    });
    setQueue([]);
  };

  const toggleTargetFormat = (id: string, fmt: string) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const exists = item.selectedTargets.includes(fmt);
        const next = exists
          ? item.selectedTargets.filter((f) => f !== fmt)
          : [...item.selectedTargets, fmt];
        return { ...item, selectedTargets: next };
      })
    );
  };

  const convertSingleItem = async (item: QueueItem) => {
    const options = getTargetOptions(item.ext);
    const chosen = item.selectedTargets.filter((fmt) => options.some((o) => o.format === fmt));
    if (chosen.length === 0) return;

    // Clean old blob URLs
    item.outputs.forEach((o) => URL.revokeObjectURL(o.url));
    updateItem(item.id, { status: 'processing', progress: 5, error: undefined, outputs: [] });

    const qualityNumeric =
      item.qualityMode === 'low'
        ? 0.5
        : item.qualityMode === 'medium'
          ? 0.75
          : item.qualityMode === 'high'
            ? 0.92
            : Math.max(0.1, Math.min(1, item.customQuality / 100));

    const results: OutputResult[] = [];
    const errors: string[] = [];

    for (let i = 0; i < chosen.length; i++) {
      const targetFmt = chosen[i];
      const spec = options.find((o) => o.format === targetFmt)!;
      const basePct = Math.round((i / chosen.length) * 100);
      const spanPct = Math.round(100 / chosen.length);

      try {
        if (spec.engine === 'server-ffmpeg') {
          if (!serverCaps.available || !serverCaps.ffmpeg) {
            throw new Error(s.serverOffline);
          }
          const out = await runServerMediaConversion({
            file: item.file,
            targetFormat: targetFmt,
            settings: {
              quality: item.qualityMode,
              bitrateKbps: item.bitrateKbps,
              sampleRate: item.sampleRate,
              resolution: item.resolution === 'original' ? undefined : item.resolution,
              fps: item.fps,
              includeAudio: item.includeAudio,
            },
            onUploadProgress: (pct) => {
              updateItem(item.id, {
                status: 'uploading',
                progress: basePct + Math.round((pct / 100) * spanPct * 0.35),
              });
            },
            onConvertProgress: (pct) => {
              updateItem(item.id, {
                status: 'processing',
                progress: basePct + Math.round(spanPct * (0.35 + (pct / 100) * 0.65)),
              });
            },
          });

          const url = URL.createObjectURL(out.blob);
          results.push({
            format: targetFmt,
            fileName: out.fileName,
            blob: out.blob,
            url,
            outputSize: out.outputSize,
          });
          recordConversion({
            fileName: item.file.name,
            sourceFormat: item.ext.toUpperCase(),
            targetFormat: targetFmt.toUpperCase(),
            originalSize: item.file.size,
            outputSize: out.outputSize,
            engine: 'server-ffmpeg',
            status: 'completed',
          });
        } else if (item.category === 'image') {
          const out = await convertImageFile(
            item.file,
            {
              targetFormat: targetFmt as 'png' | 'jpg' | 'webp' | 'bmp' | 'pdf',
              quality: qualityNumeric,
              backgroundColor: item.backgroundColor,
              keepOriginalSize: item.keepOriginalSize,
              width: item.width,
              height: item.height,
            },
            (pct) => updateItem(item.id, { progress: basePct + Math.round((pct / 100) * spanPct) })
          );
          const url = URL.createObjectURL(out.blob);
          results.push({
            format: targetFmt,
            fileName: out.fileName,
            blob: out.blob,
            url,
            outputSize: out.blob.size,
            warning: out.warning,
          });
          recordConversion({
            fileName: item.file.name,
            sourceFormat: item.ext.toUpperCase(),
            targetFormat: targetFmt.toUpperCase(),
            originalSize: item.file.size,
            outputSize: out.blob.size,
            engine: 'browser',
            status: 'completed',
          });
        } else if (item.category === 'document') {
          const out = await convertDocumentFile(
            item.file,
            targetFmt as 'txt' | 'pdf' | 'docx',
            (pct) => updateItem(item.id, { progress: basePct + Math.round((pct / 100) * spanPct) })
          );
          const url = URL.createObjectURL(out.blob);
          results.push({
            format: targetFmt,
            fileName: out.fileName,
            blob: out.blob,
            url,
            outputSize: out.blob.size,
            warning: out.warning,
          });
          recordConversion({
            fileName: item.file.name,
            sourceFormat: item.ext.toUpperCase(),
            targetFormat: targetFmt.toUpperCase(),
            originalSize: item.file.size,
            outputSize: out.blob.size,
            engine: 'browser',
            status: 'completed',
          });
        } else if (item.category === 'spreadsheet') {
          const out = await convertSpreadsheetFile(
            item.file,
            {
              targetFormat: targetFmt as 'xlsx' | 'csv' | 'ods' | 'pdf',
              sheetName: item.selectedSheet,
              delimiter: item.delimiter,
              encoding: item.encoding,
            },
            (pct) => updateItem(item.id, { progress: basePct + Math.round((pct / 100) * spanPct) })
          );
          const url = URL.createObjectURL(out.blob);
          results.push({
            format: targetFmt,
            fileName: out.fileName,
            blob: out.blob,
            url,
            outputSize: out.blob.size,
            warning: out.warning,
          });
          recordConversion({
            fileName: item.file.name,
            sourceFormat: item.ext.toUpperCase(),
            targetFormat: targetFmt.toUpperCase(),
            originalSize: item.file.size,
            outputSize: out.blob.size,
            engine: 'browser',
            status: 'completed',
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Conversion failed';
        errors.push(`${targetFmt.toUpperCase()}: ${msg}`);
        recordConversion({
          fileName: item.file.name,
          sourceFormat: item.ext.toUpperCase(),
          targetFormat: targetFmt.toUpperCase(),
          originalSize: item.file.size,
          engine: spec.engine,
          status: 'failed',
          error: msg,
        });
      }
    }

    if (results.length > 0 && errors.length === 0) {
      updateItem(item.id, { status: 'completed', progress: 100, outputs: results });
      notify({
        type: 'success',
        title: `${item.file.name} → ${results.map((r) => r.format.toUpperCase()).join(', ')}`,
      });
    } else if (results.length > 0) {
      updateItem(item.id, {
        status: 'completed',
        progress: 100,
        outputs: results,
        error: errors.join(' | '),
      });
    } else {
      updateItem(item.id, {
        status: 'failed',
        progress: 0,
        error: errors.join(' | ') || s.statusFailed,
      });
      notify({ type: 'error', title: item.file.name, message: errors[0] });
    }
  };

  const convertAll = async () => {
    setBusyBatch(true);
    try {
      for (const item of queue) {
        if (item.selectedTargets.length > 0 && item.status !== 'completed') {
          await convertSingleItem(item);
        }
      }
    } finally {
      setBusyBatch(false);
    }
  };

  const handleCreateZip = async () => {
    if (queue.length === 0) return;
    setBusyZip(true);
    try {
      const files = queue.map((q) => q.file);
      const { blob, fileName } = await createZipFromFiles(files, 'filemaster-bundle.zip');
      const url = URL.createObjectURL(blob);
      triggerDownload(url, fileName);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      notify({ type: 'success', title: s.zipSuccess, message: formatBytes(blob.size) });
    } catch (err) {
      notify({
        type: 'error',
        title: s.statusFailed,
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyZip(false);
    }
  };

  const convertibleCount = useMemo(
    () => queue.filter((i) => i.selectedTargets.length > 0).length,
    [queue]
  );

  const groupedMatrix = useMemo(() => Object.entries(CONVERSION_MATRIX), []);

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
            <span>{s.engineBrowser}</span>
            <span aria-hidden="true">·</span>
            <span className={serverCaps.ffmpeg ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'}>
              {serverCaps.ffmpeg ? s.serverReady : s.serverOffline}
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            {s.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
            {s.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Info className="h-4 w-4" />}
            onClick={() => setShowFormatsModal(true)}
          >
            {s.supportedFormatsBtn}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<History className="h-4 w-4" />}
            onClick={() => setShowHistoryModal(true)}
          >
            {s.historyBtn} ({conversionHistory.length})
          </Button>
        </div>
      </div>

      {/* Dropzone */}
      <Card padding="lg">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = Array.from(e.dataTransfer.files);
            if (dropped.length > 0) void ingestFiles(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className={`flex flex-col items-center justify-center rounded-[18px] border border-dashed px-6 py-12 sm:py-16 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
              : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-secondary)]/35'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFileInput}
            className="hidden"
          />
          <div className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <UploadCloud className="h-7 w-7" />
          </div>
          <p className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
            {s.dropTitle}
          </p>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-lg">
            {s.dropHint}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" size="md">
              {s.browseFiles}
            </Button>
          </div>
          <p className="mt-4 text-xs font-mono-tabular text-[var(--text-muted)]">
            {s.maxSize} · PNG, JPG, WEBP, SVG, GIF, BMP, PDF, DOCX, TXT, XLSX, CSV, ODS, MP3, WAV, FLAC, OGG, MP4, MOV, AVI, WEBM, ZIP
          </p>
        </div>
      </Card>

      {/* Queue Controls */}
      {queue.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              size="md"
              loading={busyBatch}
              loadingText={s.converting}
              disabled={convertibleCount === 0}
              leftIcon={<Play className="h-4 w-4" />}
              onClick={() => void convertAll()}
            >
              {s.convertAll} ({convertibleCount})
            </Button>
            <Button
              variant="secondary"
              size="md"
              loading={busyZip}
              leftIcon={<Archive className="h-4 w-4" />}
              onClick={() => void handleCreateZip()}
            >
              {s.createZip}
            </Button>
          </div>
          <Button variant="ghost" size="sm" leftIcon={<Trash2 className="h-4 w-4" />} onClick={clearQueue}>
            {s.clearAll}
          </Button>
        </div>
      )}

      {/* File Queue */}
      <div className="space-y-4">
        {queue.map((item) => {
          const Icon = getCategoryIcon(item.category);
          const targets = getTargetOptions(item.ext);
          const serverNote = SERVER_ENGINE_NOTES[item.ext];
          const isImageAlphaToOpaque =
            item.category === 'image' &&
            ['png', 'webp', 'svg', 'gif'].includes(item.ext) &&
            item.selectedTargets.some((t) => ['jpg', 'bmp', 'pdf'].includes(t));

          return (
            <Card key={item.id} padding="md" className="space-y-4">
              {/* Top Row */}
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-12 w-12 rounded-[10px] object-cover border border-[var(--border-subtle)] shrink-0 bg-[var(--bg-secondary)]"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)] shrink-0">
                      <Icon className="h-5.5 w-5.5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[15px] font-semibold text-[var(--text-primary)]">
                      {item.file.name}
                    </p>
                    <p className="mt-0.5 text-xs font-mono-tabular text-[var(--text-muted)]">
                      {item.ext.toUpperCase() || 'FILE'} · {formatBytes(item.file.size)} · {item.signatureLabel}
                    </p>
                    {item.mismatchWarning && (
                      <p className="mt-1 text-xs text-[var(--status-warning)]">
                        {item.mismatchWarning}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Eye className="h-4 w-4" />}
                    onClick={() => {
                      setPendingViewerFile(item.file);
                      navigate('tool-detail', { toolSlug: 'universal-viewer' });
                    }}
                  >
                    {s.openViewer}
                  </Button>
                  {targets.length > 0 && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Settings2 className="h-4 w-4" />}
                        onClick={() =>
                          updateItem(item.id, { expandedSettings: !item.expandedSettings })
                        }
                      >
                        {s.quality}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={item.status === 'uploading' || item.status === 'processing'}
                        loadingText={
                          item.status === 'uploading' ? s.statusUploading : s.statusProcessing
                        }
                        disabled={item.selectedTargets.length === 0}
                        onClick={() => void convertSingleItem(item)}
                      >
                        {s.convertOne}
                      </Button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={s.remove}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:text-[var(--status-error)] hover:bg-[var(--status-error)]/10 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Target Format Selector */}
              {targets.length > 0 ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-3 border-t border-[var(--border-subtle)]">
                  <span className="text-xs font-medium text-[var(--text-secondary)] shrink-0">
                    {s.outputFormat} ({item.ext.toUpperCase()} →)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {targets.map((opt) => {
                      const active = item.selectedTargets.includes(opt.format);
                      return (
                        <button
                          key={opt.format}
                          type="button"
                          onClick={() => toggleTargetFormat(item.id, opt.format)}
                          className={`h-8 rounded-[9px] px-3 text-xs font-mono-tabular font-medium cursor-pointer border transition-colors ${
                            active
                              ? 'bg-[var(--accent-primary)] text-white border-transparent'
                              : 'bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.format.toUpperCase()}
                        </button>
                      );
                    })}
                    <span className="text-[11px] text-[var(--text-muted)] ml-1">
                      {targets[0]?.engine === 'server-ffmpeg' ? s.engineServer : s.engineBrowser}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--status-warning)]">
                  {serverNote || s.noTargetSupport}
                </p>
              )}

              {/* Warnings */}
              {item.ext === 'gif' && (
                <p className="text-xs text-[var(--status-warning)]">{s.gifWarning}</p>
              )}

              {/* Expandable Options Panel */}
              {item.expandedSettings && targets.length > 0 && (
                <div className="rounded-[14px] bg-[var(--bg-secondary)]/55 border border-[var(--border-subtle)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  {/* Quality Presets */}
                  <div className="space-y-1.5">
                    <label className="font-medium text-[var(--text-secondary)] block">
                      {s.quality}
                    </label>
                    <select
                      value={item.qualityMode}
                      onChange={(e) =>
                        updateItem(item.id, {
                          qualityMode: e.target.value as QueueItem['qualityMode'],
                        })
                      }
                      className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)]"
                    >
                      <option value="low">{s.low}</option>
                      <option value="medium">{s.medium}</option>
                      <option value="high">{s.high}</option>
                      <option value="custom">{s.custom}</option>
                    </select>
                  </div>

                  {item.category === 'image' && (
                    <>
                      {item.qualityMode === 'custom' && (
                        <div className="space-y-1.5">
                          <label className="font-medium text-[var(--text-secondary)] block tabular-nums">
                            {s.quality}: {item.customQuality}%
                          </label>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={item.customQuality}
                            onChange={(e) =>
                              updateItem(item.id, { customQuality: Number(e.target.value) })
                            }
                            className="w-full accent-[var(--accent-primary)]"
                          />
                        </div>
                      )}
                      <label className="flex items-center gap-2 self-end pb-2 cursor-pointer text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={item.keepOriginalSize}
                          onChange={(e) =>
                            updateItem(item.id, { keepOriginalSize: e.target.checked })
                          }
                          className="accent-[var(--accent-primary)]"
                        />
                        <span>{s.keepDimensions}</span>
                      </label>
                      {!item.keepOriginalSize && (
                        <div className="space-y-1.5">
                          <label className="font-medium text-[var(--text-secondary)] block">
                            {s.width}
                          </label>
                          <input
                            type="number"
                            min={16}
                            max={8192}
                            placeholder="1280"
                            value={item.width || ''}
                            onChange={(e) =>
                              updateItem(item.id, {
                                width: e.target.value ? Number(e.target.value) : undefined,
                              })
                            }
                            className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)] font-mono-tabular"
                          />
                        </div>
                      )}
                      {isImageAlphaToOpaque && (
                        <div className="space-y-1.5">
                          <label className="font-medium text-[var(--text-secondary)] block">
                            {s.backgroundColor}
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={item.backgroundColor}
                              onChange={(e) =>
                                updateItem(item.id, { backgroundColor: e.target.value })
                              }
                              className="h-9 w-12 rounded-[8px] cursor-pointer bg-transparent border border-[var(--border-subtle)]"
                            />
                            <span className="font-mono-tabular text-[var(--text-muted)]">
                              {item.backgroundColor}
                            </span>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {item.category === 'spreadsheet' && (
                    <>
                      {item.sheetNames && item.sheetNames.length > 0 && (
                        <div className="space-y-1.5">
                          <label className="font-medium text-[var(--text-secondary)] block">
                            {s.sheetLabel}
                          </label>
                          <select
                            value={item.selectedSheet || item.sheetNames[0]}
                            onChange={(e) =>
                              updateItem(item.id, { selectedSheet: e.target.value })
                            }
                            className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)]"
                          >
                            {item.sheetNames.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <label className="font-medium text-[var(--text-secondary)] block">
                          {s.delimiterLabel}
                        </label>
                        <select
                          value={item.delimiter}
                          onChange={(e) =>
                            updateItem(item.id, {
                              delimiter: e.target.value as QueueItem['delimiter'],
                            })
                          }
                          className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)]"
                        >
                          <option value="auto">Auto</option>
                          <option value=",">Comma (,)</option>
                          <option value=";">Semicolon (;)</option>
                          <option value={'\t'}>Tab</option>
                          <option value="|">Pipe (|)</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-medium text-[var(--text-secondary)] block">
                          {s.encodingLabel}
                        </label>
                        <select
                          value={item.encoding}
                          onChange={(e) =>
                            updateItem(item.id, {
                              encoding: e.target.value as QueueItem['encoding'],
                            })
                          }
                          className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)]"
                        >
                          <option value="utf-8">UTF-8</option>
                          <option value="windows-1251">Windows-1251</option>
                        </select>
                      </div>
                    </>
                  )}

                  {item.category === 'audio' && (
                    <>
                      <div className="space-y-1.5">
                        <label className="font-medium text-[var(--text-secondary)] block">
                          {s.bitrate}
                        </label>
                        <select
                          value={item.bitrateKbps}
                          onChange={(e) =>
                            updateItem(item.id, { bitrateKbps: Number(e.target.value) })
                          }
                          className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)] font-mono-tabular"
                        >
                          <option value={96}>96 kbps</option>
                          <option value={128}>128 kbps</option>
                          <option value={192}>192 kbps</option>
                          <option value={320}>320 kbps</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-medium text-[var(--text-secondary)] block">
                          {s.sampleRate}
                        </label>
                        <select
                          value={item.sampleRate}
                          onChange={(e) =>
                            updateItem(item.id, { sampleRate: Number(e.target.value) })
                          }
                          className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)] font-mono-tabular"
                        >
                          <option value={22050}>22050 Hz</option>
                          <option value={44100}>44100 Hz</option>
                          <option value={48000}>48000 Hz</option>
                        </select>
                      </div>
                    </>
                  )}

                  {item.category === 'video' && (
                    <>
                      <div className="space-y-1.5">
                        <label className="font-medium text-[var(--text-secondary)] block">
                          {s.resolution}
                        </label>
                        <select
                          value={item.resolution}
                          onChange={(e) => updateItem(item.id, { resolution: e.target.value })}
                          className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)]"
                        >
                          <option value="original">{s.originalLabel}</option>
                          <option value="1920x1080">1080p</option>
                          <option value="1280x720">720p</option>
                          <option value="854x480">480p</option>
                          <option value="640x360">360p</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-medium text-[var(--text-secondary)] block">
                          {s.frameRate}
                        </label>
                        <select
                          value={item.fps}
                          onChange={(e) => updateItem(item.id, { fps: Number(e.target.value) })}
                          className="h-9 w-full rounded-[9px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 text-[var(--text-primary)] font-mono-tabular"
                        >
                          <option value={24}>24 fps</option>
                          <option value={30}>30 fps</option>
                          <option value={60}>60 fps</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 self-end pb-2 cursor-pointer text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={item.includeAudio}
                          onChange={(e) =>
                            updateItem(item.id, { includeAudio: e.target.checked })
                          }
                          className="accent-[var(--accent-primary)]"
                        />
                        <span>{s.includeAudio}</span>
                      </label>
                    </>
                  )}
                </div>
              )}

              {/* Live Progress Bar */}
              {(item.status === 'uploading' || item.status === 'processing') && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                      {item.status === 'uploading' ? s.statusUploading : s.statusProcessing}
                    </span>
                    <span className="font-mono-tabular">{item.progress}%</span>
                  </div>
                  <ProgressBar value={item.progress} />
                </div>
              )}

              {/* Error */}
              {item.error && (
                <div className="rounded-[12px] border border-[var(--status-error)]/30 bg-[var(--status-error)]/10 px-3.5 py-2.5 text-xs text-[var(--status-error)]">
                  {item.error}
                </div>
              )}

              {/* Real Converted Outputs & Before/After Delta */}
              {item.outputs.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  {item.outputs.map((out) => {
                    const diff = out.outputSize - item.file.size;
                    const pct =
                      item.file.size > 0
                        ? Math.round((Math.abs(diff) / item.file.size) * 100)
                        : 0;
                    return (
                      <div
                        key={out.fileName}
                        className="rounded-[12px] border border-[var(--status-success)]/30 bg-[var(--status-success)]/8 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="font-medium text-sm text-[var(--text-primary)] truncate">
                            {out.fileName}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono-tabular text-[var(--text-secondary)]">
                            <span>
                              {s.beforeLabel}: {formatBytes(item.file.size)}
                            </span>
                            <ArrowRight className="h-3 w-3 inline" />
                            <span>
                              {s.afterLabel}: {formatBytes(out.outputSize)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                diff < 0
                                  ? 'text-[var(--status-success)]'
                                  : diff > 0
                                    ? 'text-[var(--status-warning)]'
                                    : ''
                              }
                            >
                              {diff < 0
                                ? `-${pct}% ${s.smallerBy}`
                                : diff > 0
                                  ? `+${pct}% ${s.largerBy}`
                                  : s.sameSize}
                            </span>
                          </div>
                          {out.warning && (
                            <p className="text-[11px] text-[var(--status-warning)]">{out.warning}</p>
                          )}
                        </div>
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<Download className="h-4 w-4" />}
                          onClick={() => triggerDownload(out.url, out.fileName)}
                        >
                          {s.download}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Privacy Notice */}
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{s.privacyNote}</p>

      {/* Supported Formats Matrix Modal */}
      <Modal
        open={showFormatsModal}
        onClose={() => setShowFormatsModal(false)}
        title={s.supportedFormatsBtn}
        size="lg"
      >
        <div className="divide-y divide-[var(--border-subtle)] text-xs">
          {groupedMatrix.map(([src, targets]) => (
            <div key={src} className="py-2.5 flex items-center justify-between gap-4">
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)] w-16 shrink-0">
                {src.toUpperCase()}
              </span>
              <span className="flex-1 text-[var(--text-secondary)] font-mono-tabular">
                → {targets.map((t) => t.format.toUpperCase()).join(', ')}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                {targets[0]?.engine === 'server-ffmpeg' ? 'FFmpeg' : 'Browser'}
              </span>
            </div>
          ))}
        </div>
      </Modal>

      {/* Real Conversion History Modal */}
      <Modal
        open={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        title={s.historyTitle}
        size="lg"
      >
        {conversionHistory.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">{s.historyEmpty}</p>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button variant="danger" size="sm" onClick={clearConversionHistory}>
                {s.clearHistory}
              </Button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {conversionHistory.map((entry) => (
                <div key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text-primary)] truncate">
                      {entry.fileName}
                    </div>
                    <div className="font-mono-tabular text-[var(--text-muted)]">
                      {entry.sourceFormat} → {entry.targetFormat} · {formatBytes(entry.originalSize)}
                      {entry.outputSize ? ` → ${formatBytes(entry.outputSize)}` : ''} ·{' '}
                      <span
                        className={
                          entry.status === 'completed'
                            ? 'text-[var(--status-success)]'
                            : 'text-[var(--status-error)]'
                        }
                      >
                        {entry.status}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[var(--text-muted)] shrink-0">
                    {formatTimestamp(entry.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
