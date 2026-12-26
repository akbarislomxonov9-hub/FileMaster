import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export type UserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
export type UserStatus = 'active' | 'suspended';
export type ConversionSource = 'website' | 'telegram';
export type ConversionStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface DbUser {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  emailVerificationTokenHash?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbProfile {
  id: string;
  userId: string;
  displayName: string;
  avatar?: string;
  language: 'uz' | 'ru' | 'en';
  theme: 'dark' | 'light' | 'system';
  createdAt: string;
  updatedAt: string;
}

export interface DbTelegramAccount {
  id: string;
  userId: string;
  telegramUserId: string;
  telegramUsername?: string;
  linkedAt: string;
  verified: boolean;
}

export interface DbTelegramLinkCode {
  id: string;
  userId: string;
  codeHash: string;
  expiresAt: number;
  consumedAt?: string;
  createdAt: string;
}

export interface DbSession {
  id: string;
  userId: string;
  tokenHash: string;
  scope: 'user' | 'admin';
  role: UserRole;
  expiresAt: number;
  createdAt: string;
}

export interface DbPasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: number;
  consumedAt?: string;
  createdAt: string;
}

export interface DbConversion {
  id: string;
  userId: string | null;
  jobId: string;
  originalFilename: string;
  outputFilename?: string;
  inputFormat: string;
  outputFormat: string;
  inputSize: number;
  outputSize?: number;
  status: ConversionStatus;
  source: ConversionSource;
  createdAt: string;
  completedAt?: string;
}

export interface DbConversionJob {
  id: string;
  userId: string | null;
  jobId: string;
  fileId: string;
  processingStatus: ConversionStatus;
  progress: number;
  errorMessage?: string;
  outputStoredName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbFileHistory {
  id: string;
  userId: string | null;
  conversionId: string;
  fileReference: string;
  createdAt: string;
}

export interface DbNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface DbAdminLog {
  id: string;
  adminId: string;
  action: string;
  targetUserId?: string;
  details: string;
  createdAt: string;
}

export interface DbSystemSettings {
  maxUploadMb: number;
  fileRetentionMinutes: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  notificationsEnabled: boolean;
  allowRegistrations: boolean;
  telegramBotEnabled: boolean;
  siteName: string;
  siteAnnouncement: string;
  supportedFormats: string[];
  adminPasscodeHash?: string;
  updatedAt: string;
}

export interface DbSchema {
  users: DbUser[];
  profiles: DbProfile[];
  telegramAccounts: DbTelegramAccount[];
  telegramLinkCodes: DbTelegramLinkCode[];
  sessions: DbSession[];
  passwordResetTokens: DbPasswordResetToken[];
  conversions: DbConversion[];
  conversionJobs: DbConversionJob[];
  fileHistory: DbFileHistory[];
  notifications: DbNotification[];
  adminLogs: DbAdminLog[];
  systemSettings: DbSystemSettings;
}

const DEFAULT_SETTINGS: DbSystemSettings = {
  maxUploadMb: 100,
  fileRetentionMinutes: 15,
  maintenanceMode: false,
  maintenanceMessage: 'Texnik ishlar olib borilmoqda. Tez orada qaytamiz.',
  notificationsEnabled: true,
  allowRegistrations: true,
  telegramBotEnabled: true,
  siteName: 'FileMaster Pro',
  siteAnnouncement: '',
  supportedFormats: [
    'PNG', 'JPG', 'WEBP', 'GIF', 'BMP', 'SVG', 'TIFF',
    'PDF', 'DOCX', 'TXT', 'XLSX', 'CSV', 'PPTX',
    'MP3', 'WAV', 'FLAC', 'OGG',
    'MP4', 'WEBM', 'MOV', 'AVI',
    'ZIP', 'TAR', 'GZ',
  ],
  updatedAt: new Date().toISOString(),
};

function resolveDbPath(): string {
  const custom = process.env.FILEMASTER_DB_PATH;
  if (custom) return custom;
  const preferredDir = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(preferredDir, { recursive: true });
    fs.accessSync(preferredDir, fs.constants.W_OK);
    return path.join(preferredDir, 'filemaster-db.json');
  } catch {
    const tmpDir = path.join(os.tmpdir(), 'filemaster-pro-db');
    fs.mkdirSync(tmpDir, { recursive: true });
    return path.join(tmpDir, 'filemaster-db.json');
  }
}

const DB_FILE = resolveDbPath();

function createEmptyDb(): DbSchema {
  return {
    users: [],
    profiles: [],
    telegramAccounts: [],
    telegramLinkCodes: [],
    sessions: [],
    passwordResetTokens: [],
    conversions: [],
    conversionJobs: [],
    fileHistory: [],
    notifications: [],
    adminLogs: [],
    systemSettings: { ...DEFAULT_SETTINGS, updatedAt: new Date().toISOString() },
  };
}

let state: DbSchema = loadDb();

function loadDb(): DbSchema {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const empty = createEmptyDb();
      persistDb(empty);
      return empty;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DbSchema>;
    return {
      ...createEmptyDb(),
      ...parsed,
      systemSettings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.systemSettings || {}),
      },
    };
  } catch {
    return createEmptyDb();
  }
}

function persistDb(snapshot: DbSchema): void {
  try {
    const dir = path.dirname(DB_FILE);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_FILE);
  } catch {
    // serverless ephemeral fallback keeps in-memory state alive
  }
}

export function getDb(): DbSchema {
  return state;
}

export function saveDb(): void {
  persistDb(state);
}

export function getDbLocationInfo(): { path: string; persistent: boolean } {
  return {
    path: path.basename(DB_FILE),
    persistent: !DB_FILE.startsWith(os.tmpdir()),
  };
}

export function addAdminLog(params: {
  adminId: string;
  action: string;
  targetUserId?: string;
  details: string;
}): DbAdminLog {
  const entry: DbAdminLog = {
    id: crypto.randomUUID(),
    adminId: params.adminId,
    action: params.action,
    targetUserId: params.targetUserId,
    details: params.details.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  state.adminLogs.unshift(entry);
  if (state.adminLogs.length > 500) {
    state.adminLogs.length = 500;
  }
  saveDb();
  return entry;
}

export function pushNotification(params: {
  userId: string;
  title: string;
  message: string;
}): DbNotification | null {
  if (!state.systemSettings.notificationsEnabled) return null;
  const note: DbNotification = {
    id: crypto.randomUUID(),
    userId: params.userId,
    title: params.title.slice(0, 140),
    message: params.message.slice(0, 400),
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  state.notifications.unshift(note);
  if (state.notifications.length > 1000) {
    state.notifications.length = 1000;
  }
  saveDb();
  return note;
}

export function sanitizeUser(user: DbUser) {
  const profile = state.profiles.find((p) => p.userId === user.id);
  const tg = state.telegramAccounts.find((t) => t.userId === user.id);
  const conversionCount = state.conversions.filter((c) => c.userId === user.id).length;
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    profile: profile
      ? {
          displayName: profile.displayName,
          avatar: profile.avatar,
          language: profile.language,
          theme: profile.theme,
        }
      : {
          displayName: user.username,
          language: 'uz' as const,
          theme: 'dark' as const,
        },
    telegram: tg
      ? {
          telegramUserId: tg.telegramUserId,
          telegramUsername: tg.telegramUsername,
          linkedAt: tg.linkedAt,
          verified: tg.verified,
        }
      : null,
    conversionCount,
  };
}
