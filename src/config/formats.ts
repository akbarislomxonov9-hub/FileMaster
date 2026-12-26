import type { FormatGroup } from '../types';

export const SUPPORTED_FORMAT_GROUPS: FormatGroup[] = [
  {
    id: 'image',
    titleKey: 'formats.groups.image',
    noteKey: 'formats.notes.image',
    formats: ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'HEIC', 'BMP', 'TIFF', 'SVG'],
  },
  {
    id: 'documents',
    titleKey: 'formats.groups.documents',
    noteKey: 'formats.notes.documents',
    formats: ['PDF', 'DOCX', 'DOC', 'TXT', 'RTF', 'ODT'],
  },
  {
    id: 'spreadsheets',
    titleKey: 'formats.groups.spreadsheets',
    noteKey: 'formats.notes.spreadsheets',
    formats: ['XLSX', 'XLS', 'CSV', 'ODS'],
  },
  {
    id: 'presentations',
    titleKey: 'formats.groups.presentations',
    noteKey: 'formats.notes.presentations',
    formats: ['PPTX', 'PPT', 'ODP'],
  },
  {
    id: 'audio',
    titleKey: 'formats.groups.audio',
    noteKey: 'formats.notes.audio',
    formats: ['MP3', 'WAV', 'FLAC', 'OGG'],
  },
  {
    id: 'video',
    titleKey: 'formats.groups.video',
    noteKey: 'formats.notes.video',
    formats: ['MP4', 'WEBM', 'MOV', 'AVI'],
  },
  {
    id: 'archives',
    titleKey: 'formats.groups.archives',
    noteKey: 'formats.notes.archives',
    formats: ['ZIP', '7Z', 'TAR', 'GZ'],
  },
];
