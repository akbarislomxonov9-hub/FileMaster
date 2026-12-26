import {
  ArrowLeftRight,
  Download,
  Info,
  Maximize2,
  RotateCw,
  Star,
  Trash2,
  UploadCloud,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { StateView } from '../components/ui/StateView';
import { sanitizeSvgMarkup } from '../features/converter/engines/imageEngine';
import { getFileCategory, getNormalizedExtension } from '../features/converter/formatMatrix';
import { useFileBridge } from '../features/files/FileBridgeContext';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { sniffClientFileSignature, type ClientSignatureInfo } from '../features/viewer/fileInspector';
import { MediaViewerPane } from '../features/viewer/MediaViewerPane';
import { PdfViewerPane } from '../features/viewer/PdfViewerPane';
import {
  ArchiveViewerPane,
  DocumentViewerPane,
  PresentationViewerPane,
  SpreadsheetViewerPane,
} from '../features/viewer/StructuredViewerPane';
import { PART2_I18N } from '../i18n/part2';
import { formatBytes } from '../utils/formatters';

export default function Viewer() {
  const { language } = useLanguage();
  const s = PART2_I18N[language].viewer;
  const { navigate, favorites, toggleFavorite } = useNavigation();
  const { pendingViewerFile, setPendingViewerFile, addPendingConverterFiles } = useFileBridge();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageWrapRef = useRef<HTMLDivElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [recentFiles, setRecentFiles] = useState<File[]>([]);
  const [signature, setSignature] = useState<ClientSignatureInfo | null>(null);
  const [showInfo, setShowInfo] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  // Image viewer state
  const [imgUrl, setImgUrl] = useState<string>('');
  const [imgZoom, setImgZoom] = useState(1);
  const [imgRotation, setImgRotation] = useState(0);
  const [imgFit, setImgFit] = useState(true);
  const [imgDims, setImgDims] = useState<string | undefined>();

  // Extra discovered metadata
  const [extraMeta, setExtraMeta] = useState<{
    duration?: number;
    dimensions?: string;
    pages?: number;
    sheets?: number;
    slides?: number;
  }>({});

  const openFile = async (next: File) => {
    setFile(next);
    setExtraMeta({});
    setImgDims(undefined);
    setImgZoom(1);
    setImgRotation(0);
    setImgFit(true);
    setRecentFiles((prev) => [next, ...prev.filter((f) => f.name !== next.name)].slice(0, 5));
    const sig = await sniffClientFileSignature(next);
    setSignature(sig);
  };

  useEffect(() => {
    if (pendingViewerFile) {
      void openFile(pendingViewerFile);
      setPendingViewerFile(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingViewerFile]);

  // Manage sanitized blob URL for image viewing (SVG scripts stripped!)
  useEffect(() => {
    if (!file) {
      setImgUrl('');
      return;
    }
    const ext = getNormalizedExtension(file.name);
    const cat = getFileCategory(file.name);
    if (cat !== 'image') {
      setImgUrl('');
      return;
    }

    let url = '';
    let cancelled = false;

    const load = async () => {
      if (ext === 'svg') {
        const raw = await file.text();
        const safe = sanitizeSvgMarkup(raw);
        const blob = new Blob([safe], { type: 'image/svg+xml;charset=utf-8' });
        url = URL.createObjectURL(blob);
      } else {
        url = URL.createObjectURL(file);
      }
      if (!cancelled) setImgUrl(url);
    };

    void load();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const f = event.target.files?.[0];
    if (f) void openFile(f);
    event.target.value = '';
  };

  const ext = file ? getNormalizedExtension(file.name) : '';
  const category = file ? getFileCategory(file.name) : 'unknown';
  const isFavViewer = favorites.includes('universal-viewer');

  const handleDownload = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const renderMainPreview = () => {
    if (!file) return null;

    if (category === 'image' && !['heic', 'tiff', 'tif'].includes(ext)) {
      return (
        <div
          ref={imageWrapRef}
          className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/45 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setImgFit(false);
                  setImgZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))));
                }}
                className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] cursor-pointer"
                aria-label={s.zoomOut}
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-tabular w-11 text-center text-[var(--text-secondary)]">
                {imgFit ? 'Fit' : `${Math.round(imgZoom * 100)}%`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setImgFit(false);
                  setImgZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))));
                }}
                className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] cursor-pointer"
                aria-label={s.zoomIn}
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setImgFit(true);
                  setImgZoom(1);
                }}
                className="h-8 rounded-[8px] border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium cursor-pointer"
              >
                {s.fitScreen}
              </button>
              <button
                type="button"
                onClick={() => {
                  setImgFit(false);
                  setImgZoom(1);
                }}
                className="h-8 rounded-[8px] border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium cursor-pointer hidden sm:inline-flex items-center"
              >
                1:1
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setImgRotation((r) => (r + 90) % 360)}
                className="h-8 inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{s.rotate}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (document.fullscreenElement) void document.exitFullscreen();
                  else void imageWrapRef.current?.requestFullscreen().catch(() => undefined);
                }}
                className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] cursor-pointer"
                aria-label={s.fullscreen}
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="min-h-[380px] max-h-[68vh] overflow-auto flex items-center justify-center p-6">
            {imgUrl && (
              <img
                src={imgUrl}
                alt={file.name}
                onLoad={(e) => {
                  const im = e.currentTarget;
                  if (im.naturalWidth) {
                    setImgDims(`${im.naturalWidth} × ${im.naturalHeight} px`);
                  }
                }}
                style={{
                  transform: `rotate(${imgRotation}deg) ${imgFit ? '' : `scale(${imgZoom})`}`,
                  transformOrigin: 'center center',
                }}
                className={`transition-transform duration-150 rounded-[4px] ${
                  imgFit ? 'max-w-full max-h-[60vh] object-contain' : 'max-w-none'
                }`}
              />
            )}
          </div>
        </div>
      );
    }

    if (ext === 'pdf') {
      return <PdfViewerPane file={file} onMeta={(m) => setExtraMeta((prev) => ({ ...prev, pages: m.pages }))} />;
    }

    if (['docx', 'txt', 'rtf'].includes(ext)) {
      return <DocumentViewerPane file={file} ext={ext} />;
    }

    if (category === 'spreadsheet') {
      return (
        <SpreadsheetViewerPane
          file={file}
          onMeta={(m) => setExtraMeta((prev) => ({ ...prev, sheets: m.sheets }))}
        />
      );
    }

    if (ext === 'pptx') {
      return (
        <PresentationViewerPane
          file={file}
          onMeta={(m: { slides: number }) => setExtraMeta((prev) => ({ ...prev, slides: m.slides }))}
        />
      );
    }

    if (category === 'audio') {
      return (
        <MediaViewerPane
          file={file}
          kind="audio"
          onMeta={(m) => setExtraMeta((prev) => ({ ...prev, duration: m.duration }))}
        />
      );
    }

    if (category === 'video') {
      return (
        <MediaViewerPane
          file={file}
          kind="video"
          onMeta={(m) =>
            setExtraMeta((prev) => ({
              ...prev,
              duration: m.duration,
              dimensions: m.dimensions,
            }))
          }
        />
      );
    }

    if (category === 'archive') {
      return <ArchiveViewerPane file={file} ext={ext} />;
    }

    return (
      <StateView
        kind="unsupported-file"
        title={s.unsupportedTitle}
        description={s.unsupportedBody}
        actionLabel={s.download}
        onAction={handleDownload}
      />
    );
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            {s.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
            {s.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<UploadCloud className="h-4 w-4" />}
            onClick={() => fileInputRef.current?.click()}
          >
            {s.browseFile}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            className="hidden"
          />
          {file && (
            <>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Info className="h-4 w-4" />}
                onClick={() => setShowInfo((prev) => !prev)}
              >
                {showInfo ? s.hideInfo : s.showInfo}
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<ArrowLeftRight className="h-4 w-4" />}
                onClick={() => {
                  addPendingConverterFiles([file]);
                  navigate('tool-detail', { toolSlug: 'universal-converter' });
                }}
              >
                {s.openInConverter}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={handleDownload}
              >
                {s.download}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleFavorite('universal-viewer')}
                aria-label="Favorite"
              >
                <Star
                  className={`h-4 w-4 ${isFavViewer ? 'text-[#FFB84D]' : ''}`}
                  fill={isFavViewer ? 'currentColor' : 'none'}
                />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmRemoveOpen(true)}
                aria-label={s.removeFile}
              >
                <Trash2 className="h-4 w-4 text-[var(--status-error)]" />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Recent Files Quick Switch */}
      {recentFiles.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs text-[var(--text-muted)] shrink-0">{s.recentFiles}:</span>
          {recentFiles.map((rf) => (
            <button
              key={rf.name + rf.lastModified}
              type="button"
              onClick={() => void openFile(rf)}
              className={`h-8 rounded-[9px] px-3 text-xs font-mono-tabular whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                file === rf
                  ? 'bg-[var(--accent-primary)] text-white border-transparent'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {rf.name}
            </button>
          ))}
        </div>
      )}

      {/* Empty Dropzone or Active Viewer */}
      {!file ? (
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
              const f = e.dataTransfer.files?.[0];
              if (f) void openFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            className={`flex flex-col items-center justify-center rounded-[18px] border border-dashed px-6 py-16 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-secondary)]/35'
            }`}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-secondary)]/12 text-[var(--accent-secondary)]">
              <UploadCloud className="h-7 w-7" />
            </div>
            <p className="mt-4 font-display text-lg font-semibold text-[var(--text-primary)]">
              {s.dropTitle}
            </p>
            <p className="mt-2 text-xs font-mono-tabular text-[var(--text-muted)]">
              PNG · JPG · WEBP · GIF · BMP · SVG · PDF · DOCX · TXT · RTF · XLSX · CSV · ODS · PPTX · MP3 · WAV · MP4 · WEBM · ZIP · TAR · GZ
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={showInfo ? 'lg:col-span-9 min-w-0' : 'lg:col-span-12 min-w-0'}>
            {renderMainPreview()}
          </div>

          {showInfo && (
            <Card padding="md" className="lg:col-span-3 space-y-4">
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {s.fileInfo}
              </h2>
              <dl className="space-y-3 text-xs">
                <div>
                  <dt className="text-[var(--text-muted)]">{s.infoName}</dt>
                  <dd className="mt-0.5 font-medium text-[var(--text-primary)] break-all">
                    {file.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">{s.infoExt}</dt>
                  <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                    {ext ? `.${ext.toUpperCase()}` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">{s.infoMime}</dt>
                  <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)] break-all">
                    {signature?.detectedMime || file.type || 'application/octet-stream'}
                  </dd>
                </div>
                {signature?.label && (
                  <div>
                    <dt className="text-[var(--text-muted)]">{s.infoSignature}</dt>
                    <dd className="mt-0.5 text-[var(--text-primary)]">{signature.label}</dd>
                  </div>
                )}
                {signature?.mismatchWarning && (
                  <p className="text-[var(--status-warning)] leading-relaxed">
                    {signature.mismatchWarning}
                  </p>
                )}
                <div>
                  <dt className="text-[var(--text-muted)]">{s.infoSize}</dt>
                  <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                    {formatBytes(file.size)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--text-muted)]">{s.infoModified}</dt>
                  <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                    {new Date(file.lastModified).toLocaleString()}
                  </dd>
                </div>
                {(imgDims || extraMeta.dimensions) && (
                  <div>
                    <dt className="text-[var(--text-muted)]">{s.infoDimensions}</dt>
                    <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                      {imgDims || extraMeta.dimensions}
                    </dd>
                  </div>
                )}
                {extraMeta.duration !== undefined && Number.isFinite(extraMeta.duration) && (
                  <div>
                    <dt className="text-[var(--text-muted)]">{s.infoDuration}</dt>
                    <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                      {extraMeta.duration.toFixed(1)} s
                    </dd>
                  </div>
                )}
                {extraMeta.pages !== undefined && (
                  <div>
                    <dt className="text-[var(--text-muted)]">{s.infoPages}</dt>
                    <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                      {extraMeta.pages}
                    </dd>
                  </div>
                )}
                {extraMeta.sheets !== undefined && (
                  <div>
                    <dt className="text-[var(--text-muted)]">{s.infoSheets}</dt>
                    <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                      {extraMeta.sheets}
                    </dd>
                  </div>
                )}
                {extraMeta.slides !== undefined && (
                  <div>
                    <dt className="text-[var(--text-muted)]">{s.infoSlides}</dt>
                    <dd className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                      {extraMeta.slides}
                    </dd>
                  </div>
                )}
              </dl>
            </Card>
          )}
        </div>
      )}

      <Modal
        open={confirmRemoveOpen}
        onClose={() => setConfirmRemoveOpen(false)}
        title={s.confirmDeleteTitle}
        size="sm"
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {s.confirmDeleteBody}
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={() => setConfirmRemoveOpen(false)}>
            {language === 'uz' ? 'Bekor qilish' : language === 'ru' ? 'Отмена' : 'Cancel'}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setFile(null);
              setSignature(null);
              setConfirmRemoveOpen(false);
            }}
          >
            {s.removeFile}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
