import crypto from 'node:crypto';
import { sha256Hex, timingSafeEqualString } from './auth.ts';
import { addAdminLog, getDb, pushNotification, saveDb } from './store.ts';

const LINK_CODE_TTL_MS = 10 * 60 * 1000;

export function generateTelegramLinkCode(userId: string): { code: string; expiresAt: string } {
  const db = getDb();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let raw = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  const code = `FM-${raw.slice(0, 4)}-${raw.slice(4)}`;
  const now = Date.now();

  db.telegramLinkCodes = db.telegramLinkCodes.filter(
    (c) => c.expiresAt > now && !c.consumedAt && c.userId !== userId
  );
  db.telegramLinkCodes.push({
    id: crypto.randomUUID(),
    userId,
    codeHash: sha256Hex(code),
    expiresAt: now + LINK_CODE_TTL_MS,
    createdAt: new Date(now).toISOString(),
  });
  saveDb();
  return { code, expiresAt: new Date(now + LINK_CODE_TTL_MS).toISOString() };
}

export function consumeTelegramLinkCode(params: {
  code: string;
  telegramUserId: string;
  telegramUsername?: string;
}): { ok: boolean; error?: string; userId?: string } {
  const normalized = params.code.trim().toUpperCase();
  if (!normalized || !params.telegramUserId) {
    return { ok: false, error: 'Code and Telegram user ID are required.' };
  }

  const db = getDb();
  const now = Date.now();
  const codeHash = sha256Hex(normalized);
  const record = db.telegramLinkCodes.find((c) => c.codeHash === codeHash);

  if (!record) return { ok: false, error: 'Verification code is invalid.' };
  if (record.consumedAt) return { ok: false, error: 'Verification code was already used.' };
  if (record.expiresAt <= now) return { ok: false, error: 'Verification code has expired.' };

  const existingByTg = db.telegramAccounts.find(
    (t) => t.telegramUserId === params.telegramUserId
  );
  if (existingByTg && existingByTg.userId !== record.userId) {
    return {
      ok: false,
      error: 'This Telegram account is already linked to another FileMaster account.',
    };
  }

  // Atomic consumption
  record.consumedAt = new Date(now).toISOString();

  const existingByUser = db.telegramAccounts.find((t) => t.userId === record.userId);
  if (existingByUser) {
    existingByUser.telegramUserId = params.telegramUserId;
    existingByUser.telegramUsername = params.telegramUsername;
    existingByUser.linkedAt = new Date(now).toISOString();
    existingByUser.verified = true;
  } else {
    db.telegramAccounts.push({
      id: crypto.randomUUID(),
      userId: record.userId,
      telegramUserId: params.telegramUserId,
      telegramUsername: params.telegramUsername,
      linkedAt: new Date(now).toISOString(),
      verified: true,
    });
  }

  const superAdminTgId = process.env.SUPER_ADMIN_TELEGRAM_ID?.trim();
  const user = db.users.find((u) => u.id === record.userId);
  if (user && superAdminTgId && timingSafeEqualString(params.telegramUserId, superAdminTgId)) {
    user.role = 'SUPER_ADMIN';
    user.updatedAt = new Date(now).toISOString();
  }

  saveDb();

  pushNotification({
    userId: record.userId,
    title: 'Telegram linked',
    message: params.telegramUsername
      ? `Connected @${params.telegramUsername} to your FileMaster account.`
      : `Connected Telegram ID ${params.telegramUserId} to your FileMaster account.`,
  });

  addAdminLog({
    adminId: record.userId,
    action: 'telegram.linked',
    targetUserId: record.userId,
    details: `Telegram ID ${params.telegramUserId} linked via one-time code`,
  });

  return { ok: true, userId: record.userId };
}

export function verifyTelegramWebhookSecret(headerSecret: string | undefined): boolean {
  const configured = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!configured) return false;
  if (!headerSecret) return false;
  return timingSafeEqualString(headerSecret, configured);
}

export function verifyTelegramAuthData(payload: Record<string, unknown>): boolean {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) return false;
  const hash = typeof payload.hash === 'string' ? payload.hash : '';
  if (!hash) return false;

  const dataCheckArr = Object.keys(payload)
    .filter((k) => k !== 'hash' && payload[k] !== undefined && payload[k] !== null)
    .sort()
    .map((k) => `${k}=${String(payload[k])}`);
  const dataCheckString = dataCheckArr.join('\n');
  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const computed = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  return timingSafeEqualString(computed, hash);
}

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}
