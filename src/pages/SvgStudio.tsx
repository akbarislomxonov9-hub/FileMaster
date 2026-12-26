import {
  ArrowDown,
  ArrowUp,
  Circle,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Grid3x3,
  Group,
  Minus,
  MousePointer2,
  Move,
  Palette,
  Pentagon,
  Redo2,
  Spline,
  Square,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Upload,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { ExportModal } from '../components/ui/ExportModal';
import { sanitizeSvgMarkup } from '../features/converter/engines/imageEngine';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';

type SvgTool = 'select' | 'move' | 'rect' | 'circle' | 'line' | 'polygon' | 'path' | 'text';
type SvgTag = 'rect' | 'circle' | 'ellipse' | 'line' | 'polygon' | 'polyline' | 'path' | 'text' | 'g';

interface SvgNode {
  id: string;
  tag: SvgTag;
  label: string;
  attrs: Record<string, string>;
  text?: string;
  tx: number;
  ty: number;
  rotate: number;
  scale: number;
  visible: boolean;
  children?: SvgNode[];
}

const ALLOWED_TAGS = new Set<string>([
  'rect',
  'circle',
  'ellipse',
  'line',
  'polygon',
  'polyline',
  'path',
  'text',
  'g',
]);

const SKIP_ATTRS = new Set(['transform', 'id', 'xmlns', 'data-fm-id']);

let nodeSeq = 1;
const nextId = (prefix = 'el') => `${prefix}_${Date.now()}_${nodeSeq++}`;

function parseTransformAttr(raw: string | null): { tx: number; ty: number; rotate: number; scale: number } {
  let tx = 0;
  let ty = 0;
  let rotate = 0;
  let scale = 1;
  if (!raw) return { tx, ty, rotate, scale };
  const tMatch = raw.match(/translate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)/i);
  if (tMatch) {
    tx = Number.parseFloat(tMatch[1]) || 0;
    ty = Number.parseFloat(tMatch[2] || '0') || 0;
  }
  const rMatch = raw.match(/rotate\(\s*([-\d.]+)/i);
  if (rMatch) rotate = Number.parseFloat(rMatch[1]) || 0;
  const sMatch = raw.match(/scale\(\s*([-\d.]+)/i);
  if (sMatch) scale = Number.parseFloat(sMatch[1]) || 1;
  return { tx, ty, rotate, scale };
}

function buildTransform(node: Pick<SvgNode, 'tx' | 'ty' | 'rotate' | 'scale'>): string | undefined {
  const parts: string[] = [];
  if (node.tx !== 0 || node.ty !== 0) parts.push(`translate(${node.tx.toFixed(1)}, ${node.ty.toFixed(1)})`);
  if (node.rotate !== 0) parts.push(`rotate(${node.rotate.toFixed(1)})`);
  if (node.scale !== 1) parts.push(`scale(${node.scale.toFixed(2)})`);
  return parts.length ? parts.join(' ') : undefined;
}

function domElementToNode(el: Element): SvgNode | null {
  const tag = el.tagName.toLowerCase();
  if (!ALLOWED_TAGS.has(tag)) return null;
  const attrs: Record<string, string> = {};
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on') || SKIP_ATTRS.has(name)) continue;
    if ((name === 'href' || name === 'xlink:href') && !attr.value.startsWith('#')) continue;
    attrs[attr.name] = attr.value;
  }
  const { tx, ty, rotate, scale } = parseTransformAttr(el.getAttribute('transform'));
  const node: SvgNode = {
    id: nextId(tag),
    tag: tag as SvgTag,
    label: el.getAttribute('id') || tag.toUpperCase(),
    attrs,
    tx,
    ty,
    rotate,
    scale,
    visible: attrs.display !== 'none',
  };
  if (tag === 'text') {
    node.text = el.textContent || 'Text';
  } else if (tag === 'g') {
    const children: SvgNode[] = [];
    for (const child of Array.from(el.children)) {
      const parsed = domElementToNode(child);
      if (parsed) children.push(parsed);
    }
    node.children = children;
  }
  return node;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function serializeNode(node: SvgNode): string {
  if (!node.visible) return '';
  const attrPairs = Object.entries(node.attrs)
    .filter(([k]) => !k.toLowerCase().startsWith('on'))
    .map(([k, v]) => `${k}="${escapeXml(String(v))}"`);
  const tr = buildTransform(node);
  if (tr) attrPairs.push(`transform="${tr}"`);
  const attrStr = attrPairs.length ? ' ' + attrPairs.join(' ') : '';
  if (node.tag === 'text') {
    return `<text${attrStr}>${escapeXml(node.text || '')}</text>`;
  }
  if (node.tag === 'g') {
    const inner = (node.children || []).map(serializeNode).join('');
    return `<g${attrStr}>${inner}</g>`;
  }
  return `<${node.tag}${attrStr} />`;
}

function collectColors(nodes: SvgNode[], acc = new Set<string>()): string[] {
  for (const n of nodes) {
    for (const key of ['fill', 'stroke']) {
      const val = n.attrs[key];
      if (val && /^#[0-9a-f]{3,8}$/i.test(val.trim())) {
        acc.add(val.trim().toLowerCase());
      }
    }
    if (n.children) collectColors(n.children, acc);
  }
  return Array.from(acc);
}

function replaceColorDeep(nodes: SvgNode[], fromHex: string, toHex: string): SvgNode[] {
  const target = fromHex.toLowerCase();
  return nodes.map((n) => {
    const attrs = { ...n.attrs };
    if ((attrs.fill || '').toLowerCase() === target) attrs.fill = toHex;
    if ((attrs.stroke || '').toLowerCase() === target) attrs.stroke = toHex;
    return {
      ...n,
      attrs,
      children: n.children ? replaceColorDeep(n.children, fromHex, toHex) : undefined,
    };
  });
}

function updateNodeDeep(nodes: SvgNode[], id: string, updater: (n: SvgNode) => SvgNode): SvgNode[] {
  return nodes.map((n) => {
    if (n.id === id) return updater(n);
    if (n.children) return { ...n, children: updateNodeDeep(n.children, id, updater) };
    return n;
  });
}

function findNodeDeep(nodes: SvgNode[], id: string | null): SvgNode | null {
  if (!id) return null;
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const found = findNodeDeep(n.children, id);
      if (found) return found;
    }
  }
  return null;
}

