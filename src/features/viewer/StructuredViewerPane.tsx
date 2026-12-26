import DOMPurify from 'dompurify';
import type JSZip from 'jszip';
import { ChevronLeft, ChevronRight, Download, File as FileIcon, Folder, Search } from 'lucide-react';
import mammoth from 'mammoth';
import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Loader } from '../../components/ui/ProgressBar';
import {
  decompressGzipBuffer,
  extractZipEntrySafe,
  inspectZipArchive,
  parseTarEntries,
  type ArchiveEntryInfo,
} from '../converter/engines/archiveEngine';
import { stripRtfToPlainText } from '../converter/engines/documentEngine';
import { parseSpreadsheetFile } from '../converter/engines/spreadsheetEngine';
import { useLanguage } from '../language/LanguageContext';
import { PART2_I18N } from '../../i18n/part2';
import { formatBytes } from '../../utils/formatters';
import { parsePptxSlides, type PptxSlidePreview } from './fileInspector';

export function DocumentViewerPane({ file, ext }: { file: File; ext: string }) {
  const { language } = useLanguage();
  const s = PART2_I18N[language].viewer;
  const [loading, setLoading] = useState(true);
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [plainContent, setPlainContent] = useState<string | null>(null);
  const [encoding, setEncoding] = useState<'utf-8' | 'windows-1251'>('utf-8');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setHtmlContent(null);
    setPlainContent(null);

    if (ext === 'docx') {
      file
        .arrayBuffer()
        .then((buf) => mammoth.convertToHtml({ arrayBuffer: buf }))
        .then((res) => {
          if (!active) return;
          setHtmlContent(DOMPurify.sanitize(res.value));
          setLoading(false);
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'Unable to parse DOCX.');
          setLoading(false);
        });
    } else if (ext === 'rtf') {
      file
        .text()
        .then((raw) => {
          if (!active) return;
          setPlainContent(stripRtfToPlainText(raw));
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setError('Unable to read RTF.');
          setLoading(false);
        });
    } else {
      file
        .arrayBuffer()
        .then((buf) => {
          if (!active) return;
          const decoder = new TextDecoder(encoding === 'windows-1251' ? 'windows-1251' : 'utf-8');
          setPlainContent(decoder.decode(buf));
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setError('Unable to read text document.');
          setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [file, ext, encoding]);

  if (loading) return <Loader />;
  if (error) return <div className="p-8 text-center text-sm text-[var(--status-error)]">{error}</div>;

  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
        <span>{ext === 'docx' ? s.docNote : `${ext.toUpperCase()} preview`}</span>
        {ext === 'txt' && (
          <select
            value={encoding}
            onChange={(e) => setEncoding(e.target.value as 'utf-8' | 'windows-1251')}
            className="h-8 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 text-xs text-[var(--text-primary)]"
          >
            <option value="utf-8">UTF-8</option>
            <option value="windows-1251">Windows-1251</option>
          </select>
        )}
      </div>

      <div className="max-h-[65vh] overflow-y-auto p-6 sm:p-8">
        {htmlContent !== null ? (
          <div
            className="prose dark:prose-invert max-w-none text-sm leading-relaxed space-y-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[var(--border-subtle)] [&_td]:p-2 [&_th]:border [&_th]:border-[var(--border-subtle)] [&_th]:p-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold"
            dangerouslySetInnerHTML={{ __html: htmlContent }}
          />
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono-tabular text-xs sm:text-sm leading-relaxed text-[var(--text-primary)]">
            {plainContent}
          </pre>
        )}
      </div>
    </div>
  );
}

