import { ChevronLeft, ChevronRight, Maximize2, Search, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { Loader } from '../../components/ui/ProgressBar';
import { useLanguage } from '../language/LanguageContext';
import { PART2_I18N } from '../../i18n/part2';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerPaneProps {
  file: File;
  onMeta?: (meta: { pages: number }) => void;
}

export function PdfViewerPane({ file, onMeta }: PdfViewerPaneProps) {
  const { language } = useLanguage();
  const s = PART2_I18N[language].viewer;

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Array<{ page: number; dataUrl: string }>>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchPages, setMatchPages] = useState<number[]>([]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setThumbs([]);
    setMatchPages([]);
    setSearchQuery('');

    file
      .arrayBuffer()
      .then((buf) => pdfjsLib.getDocument({ data: buf }).promise)
      .then(async (doc) => {
        if (!active) return;
        setPdfDoc(doc);
        setPageCount(doc.numPages);
        setCurrentPage(1);
        onMeta?.({ pages: doc.numPages });
        setLoading(false);

        // Render thumbnails asynchronously for first 18 pages
        const thumbLimit = Math.min(doc.numPages, 18);
        const generated: Array<{ page: number; dataUrl: string }> = [];
        for (let p = 1; p <= thumbLimit; p++) {
          if (!active) break;
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 0.22 });
          const c = document.createElement('canvas');
          c.width = vp.width;
          c.height = vp.height;
          const ctx = c.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, canvas: c, viewport: vp }).promise;
            generated.push({ page: p, dataUrl: c.toDataURL('image/jpeg', 0.6) });
          }
        }
        if (active) setThumbs(generated);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to open PDF.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    pdfDoc.getPage(currentPage).then((page) => {
      if (cancelled || !canvasRef.current) return;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const task = page.render({ canvasContext: ctx, canvas, viewport });
      renderTaskRef.current = task;
      task.promise.catch(() => {
        // ignore cancelled render
      });
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, scale]);

  const handleSearch = async () => {
    if (!pdfDoc || !searchQuery.trim()) {
      setMatchPages([]);
      return;
    }
    const q = searchQuery.trim().toLowerCase();
    const hits: number[] = [];
    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const text = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').toLowerCase();
      if (text.includes(q)) hits.push(p);
    }
    setMatchPages(hits);
    if (hits.length > 0) setCurrentPage(hits[0]);
  };

  const fitWidth = () => {
    if (!containerRef.current || !pdfDoc) return;
    pdfDoc.getPage(currentPage).then((page) => {
      const vp = page.getViewport({ scale: 1 });
      const avail = Math.max(300, containerRef.current!.clientWidth - 48);
      setScale(Math.max(0.4, Math.min(2.5, avail / vp.width)));
    });
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void containerRef.current.requestFullscreen().catch(() => undefined);
    }
  };

  if (loading) return <Loader />;
  if (error) {
    return (
      <div className="p-8 text-center text-sm text-[var(--status-error)]">{error}</div>
    );
  }

  return (
    <div ref={containerRef} className="flex flex-col h-full bg-[var(--bg-secondary)]/40 rounded-[16px] overflow-hidden border border-[var(--border-subtle)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-mono-tabular px-2 text-[var(--text-primary)]">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSearch();
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={s.searchPdf}
            className="h-8 w-40 sm:w-48 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
          <button
            type="submit"
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] bg-[var(--accent-primary)] text-white cursor-pointer"
            aria-label={s.searchPdf}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          {searchQuery && (
            <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] hidden md:inline">
              {matchPages.length > 0 ? `${matchPages.length} ${s.matchesFound}` : s.noMatches}
            </span>
          )}
        </form>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((z) => Math.max(0.4, Number((z - 0.2).toFixed(2))))}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] cursor-pointer"
            aria-label={s.zoomOut}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono-tabular w-11 text-center text-[var(--text-secondary)]">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] cursor-pointer"
            aria-label={s.zoomIn}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={fitWidth}
            className="h-8 rounded-[8px] border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium cursor-pointer hidden sm:inline-flex items-center"
          >
            {s.fitWidth}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] cursor-pointer"
            aria-label={s.fullscreen}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main split: Thumbnails + Canvas */}
      <div className="flex flex-1 min-h-[460px] max-h-[68vh]">
        {thumbs.length > 0 && (
          <div className="hidden md:flex flex-col gap-2 w-28 overflow-y-auto p-2 border-r border-[var(--border-subtle)] bg-[var(--bg-card)]/60">
            {thumbs.map((th) => {
              const active = th.page === currentPage;
              const isMatch = matchPages.includes(th.page);
              return (
                <button
                  key={th.page}
                  type="button"
                  onClick={() => setCurrentPage(th.page)}
                  className={`rounded-[8px] p-1 border cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                      : isMatch
                        ? 'border-[var(--status-warning)]'
                        : 'border-transparent hover:border-[var(--border-strong)]'
                  }`}
                >
                  <img
                    src={th.dataUrl}
                    alt={`Page ${th.page}`}
                    className="w-full rounded-[4px] bg-white"
                  />
                  <div className="mt-1 text-[10px] font-mono-tabular text-[var(--text-muted)]">
                    {th.page}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-auto flex items-start justify-center p-4 sm:p-6">
          <canvas
            ref={canvasRef}
            className="rounded-[6px] shadow-xl bg-white max-w-none"
          />
        </div>
      </div>
    </div>
  );
}
