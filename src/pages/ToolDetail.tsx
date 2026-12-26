import {
  ArrowLeft,
  Info,
  ShieldCheck,
  Star,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/ProgressBar';
import { StateView } from '../components/ui/StateView';
import { TOOLS_CATALOG } from '../config/tools';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import type { UploadItem } from '../types';
import { formatBytes, getFileExtension } from '../utils/formatters';
import { DynamicIcon } from '../utils/icons';

export default function ToolDetail() {
  const { t } = useLanguage();
  const { activeToolSlug, navigate, favorites, toggleFavorite, addHistoryEntry } =
    useNavigation();
  const { notify } = useNotifications();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const timersRef = useRef<Record<string, number>>({});
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [checkLoading, setCheckLoading] = useState(false);
  const [checkDone, setCheckDone] = useState(false);
  const [showErrorPreview, setShowErrorPreview] = useState(false);

  const tool = useMemo(
    () => TOOLS_CATALOG.find((item) => item.slug === activeToolSlug),
    [activeToolSlug]
  );

  useEffect(() => {
    setUploads([]);
    setShowErrorPreview(false);
    setCheckDone(false);
    return () => {
      Object.values(timersRef.current).forEach((id) => window.clearInterval(id));
      timersRef.current = {};
    };
  }, [activeToolSlug]);

  if (!tool) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20">
        <StateView
          kind="not-found"
          title={t('errors.notFoundTitle')}
          description={t('errors.notFoundDesc')}
          actionLabel={t('common.backHome')}
          onAction={() => navigate('tools')}
        />
      </div>
    );
  }

  const isFav = favorites.includes(tool.id);

  const queueLocalFile = (file: File) => {
    const ext = getFileExtension(file.name);
    const allowsAll = tool.formats.includes('ALL');
    const isSupported = allowsAll || !ext || tool.formats.includes(ext);

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (!isSupported) {
      setUploads((prev) => [
        {
          id,
          name: file.name,
          size: file.size,
          type: file.type,
          progress: 0,
          status: 'error',
          errorMessage: t('errors.unsupportedDesc'),
        },
        ...prev,
      ]);
      addHistoryEntry({ toolId: tool.id, fileName: file.name, status: 'unsupported' });
      notify({
        type: 'warning',
        title: t('tools.workspace.unsupportedToast'),
        message: t('tools.workspace.unsupportedToastDesc'),
      });
      return;
    }

    const newItem: UploadItem = {
      id,
      name: file.name,
      size: file.size,
      type: file.type,
      progress: 8,
      status: 'uploading',
    };

    setUploads((prev) => [newItem, ...prev]);

    const timer = window.setInterval(() => {
      setUploads((prev) =>
        prev.map((entry) => {
          if (entry.id !== id || entry.status !== 'uploading') return entry;
          const nextProgress = Math.min(100, entry.progress + 18);
          if (nextProgress >= 100) {
            window.clearInterval(timer);
            delete timersRef.current[id];
            addHistoryEntry({ toolId: tool.id, fileName: file.name, status: 'preview' });
            notify({
              type: 'info',
              title: t('tools.workspace.fileReadyToast'),
              message: t('tools.workspace.fileReadyToastDesc'),
            });
            return { ...entry, progress: 100, status: 'ready' };
          }
          return { ...entry, progress: nextProgress };
        })
      );
    }, 240);

    timersRef.current[id] = timer;
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;
    Array.from(files).forEach(queueLocalFile);
    event.target.value = '';
  };

  const cancelUpload = (id: string) => {
    if (timersRef.current[id]) {
      window.clearInterval(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setUploads((prev) =>
      prev.map((entry) =>
        entry.id === id ? { ...entry, status: 'cancelled' } : entry
      )
    );
    const target = uploads.find((u) => u.id === id);
    if (target) {
      addHistoryEntry({ toolId: tool.id, fileName: target.name, status: 'cancelled' });
    }
  };

  const runQueueButtonDemo = () => {
    setCheckLoading(true);
    setCheckDone(false);
    window.setTimeout(() => {
      setCheckLoading(false);
      setCheckDone(true);
      notify({
        type: 'info',
        title: t('common.backendDisconnected'),
        message: t('tools.workspace.plannedNoticeBody'),
      });
      window.setTimeout(() => setCheckDone(false), 1800);
    }, 1000);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="mb-6 flex items-center justify-between gap-4">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => navigate('tools')}
        >
          {t('common.back')}
        </Button>

        <Button
          variant="secondary"
          size="sm"
          leftIcon={
            <Star
              className={`h-4 w-4 ${isFav ? 'text-[#FFB84D]' : ''}`}
              fill={isFav ? 'currentColor' : 'none'}
            />
          }
          onClick={() => toggleFavorite(tool.id)}
        >
          {isFav ? t('common.removeFromFavorites') : t('common.addToFavorites')}
        </Button>
      </div>

      {/* Tool Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-8 border-b border-[var(--border-subtle)]">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
          <DynamicIcon name={tool.iconName} className="h-7 w-7" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
            <span>{t(`tools.filters.${tool.category}`)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--accent-primary)] font-medium">
              {t('common.comingSoon')}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t(tool.nameKey)}
          </h1>
          <p className="mt-2 max-w-3xl text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            {t(tool.longDescriptionKey)}
          </p>
        </div>
      </div>

      {/* Honest Planned Module Banner */}
      <div className="mt-8 rounded-[16px] border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/8 p-4 sm:p-5 flex items-start gap-3.5">
        <Info className="h-5 w-5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
        <div className="text-sm leading-relaxed">
          <p className="font-semibold text-[var(--text-primary)]">
            {t('tools.workspace.plannedNoticeTitle')}
          </p>
          <p className="mt-1 text-[var(--text-secondary)]">
            {t('tools.workspace.plannedNoticeBody')}
          </p>
        </div>
      </div>

      {/* Workspace Grid */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          {/* Interactive Upload Dropzone (Local UI Only) */}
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
                Array.from(e.dataTransfer.files).forEach(queueLocalFile);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`flex flex-col items-center justify-center rounded-[16px] border border-dashed px-6 py-12 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/8'
                  : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]/60 hover:bg-[var(--bg-secondary)]/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
                <UploadCloud className="h-6 w-6" />
              </div>
              <p className="mt-4 font-display text-base font-semibold text-[var(--text-primary)]">
                {t('common.dropFileHere')}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-muted)] max-w-md">
                {t('tools.workspace.uploadQueueHint')}
              </p>
              <Button variant="secondary" size="sm" className="mt-5">
                {t('common.selectFile')}
              </Button>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="primary"
                size="md"
                loading={checkLoading}
                loadingText={t('common.processing')}
                success={checkDone}
                successText={t('common.completed')}
                onClick={runQueueButtonDemo}
              >
                {t('tools.workspace.simulateButtonLabel')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowErrorPreview((prev) => !prev)}
              >
                {t('tools.workspace.demoErrorButton')}
              </Button>
            </div>
          </Card>

          {showErrorPreview && (
            <StateView
              kind="unsupported-file"
              title={t('errors.unsupportedTitle')}
              description={t('errors.unsupportedDesc')}
              actionLabel={t('common.close')}
              onAction={() => setShowErrorPreview(false)}
            />
          )}

          {/* Upload Queue */}
          <Card padding="md" className="space-y-4">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {t('tools.workspace.uploadQueueTitle')}
            </h2>

            {uploads.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                {t('tools.workspace.emptyQueue')}
              </p>
            ) : (
              <div className="space-y-3">
                {uploads.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/55 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-xs font-mono-tabular text-[var(--text-muted)]">
                          {formatBytes(item.size)} ·{' '}
                          {item.status === 'uploading'
                            ? `${t('tools.workspace.uploading')} ${item.progress}%`
                            : item.status === 'ready'
                              ? t('tools.workspace.readyLocal')
                              : item.status === 'cancelled'
                                ? t('tools.workspace.cancelled')
                                : item.errorMessage}
                        </p>
                      </div>
                      {item.status === 'uploading' && (
                        <button
                          type="button"
                          onClick={() => cancelUpload(item.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--status-error)] hover:bg-[var(--status-error)]/10 cursor-pointer shrink-0"
                          aria-label={t('common.cancel')}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {item.status !== 'error' && (
                      <ProgressBar
                        value={item.status === 'cancelled' ? 0 : item.progress}
                        barClassName={
                          item.status === 'ready'
                            ? 'from-[#30D69A] to-[#35C8FF]'
                            : item.status === 'cancelled'
                              ? 'from-[#68738A] to-[#68738A]'
                              : undefined
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Side Info Panel */}
        <div className="lg:col-span-4 space-y-5">
          <Card padding="md" className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t('tools.workspace.supportedFormats')}
            </h3>
            <p className="font-mono-tabular text-xs text-[var(--accent-secondary)] leading-relaxed">
              {tool.formats.join(' · ')}
            </p>
            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3 text-xs">
              <div>
                <div className="text-[var(--text-muted)]">{t('tools.workspace.maxSizeLabel')}</div>
                <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {t('tools.workspace.maxSizeValue')}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">{t('tools.workspace.statusLabel')}</div>
                <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {t('tools.workspace.statusValue')}
                </div>
              </div>
            </div>
          </Card>

          <Card padding="md" className="space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--status-success)]">
              <ShieldCheck className="h-4.5 w-4.5" />
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {t('tools.workspace.privacyTitle')}
              </h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {t('tools.workspace.privacyText')}
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
