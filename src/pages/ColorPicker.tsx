import { Copy, Pipette, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';

const RECENT_KEY = 'fm_recent_colors_v1';

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  return {
    r: Number.parseInt(full.slice(0, 2), 16) || 0,
    g: Number.parseInt(full.slice(2, 4), 16) || 0,
    b: Number.parseInt(full.slice(4, 6), 16) || 0,
  };
}

function rgbToHsl(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const norm = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

function extractDominantPalette(canvas: HTMLCanvasElement, count = 8): string[] {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
  const step = Math.max(4, Math.floor((data.length / 4) / 2500) * 4);
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] < 128) continue;
    const qr = Math.round(data[i] / 24) * 24;
    const qg = Math.round(data[i + 1] / 24) * 24;
    const qb = Math.round(data[i + 2] / 24) * 24;
    const key = `${qr},${qg},${qb}`;
    const prev = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
    buckets.set(key, { r: prev.r + data[i], g: prev.g + data[i + 1], b: prev.b + data[i + 2], n: prev.n + 1 });
  }
  return Array.from(buckets.values())
    .sort((a, b) => b.n - a.n)
    .slice(0, count)
    .map((b) => rgbToHex(b.r / b.n, b.g / b.n, b.b / b.n));
}

export default function ColorPicker() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [selectedHex, setSelectedHex] = useState('#7965FF');
  const [hoverHex, setHoverHex] = useState<string | null>(null);
  const [palette, setPalette] = useState<string[]>(['#7965FF', '#35C8FF', '#30D69A', '#FFB84D', '#FF647C']);
  const [hasImage, setHasImage] = useState(false);
  const [contrastBg, setContrastBg] = useState('#090B12');
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, 12)));
    } catch {
      // ignore storage errors
    }
  }, [recent]);

  const recordColor = (hex: string) => {
    const up = hex.toUpperCase();
    setSelectedHex(up);
    setRecent((prev) => [up, ...prev.filter((c) => c !== up)].slice(0, 12));
  };

  const loadImage = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const maxW = 900;
        const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPalette(extractDominantPalette(canvas, 8));
        }
      }
      setHasImage(true);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const sampleCanvasPixel = (e: React.MouseEvent<HTMLCanvasElement>): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const d = ctx.getImageData(Math.max(0, Math.min(canvas.width - 1, x)), Math.max(0, Math.min(canvas.height - 1, y)), 1, 1).data;
    return rgbToHex(d[0], d[1], d[2]);
  };

  const openNativeEyeDropper = async () => {
    const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (!EyeDropperCtor) return;
    try {
      const res = await new EyeDropperCtor().open();
      recordColor(res.sRGBHex);
    } catch {
      // user cancelled
    }
  };

  const rgb = useMemo(() => hexToRgb(selectedHex), [selectedHex]);
  const rgbString = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
  const hslString = useMemo(() => rgbToHsl(rgb.r, rgb.g, rgb.b), [rgb]);
  const ratio = useMemo(() => contrastRatio(selectedHex, contrastBg), [selectedHex, contrastBg]);
  const supportsEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;

  const copyText = async (label: string, val: string) => {
    await navigator.clipboard.writeText(val);
    notify({ type: 'success', title: `${label} ${tr('nusxalandi', 'скопирован', 'copied')}`, message: val });
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Color Picker
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              'Rasmdan piksel rangini olish, HEX/RGB/HSL, dominant palitra va WCAG kontrast tekshiruvi.',
              'Пипетка по изображению, HEX/RGB/HSL, палитра и проверка контраста WCAG.',
              'Sample colors from any image, extract dominant palettes, convert HEX/RGB/HSL, and check WCAG contrast.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) loadImage(f);
              e.target.value = '';
            }}
          />
          {supportsEyeDropper && (
            <Button variant="secondary" size="sm" leftIcon={<Pipette className="h-4 w-4" />} onClick={() => void openNativeEyeDropper()}>
              {tr('Ekran pipetkasi', 'Пипетка экрана', 'Screen Eyedropper')}
            </Button>
          )}
          <Button variant="primary" size="sm" leftIcon={<Upload className="h-4 w-4" />} onClick={() => inputRef.current?.click()}>
            {tr('Rasm yuklash', 'Загрузить фото', 'Upload Image')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">
        <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
          {!hasImage ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) loadImage(f);
              }}
              className="rounded-[14px] border-2 border-dashed border-[var(--border-subtle)] py-16 text-center space-y-3"
            >
              <Pipette className="h-8 w-8 mx-auto text-[var(--accent-primary)]" />
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {tr('Rang olish uchun rasm tashlang yoki tanlang', 'Перетащите изображение для выбора цвета', 'Drop an image to pick pixels and extract its palette')}
              </p>
              <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
                {tr('Fayl tanlash', 'Выбрать файл', 'Browse Image')}
              </Button>
            </div>
          ) : null}

          <div className={`relative rounded-[12px] overflow-hidden border border-[var(--border-subtle)] ${hasImage ? 'block' : 'hidden'}`}>
            <canvas
              ref={canvasRef}
              className="block w-full h-auto cursor-crosshair"
              onMouseMove={(e) => setHoverHex(sampleCanvasPixel(e))}
              onMouseLeave={() => setHoverHex(null)}
              onClick={(e) => {
                const c = sampleCanvasPixel(e);
                if (c) recordColor(c);
              }}
            />
            {hoverHex && (
              <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2 rounded-[10px] bg-[#090B12]/85 px-2.5 py-1.5 text-xs text-white border border-white/15">
                <span className="h-4 w-4 rounded-[4px] border border-white/30" style={{ backgroundColor: hoverHex }} />
                <span className="font-mono-tabular">{hoverHex}</span>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              {tr('Dominant palitra', 'Доминирующая палитра', 'Dominant Palette')}
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {palette.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => recordColor(hex)}
                  className="group space-y-1 text-center cursor-pointer"
                >
                  <div className="h-11 rounded-[10px] border border-[var(--border-subtle)] transition-transform group-hover:scale-105" style={{ backgroundColor: hex }} />
                  <span className="block text-[10px] font-mono-tabular text-[var(--text-secondary)]">{hex}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <aside className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4 text-xs">
          <div className="flex items-center gap-3">
            <div className="h-16 w-16 rounded-[14px] border border-[var(--border-subtle)] shrink-0" style={{ backgroundColor: selectedHex }} />
            <div className="space-y-1 flex-1">
              <p className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">{selectedHex}</p>
              <input
                type="color"
                value={selectedHex}
                onChange={(e) => recordColor(e.target.value)}
                className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] cursor-pointer bg-transparent"
              />
            </div>
          </div>

          <div className="space-y-2">
            {[
              { label: 'HEX', value: selectedHex },
              { label: 'RGB', value: rgbString },
              { label: 'HSL', value: hslString },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--bg-secondary)] px-3 py-2">
                <span className="text-[var(--text-secondary)] w-10">{row.label}</span>
                <span className="font-mono-tabular text-[var(--text-primary)] flex-1 truncate">{row.value}</span>
                <button type="button" onClick={() => void copyText(row.label, row.value)} className="text-[var(--accent-primary)] hover:opacity-80 cursor-pointer">
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[var(--text-primary)]">WCAG Contrast</span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">{ratio}:1</span>
            </div>
            <div className="rounded-[12px] p-3 text-center font-medium text-sm border border-[var(--border-subtle)]" style={{ backgroundColor: contrastBg, color: selectedHex }}>
              Aa — {tr('Namuna matn', 'Пример текста', 'Sample Preview')}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">{tr('Fon rangi', 'Фон', 'Background')}</span>
              <input
                type="color"
                value={contrastBg}
                onChange={(e) => setContrastBg(e.target.value)}
                className="h-8 w-12 rounded-[7px] border border-[var(--border-subtle)] cursor-pointer bg-transparent"
              />
            </div>
            <div className="flex gap-2 font-mono-tabular text-[11px]">
              <span className={ratio >= 4.5 ? 'text-[var(--status-success)]' : 'text-[var(--status-error)]'}>
                AA {ratio >= 4.5 ? 'PASS' : 'FAIL'}
              </span>
              <span className={ratio >= 7 ? 'text-[var(--status-success)]' : 'text-[var(--text-muted)]'}>
                AAA {ratio >= 7 ? 'PASS' : 'FAIL'}
              </span>
            </div>
          </div>

          {recent.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--text-primary)]">{tr('So‘nggi ranglar', 'Недавние', 'Recent Colors')}</span>
                <button type="button" onClick={() => setRecent([])} className="text-[var(--text-muted)] hover:text-[var(--status-error)] cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setSelectedHex(hex)}
                    className="h-7 w-7 rounded-[7px] border border-[var(--border-subtle)] cursor-pointer"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
