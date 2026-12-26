import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type Request, type Response } from 'express';
import {
  attachOptionalAuth,
  createRateLimiter,
  createSession,
  extractAdminToken,
  extractBearerToken,
  getAdminPasscodeMode,
  hashSecret,
  requireAdmin,
  requireAuth,
  revokeSessionByToken,
  sha256Hex,
  verifyAdminPasscode,
  verifySecret,
  type AuthedRequest,
} from './auth.ts';
import {
  isFfmpegAvailable,
  probeMedia,
  runMediaConversion,
  SUPPORTED_SERVER_PAIRS,
  type MediaConvertOptions,
  type MediaProbeInfo,
} from './mediaEngine.ts';
import {
  BLOCKED_EXTENSIONS,
  cleanupExpiredFiles,
  ensureWorkspaceDirs,
  generateFileId,
  getExtension,
  MAX_UPLOAD_BYTES,
  OUTPUT_DIR,
  readMagicHeader,
  resolveSafePath,
  sanitizeOriginalName,
  sniffFileSignature,
  UPLOAD_DIR,
} from './security.ts';
import {
  addAdminLog,
  getDb,
  getDbLocationInfo,
  pushNotification,
  sanitizeUser,
  saveDb,
  type ConversionSource,
  type UserRole,
  type UserStatus,
} from './store.ts';
import {
  consumeTelegramLinkCode,
  generateTelegramLinkCode,
  isTelegramConfigured,
  verifyTelegramAuthData,
  verifyTelegramWebhookSecret,
} from './telegram.ts';

interface StoredFileRecord {
  id: string;
  userId: string | null;
  originalName: string;
  storedName: string;
  ext: string;
  mimeType: string;
  signatureLabel: string;
  size: number;
  createdAt: string;
  probe?: MediaProbeInfo;
}

const filesMap = new Map<string, StoredFileRecord>();
const recentErrors: Array<{ at: string; route: string; message: string }> = [];

function recordError(route: string, message: string) {
  recentErrors.unshift({ at: new Date().toISOString(), route, message: message.slice(0, 240) });
  if (recentErrors.length > 50) recentErrors.length = 50;
}