export function SpreadsheetViewerPane({
  file,
  onMeta,
}: {
  file: File;
  onMeta?: (meta: { sheets: number }) => void;
}) {
  const { language } = useLanguage();
  const s = PART2_I18N[language].viewer;
  const [loading, setLoading] = useState(true);
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCell, setSelectedCell] = useState<{ coord: string; value: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    parseSpreadsheetFile(file)
      .then((res) => {
        if (!active) return;
        setWorkbook(res.workbook);
        setSheetNames(res.sheetNames);
        setActiveSheet(res.sheetNames[0] || '');
        onMeta?.({ sheets: res.sheetNames.length });
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to parse spreadsheet.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  const rows = useMemo(() => {
    if (!workbook || !activeSheet) return [];
    const sheet = workbook.Sheets[activeSheet];
    if (!sheet) return [];
    const matrix = XLSX.utils.sheet_to_json<Array<string | number>>(sheet, {
      header: 1,
      defval: '',
    });
    const q = search.trim().toLowerCase();
    const filtered = q
      ? matrix.filter((row) => row.some((c) => String(c).toLowerCase().includes(q)))
      : matrix;
    return filtered.slice(0, 250);
  }, [workbook, activeSheet, search]);

  if (loading) return <Loader />;
  if (error) return <div className="p-8 text-center text-sm text-[var(--status-error)]">{error}</div>;

  const colCount = Math.min(20, Math.max(1, ...rows.map((r) => r.length)));

  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-b border-[var(--border-subtle)] text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {sheetNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setActiveSheet(name)}
              className={`h-8 rounded-[8px] px-3 whitespace-nowrap cursor-pointer font-medium transition-colors ${
                name === activeSheet
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-secondary)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={s.searchCells}
            className="h-8 w-44 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] pl-8 pr-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>
      </div>

      {selectedCell && (
        <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]/45 text-xs font-mono-tabular flex items-center gap-3">
          <span className="font-semibold text-[var(--accent-primary)]">{selectedCell.coord}</span>
          <span className="truncate text-[var(--text-primary)]">{selectedCell.value}</span>
        </div>
      )}

      <div className="max-h-[60vh] overflow-auto">
        <table className="w-full border-collapse text-xs font-mono-tabular">
          <thead className="sticky top-0 bg-[var(--bg-secondary)] z-10">
            <tr>
              <th className="w-10 border-b border-r border-[var(--border-subtle)] px-2 py-2 text-center text-[var(--text-muted)]">
                #
              </th>
              {Array.from({ length: colCount }).map((_, cIdx) => (
                <th
                  key={cIdx}
                  className="border-b border-r border-[var(--border-subtle)] px-3 py-2 text-left text-[var(--text-muted)] font-medium whitespace-nowrap"
                >
                  {XLSX.utils.encode_col(cIdx)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-[var(--bg-secondary)]/35">
                <td className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 text-center text-[var(--text-muted)]">
                  {rIdx + 1}
                </td>
                {Array.from({ length: colCount }).map((_, cIdx) => {
                  const val = String(row[cIdx] ?? '');
                  const coord = `${XLSX.utils.encode_col(cIdx)}${rIdx + 1}`;
                  return (
                    <td
                      key={cIdx}
                      onClick={() => setSelectedCell({ coord, value: val })}
                      className="border-b border-r border-[var(--border-subtle)] px-3 py-1.5 max-w-[220px] truncate cursor-pointer text-[var(--text-primary)]"
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PresentationViewerPane({
  file,
  onMeta,
}: {
  file: File;
  onMeta?: (meta: { slides: number }) => void;
}) {
  const { language } = useLanguage();
  const s = PART2_I18N[language].viewer;
  const [slides, setSlides] = useState<PptxSlidePreview[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    parsePptxSlides(file)
      .then((res) => {
        if (!active) return;
        setSlides(res);
        setIndex(0);
        onMeta?.({ slides: res.length });
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to parse PPTX.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  if (loading) return <Loader />;
  if (error) return <div className="p-8 text-center text-sm text-[var(--status-error)]">{error}</div>;

  const active = slides[index];

  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)] text-xs">
        <span className="text-[var(--text-muted)]">{s.pptNote}</span>
        {slides.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={index <= 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono-tabular text-[var(--text-primary)]">
              {index + 1} / {slides.length}
            </span>
            <button
              type="button"
              disabled={index >= slides.length - 1}
              onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
              className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {active ? (
        <div className="p-6 sm:p-10 min-h-[340px] flex flex-col justify-center bg-[var(--bg-secondary)]/30">
          <div className="max-w-2xl mx-auto w-full rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 shadow-sm space-y-4">
            <div className="text-xs font-mono-tabular text-[var(--accent-primary)]">
              {s.slideLabel} {active.slideNumber}
            </div>
            <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              {active.title}
            </h3>
            <ul className="space-y-2 text-sm text-[var(--text-secondary)] list-disc list-inside">
              {active.paragraphs.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="p-10 text-center text-sm text-[var(--text-muted)]">No readable slides found.</div>
      )}
    </div>
  );
}

export function ArchiveViewerPane({ file, ext }: { file: File; ext: string }) {
  const { language } = useLanguage();
  const s = PART2_I18N[language].viewer;
  const [entries, setEntries] = useState<ArchiveEntryInfo[]>([]);
  const [zipObj, setZipObj] = useState<JSZip | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [unsafeCount, setUnsafeCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setZipObj(null);

    const run = async () => {
      if (ext === 'zip') {
        const res = await inspectZipArchive(file);
        if (!active) return;
        setEntries(res.entries);
        setZipObj(res.zip);
        setTruncated(res.truncated);
        setUnsafeCount(res.unsafeCount);
      } else if (ext === 'tar') {
        const buf = await file.arrayBuffer();
        if (!active) return;
        setEntries(parseTarEntries(buf));
      } else if (ext === 'gz') {
        const inflated = await decompressGzipBuffer(file);
        if (!active) return;
        if (file.name.toLowerCase().endsWith('.tar.gz')) {
          setEntries(parseTarEntries(inflated));
        } else {
          const innerName = file.name.replace(/\.gz$/i, '') || 'extracted';
          setEntries([
            {
              path: innerName,
              name: innerName,
              ext: (innerName.split('.').pop() || '').toUpperCase(),
              size: inflated.byteLength,
              isDir: false,
            },
          ]);
        }
      } else {
        throw new Error('7Z archive listing requires server-side 7-Zip CLI.');
      }
      setLoading(false);
    };

    run().catch((err) => {
      if (!active) return;
      setError(err instanceof Error ? err.message : 'Unable to read archive.');
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [file, ext]);

  const handleExtract = async (entry: ArchiveEntryInfo) => {
    if (!zipObj || entry.isDir || entry.unsafePath) return;
    try {
      const blob = await extractZipEntrySafe(zipObj, entry.path);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = entry.name.replace(/[/\\:*?"<>|]+/g, '_');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed.');
    }
  };

  if (loading) return <Loader />;
  if (error) return <div className="p-8 text-center text-sm text-[var(--status-error)]">{error}</div>;

  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] text-xs">
        <span className="font-semibold text-[var(--text-primary)]">
          {s.archiveContents} · <span className="font-mono-tabular text-[var(--text-muted)]">{entries.length} {s.archiveEntries}</span>
        </span>
        {truncated && <span className="text-[var(--status-warning)]">{s.archiveTruncated}</span>}
        {unsafeCount > 0 && (
          <span className="text-[var(--status-error)]">{s.archiveUnsafeWarning}</span>
        )}
      </div>

      <div className="max-h-[60vh] overflow-y-auto divide-y divide-[var(--border-subtle)]">
        {entries.map((entry) => (
          <div
            key={entry.path}
            className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[var(--bg-secondary)]/40"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {entry.isDir ? (
                <Folder className="h-4 w-4 text-[var(--accent-secondary)] shrink-0" />
              ) : (
                <FileIcon className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              )}
              <span className="truncate font-mono-tabular text-[var(--text-primary)]">
                {entry.path}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono-tabular text-[var(--text-muted)]">
                {entry.isDir ? s.folder : formatBytes(entry.size)}
              </span>
              {zipObj && !entry.isDir && !entry.unsafePath && (
                <button
                  type="button"
                  onClick={() => void handleExtract(entry)}
                  className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-[var(--border-subtle)] px-2 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>{s.extractItem}</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