const DEFAULT_STARTER_NODES: SvgNode[] = [
  {
    id: 'starter_bg_rect',
    tag: 'rect',
    label: 'Canvas Card',
    attrs: { x: '110', y: '80', width: '380', height: '240', rx: '28', fill: '#7965ff', opacity: '0.16', stroke: '#7965ff', 'stroke-width': '2' },
    tx: 0,
    ty: 0,
    rotate: 0,
    scale: 1,
    visible: true,
  },
  {
    id: 'starter_circle',
    tag: 'circle',
    label: 'Accent Orb',
    attrs: { cx: '220', cy: '200', r: '56', fill: '#35c8ff', opacity: '0.88' },
    tx: 0,
    ty: 0,
    rotate: 0,
    scale: 1,
    visible: true,
  },
  {
    id: 'starter_poly',
    tag: 'polygon',
    label: 'Vector Emblem',
    attrs: { points: '355,140 420,255 290,255', fill: '#7965ff', opacity: '0.92' },
    tx: 0,
    ty: 0,
    rotate: 0,
    scale: 1,
    visible: true,
  },
  {
    id: 'starter_title',
    tag: 'text',
    label: 'Heading',
    attrs: { x: '300', y: '356', 'font-size': '26', 'font-family': 'sans-serif', 'font-weight': '600', 'text-anchor': 'middle', fill: '#7965ff' },
    text: 'SVG Studio',
    tx: 0,
    ty: 0,
    rotate: 0,
    scale: 1,
    visible: true,
  },
];

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SvgStudio() {
  const { language } = useLanguage();
  const { notify } = useNotifications();
  const tr = useCallback(
    (uz: string, ru: string, en: string) => (language === 'uz' ? uz : language === 'ru' ? ru : en),
    [language]
  );

  const [fileName, setFileName] = useState('vector-design');
  const [viewBox, setViewBox] = useState<{ w: number; h: number }>({ w: 600, h: 420 });
  const [nodes, setNodes] = useState<SvgNode[]>(DEFAULT_STARTER_NODES);
  const [historyPast, setHistoryPast] = useState<SvgNode[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<SvgNode[][]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(['starter_circle']);
  const [activeTool, setActiveTool] = useState<SvgTool>('select');
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const [rightTab, setRightTab] = useState<'props' | 'layers'>('props');
  const [exportOpen, setExportOpen] = useState(false);
  const [colorFrom, setColorFrom] = useState('');
  const [colorTo, setColorTo] = useState('#30d69a');
  const [hasPathTextHint, setHasPathTextHint] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{
    mode: 'move' | 'draw';
    startX: number;
    startY: number;
    originTx: number;
    originTy: number;
    nodeId?: string;
    snapshot?: SvgNode[];
  } | null>(null);

  const primarySelectedId = selectedIds[0] || null;
  const selectedNode = useMemo(() => findNodeDeep(nodes, primarySelectedId), [nodes, primarySelectedId]);
  const paletteColors = useMemo(() => collectColors(nodes), [nodes]);

  useEffect(() => {
    if (paletteColors.length && !paletteColors.includes(colorFrom)) {
      setColorFrom(paletteColors[0]);
    }
  }, [paletteColors, colorFrom]);

  const commitNodes = useCallback(
    (next: SvgNode[]) => {
      setHistoryPast((prev) => [...prev.slice(-24), nodes]);
      setHistoryFuture([]);
      setNodes(next);
    },
    [nodes]
  );

  const undo = () => {
    if (!historyPast.length) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryFuture((f) => [nodes, ...f]);
    setHistoryPast((p) => p.slice(0, -1));
    setNodes(prev);
  };

  const redo = () => {
    if (!historyFuture.length) return;
    const next = historyFuture[0];
    setHistoryPast((p) => [...p, nodes]);
    setHistoryFuture((f) => f.slice(1));
    setNodes(next);
  };

  const buildSvgString = useCallback(
    (bgHex?: string) => {
      const bgRect = bgHex
        ? `<rect x="0" y="0" width="${viewBox.w}" height="${viewBox.h}" fill="${escapeXml(bgHex)}" />`
        : '';
      const body = nodes.map(serializeNode).join('\n  ');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBox.w} ${viewBox.h}" width="${viewBox.w}" height="${viewBox.h}">\n  ${bgRect}\n  ${body}\n</svg>`;
    },
    [nodes, viewBox]
  );

  const handleUpload = async (file: File) => {
    try {
      const raw = await file.text();
      const safeMarkup = sanitizeSvgMarkup(raw);
      const parser = new DOMParser();
      const doc = parser.parseFromString(safeMarkup, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) {
        notify({
          type: 'error',
          title: tr('SVG o‘qilmadi', 'SVG не распознан', 'Invalid SVG'),
          message: tr('Yaroqli SVG fayl tanlang.', 'Выберите корректный SVG файл.', 'Please select a valid SVG file.'),
        });
        return;
      }

      const vb = svgEl.getAttribute('viewBox');
      let w = Number.parseFloat(svgEl.getAttribute('width') || '') || 600;
      let h = Number.parseFloat(svgEl.getAttribute('height') || '') || 420;
      if (vb) {
        const parts = vb.split(/[\s,]+/).map(Number.parseFloat);
        if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
          w = parts[2];
          h = parts[3];
        }
      }

      const parsed: SvgNode[] = [];
      let foundPaths = false;
      let foundText = false;
      for (const child of Array.from(svgEl.children)) {
        const n = domElementToNode(child);
        if (n) {
          parsed.push(n);
          if (n.tag === 'path') foundPaths = true;
          if (n.tag === 'text') foundText = true;
        }
      }

      setViewBox({ w, h });
      setFileName(file.name.replace(/\.svg$/i, '') || 'vector');
      commitNodes(parsed);
      setSelectedIds(parsed[0] ? [parsed[0].id] : []);
      setHasPathTextHint(foundPaths && !foundText);
      notify({
        type: 'success',
        title: tr('SVG xavfsiz yuklandi', 'SVG безопасно загружен', 'SVG safely loaded'),
        message: tr(
          `${parsed.length} ta element tozalandi va tayyor.`,
          `Очищено и загружено элементов: ${parsed.length}.`,
          `Sanitized and loaded ${parsed.length} elements.`
        ),
      });
    } catch (err) {
      notify({
        type: 'error',
        title: tr('Yuklashda xato', 'Ошибка загрузки', 'Load failed'),
        message: err instanceof Error ? err.message : 'SVG parse failed',
      });
    }
  };

  const getSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * viewBox.w,
      y: ((clientY - rect.top) / rect.height) * viewBox.h,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (activeTool === 'select' || activeTool === 'move') {
      if (e.target === svgRef.current) setSelectedIds([]);
      return;
    }

    const newId = nextId(activeTool);
    let created: SvgNode | null = null;
    if (activeTool === 'rect') {
      created = {
        id: newId,
        tag: 'rect',
        label: 'Rectangle',
        attrs: { x: pt.x.toFixed(1), y: pt.y.toFixed(1), width: '10', height: '10', rx: '8', fill: '#7965ff', stroke: '#35c8ff', 'stroke-width': '2', opacity: '1' },
        tx: 0, ty: 0, rotate: 0, scale: 1, visible: true,
      };
    } else if (activeTool === 'circle') {
      created = {
        id: newId,
        tag: 'circle',
        label: 'Circle',
        attrs: { cx: pt.x.toFixed(1), cy: pt.y.toFixed(1), r: '10', fill: '#35c8ff', stroke: '#7965ff', 'stroke-width': '0', opacity: '1' },
        tx: 0, ty: 0, rotate: 0, scale: 1, visible: true,
      };
    } else if (activeTool === 'line') {
      created = {
        id: newId,
        tag: 'line',
        label: 'Line',
        attrs: { x1: pt.x.toFixed(1), y1: pt.y.toFixed(1), x2: (pt.x + 10).toFixed(1), y2: pt.y.toFixed(1), stroke: '#7965ff', 'stroke-width': '4', 'stroke-linecap': 'round', opacity: '1' },
        tx: 0, ty: 0, rotate: 0, scale: 1, visible: true,
      };
    } else if (activeTool === 'polygon') {
      const r = 46;
      const pts = Array.from({ length: 6 }, (_, i) => {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        return `${(pt.x + r * Math.cos(ang)).toFixed(1)},${(pt.y + r * Math.sin(ang)).toFixed(1)}`;
      }).join(' ');
      created = {
        id: newId,
        tag: 'polygon',
        label: 'Polygon',
        attrs: { points: pts, fill: '#30d69a', stroke: '#171b2b', 'stroke-width': '0', opacity: '1' },
        tx: 0, ty: 0, rotate: 0, scale: 1, visible: true,
      };
    } else if (activeTool === 'path') {
      const d = `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} Q ${(pt.x + 40).toFixed(1)} ${(pt.y - 50).toFixed(1)} ${(pt.x + 90).toFixed(1)} ${pt.y.toFixed(1)}`;
      created = {
        id: newId,
        tag: 'path',
        label: 'Curve Path',
        attrs: { d, fill: 'none', stroke: '#ffb84d', 'stroke-width': '4', 'stroke-linecap': 'round', opacity: '1' },
        tx: 0, ty: 0, rotate: 0, scale: 1, visible: true,
      };
    } else if (activeTool === 'text') {
      created = {
        id: newId,
        tag: 'text',
        label: 'Text',
        attrs: { x: pt.x.toFixed(1), y: pt.y.toFixed(1), fill: '#7965ff', 'font-size': '24', 'font-family': 'sans-serif', 'font-weight': '600', opacity: '1' },
        text: tr('Yangi matn', 'Новый текст', 'New Text'),
        tx: 0, ty: 0, rotate: 0, scale: 1, visible: true,
      };
    }

    if (created) {
      const snapshot = nodes;
      setHistoryPast((prev) => [...prev.slice(-24), snapshot]);
      setHistoryFuture([]);
      setNodes((prev) => [...prev, created!]);
      setSelectedIds([created.id]);
      if (activeTool === 'rect' || activeTool === 'circle' || activeTool === 'line') {
        dragRef.current = {
          mode: 'draw',
          startX: pt.x,
          startY: pt.y,
          originTx: 0,
          originTy: 0,
          nodeId: created.id,
        };
      } else {
        setActiveTool('select');
      }
    }
  };

  const handleElementPointerDown = (e: React.PointerEvent, node: SvgNode) => {
    if (activeTool !== 'select' && activeTool !== 'move') return;
    e.stopPropagation();
    if (e.shiftKey) {
      setSelectedIds((prev) =>
        prev.includes(node.id) ? prev.filter((id) => id !== node.id) : [...prev, node.id]
      );
      return;
    }
    setSelectedIds([node.id]);
    const pt = getSvgPoint(e.clientX, e.clientY);
    dragRef.current = {
      mode: 'move',
      startX: pt.x,
      startY: pt.y,
      originTx: node.tx,
      originTy: node.ty,
      nodeId: node.id,
      snapshot: nodes,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.nodeId) return;
    const pt = getSvgPoint(e.clientX, e.clientY);
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;

    if (drag.mode === 'move') {
      setNodes((prev) =>
        updateNodeDeep(prev, drag.nodeId!, (n) => ({
          ...n,
          tx: Math.round((drag.originTx + dx) * 10) / 10,
          ty: Math.round((drag.originTy + dy) * 10) / 10,
        }))
      );
    } else if (drag.mode === 'draw') {
      setNodes((prev) =>
        updateNodeDeep(prev, drag.nodeId!, (n) => {
          if (n.tag === 'rect') {
            return {
              ...n,
              attrs: {
                ...n.attrs,
                x: Math.min(drag.startX, pt.x).toFixed(1),
                y: Math.min(drag.startY, pt.y).toFixed(1),
                width: Math.max(8, Math.abs(dx)).toFixed(1),
                height: Math.max(8, Math.abs(dy)).toFixed(1),
              },
            };
          }
          if (n.tag === 'circle') {
            return {
              ...n,
              attrs: { ...n.attrs, r: Math.max(8, Math.hypot(dx, dy)).toFixed(1) },
            };
          }
          if (n.tag === 'line') {
            return {
              ...n,
              attrs: { ...n.attrs, x2: pt.x.toFixed(1), y2: pt.y.toFixed(1) },
            };
          }
          return n;
        })
      );
    }
  };

  const handleCanvasPointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === 'move' && drag.snapshot) {
      setHistoryPast((prev) => [...prev.slice(-24), drag.snapshot!]);
      setHistoryFuture([]);
    }
    if (drag.mode === 'draw') {
      setActiveTool('select');
    }
    dragRef.current = null;
  };

  const renderSvgNode = (node: SvgNode): React.ReactNode => {
    if (!node.visible) return null;
    const isSelected = selectedIds.includes(node.id);
    const props: Record<string, unknown> = {
      ...node.attrs,
      transform: buildTransform(node),
      onPointerDown: (e: React.PointerEvent) => handleElementPointerDown(e, node),
      style: {
        cursor: activeTool === 'select' || activeTool === 'move' ? 'move' : 'crosshair',
        outline: isSelected ? '2px dashed #35c8ff' : undefined,
        outlineOffset: isSelected ? '3px' : undefined,
      },
    };

    if (node.tag === 'text') {
      return <text key={node.id} {...props}>{node.text}</text>;
    }
    if (node.tag === 'g') {
      return (
        <g key={node.id} {...props}>
          {(node.children || []).map(renderSvgNode)}
        </g>
      );
    }
    const Tag = node.tag as 'rect';
    return <Tag key={node.id} {...props} />;
  };

  const updateSelectedProp = (patch: Partial<SvgNode>, attrPatch?: Record<string, string>) => {
    if (!primarySelectedId) return;
    setNodes((prev) =>
      updateNodeDeep(prev, primarySelectedId, (n) => ({
        ...n,
        ...patch,
        attrs: attrPatch ? { ...n.attrs, ...attrPatch } : n.attrs,
      }))
    );
  };

  const deleteSelected = () => {
    if (!selectedIds.length) return;
    commitNodes(nodes.filter((n) => !selectedIds.includes(n.id)));
    setSelectedIds([]);
  };

  const duplicateSelected = () => {
    if (!selectedNode) return;
    const clone: SvgNode = {
      ...structuredClone(selectedNode),
      id: nextId(selectedNode.tag),
      label: `${selectedNode.label} copy`,
      tx: selectedNode.tx + 20,
      ty: selectedNode.ty + 20,
    };
    commitNodes([...nodes, clone]);
    setSelectedIds([clone.id]);
  };

  const moveLayer = (id: string, dir: -1 | 1) => {
    const idx = nodes.findIndex((n) => n.id === id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= nodes.length) return;
    const next = [...nodes];
    const [moved] = next.splice(idx, 1);
    next.splice(nextIdx, 0, moved);
    commitNodes(next);
  };

  const groupSelected = () => {
    if (selectedIds.length < 2) return;
    const toGroup = nodes.filter((n) => selectedIds.includes(n.id));
    const remaining = nodes.filter((n) => !selectedIds.includes(n.id));
    const group: SvgNode = {
      id: nextId('group'),
      tag: 'g',
      label: `Group (${toGroup.length})`,
      attrs: {},
      tx: 0,
      ty: 0,
      rotate: 0,
      scale: 1,
      visible: true,
      children: toGroup,
    };
    commitNodes([...remaining, group]);
    setSelectedIds([group.id]);
  };

  const ungroupSelected = () => {
    if (!selectedNode || selectedNode.tag !== 'g' || !selectedNode.children) return;
    const idx = nodes.findIndex((n) => n.id === selectedNode.id);
    if (idx < 0) return;
    const expanded = selectedNode.children.map((c) => ({
      ...c,
      tx: c.tx + selectedNode.tx,
      ty: c.ty + selectedNode.ty,
    }));
    const next = [...nodes];
    next.splice(idx, 1, ...expanded);
    commitNodes(next);
    setSelectedIds(expanded.map((e) => e.id));
  };

  const handleExport = async (params: {
    fileName: string;
    format: string;
    quality: number;
    width?: number;
    height?: number;
    background?: string;
    transparent?: boolean;
  }) => {
    const bgHex =
      params.format === 'jpg' || (!params.transparent && params.background)
        ? params.background || '#FFFFFF'
        : undefined;
    const svgText = buildSvgString(bgHex);

    if (params.format === 'svg') {
      triggerDownload(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), params.fileName);
      return;
    }

    const targetW = params.width || viewBox.w;
    const targetH = params.height || viewBox.h;
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to rasterize SVG.'));
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      if (bgHex) {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      if (params.format === 'pdf') {
        const dataUrl = canvas.toDataURL('image/png');
        const pdf = new jsPDF({
          orientation: targetW > targetH ? 'landscape' : 'portrait',
          unit: 'px',
          format: [targetW, targetH],
        });
        pdf.addImage(dataUrl, 'PNG', 0, 0, targetW, targetH);
        triggerDownload(pdf.output('blob'), params.fileName);
        return;
      }

      const mime =
        params.format === 'png' ? 'image/png' : params.format === 'webp' ? 'image/webp' : 'image/jpeg';
      const outBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Export failed'))),
          mime,
          params.format === 'png' ? undefined : params.quality
        );
      });
      triggerDownload(outBlob, params.fileName);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const tools: Array<{ id: SvgTool; label: string; icon: typeof MousePointer2 }> = [
    { id: 'select', label: tr('Tanlash', 'Выбор', 'Select'), icon: MousePointer2 },
    { id: 'move', label: tr('Siljitish', 'Переместить', 'Move'), icon: Move },
    { id: 'rect', label: tr('To‘rtburchak', 'Прямоугольник', 'Rectangle'), icon: Square },
    { id: 'circle', label: tr('Aylana', 'Круг', 'Circle'), icon: Circle },
    { id: 'line', label: tr('Chiziq', 'Линия', 'Line'), icon: Minus },
    { id: 'polygon', label: tr('Ko‘pburchak', 'Полигон', 'Polygon'), icon: Pentagon },
    { id: 'path', label: tr('Egri chiziq', 'Кривая', 'Path'), icon: Spline },
    { id: 'text', label: tr('Matn', 'Текст', 'Text'), icon: Type },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            SVG Studio
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              '100% bepul va xavfsiz vektor muharriri — SVG/PNG/JPG/WEBP/PDF eksport, suv belgisisiz.',
              '100% бесплатный векторный редактор с защитой от XSS — экспорт без водяных знаков.',
              '100% free sanitized vector editor — export to SVG, PNG, JPG, WEBP, or PDF without watermarks.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUpload(f);
              e.target.value = '';
            }}
          />
          <Button variant="secondary" size="sm" leftIcon={<Upload className="h-4 w-4" />} onClick={() => fileInputRef.current?.click()}>
            {tr('SVG ochish', 'Открыть SVG', 'Open SVG')}
          </Button>
          <Button variant="ghost" size="sm" disabled={!historyPast.length} onClick={undo} leftIcon={<Undo2 className="h-4 w-4" />}>
            {tr('Orqaga', 'Назад', 'Undo')}
          </Button>
          <Button variant="ghost" size="sm" disabled={!historyFuture.length} onClick={redo} leftIcon={<Redo2 className="h-4 w-4" />}>
            {tr('Oldinga', 'Вперёд', 'Redo')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(buildSvgString());
              notify({
                type: 'success',
                title: tr('SVG nusxalandi', 'SVG скопирован', 'SVG copied'),
                message: tr('Tozalangan SVG kodi clipboardga olindi.', 'Очищенный SVG-код скопирован.', 'Sanitized SVG markup copied to clipboard.'),
              });
            }}
            leftIcon={<Code2 className="h-4 w-4" />}
          >
            {tr('Kod', 'Код', 'Copy SVG')}
          </Button>
          <Button variant="primary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={() => setExportOpen(true)}>
            {tr('Eksport', 'Экспорт', 'Export')}
          </Button>
        </div>
      </div>

      {hasPathTextHint && (
        <div className="rounded-[12px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-4 py-2.5 text-xs text-[var(--text-primary)]">
          {tr(
            'Eslatma: Ushbu SVG ichidagi ba’zi matnlar <path> shakliga aylantirilgan bo‘lishi mumkin. Ular matn sifatida tahrirlanmaydi, lekin rang va joyini o‘zgartirishingiz mumkin.',
            'Примечание: часть текста в SVG может быть преобразована в <path> и не редактируется как текст.',
            'Note: text converted into <path> outlines cannot be edited as text, though its color and position remain editable.'
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr_300px] gap-4 items-start">
        <aside className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3 space-y-1">
          <p className="px-2 pb-1 text-xs font-medium text-[var(--text-muted)]">
            {tr('Asboblar', 'Инструменты', 'Tools')}
          </p>
          {tools.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className={`w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tool.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-[var(--border-subtle)] space-y-2">
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className="w-full flex items-center justify-between rounded-[10px] px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Grid3x3 className="h-3.5 w-3.5" />
                {tr('Setka', 'Сетка', 'Grid')}
              </span>
              <span className="font-mono-tabular text-[11px]">{showGrid ? 'ON' : 'OFF'}</span>
            </button>
            <div className="flex items-center justify-between gap-1 px-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
                className="h-8 flex-1 rounded-[8px] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                -
              </button>
              <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)] w-12 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                className="h-8 flex-1 rounded-[8px] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </aside>

        <section className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 overflow-auto min-h-[460px] flex items-center justify-center">
          <div
            className="rounded-[12px] border border-[var(--border-subtle)] overflow-hidden transition-transform"
            style={{
              width: `${viewBox.w * zoom}px`,
              maxWidth: '100%',
              backgroundImage: showGrid
                ? 'linear-gradient(to right, rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.14) 1px, transparent 1px)'
                : undefined,
              backgroundSize: showGrid ? '24px 24px' : undefined,
            }}
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${viewBox.w} ${viewBox.h}`}
              className="block w-full h-auto select-none touch-none"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={handleCanvasPointerUp}
            >
              {nodes.map(renderSvgNode)}
            </svg>
          </div>
        </section>

        <aside className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-4">
          <div className="flex gap-1.5 bg-[var(--bg-secondary)]/70 p-1 rounded-[10px]">
            <button
              type="button"
              onClick={() => setRightTab('props')}
              className={`flex-1 h-8 rounded-[8px] text-xs font-medium cursor-pointer ${
                rightTab === 'props' ? 'bg-[var(--bg-card)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {tr('Xossalar', 'Свойства', 'Properties')}
            </button>
            <button
              type="button"
              onClick={() => setRightTab('layers')}
              className={`flex-1 h-8 rounded-[8px] text-xs font-medium cursor-pointer ${
                rightTab === 'layers' ? 'bg-[var(--bg-card)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {tr('Qatlamlar', 'Слои', 'Layers')} ({nodes.length})
            </button>
          </div>

          {rightTab === 'props' ? (
            selectedNode ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--text-primary)] truncate">{selectedNode.label}</span>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={duplicateSelected} className="p-1.5 rounded-[7px] hover:bg-[var(--bg-secondary)] cursor-pointer" title={tr('Nusxalash', 'Дублировать', 'Duplicate')}>
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={deleteSelected} className="p-1.5 rounded-[7px] hover:bg-[var(--bg-secondary)] text-[var(--status-error)] cursor-pointer" title={tr('O‘chirish', 'Удалить', 'Delete')}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {selectedNode.tag === 'text' && (
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">{tr('Matn', 'Текст', 'Text Content')}</label>
                    <input
                      type="text"
                      value={selectedNode.text || ''}
                      onChange={(e) => updateSelectedProp({ text: e.target.value })}
                      className="h-9 w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">{tr('Rang (Fill)', 'Заливка', 'Fill')}</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(selectedNode.attrs.fill || '') ? selectedNode.attrs.fill : '#7965ff'}
                        onChange={(e) => updateSelectedProp({}, { fill: e.target.value })}
                        className="h-8 w-9 rounded-[6px] border border-[var(--border-subtle)] cursor-pointer bg-transparent"
                      />
                      <input
                        type="text"
                        value={selectedNode.attrs.fill || 'none'}
                        onChange={(e) => updateSelectedProp({}, { fill: e.target.value })}
                        className="h-8 w-full rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 font-mono-tabular text-[11px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">{tr('Chiziq (Stroke)', 'Обводка', 'Stroke')}</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(selectedNode.attrs.stroke || '') ? selectedNode.attrs.stroke : '#35c8ff'}
                        onChange={(e) => updateSelectedProp({}, { stroke: e.target.value })}
                        className="h-8 w-9 rounded-[6px] border border-[var(--border-subtle)] cursor-pointer bg-transparent"
                      />
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={Number(selectedNode.attrs['stroke-width'] || 0)}
                        onChange={(e) => updateSelectedProp({}, { 'stroke-width': e.target.value })}
                        className="h-8 w-full rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 font-mono-tabular text-[11px]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[var(--text-secondary)] mb-1">
                    <span>{tr('Shaffoflik', 'Прозрачность', 'Opacity')}</span>
                    <span className="font-mono-tabular">{Math.round(Number(selectedNode.attrs.opacity ?? 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={Number(selectedNode.attrs.opacity ?? 1)}
                    onChange={(e) => updateSelectedProp({}, { opacity: e.target.value })}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">X</label>
                    <input
                      type="number"
                      value={selectedNode.tx}
                      onChange={(e) => updateSelectedProp({ tx: Number(e.target.value) || 0 })}
                      className="h-8 w-full rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 font-mono-tabular text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">Y</label>
                    <input
                      type="number"
                      value={selectedNode.ty}
                      onChange={(e) => updateSelectedProp({ ty: Number(e.target.value) || 0 })}
                      className="h-8 w-full rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 font-mono-tabular text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">{tr('Burilish (°)', 'Поворот (°)', 'Rotate (°)')}</label>
                    <input
                      type="number"
                      value={selectedNode.rotate}
                      onChange={(e) => updateSelectedProp({ rotate: Number(e.target.value) || 0 })}
                      className="h-8 w-full rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 font-mono-tabular text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-secondary)] mb-1">{tr('Masshtab', 'Масштаб', 'Scale')}</label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.1}
                      max={5}
                      value={selectedNode.scale}
                      onChange={(e) => updateSelectedProp({ scale: Math.max(0.1, Number(e.target.value) || 1) })}
                      className="h-8 w-full rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 font-mono-tabular text-[11px]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                {tr('Elementni tanlang yoki yangi shakl chizing.', 'Выберите элемент или нарисуйте фигуру.', 'Select an element or draw a shape.')}
              </p>
            )
          ) : (
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-1.5 pb-1">
                <Button variant="ghost" size="sm" disabled={selectedIds.length < 2} onClick={groupSelected} leftIcon={<Group className="h-3.5 w-3.5" />}>
                  {tr('Guruhlash', 'Групп.', 'Group')}
                </Button>
                <Button variant="ghost" size="sm" disabled={!selectedNode || selectedNode.tag !== 'g'} onClick={ungroupSelected} leftIcon={<Ungroup className="h-3.5 w-3.5" />}>
                  {tr('Ajratish', 'Разгрупп.', 'Ungroup')}
                </Button>
              </div>
              <div className="max-h-[260px] overflow-y-auto space-y-1">
                {[...nodes].reverse().map((n) => (
                  <div
                    key={n.id}
                    onClick={(e) => {
                      if (e.shiftKey) {
                        setSelectedIds((prev) =>
                          prev.includes(n.id) ? prev.filter((id) => id !== n.id) : [...prev, n.id]
                        );
                      } else {
                        setSelectedIds([n.id]);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 cursor-pointer border ${
                      selectedIds.includes(n.id)
                        ? 'border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/10 text-[var(--text-primary)]'
                        : 'border-transparent hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="truncate">{n.label}</span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(n.id, 1); }} className="p-1 hover:text-[var(--text-primary)] cursor-pointer"><ArrowUp className="h-3 w-3" /></button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(n.id, -1); }} className="p-1 hover:text-[var(--text-primary)] cursor-pointer"><ArrowDown className="h-3 w-3" /></button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNodes((prev) => updateNodeDeep(prev, n.id, (el) => ({ ...el, visible: !el.visible })));
                        }}
                        className="p-1 hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {n.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 opacity-50" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {paletteColors.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>{tr('Rang almashtirish', 'Замена цвета', 'Color Replace')}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {paletteColors.slice(0, 10).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColorFrom(hex)}
                    className={`h-6 w-6 rounded-[6px] border cursor-pointer ${
                      colorFrom === hex ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/40' : 'border-[var(--border-subtle)]'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={colorTo}
                  onChange={(e) => setColorTo(e.target.value)}
                  className="h-8 w-9 rounded-[6px] border border-[var(--border-subtle)] cursor-pointer bg-transparent"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={!colorFrom}
                  onClick={() => commitNodes(replaceColorDeep(nodes, colorFrom, colorTo))}
                >
                  {tr('Almashtirish', 'Заменить', 'Replace')}
                </Button>
              </div>
            </div>
          )}
        </aside>
      </div>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        defaultFileName={fileName}
        defaultWidth={viewBox.w}
        defaultHeight={viewBox.h}
        showDimensions
        formats={[
          { value: 'svg', label: 'SVG' },
          { value: 'png', label: 'PNG', supportsTransparency: true },
          { value: 'jpg', label: 'JPG', supportsQuality: true },
          { value: 'webp', label: 'WEBP', supportsQuality: true, supportsTransparency: true },
          { value: 'pdf', label: 'PDF', supportsTransparency: true },
        ]}
        onExport={handleExport}
      />
    </div>
  );
}
