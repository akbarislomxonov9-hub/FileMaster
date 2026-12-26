import type { DemoFileRecord } from '../types';

export const DEMO_FILES: DemoFileRecord[] = [
  {
    id: 'demo-1',
    name: 'quarterly-report-preview.pdf',
    format: 'PDF',
    size: '2.4 MB',
    modifiedAt: '2026-12-24 14:20',
    category: 'pdf',
    isFavorite: true,
  },
  {
    id: 'demo-2',
    name: 'product-banner-draft.png',
    format: 'PNG',
    size: '1.8 MB',
    modifiedAt: '2026-12-23 11:05',
    category: 'image',
    isFavorite: false,
  },
  {
    id: 'demo-3',
    name: 'brand-mark-vector.svg',
    format: 'SVG',
    size: '48 KB',
    modifiedAt: '2026-12-22 17:45',
    category: 'editing',
    isFavorite: true,
  },
  {
    id: 'demo-4',
    name: 'scanned-notes-page1.jpg',
    format: 'JPG',
    size: '960 KB',
    modifiedAt: '2026-12-20 09:30',
    category: 'ocr',
    isFavorite: false,
  },
  {
    id: 'demo-5',
    name: 'project-assets-bundle.zip',
    format: 'ZIP',
    size: '14.2 MB',
    modifiedAt: '2026-12-18 16:12',
    category: 'archive',
    isFavorite: false,
  },
];
