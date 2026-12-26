import JSZip from 'jszip';
import {
  ArrowLeftRight,
  Circle,
  Copy,
  Download,
  FilePlus2,
  Highlighter,
  Image as ImageIcon,
  Lock,
  MoveRight,
  PenTool,
  Redo2,
  RotateCw,
  Scissors,
  Shield,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  UploadCloud,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ExportModal } from '../components/ui/ExportModal';
import { ProgressBar } from '../components/ui/ProgressBar';
import { extractTextFromPdf } from '../features/converter/engines/documentEngine';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import {
  buildEditedPdf,
  compressPdfByRasterizing,
  imagesToPdf,
  inspectPdfMetadata,
  renderPdfPageThumbnail,
  renderPdfPageToBlob,
  type PdfAnnotation,
  type PdfAnnotationType,
  type PdfMetadataSummary,
  type PdfPageItem,
} from '../features/pdf/pdfEngine';
import { formatBytes } from '../utils/formatters';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type StudioTab = 'pages' | 'organize' | 'edit' | 'annotate' | 'extract' | 'convert' | 'security';

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function PdfStudio() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const t = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const openRef = useRef<HTMLInputElement>(null);
  const mergeRef = useRef<HTMLInputElement>(null);
  const imgToPdfRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const [tab, setTab] = useState<StudioTab>('pages');
  const [sourceBuffers, setSourceBuffers] = useState<ArrayBuffer[]>([]);
  const [pdfJsDocs, setPdfJsDocs] = useState<pdfjsLib.PDFDocumentProxy[]>([]);
  const [sourceNames, setSourceNames] = useState<string[]>([]);
  const [originalSize, setOriginalSize] = useState(0);

  const [pages, setPages] = useState<PdfPageItem[]>([]);
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [history, setHistory] = useState<Array<{ pages: PdfPageItem[]; annotations: PdfAnnotation[] }>>([]);
  const [future, setFuture] = useState<Array<{ pages: PdfPageItem[]; annotations: PdfAnnotation[] }>>([]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [zoom, setZoom] = useState(1.1);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Annotation / Edit controls
  const [activeTool, setActiveTool] = useState<PdfAnnotationType | 'select'>('select');
  const [annColor, setAnnColor] = useState('#7965FF');
  const [annOpacity, setAnnOpacity] = useState(0.95);
  const [annStroke, setAnnStroke] = useState(2.5);
  const [annFontSize, setAnnFontSize] = useState(16);
  const [annText, setAnnText] = useState('Sample Text');
  const [drawingPoints, setDrawingPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  // Security & metadata
  const [meta, setMeta] = useState<PdfMetadataSummary | null>(null);
  const [fonts, setFonts] = useState<string[]>([]);
  const [passwordNeeded, setPasswordNeeded] = useState<File | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');

  // Compression state
  const [compressQuality, setCompressQuality] = useState(65);
  const [compressProgress, setCompressProgress] = useState(0);
  const [compressing, setCompressing] = useState(false);
  const [compressReport, setCompressReport] = useState<{ before: number; after: number; blob: Blob } | null>(null);

  // Export modal
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const pushSnapshot = (nextPages: PdfPageItem[], nextAnns: PdfAnnotation[]) => {
    setHistory((h) => [...h.slice(-19), { pages, annotations }]);
    setFuture([]);
    setPages(nextPages);
    setAnnotations(nextAnns);
  };

  const undo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [{ pages, annotations }, ...f]);
    setPages(prev.pages);
    setAnnotations(prev.annotations);
  };

  const redo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, { pages, annotations }]);
    setPages(next.pages);
    setAnnotations(next.annotations);
  };

  const loadPdfFile = async (file: File, appendMerge = false, password?: string) => {
    try {
      const buf = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: buf.slice(0), password }).promise;
      setPasswordNeeded(null);
      setPdfPassword('');

      const newSourceIndex = appendMerge ? sourceBuffers.length : 0;
      const newPages: PdfPageItem[] = [];

      for (let i = 0; i < doc.numPages; i++) {
        const thumbUrl = await renderPdfPageThumbnail(doc, i + 1, 0.2).catch(() => undefined);
        newPages.push({
          id: `${newSourceIndex}-${i}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          sourceIndex: newSourceIndex,
          originalPageIndex: i,
          rotation: 0,
          selected: false,
          thumbUrl,
        });
      }

      if (appendMerge) {
        setSourceBuffers((prev) => [...prev, buf]);
        setPdfJsDocs((prev) => [...prev, doc]);
        setSourceNames((prev) => [...prev, file.name]);
        setOriginalSize((prev) => prev + file.size);
        pushSnapshot([...pages, ...newPages], annotations);
        notify({ type: 'success', title: `${file.name} (${doc.numPages} p.)` });
      } else {
        setSourceBuffers([buf]);
        setPdfJsDocs([doc]);
        setSourceNames([file.name]);
        setOriginalSize(file.size);
        setPages(newPages);
        setAnnotations([]);
        setHistory([]);
        setFuture([]);
        setActiveIndex(0);
        setCompressReport(null);

        const inspected = await inspectPdfMetadata(buf, password).catch(() => null);
        if (inspected) {
          setMeta(inspected.meta);
          setFonts(inspected.fonts);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('password')) {
        setPasswordNeeded(file);
        notify({
          type: 'warning',
          title: t(
            'PDF parol bilan himoyalangan',
            'PDF защищён паролем',
            'Password-protected PDF detected'
          ),
        });
      } else {
        notify({ type: 'error', title: file.name, message: msg || 'Failed to read PDF.' });
      }
    }
  };

  const activePage = pages[activeIndex];

  useEffect(() => {
    if (!activePage || !canvasRef.current) return;
    const doc = pdfJsDocs[activePage.sourceIndex];
    if (!doc) return;
    let cancelled = false;

    doc.getPage(activePage.originalPageIndex + 1).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const baseRot = page.rotate || 0;
      const viewport = page.getViewport({
        scale: zoom,
        rotation: (baseRot + activePage.rotation) % 360,
      });
      const canvas = canvasRef.current;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      page.render({ canvasContext: ctx, canvas, viewport }).promise.catch(() => undefined);
    });

    return () => {
      cancelled = true;
    };
  }, [activePage, pdfJsDocs, zoom]);

  const handleOverlayPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!activePage || activeTool === 'select' || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    if (activeTool === 'draw' || activeTool === 'signature') {
      setIsDrawing(true);
      setDrawingPoints([{ x: nx, y: ny }]);
      return;
    }

    const ann: PdfAnnotation = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageId: activePage.id,
      type: activeTool,
      x: Math.max(0.02, Math.min(0.85, nx)),
      y: Math.max(0.02, Math.min(0.88, ny)),
      w: activeTool === 'highlight' ? 0.24 : activeTool === 'arrow' ? 0.16 : 0.18,
      h: activeTool === 'highlight' ? 0.04 : activeTool === 'note' ? 0.07 : 0.1,
      color: activeTool === 'highlight' ? '#FFE066' : annColor,
      opacity: activeTool === 'highlight' ? 0.4 : annOpacity,
      strokeWidth: annStroke,
      text: activeTool === 'text' || activeTool === 'note' ? annText : undefined,
      fontSize: annFontSize,
    };
    pushSnapshot(pages, [...annotations, ann]);
    setActiveTool('select');
  };

  const handleOverlayPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDrawing || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setDrawingPoints((pts) => [...pts, { x: nx, y: ny }]);
  };

  const handleOverlayPointerUp = () => {
    if (!isDrawing || !activePage) return;
    setIsDrawing(false);
    if (drawingPoints.length > 1) {
      const ann: PdfAnnotation = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageId: activePage.id,
        type: activeTool === 'signature' ? 'signature' : 'draw',
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        color: annColor,
        opacity: annOpacity,
        strokeWidth: activeTool === 'signature' ? 2.2 : annStroke,
        points: drawingPoints,
      };
      pushSnapshot(pages, [...annotations, ann]);
    }
    setDrawingPoints([]);
  };

  const rotateActive = () => {
    if (!activePage) return;
    const next = pages.map((p, idx) =>
      idx === activeIndex ? { ...p, rotation: (p.rotation + 90) % 360 } : p
    );
    pushSnapshot(next, annotations);
  };

  const duplicateActive = () => {
    if (!activePage) return;
    const copy: PdfPageItem = {
      ...activePage,
      id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    const next = [...pages.slice(0, activeIndex + 1), copy, ...pages.slice(activeIndex + 1)];
    pushSnapshot(next, annotations);
    setActiveIndex(activeIndex + 1);
  };

  const deleteActive = () => {
    if (pages.length <= 1) return;
    const removedId = pages[activeIndex].id;
    const next = pages.filter((_, idx) => idx !== activeIndex);
    pushSnapshot(
      next,
      annotations.filter((a) => a.pageId !== removedId)
    );
    setActiveIndex(Math.max(0, activeIndex - 1));
  };

  const reversePages = () => {
    pushSnapshot([...pages].reverse(), annotations);
    setActiveIndex(0);
  };

  const toggleSelectPage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, selected: !p.selected } : p))
    );
  };

  const extractSelectedPages = async () => {
    const picked = pages.filter((p) => p.selected);
    const list = picked.length > 0 ? picked : activePage ? [activePage] : [];
    if (list.length === 0) return;
    setBusy(true);
    try {
      const blob = await buildEditedPdf({ sourceBuffers, pages: list, annotations });
      downloadBlob(blob, 'extracted-pages.pdf');
      notify({ type: 'success', title: `${list.length} pages extracted` });
    } catch (err) {
      notify({ type: 'error', title: err instanceof Error ? err.message : 'Extract failed' });
    } finally {
      setBusy(false);
    }
  };

  const exportPagesAsImagesZip = async (fmt: 'png' | 'jpg') => {
    if (pages.length === 0) return;
    setBusy(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const doc = pdfJsDocs[p.sourceIndex];
        if (!doc) continue;
        const imgBlob = await renderPdfPageToBlob(doc, p.originalPageIndex + 1, fmt, 2, 0.9);
        zip.file(`page-${String(i + 1).padStart(3, '0')}.${fmt}`, imgBlob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `pdf-pages-${fmt}.zip`);
      notify({ type: 'success', title: `Exported ${pages.length} ${fmt.toUpperCase()} images` });
    } finally {
      setBusy(false);
    }
  };

  const handleCompress = async () => {
    if (pages.length === 0) return;
    setCompressing(true);
    setCompressProgress(5);
    try {
      const blob = await compressPdfByRasterizing({
        sourceBuffers,
        pages,
        quality: compressQuality / 100,
        scale: compressQuality < 55 ? 1.0 : compressQuality < 75 ? 1.2 : 1.45,
        onProgress: setCompressProgress,
      });
      setCompressReport({ before: originalSize, after: blob.size, blob });
      notify({ type: 'success', title: `${formatBytes(originalSize)} → ${formatBytes(blob.size)}` });
    } catch (err) {
      notify({ type: 'error', title: err instanceof Error ? err.message : 'Compress failed' });
    } finally {
      setCompressing(false);
    }
  };

  const handleImagesToPdf = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    setBusy(true);
    try {
      const blob = await imagesToPdf(files);
      downloadBlob(blob, 'images-combined.pdf');
      notify({ type: 'success', title: `${files.length} images → PDF` });
    } catch (err) {
      notify({ type: 'error', title: err instanceof Error ? err.message : 'Images to PDF failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportConfirm = async (params: { fileName: string; format: string; quality: number }) => {
    if (params.format === 'pdf') {
      const blob = await buildEditedPdf({ sourceBuffers, pages, annotations });
      downloadBlob(blob, params.fileName);
    } else if (params.format === 'png' || params.format === 'jpg') {
      await exportPagesAsImagesZip(params.format);
    } else if (params.format === 'txt' && sourceBuffers[0]) {
      const tmp = new File([sourceBuffers[0]], sourceNames[0] || 'doc.pdf', { type: 'application/pdf' });
      const res = await extractTextFromPdf(tmp);
      downloadBlob(new Blob([res.text], { type: 'text/plain;charset=utf-8' }), params.fileName);
    }
  };

  const tabs: Array<{ id: StudioTab; label: string }> = [
    { id: 'pages', label: t('Sahifalar', 'Страницы', 'Pages') },
    { id: 'organize', label: t('Tartiblash', 'Порядок', 'Organize') },
    { id: 'edit', label: t('Matn', 'Текст', 'Edit') },
    { id: 'annotate', label: t('Izohlar', 'Аннотации', 'Annotate') },
    { id: 'extract', label: t('Ajratish', 'Извлечь', 'Extract') },
    { id: 'convert', label: t('Eksport / Siqish', 'Экспорт / Сжатие', 'Convert') },
    { id: 'security', label: t('Xavfsizlik', 'Безопасность', 'Security') },
  ];

  const activePageAnns = activePage ? annotations.filter((a) => a.pageId === activePage.id) : [];

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 py-8 space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            PDF Studio
          </h1>
          <p className="text-xs text-[var(--status-success)] mt-0.5">
            {t('100% bepul · Suv belgisisiz · Lokal pdf-lib va PDF.js', '100% бесплатно · Без водяных знаков · pdf-lib + PDF.js', '100% Free · No Watermark · Local pdf-lib + PDF.js')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={openRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadPdfFile(f, false);
              e.target.value = '';
            }}
          />
          <input
            ref={mergeRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadPdfFile(f, true);
              e.target.value = '';
            }}
          />
          <input
            ref={imgToPdfRef}
            type="file"
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            multiple
            className="hidden"
            onChange={(e) => void handleImagesToPdf(e)}
          />

          <Button size="sm" variant="secondary" leftIcon={<UploadCloud className="h-4 w-4" />} onClick={() => openRef.current?.click()}>
            {t('PDF ochish', 'Открыть PDF', 'Open PDF')}
          </Button>
          {pages.length > 0 && (
            <>
              <Button size="sm" variant="secondary" leftIcon={<FilePlus2 className="h-4 w-4" />} onClick={() => mergeRef.current?.click()}>
                {t('Birlashtirish', 'Объединить', 'Merge PDF')}
              </Button>
              <Button size="sm" variant="ghost" disabled={history.length === 0} onClick={undo} aria-label="Undo">
                <Undo2 className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost" disabled={future.length === 0} onClick={redo} aria-label="Redo">
                <Redo2 className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="primary" leftIcon={<Download className="h-4 w-4" />} onClick={() => setExportOpen(true)}>
                {t('Eksport', 'Экспорт', 'Export')}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Password prompt if encrypted */}
      {passwordNeeded && (
        <Card padding="md" className="flex flex-wrap items-center gap-3 border-[var(--status-warning)]/45">
          <Lock className="h-4.5 w-4.5 text-[var(--status-warning)]" />
          <input
            type="password"
            value={pdfPassword}
            onChange={(e) => setPdfPassword(e.target.value)}
            placeholder={t('PDF parolini kiriting', 'Введите пароль PDF', 'Enter PDF password')}
            className="h-9 flex-1 min-w-[180px] rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-sm"
          />
          <Button size="sm" onClick={() => void loadPdfFile(passwordNeeded, false, pdfPassword)}>
            {t('Ochish', 'Открыть', 'Unlock')}
          </Button>
        </Card>
      )}

      {pages.length === 0 ? (
        <Card padding="lg" className="py-16 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#FF647C]/12 text-[#FF647C]">
            <UploadCloud className="h-7 w-7" />
          </div>
          <div>
            <p className="font-display text-lg font-semibold text-[var(--text-primary)]">
              {t('PDF faylni yuklang yoki rasmlardan PDF yarating', 'Загрузите PDF или создайте PDF из изображений', 'Open a PDF or combine images into PDF')}
            </p>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {t('Birlashtirish, bo‘lish, tartiblash, izoh, imzo va siqish brauzerning o‘zida ishlaydi.', 'Объединение, разделение, сортировка, аннотации, подпись и сжатие работают локально.', 'Merge, split, reorder, annotate, sign, and compress directly in your browser.')}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" onClick={() => openRef.current?.click()}>
              {t('PDF ochish', 'Открыть PDF', 'Open PDF')}
            </Button>
            <Button variant="secondary" leftIcon={<ImageIcon className="h-4 w-4" />} onClick={() => imgToPdfRef.current?.click()}>
              {t('Rasmlar → PDF', 'Картинки → PDF', 'Images → PDF')}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Panel Tabs */}
          <Card padding="sm" className="lg:col-span-3 space-y-4">
            <div className="flex flex-wrap gap-1">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`h-8 rounded-[8px] px-2.5 text-xs font-medium cursor-pointer transition-colors ${
                    tab === item.id
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'pages' && (
              <div className="max-h-[58vh] overflow-y-auto grid grid-cols-2 lg:grid-cols-2 gap-2.5 pr-1">
                {pages.map((p, idx) => (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx === null || dragIdx === idx) return;
                      const reordered = [...pages];
                      const [moved] = reordered.splice(dragIdx, 1);
                      reordered.splice(idx, 0, moved);
                      pushSnapshot(reordered, annotations);
                      setActiveIndex(idx);
                      setDragIdx(null);
                    }}
                    onClick={() => setActiveIndex(idx)}
                    className={`rounded-[10px] border p-1.5 cursor-pointer transition-colors ${
                      idx === activeIndex
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {p.thumbUrl ? (
                      <img
                        src={p.thumbUrl}
                        alt={`Page ${idx + 1}`}
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                        className="w-full rounded-[6px] bg-white aspect-[3/4] object-contain"
                      />
                    ) : (
                      <div className="aspect-[3/4] rounded-[6px] bg-[var(--bg-secondary)] flex items-center justify-center text-xs font-mono-tabular">
                        {idx + 1}
                      </div>
                    )}
                    <div className="mt-1 flex items-center justify-between text-[11px] font-mono-tabular text-[var(--text-muted)] px-0.5">
                      <span>{idx + 1}</span>
                      <input
                        type="checkbox"
                        checked={p.selected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelectPage(idx)}
                        className="accent-[var(--accent-primary)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'organize' && (
              <div className="space-y-2">
                <Button size="sm" variant="secondary" className="w-full justify-start" leftIcon={<RotateCw className="h-4 w-4" />} onClick={rotateActive}>
                  {t('Sahifani 90° aylantirish', 'Повернуть на 90°', 'Rotate Page 90°')}
                </Button>
                <Button size="sm" variant="secondary" className="w-full justify-start" leftIcon={<Copy className="h-4 w-4" />} onClick={duplicateActive}>
                  {t('Nusxa olish', 'Дублировать', 'Duplicate Page')}
                </Button>
                <Button size="sm" variant="secondary" className="w-full justify-start" leftIcon={<ArrowLeftRight className="h-4 w-4" />} onClick={reversePages}>
                  {t('Tartibni teskari qilish', 'Обратный порядок', 'Reverse Pages')}
                </Button>
                <Button size="sm" variant="secondary" className="w-full justify-start" leftIcon={<Scissors className="h-4 w-4" />} loading={busy} onClick={() => void extractSelectedPages()}>
                  {t('Tanlanganlarni ajratish', 'Извлечь выбранные', 'Extract Selected')}
                </Button>
                <Button size="sm" variant="danger" className="w-full justify-start" leftIcon={<Trash2 className="h-4 w-4" />} onClick={deleteActive}>
                  {t('Sahifani o‘chirish', 'Удалить страницу', 'Delete Page')}
                </Button>
                <p className="text-[11px] text-[var(--text-muted)] pt-2">
                  {t('Sahifalarni drag-and-drop bilan almashtirish uchun «Sahifalar» bo‘limidan foydalaning.', 'Перетаскивайте страницы во вкладке «Страницы».', 'Drag and drop thumbnails in the Pages tab to reorder.')}
                </p>
              </div>
            )}

            {(tab === 'edit' || tab === 'annotate') && (
              <div className="space-y-3">
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {t(
                    'Ichki PDF matnini o‘zgartirish hamma fayllarda mumkin emas — shuning uchun matn/izohlarni yangi qatlam sifatida joylashtiring.',
                    'Встроенный текст PDF не всегда изменяется напрямую — добавляйте текст и аннотации новым слоем.',
                    'Embedded PDF text cannot always be rewritten directly. New text and markups layer cleanly on top.'
                  )}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'text', label: t('Matn', 'Текст', 'Text'), icon: Type },
                    { id: 'highlight', label: t('Ajratish', 'Маркер', 'Highlight'), icon: Highlighter },
                    { id: 'note', label: t('Eslatma', 'Заметка', 'Sticky Note'), icon: StickyNote },
                    { id: 'rect', label: t('To‘rtburchak', 'Рамка', 'Rectangle'), icon: Square },
                    { id: 'circle', label: t('Doira', 'Круг', 'Circle'), icon: Circle },
                    { id: 'arrow', label: t('Strelka', 'Стрелка', 'Arrow'), icon: MoveRight },
                    { id: 'draw', label: t('Chizish', 'Кисть', 'Draw'), icon: PenTool },
                    { id: 'signature', label: t('Imzo', 'Подпись', 'Signature'), icon: PenTool },
                  ].map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => setActiveTool(tool.id as PdfAnnotationType)}
                        className={`flex items-center gap-1.5 h-9 rounded-[9px] px-2.5 text-xs border cursor-pointer ${
                          activeTool === tool.id
                            ? 'bg-[var(--accent-primary)] text-white border-transparent'
                            : 'bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{tool.label}</span>
                      </button>
                    );
                  })}
                </div>
                {(activeTool === 'text' || activeTool === 'note') && (
                  <input
                    type="text"
                    value={annText}
                    onChange={(e) => setAnnText(e.target.value)}
                    className="h-9 w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2.5 text-xs"
                  />
                )}
              </div>
            )}

            {tab === 'extract' && (
              <div className="space-y-2.5">
                <Button size="sm" variant="secondary" className="w-full" loading={busy} onClick={() => void exportPagesAsImagesZip('png')}>
                  {t('Sahifalar → PNG (ZIP)', 'Страницы → PNG (ZIP)', 'Pages → PNG (ZIP)')}
                </Button>
                <Button size="sm" variant="secondary" className="w-full" loading={busy} onClick={() => void exportPagesAsImagesZip('jpg')}>
                  {t('Sahifalar → JPG (ZIP)', 'Страницы → JPG (ZIP)', 'Pages → JPG (ZIP)')}
                </Button>
                <Button size="sm" variant="secondary" className="w-full" onClick={() => void handleExportConfirm({ fileName: 'extracted.txt', format: 'txt', quality: 1 })}>
                  {t('Matnni TXT sifatida ajratish', 'Извлечь текст (TXT)', 'Extract Text (TXT)')}
                </Button>
              </div>
            )}

            {tab === 'convert' && (
              <div className="space-y-4">
                <Button size="sm" variant="secondary" className="w-full" leftIcon={<ImageIcon className="h-4 w-4" />} onClick={() => imgToPdfRef.current?.click()}>
                  {t('Bir nechta rasm → PDF', 'Картинки → PDF', 'Multiple Images → PDF')}
                </Button>
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2.5 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {t('PDF siqish', 'Сжатие PDF', 'Compress PDF')}
                  </div>
                  <div className="flex justify-between text-[var(--text-muted)]">
                    <span>{t('Sifat', 'Качество', 'Quality')}</span>
                    <span className="font-mono-tabular">{compressQuality}%</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={85}
                    value={compressQuality}
                    onChange={(e) => setCompressQuality(Number(e.target.value))}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                  <Button size="sm" variant="primary" className="w-full" loading={compressing} onClick={() => void handleCompress()}>
                    {t('Siqishni boshlash', 'Сжать PDF', 'Compress Now')}
                  </Button>
                  {compressing && <ProgressBar value={compressProgress} showLabel />}
                  {compressReport && (
                    <div className="rounded-[10px] border border-[var(--status-success)]/30 bg-[var(--status-success)]/8 p-3 space-y-2">
                      <div className="font-mono-tabular text-[var(--text-primary)]">
                        {formatBytes(compressReport.before)} → {formatBytes(compressReport.after)}
                      </div>
                      <Button size="sm" variant="primary" className="w-full" onClick={() => downloadBlob(compressReport.blob, 'compressed.pdf')}>
                        {t('Yuklab olish', 'Скачать', 'Download')}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'security' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2 text-[var(--status-success)] font-medium">
                  <Shield className="h-4 w-4" />
                  <span>{t('Embedded JS ishga tushirilmaydi', 'Встроенный JS заблокирован', 'Embedded JS disabled')}</span>
                </div>
                {meta && (
                  <dl className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                    <div>
                      <dt className="text-[var(--text-muted)]">Title</dt>
                      <dd className="text-[var(--text-primary)] break-all">{meta.title || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Author</dt>
                      <dd className="text-[var(--text-primary)] break-all">{meta.author || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Producer</dt>
                      <dd className="text-[var(--text-primary)] break-all">{meta.producer || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Fonts ({fonts.length})</dt>
                      <dd className="font-mono-tabular text-[var(--text-primary)] break-words">
                        {fonts.slice(0, 8).join(', ') || '—'}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            )}
          </Card>

          {/* Center Preview Canvas */}
          <div className="lg:col-span-6 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs">
              <span className="font-mono-tabular text-[var(--text-secondary)]">
                {t('Sahifa', 'Стр.', 'Page')} {activeIndex + 1} / {pages.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-[7px] border border-[var(--border-subtle)] cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono-tabular w-11 text-center">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-[7px] border border-[var(--border-subtle)] cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/45 overflow-auto max-h-[68vh] p-4 flex justify-center">
              <div className="relative inline-block shadow-xl bg-white">
                <canvas ref={canvasRef} className="block max-w-none" />
                <div
                  ref={overlayRef}
                  onPointerDown={handleOverlayPointerDown}
                  onPointerMove={handleOverlayPointerMove}
                  onPointerUp={handleOverlayPointerUp}
                  className={`absolute inset-0 ${activeTool === 'select' ? 'pointer-events-none' : 'cursor-crosshair'}`}
                >
                  {activePageAnns.map((ann) => {
                    if (ann.type === 'draw' || ann.type === 'signature') {
                      if (!ann.points) return null;
                      const d = ann.points
                        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x * 100} ${pt.y * 100}`)
                        .join(' ');
                      return (
                        <svg key={ann.id} viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full pointer-events-none">
                          <path d={d} stroke={ann.color} strokeWidth={0.5} fill="none" strokeLinecap="round" opacity={ann.opacity} />
                        </svg>
                      );
                    }
                    return (
                      <div
                        key={ann.id}
                        style={{
                          left: `${ann.x * 100}%`,
                          top: `${ann.y * 100}%`,
                          width: `${Math.max(ann.w, 0.12) * 100}%`,
                          height: `${Math.max(ann.h, 0.04) * 100}%`,
                          borderColor: ann.color,
                          backgroundColor:
                            ann.type === 'highlight'
                              ? ann.color
                              : ann.type === 'note'
                                ? '#FFF3A8'
                                : 'transparent',
                          opacity: ann.opacity,
                          borderRadius: ann.type === 'circle' ? '9999px' : '4px',
                        }}
                        className={`absolute pointer-events-none ${
                          ann.type === 'rect' || ann.type === 'circle'
                            ? 'border-2'
                            : ann.type === 'note'
                              ? 'border border-amber-400 px-1.5 py-0.5 text-[11px] text-slate-900'
                              : ''
                        }`}
                      >
                        {ann.type === 'text' && (
                          <span style={{ color: ann.color, fontSize: `${ann.fontSize || 14}px` }} className="font-medium leading-none">
                            {ann.text}
                          </span>
                        )}
                        {ann.type === 'note' && ann.text}
                      </div>
                    );
                  })}

                  {isDrawing && drawingPoints.length > 1 && (
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full pointer-events-none">
                      <path
                        d={drawingPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x * 100} ${pt.y * 100}`).join(' ')}
                        stroke={annColor}
                        strokeWidth={0.5}
                        fill="none"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Properties Panel */}
          <Card padding="sm" className="lg:col-span-3 space-y-4 text-xs">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t('Xususiyatlar', 'Свойства', 'Properties')}
            </h2>

            <div className="space-y-3">
              <div>
                <label className="text-[var(--text-muted)] block mb-1">{t('Rang', 'Цвет', 'Color')}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={annColor}
                    onChange={(e) => setAnnColor(e.target.value)}
                    className="h-8 w-11 rounded-[8px] border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                  />
                  <span className="font-mono-tabular text-[var(--text-secondary)]">{annColor}</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[var(--text-muted)] mb-1">
                  <span>{t('Shaffoflik', 'Прозрачность', 'Opacity')}</span>
                  <span className="font-mono-tabular">{Math.round(annOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={annOpacity}
                  onChange={(e) => setAnnOpacity(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[var(--text-muted)] mb-1">
                  <span>{t('Qalinlik', 'Толщина', 'Stroke')}</span>
                  <span className="font-mono-tabular">{annStroke}px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={annStroke}
                  onChange={(e) => setAnnStroke(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[var(--text-muted)] mb-1">
                  <span>{t('Shrift o‘lchami', 'Размер шрифта', 'Font Size')}</span>
                  <span className="font-mono-tabular">{annFontSize}px</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={42}
                  value={annFontSize}
                  onChange={(e) => setAnnFontSize(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>
            </div>

            {activePageAnns.length > 0 && (
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
                <div className="font-medium text-[var(--text-primary)]">
                  {t('Ushbu sahifadagi izohlar', 'Аннотации на странице', 'Page Markups')} ({activePageAnns.length})
                </div>
                {activePageAnns.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 py-1">
                    <span className="truncate text-[var(--text-secondary)]">
                      {a.type} {a.text ? `· ${a.text}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => pushSnapshot(pages, annotations.filter((x) => x.id !== a.id))}
                      className="text-[var(--status-error)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        defaultFileName={sourceNames[0] || 'document.pdf'}
        formats={[
          { value: 'pdf', label: 'PDF' },
          { value: 'png', label: 'PNG (ZIP)' },
          { value: 'jpg', label: 'JPG (ZIP)', supportsQuality: true },
          { value: 'txt', label: 'TXT' },
        ]}
        onExport={handleExportConfirm}
      />
    </div>
  );
}
