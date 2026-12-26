export type Language = 'uz' | 'ru' | 'en';

export type ThemeMode = 'dark' | 'light' | 'system';

export type RouteId =
  | 'home'
  | 'dashboard'
  | 'tools'
  | 'tool-detail'
  | 'my-files'
  | 'recent-activity'
  | 'favorites'
  | 'history'
  | 'settings'
  | 'pricing'
  | 'about'
  | 'help'
  | 'privacy'
  | 'terms'
  | 'contact'
  | 'admin'
  | 'not-found';

export type ToolCategory =
  | 'all'
  | 'image'
  | 'pdf'
  | 'conversion'
  | 'editing'
  | 'ocr'
  | 'archive'
  | 'management';

export type ToolStatus = 'active' | 'planned' | 'coming-soon';

export interface ToolDefinition {
  id: string;
  slug: string;
  category: Exclude<ToolCategory, 'all'>;
  iconName: string;
  nameKey: string;
  descriptionKey: string;
  longDescriptionKey: string;
  formats: string[];
  popular?: boolean;
  quickAction?: boolean;
  status: ToolStatus;
  searchKeywords: string[];
  accentHue: 'violet' | 'cyan' | 'emerald' | 'amber' | 'rose';
}

export interface FormatGroup {
  id: string;
  titleKey: string;
  noteKey: string;
  formats: string[];
}

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message?: string;
  duration?: number;
}

export interface UploadItem {
  id: string;
  name: string;
  size: number;
  type: string;
  progress: number;
  status: 'uploading' | 'ready' | 'cancelled' | 'error';
  errorMessage?: string;
}

export interface DemoFileRecord {
  id: string;
  name: string;
  format: string;
  size: string;
  modifiedAt: string;
  category: Exclude<ToolCategory, 'all'>;
  isFavorite?: boolean;
}

export interface DemoHistoryRecord {
  id: string;
  toolId: string;
  fileName: string;
  timestamp: string;
  status: 'preview' | 'cancelled' | 'unsupported';
}

export interface AuthUser {
  id?: string;
  name: string;
  email: string;
  username?: string;
  role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  status?: 'active' | 'suspended';
  plan: 'free' | 'pro' | 'business';
  isDemoSession?: boolean;
  telegram?: {
    telegramUserId: string;
    telegramUsername?: string;
    linkedAt: string;
    verified: boolean;
  } | null;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    status?: number;
  };
  isBackendConnected: boolean;
}
