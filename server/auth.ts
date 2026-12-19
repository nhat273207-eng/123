import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import type { RoleCode, SafeUser } from '../src/shared/types.ts';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET =
  process.env['SESSION_SECRET'] && process.env['SESSION_SECRET'].length >= 16
    ? process.env['SESSION_SECRET']
    : crypto.randomBytes(32).toString('hex');

const revokedTokenIds = new Set<string>();

interface TokenPayload {
  sub: number;
  role: RoleCode;
  jti: string;
  exp: number;
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

function signSegment(data: string): string {
  const hmac = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest();
  return base64UrlEncode(hmac);
}

export function issueToken(userId: number, role: RoleCode): { token: string; expiresAt: string } {
  const payload: TokenPayload = {
    sub: userId,
    role,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = signSegment(body);
  return {
    token: `${body}.${sig}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function revokeToken(token: string): void {
  const verified = verifyToken(token);
  if (verified) {
    revokedTokenIds.add(verified.jti);
  }
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = signSegment(body);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as TokenPayload;
    if (!parsed || typeof parsed.sub !== 'number' || typeof parsed.exp !== 'number' || !parsed.jti) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthedRequest extends Request {
  user?: SafeUser;
  authToken?: string;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export function createAuthMiddleware(getUserById: (id: number) => SafeUser | null) {
  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Bạn cần đăng nhập để tiếp tục.' });
      return;
    }
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
      return;
    }
    const user = getUserById(payload.sub);
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Tài khoản không tồn tại hoặc đã bị khóa.' });
      return;
    }
    req.user = user;
    req.authToken = token;
    next();
  };

  const requireRole =
    (...allowed: RoleCode[]) =>
    (req: AuthedRequest, res: Response, next: NextFunction): void => {
      if (!req.user) {
        res.status(401).json({ error: 'Bạn cần đăng nhập để tiếp tục.' });
        return;
      }
      if (!allowed.includes(req.user.roleCode)) {
        res.status(403).json({ error: 'Vai trò của bạn không có quyền thực hiện thao tác này.' });
        return;
      }
      next();
    };

  return { requireAuth, requireRole };
}