let ffmpegReady = false;
isFfmpegAvailable()
  .then((ok) => {
    ffmpegReady = ok;
  })
  .catch(() => {
    ffmpegReady = false;
  });

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Basic security headers (iframe-safe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  ensureWorkspaceDirs();

  // Periodic cleanup (non-blocking)
  if (!process.env.VERCEL) {
    setInterval(() => {
      const ttlMs = Math.max(1, getDb().systemSettings.fileRetentionMinutes) * 60 * 1000;
      cleanupExpiredFiles(UPLOAD_DIR, ttlMs);
      cleanupExpiredFiles(OUTPUT_DIR, ttlMs);
    }, 5 * 60 * 1000).unref();
  }

  const authLimiter = createRateLimiter(25, 15 * 60 * 1000);
  const adminUnlockLimiter = createRateLimiter(12, 15 * 60 * 1000);

  // ---------------- HEALTH ----------------
  const healthHandler = (_req: Request, res: Response) => {
    const db = getDb();
    res.json({
      status: 'ok',
      ffmpeg: ffmpegReady,
      database: 'connected',
      storage: 'ready',
      telegramConfigured: isTelegramConfigured(),
      maintenanceMode: db.systemSettings.maintenanceMode,
      maxUploadBytes: Math.min(MAX_UPLOAD_BYTES, db.systemSettings.maxUploadMb * 1024 * 1024),
      supportedMediaPairs: SUPPORTED_SERVER_PAIRS,
      autoDeleteMinutes: db.systemSettings.fileRetentionMinutes,
      timestamp: new Date().toISOString(),
    });
  };
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  // Public site runtime config (no secrets)
  app.get('/api/public/settings', (_req: Request, res: Response) => {
    const s = getDb().systemSettings;
    res.json({
      siteName: s.siteName,
      siteAnnouncement: s.siteAnnouncement,
      maintenanceMode: s.maintenanceMode,
      maintenanceMessage: s.maintenanceMessage,
      allowRegistrations: s.allowRegistrations,
      maxUploadMb: s.maxUploadMb,
      fileRetentionMinutes: s.fileRetentionMinutes,
      telegramBotEnabled: s.telegramBotEnabled,
      telegramBotUsername: process.env.TELEGRAM_BOT_USERNAME || '',
      supportedFormats: s.supportedFormats,
    });
  });

  // ---------------- AUTH ----------------
  app.post('/api/auth/register', authLimiter, (req: Request, res: Response) => {
    const db = getDb();
    if (!db.systemSettings.allowRegistrations) {
      res.status(403).json({ error: 'Registrations are currently paused by the administrator.' });
      return;
    }
    const body = req.body as { email?: string; username?: string; password?: string; language?: 'uz' | 'ru' | 'en' };
    const email = (body.email || '').trim().toLowerCase();
    const username = (body.username || '').trim().replace(/[^\w.\-\s]/g, '').slice(0, 48);
    const password = body.password || '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const verifyToken = crypto.randomBytes(24).toString('hex');
    const role: UserRole = 'USER';

    const user = {
      id: userId,
      email,
      username: username || email.split('@')[0],
      passwordHash: hashSecret(password),
      role,
      status: 'active' as UserStatus,
      emailVerified: false,
      emailVerificationTokenHash: sha256Hex(verifyToken),
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    db.profiles.push({
      id: crypto.randomUUID(),
      userId,
      displayName: user.username,
      language: body.language || 'uz',
      theme: 'dark',
      createdAt: now,
      updatedAt: now,
    });
    saveDb();

    const token = createSession(userId, role, 'user');
    pushNotification({
      userId,
      title: 'Welcome to FileMaster Pro',
      message: 'Your free account is ready. Link Telegram anytime from Settings.',
    });

    res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  });

  app.post('/api/auth/login', authLimiter, (req: Request, res: Response) => {
    const body = req.body as { email?: string; password?: string };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = getDb().users.find((u) => u.email === email);
    if (!user || !verifySecret(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }

    const token = createSession(user.id, user.role, 'user');
    res.json({
      token,
      user: sanitizeUser(user),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) revokeSessionByToken(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.post('/api/auth/forgot-password', authLimiter, (req: Request, res: Response) => {
    const email = String((req.body as { email?: string })?.email || '').trim().toLowerCase();
    const db = getDb();
    const user = db.users.find((u) => u.email === email);
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      db.passwordResetTokens.push({
        id: crypto.randomUUID(),
        userId: user.id,
        tokenHash: sha256Hex(rawToken),
        expiresAt: Date.now() + 30 * 60 * 1000,
        createdAt: new Date().toISOString(),
      });
      saveDb();
    }
    // Always respond identically to avoid account enumeration
    res.json({ ok: true, message: 'If that email exists, a reset link has been queued.' });
  });

  app.post('/api/auth/reset-password', authLimiter, (req: Request, res: Response) => {
    const body = req.body as { token?: string; newPassword?: string };
    if (!body.token || !body.newPassword || body.newPassword.length < 8) {
      res.status(400).json({ error: 'Valid reset token and password (min 8 chars) required.' });
      return;
    }
    const db = getDb();
    const hash = sha256Hex(body.token);
    const rec = db.passwordResetTokens.find(
      (r) => r.tokenHash === hash && !r.consumedAt && r.expiresAt > Date.now()
    );
    if (!rec) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }
    const user = db.users.find((u) => u.id === rec.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    rec.consumedAt = new Date().toISOString();
    user.passwordHash = hashSecret(body.newPassword);
    user.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ ok: true });
  });

  // ---------------- USERS / PROFILE ----------------
  app.get('/api/users/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.patch('/api/users/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const user = req.authUser!;
    const body = req.body as {
      displayName?: string;
      language?: 'uz' | 'ru' | 'en';
      theme?: 'dark' | 'light' | 'system';
    };
    let profile = db.profiles.find((p) => p.userId === user.id);
    const now = new Date().toISOString();
    if (!profile) {
      profile = {
        id: crypto.randomUUID(),
        userId: user.id,
        displayName: user.username,
        language: 'uz',
        theme: 'dark',
        createdAt: now,
        updatedAt: now,
      };
      db.profiles.push(profile);
    }
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      profile.displayName = body.displayName.trim().slice(0, 60);
    }
    if (body.language && ['uz', 'ru', 'en'].includes(body.language)) {
      profile.language = body.language;
    }
    if (body.theme && ['dark', 'light', 'system'].includes(body.theme)) {
      profile.theme = body.theme;
    }
    profile.updatedAt = now;
    user.updatedAt = now;
    saveDb();
    res.json({ user: sanitizeUser(user) });
  });

  // ---------------- NOTIFICATIONS ----------------
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
    const list = getDb()
      .notifications.filter((n) => n.userId === req.authUser!.id)
      .slice(0, 50);
    res.json({ items: list });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
    const note = getDb().notifications.find(
      (n) => n.id === req.params.id && n.userId === req.authUser!.id
    );
    if (!note) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    note.isRead = true;
    saveDb();
    res.json({ ok: true });
  });

  // ---------------- TELEGRAM LINKING & BOT ----------------
  app.get('/api/telegram/status', requireAuth, (req: AuthedRequest, res: Response) => {
    const tg = getDb().telegramAccounts.find((t) => t.userId === req.authUser!.id);
    res.json({
      linked: Boolean(tg),
      telegram: tg || null,
      botUsername: process.env.TELEGRAM_BOT_USERNAME || '',
      botConfigured: isTelegramConfigured(),
    });
  });

  app.post('/api/telegram/link/code', requireAuth, (req: AuthedRequest, res: Response) => {
    const result = generateTelegramLinkCode(req.authUser!.id);
    res.json({
      ...result,
      botUsername: process.env.TELEGRAM_BOT_USERNAME || '',
    });
  });

  app.post('/api/telegram/link/verify', authLimiter, (req: Request, res: Response) => {
    const body = req.body as {
      code?: string;
      telegramUserId?: string;
      telegramUsername?: string;
      authData?: Record<string, unknown>;
    };
    const webhookSecret = req.headers['x-telegram-bot-api-secret-token'];
    const trustedBot =
      typeof webhookSecret === 'string' && verifyTelegramWebhookSecret(webhookSecret);
    const verifiedWidget = body.authData ? verifyTelegramAuthData(body.authData) : false;

    if (!trustedBot && !verifiedWidget) {
      res.status(401).json({
        error: 'Verified Telegram bot secret or Telegram Login signature is required.',
      });
      return;
    }

    const result = consumeTelegramLinkCode({
      code: body.code || '',
      telegramUserId: String(body.telegramUserId || body.authData?.id || ''),
      telegramUsername:
        body.telegramUsername || (body.authData?.username ? String(body.authData.username) : undefined),
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, linked: true });
  });

  app.post('/api/telegram/unlink', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const before = db.telegramAccounts.length;
    db.telegramAccounts = db.telegramAccounts.filter((t) => t.userId !== req.authUser!.id);
    if (db.telegramAccounts.length !== before) {
      saveDb();
      addAdminLog({
        adminId: req.authUser!.id,
        action: 'telegram.unlinked',
        targetUserId: req.authUser!.id,
        details: 'User unlinked Telegram account',
      });
    }
    res.json({ ok: true, linked: false });
  });

  app.post('/api/telegram/webhook', (req: Request, res: Response) => {
    const secret = req.headers['x-telegram-bot-api-secret-token'];
    if (typeof secret !== 'string' || !verifyTelegramWebhookSecret(secret)) {
      res.status(401).json({ error: 'Invalid Telegram webhook secret.' });
      return;
    }
    const update = req.body as {
      message?: { text?: string; from?: { id?: number; username?: string } };
    };
    const text = update.message?.text?.trim() || '';
    const tgId = update.message?.from?.id ? String(update.message.from.id) : '';
    const tgUsername = update.message?.from?.username;

    if (tgId && /^FM-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(text)) {
      const outcome = consumeTelegramLinkCode({
        code: text,
        telegramUserId: tgId,
        telegramUsername: tgUsername,
      });
      res.json({ ok: true, action: 'link', result: outcome });
      return;
    }

    res.json({ ok: true, action: 'ack' });
  });

  // ---------------- FILES (shared /api/* and /api/v1/*) ----------------
  const uploadHandler = (req: AuthedRequest, res: Response) => {
    ensureWorkspaceDirs();
    const settings = getDb().systemSettings;
    if (settings.maintenanceMode) {
      res.status(503).json({ error: settings.maintenanceMessage || 'Maintenance mode active.' });
      return;
    }

    const rawNameHeader = req.headers['x-file-name'];
    let rawName = 'upload.bin';
    if (typeof rawNameHeader === 'string') {
      try {
        rawName = decodeURIComponent(rawNameHeader);
      } catch {
        rawName = rawNameHeader;
      }
    }
    const originalName = sanitizeOriginalName(rawName);
    const ext = getExtension(originalName);

    if (ext && BLOCKED_EXTENSIONS.has(ext)) {
      res.status(400).json({ error: 'Executable or script file types are not permitted.' });
      return;
    }

    const maxBytes = Math.min(MAX_UPLOAD_BYTES, settings.maxUploadMb * 1024 * 1024);
    const fileId = generateFileId();
    const storedName = `${fileId}${ext ? `.${ext}` : ''}`;
    const targetPath = resolveSafePath(UPLOAD_DIR, storedName);
    const writeStream = fs.createWriteStream(targetPath);

    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        writeStream.destroy();
        fs.unlink(targetPath, () => undefined);
        res.status(413).json({ error: `File exceeds ${settings.maxUploadMb} MB limit.` });
      }
    });

    req.on('error', () => {
      if (!aborted) {
        aborted = true;
        writeStream.destroy();
        fs.unlink(targetPath, () => undefined);
        res.status(400).json({ error: 'Upload stream interrupted.' });
      }
    });

    req.pipe(writeStream);

    writeStream.on('finish', async () => {
      if (aborted) return;
      if (totalBytes === 0) {
        fs.unlink(targetPath, () => undefined);
        res.status(400).json({ error: 'Uploaded file is empty.' });
        return;
      }

      try {
        const header = readMagicHeader(targetPath, 32);
        const sniffed = sniffFileSignature(header, ext);
        const isMedia =
          sniffed.detectedMime.startsWith('audio/') ||
          sniffed.detectedMime.startsWith('video/') ||
          ['mp3', 'wav', 'flac', 'ogg', 'mp4', 'webm', 'mov', 'avi'].includes(ext);

        const probe = isMedia ? await probeMedia(targetPath) : undefined;
        const record: StoredFileRecord = {
          id: fileId,
          userId: req.authUser?.id || null,
          originalName,
          storedName,
          ext: ext || sniffed.detectedExt,
          mimeType: sniffed.detectedMime,
          signatureLabel: sniffed.label,
          size: totalBytes,
          createdAt: new Date().toISOString(),
          probe,
        };
        filesMap.set(fileId, record);

        const { storedName: _internal, ...publicRecord } = record;
        res.status(201).json(publicRecord);
      } catch (err) {
        fs.unlink(targetPath, () => undefined);
        recordError('/api/files/upload', err instanceof Error ? err.message : 'Inspect failed');
        res.status(500).json({ error: 'Failed to inspect uploaded file.' });
      }
    });
  };
  app.post('/api/files/upload', attachOptionalAuth, uploadHandler);
  app.post('/api/v1/files/upload', attachOptionalAuth, uploadHandler);

  const getFileHandler = (req: AuthedRequest, res: Response) => {
    const record = filesMap.get(req.params.fileId);
    if (!record) {
      res.status(404).json({ error: 'File not found or expired.' });
      return;
    }
    if (record.userId && record.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized to access this file.' });
      return;
    }
    const { storedName: _internal, ...publicRecord } = record;
    res.json(publicRecord);
  };
  app.get('/api/files/:fileId', attachOptionalAuth, getFileHandler);
  app.get('/api/v1/files/:fileId', attachOptionalAuth, getFileHandler);

  const deleteFileHandler = (req: AuthedRequest, res: Response) => {
    const record = filesMap.get(req.params.fileId);
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (record.userId && record.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized to delete this file.' });
      return;
    }
    try {
      const filePath = resolveSafePath(UPLOAD_DIR, record.storedName);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
    filesMap.delete(req.params.fileId);
    res.json({ deleted: true, id: req.params.fileId });
  };
  app.delete('/api/files/:fileId', attachOptionalAuth, deleteFileHandler);
  app.delete('/api/v1/files/:fileId', attachOptionalAuth, deleteFileHandler);

  // ---------------- CONVERSIONS (shared Website + Telegram) ----------------
  const createConversionHandler = (req: AuthedRequest, res: Response) => {
    const db = getDb();
    if (db.systemSettings.maintenanceMode) {
      res.status(503).json({ error: db.systemSettings.maintenanceMessage || 'Maintenance mode active.' });
      return;
    }

    const body = req.body as {
      fileId?: string;
      targetFormat?: string;
      source?: ConversionSource;
      quality?: MediaConvertOptions['quality'];
      bitrateKbps?: number;
      sampleRate?: number;
      resolution?: string;
      fps?: number;
      includeAudio?: boolean;
    };

    if (!body.fileId || !body.targetFormat) {
      res.status(400).json({ error: 'fileId and targetFormat are required.' });
      return;
    }

    const record = filesMap.get(body.fileId);
    if (!record) {
      res.status(404).json({ error: 'Source file not found or expired.' });
      return;
    }
    if (record.userId && record.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized to convert this file.' });
      return;
    }

    const sourceExt = record.ext.toLowerCase();
    const targetFormat = body.targetFormat.toLowerCase().replace(/[^a-z0-9]/g, '');
    const allowedTargets = SUPPORTED_SERVER_PAIRS[sourceExt] || [];
    if (!allowedTargets.includes(targetFormat)) {
      res.status(400).json({
        error: `Server conversion ${sourceExt.toUpperCase()} -> ${targetFormat.toUpperCase()} is not supported.`,
      });
      return;
    }

    if (!ffmpegReady) {
      res.status(503).json({ error: 'Media engine (FFmpeg) is unavailable on this host.' });
      return;
    }

    const jobId = crypto.randomUUID();
    const convId = crypto.randomUUID();
    const baseName = record.originalName.replace(/\.[^.]+$/, '') || 'converted';
    const outputFileName = `${sanitizeOriginalName(baseName)}.${targetFormat}`;
    const outputStoredName = `${jobId}.${targetFormat}`;
    const now = new Date().toISOString();
    const source: ConversionSource = body.source === 'telegram' ? 'telegram' : 'website';

    const conversion = {
      id: convId,
      userId: req.authUser?.id || record.userId || null,
      jobId,
      originalFilename: record.originalName,
      outputFilename: outputFileName,
      inputFormat: sourceExt.toUpperCase(),
      outputFormat: targetFormat.toUpperCase(),
      inputSize: record.size,
      status: 'processing' as const,
      source,
      createdAt: now,
    };

    const jobRecord = {
      id: crypto.randomUUID(),
      userId: conversion.userId,
      jobId,
      fileId: record.id,
      processingStatus: 'processing' as const,
      progress: 5,
      outputStoredName,
      createdAt: now,
      updatedAt: now,
    };

    db.conversions.unshift(conversion);
    db.conversionJobs.unshift(jobRecord);
    db.fileHistory.unshift({
      id: crypto.randomUUID(),
      userId: conversion.userId,
      conversionId: convId,
      fileReference: `/api/conversions/${jobId}/download`,
      createdAt: now,
    });
    if (db.conversions.length > 500) db.conversions.length = 500;
    if (db.conversionJobs.length > 500) db.conversionJobs.length = 500;
    if (db.fileHistory.length > 500) db.fileHistory.length = 500;
    saveDb();

    const inputPath = resolveSafePath(UPLOAD_DIR, record.storedName);
    const outputPath = resolveSafePath(OUTPUT_DIR, outputStoredName);

    runMediaConversion({
      inputPath,
      outputPath,
      sourceExt,
      durationSec: record.probe?.durationSec,
      options: {
        targetFormat,
        quality: body.quality || 'medium',
        bitrateKbps: body.bitrateKbps,
        sampleRate: body.sampleRate,
        resolution: body.resolution,
        fps: body.fps,
        includeAudio: body.includeAudio,
      },
      onProgress: (pct) => {
        const j = db.conversionJobs.find((x) => x.jobId === jobId);
        if (j && j.processingStatus === 'processing') {
          j.progress = pct;
          j.updatedAt = new Date().toISOString();
        }
      },
    })
      .then(() => {
        const c = db.conversions.find((x) => x.jobId === jobId);
        const j = db.conversionJobs.find((x) => x.jobId === jobId);
        const doneAt = new Date().toISOString();
        if (j && j.processingStatus === 'cancelled') return;
        if (c) {
          c.status = 'completed';
          c.outputSize = fs.existsSync(outputPath) ? fs.statSync(outputPath).size : undefined;
          c.completedAt = doneAt;
        }
        if (j) {
          j.processingStatus = 'completed';
          j.progress = 100;
          j.updatedAt = doneAt;
        }
        saveDb();
        if (c?.userId) {
          pushNotification({
            userId: c.userId,
            title: 'Conversion ready',
            message: `${c.originalFilename} → ${c.outputFormat} completed.`,
          });
        }
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Conversion failed';
        recordError('/api/conversions', msg);
        const c = db.conversions.find((x) => x.jobId === jobId);
        const j = db.conversionJobs.find((x) => x.jobId === jobId);
        const failAt = new Date().toISOString();
        if (c) c.status = 'failed';
        if (j) {
          j.processingStatus = 'failed';
          j.errorMessage = msg;
          j.updatedAt = failAt;
        }
        saveDb();
        try {
          if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        } catch {
          // ignore
        }
      });

    res.status(202).json({
      id: jobId,
      jobId,
      fileId: record.id,
      originalName: record.originalName,
      sourceFormat: sourceExt.toUpperCase(),
      targetFormat: targetFormat.toUpperCase(),
      status: 'processing',
      progress: 5,
      originalSize: record.size,
      outputFileName,
      source,
      createdAt: now,
    });
  };
  app.post('/api/conversions', attachOptionalAuth, createConversionHandler);
  app.post('/api/v1/conversions', attachOptionalAuth, createConversionHandler);

  const historyHandler = (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const list = db.conversions
      .filter((c) => (req.authUser ? c.userId === req.authUser.id : c.userId === null))
      .slice(0, 50)
      .map((c) => {
        const j = db.conversionJobs.find((x) => x.jobId === c.jobId);
        return {
          id: c.jobId,
          jobId: c.jobId,
          originalName: c.originalFilename,
          outputFileName: c.outputFilename,
          sourceFormat: c.inputFormat,
          targetFormat: c.outputFormat,
          originalSize: c.inputSize,
          outputSize: c.outputSize,
          status: c.status,
          progress: j?.progress ?? (c.status === 'completed' ? 100 : 0),
          source: c.source,
          error: j?.errorMessage,
          createdAt: c.createdAt,
          completedAt: c.completedAt,
        };
      });
    res.json({ items: list });
  };
  app.get('/api/conversions/history', attachOptionalAuth, historyHandler);
  app.get('/api/v1/conversions/history', attachOptionalAuth, historyHandler);

  const jobStatusHandler = (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const c = db.conversions.find((x) => x.jobId === req.params.jobId);
    const j = db.conversionJobs.find((x) => x.jobId === req.params.jobId);
    if (!c || !j) {
      res.status(404).json({ error: 'Job not found or expired.' });
      return;
    }
    if (c.userId && c.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized to view this job.' });
      return;
    }
    res.json({
      id: c.jobId,
      jobId: c.jobId,
      originalName: c.originalFilename,
      outputFileName: c.outputFilename,
      sourceFormat: c.inputFormat,
      targetFormat: c.outputFormat,
      status: j.processingStatus,
      progress: j.progress,
      originalSize: c.inputSize,
      outputSize: c.outputSize,
      source: c.source,
      error: j.errorMessage,
      createdAt: c.createdAt,
      completedAt: c.completedAt,
    });
  };
  app.get('/api/conversions/:jobId', attachOptionalAuth, jobStatusHandler);
  app.get('/api/v1/conversions/:jobId', attachOptionalAuth, jobStatusHandler);

  app.post('/api/conversions/:jobId/cancel', attachOptionalAuth, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const c = db.conversions.find((x) => x.jobId === req.params.jobId);
    const j = db.conversionJobs.find((x) => x.jobId === req.params.jobId);
    if (!c || !j) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    if (c.userId && c.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized to cancel this job.' });
      return;
    }
    if (j.processingStatus === 'processing' || j.processingStatus === 'queued') {
      j.processingStatus = 'cancelled';
      c.status = 'cancelled';
      j.updatedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ ok: true, status: j.processingStatus });
  });

  const downloadHandler = (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const c = db.conversions.find((x) => x.jobId === req.params.jobId);
    const j = db.conversionJobs.find((x) => x.jobId === req.params.jobId);
    if (!c || !j || j.processingStatus !== 'completed' || !j.outputStoredName) {
      res.status(404).json({ error: 'Converted file is not ready or expired.' });
      return;
    }
    if (c.userId && c.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized to download this file.' });
      return;
    }
    const filePath = resolveSafePath(OUTPUT_DIR, j.outputStoredName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Converted file has been cleaned up.' });
      return;
    }
    res.download(filePath, c.outputFilename || `converted.${c.outputFormat.toLowerCase()}`);
  };
  app.get('/api/conversions/:jobId/download', attachOptionalAuth, downloadHandler);
  app.get('/api/v1/conversions/:jobId/download', attachOptionalAuth, downloadHandler);

  // ---------------- VIEWER ----------------
  app.post('/api/v1/viewer/preview', attachOptionalAuth, (req: AuthedRequest, res: Response) => {
    const { fileId } = req.body as { fileId?: string };
    const record = fileId ? filesMap.get(fileId) : undefined;
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (record.userId && record.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    res.json({
      fileId: record.id,
      mimeType: record.mimeType,
      signatureLabel: record.signatureLabel,
      previewUrl: `/api/v1/viewer/${record.id}/preview`,
      probe: record.probe,
    });
  });

  app.get('/api/v1/viewer/:fileId/metadata', attachOptionalAuth, getFileHandler);

  app.get('/api/v1/viewer/:fileId/preview', attachOptionalAuth, (req: AuthedRequest, res: Response) => {
    const record = filesMap.get(req.params.fileId);
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (record.userId && record.userId !== req.authUser?.id) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }
    const filePath = resolveSafePath(UPLOAD_DIR, record.storedName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'File expired.' });
      return;
    }
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (record.ext === 'svg' || record.mimeType.includes('svg')) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }
    res.sendFile(filePath);
  });

  // ---------------- ADMIN PANEL (Ctrl+Shift+A Passcode Only) ----------------
  app.get('/api/admin/status', (req: AuthedRequest, res: Response) => {
    const mode = getAdminPasscodeMode();
    const token = extractAdminToken(req);
    let authenticated = false;
    let role: UserRole | null = null;
    if (token) {
      const hash = sha256Hex(token);
      const sess = getDb().sessions.find(
        (s) => s.tokenHash === hash && s.expiresAt > Date.now() && (s.scope === 'admin' || s.role !== 'USER')
      );
      if (sess) {
        authenticated = true;
        role = sess.role;
      }
    }
    res.json({ mode, authenticated, role });
  });

  // One-time claim route ONLY active when ADMIN_PASSCODE env var is unset and no hash is stored yet
  app.post('/api/admin/setup-passcode', adminUnlockLimiter, (req: Request, res: Response) => {
    if (getAdminPasscodeMode() !== 'unset') {
      res.status(403).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const code = String((req.body as { code?: string })?.code || '').trim();
    if (code.length < 6) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }
    const db = getDb();
    db.systemSettings.adminPasscodeHash = hashSecret(code);
    db.systemSettings.updatedAt = new Date().toISOString();
    saveDb();

    const token = createSession('super-admin-console', 'SUPER_ADMIN', 'admin');
    addAdminLog({
      adminId: 'super-admin-console',
      action: 'admin.passcode_initialized',
      details: 'Initial admin passcode claimed on server.',
    });
    res.json({ ok: true, token, role: 'SUPER_ADMIN' });
  });

  app.post('/api/admin/unlock', adminUnlockLimiter, (req: Request, res: Response) => {
    const mode = getAdminPasscodeMode();
    if (mode === 'unset') {
      res.status(409).json({
        error: 'Admin passcode is not configured yet. Please initialize it first.',
        needsSetup: true,
      });
      return;
    }
    const code = String((req.body as { code?: string })?.code || '').trim();
    if (!code || !verifyAdminPasscode(code)) {
      recordError('/api/admin/unlock', 'Failed admin passcode attempt');
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }
    const token = createSession('super-admin-console', 'SUPER_ADMIN', 'admin');
    addAdminLog({
      adminId: 'super-admin-console',
      action: 'admin.unlock',
      details: 'Admin panel unlocked via passcode.',
    });
    res.json({ ok: true, token, role: 'SUPER_ADMIN' });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractAdminToken(req);
    if (token) revokeSessionByToken(token);
    res.json({ ok: true });
  });

  app.post('/api/admin/change-passcode', requireAdmin, (req: AuthedRequest, res: Response) => {
    const newCode = String((req.body as { newCode?: string })?.newCode || '').trim();
    if (newCode.length < 6) {
      res.status(400).json({ error: 'New passcode must be at least 6 characters.' });
      return;
    }
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(400).json({
        error: 'ADMIN_PASSCODE is managed by environment variables on this host.',
      });
      return;
    }
    const db = getDb();
    db.systemSettings.adminPasscodeHash = hashSecret(newCode);
    db.systemSettings.updatedAt = new Date().toISOString();
    saveDb();
    addAdminLog({
      adminId: req.adminSession!.userId,
      action: 'admin.passcode_changed',
      details: 'Admin passcode rotated from Admin Panel.',
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    const db = getDb();
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const totalUsers = db.users.length;
    const activeUsers = db.users.filter((u) => u.status === 'active').length;
    const totalConversions = db.conversions.length;
    const successfulConversions = db.conversions.filter((c) => c.status === 'completed').length;
    const failedConversions = db.conversions.filter((c) => c.status === 'failed').length;
    const pendingConversions = db.conversions.filter(
      (c) => c.status === 'queued' || c.status === 'processing'
    ).length;
    const todayActivity = db.conversions.filter((c) => c.createdAt.startsWith(todayPrefix)).length;
    const telegramLinkedAccounts = db.telegramAccounts.length;

    res.json({
      totalUsers,
      activeUsers,
      suspendedUsers: totalUsers - activeUsers,
      totalConversions,
      successfulConversions,
      failedConversions,
      pendingConversions,
      todayActivity,
      telegramLinkedAccounts,
      activeTempFiles: filesMap.size,
      activeSessions: db.sessions.filter((s) => s.expiresAt > Date.now()).length,
    });
  });

  app.get('/api/admin/users', requireAdmin, (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || 'all');
    const role = String(req.query.role || 'all');
    const list = getDb()
      .users.filter((u) => {
        if (status !== 'all' && u.status !== status) return false;
        if (role !== 'all' && u.role !== role) return false;
        if (q && !u.email.toLowerCase().includes(q) && !u.username.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .map(sanitizeUser);
    res.json({ items: list });
  });

  app.get('/api/admin/users/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const conversions = db.conversions.filter((c) => c.userId === user.id).slice(0, 50);
    res.json({ user: sanitizeUser(user), conversions });
  });

  app.patch('/api/admin/users/:id/status', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const status = (req.body as { status?: UserStatus })?.status;
    if (status !== 'active' && status !== 'suspended') {
      res.status(400).json({ error: 'Status must be active or suspended.' });
      return;
    }
    if (user.role === 'SUPER_ADMIN' && req.adminSession?.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Only Super Admin can change Super Admin status.' });
      return;
    }
    user.status = status;
    user.updatedAt = new Date().toISOString();
    if (status === 'suspended') {
      db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    }
    saveDb();
    addAdminLog({
      adminId: req.adminSession!.userId,
      action: status === 'suspended' ? 'user.suspended' : 'user.restored',
      targetUserId: user.id,
      details: `${user.email} status set to ${status}`,
    });
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/admin/users/:id/role', requireAdmin, (req: AuthedRequest, res: Response) => {
    if (req.adminSession?.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Only Super Admin can change user roles.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const role = (req.body as { role?: UserRole })?.role;
    if (!role || !['USER', 'ADMIN', 'SUPER_ADMIN'].includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    user.role = role;
    user.updatedAt = new Date().toISOString();
    saveDb();
    addAdminLog({
      adminId: req.adminSession!.userId,
      action: 'user.role_updated',
      targetUserId: user.id,
      details: `${user.email} role changed to ${role}`,
    });
    res.json({ user: sanitizeUser(user) });
  });

  app.get('/api/admin/conversions', requireAdmin, (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || 'all');
    const db = getDb();
    const items = db.conversions
      .filter((c) => {
        if (status !== 'all' && c.status !== status) return false;
        if (
          q &&
          !c.jobId.toLowerCase().includes(q) &&
          !c.originalFilename.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 120)
      .map((c) => {
        const j = db.conversionJobs.find((x) => x.jobId === c.jobId);
        const owner = c.userId ? db.users.find((u) => u.id === c.userId) : null;
        return {
          ...c,
          userEmail: owner?.email || 'guest',
          progress: j?.progress ?? (c.status === 'completed' ? 100 : 0),
          errorMessage: j?.errorMessage,
          updatedAt: j?.updatedAt || c.createdAt,
        };
      });
    res.json({ items });
  });

  app.get('/api/admin/monitoring', requireAdmin, (_req: Request, res: Response) => {
    const dbInfo = getDbLocationInfo();
    const db = getDb();
    const mem = process.memoryUsage();
    res.json({
      backendStatus: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      memoryRssMb: Math.round(mem.rss / 1024 / 1024),
      database: { status: 'connected', persistent: dbInfo.persistent },
      ffmpeg: { available: ffmpegReady },
      telegram: { configured: isTelegramConfigured(), enabled: db.systemSettings.telegramBotEnabled },
      queue: {
        activeJobs: db.conversionJobs.filter((j) => j.processingStatus === 'processing').length,
        queuedJobs: db.conversionJobs.filter((j) => j.processingStatus === 'queued').length,
        tempFilesInMemory: filesMap.size,
      },
      storage: { status: 'writable', maxUploadMb: db.systemSettings.maxUploadMb },
      recentErrors: recentErrors.slice(0, 20),
    });
  });

  app.get('/api/admin/settings', requireAdmin, (_req: Request, res: Response) => {
    const { adminPasscodeHash: _hidden, ...pubSettings } = getDb().systemSettings;
    res.json({
      settings: pubSettings,
      passcodeMode: getAdminPasscodeMode(),
    });
  });

  app.patch('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const s = db.systemSettings;
    const body = req.body as Partial<typeof s>;

    if (typeof body.maxUploadMb === 'number' && Number.isFinite(body.maxUploadMb)) {
      s.maxUploadMb = Math.max(1, Math.min(500, Math.round(body.maxUploadMb)));
    }
    if (typeof body.fileRetentionMinutes === 'number' && Number.isFinite(body.fileRetentionMinutes)) {
      s.fileRetentionMinutes = Math.max(1, Math.min(1440, Math.round(body.fileRetentionMinutes)));
    }
    if (typeof body.maintenanceMode === 'boolean') s.maintenanceMode = body.maintenanceMode;
    if (typeof body.maintenanceMessage === 'string') {
      s.maintenanceMessage = body.maintenanceMessage.slice(0, 300);
    }
    if (typeof body.notificationsEnabled === 'boolean') {
      s.notificationsEnabled = body.notificationsEnabled;
    }
    if (typeof body.allowRegistrations === 'boolean') {
      s.allowRegistrations = body.allowRegistrations;
    }
    if (typeof body.telegramBotEnabled === 'boolean') {
      s.telegramBotEnabled = body.telegramBotEnabled;
    }
    if (typeof body.siteName === 'string' && body.siteName.trim()) {
      s.siteName = body.siteName.trim().slice(0, 60);
    }
    if (typeof body.siteAnnouncement === 'string') {
      s.siteAnnouncement = body.siteAnnouncement.slice(0, 240);
    }
    if (Array.isArray(body.supportedFormats)) {
      s.supportedFormats = body.supportedFormats
        .map((f) => String(f).trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
        .filter(Boolean)
        .slice(0, 60);
    }
    s.updatedAt = new Date().toISOString();
    saveDb();

    addAdminLog({
      adminId: req.adminSession!.userId,
      action: 'settings.updated',
      details: `Updated settings (maxUploadMb=${s.maxUploadMb}, maintenance=${s.maintenanceMode}, retention=${s.fileRetentionMinutes}m)`,
    });

    const { adminPasscodeHash: _hidden, ...pubSettings } = s;
    res.json({ settings: pubSettings });
  });

  app.get('/api/admin/logs', requireAdmin, (_req: Request, res: Response) => {
    res.json({ items: getDb().adminLogs.slice(0, 200) });
  });

  return app;
}
