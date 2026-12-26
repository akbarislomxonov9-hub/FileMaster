import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, saveDb, type DbSession, type DbUser, type UserRole } from './store.ts';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 6 * 60 * 60 * 1000;

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function hashSecret(value: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(value: string, storedHash: string): boolean {
  if (!value || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(value, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function createSession(userId: string, role: UserRole, scope: 'user' | 'admin' = 'user'): string {
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const session: DbSession = {
    id: crypto.randomUUID(),
    userId,
    tokenHash: sha256Hex(rawToken),
    scope,
    role,
    expiresAt: Date.now() + (scope === 'admin' ? ADMIN_SESSION_TTL_MS : SESSION_TTL_MS),
    createdAt: new Date().toISOString(),
  };
  db.sessions = db.sessions.filter((s) => s.expiresAt > Date.now());
  db.sessions.push(session);
  saveDb();
  return rawToken;
}

export function revokeSessionByToken(rawToken: string): void {
  const db = getDb();
  const tokenHash = sha256Hex(rawToken);
  db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
  saveDb();
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === 'string') {
    const match = cookieHeader.match(/(?:^|;\s*)fm_session=([^;]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return null;
}

export function extractAdminToken(req: Request): string | null {
  const custom = req.headers['x-admin-token'];
  if (typeof custom === 'string' && custom.trim()) return custom.trim();
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

export interface AuthedRequest extends Request {
  authUser?: DbUser;
  authSession?: DbSession;
  adminSession?: DbSession;
}

export function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  const db = getDb();
  const tokenHash = sha256Hex(token);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > Date.now() && s.scope === 'user');
  if (!session) {
    next();
    return;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (user && user.status === 'active') {
    req.authUser = user;
    req.authSession = session;
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const db = getDb();
  const tokenHash = sha256Hex(token);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > Date.now() && s.scope === 'user');
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended.' });
    return;
  }
  req.authUser = user;
  req.authSession = session;
  next();
}

export function getAdminPasscodeMode(): 'env' | 'claimed' | 'unset' {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return 'env';
  }
  if (getDb().systemSettings.adminPasscodeHash) {
    return 'claimed';
  }
  return 'unset';
}

export function verifyAdminPasscode(inputCode: string): boolean {
  const envCode = process.env.ADMIN_PASSCODE?.trim();
  if (envCode) {
    return timingSafeEqualString(inputCode, envCode);
  }
  const storedHash = getDb().systemSettings.adminPasscodeHash;
  if (storedHash) {
    return verifySecret(inputCode, storedHash);
  }
  return false;
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractAdminToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin verification required.' });
    return;
  }
  const db = getDb();
  const tokenHash = sha256Hex(token);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > Date.now());
  if (!session) {
    res.status(401).json({ error: 'Admin session invalid or expired.' });
    return;
  }
  if (session.scope === 'admin' || session.role === 'ADMIN' || session.role === 'SUPER_ADMIN') {
    req.adminSession = session;
    next();
    return;
  }
  res.status(403).json({ error: 'Administrator privileges required.' });
}

export function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAdmin(req, res, () => {
    if (req.adminSession?.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Super Admin privileges required.' });
      return;
    }
    next();
  });
}

export function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    existing.count += 1;
    if (existing.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    next();
  };
}
