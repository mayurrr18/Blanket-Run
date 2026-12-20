import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { PublicUser, UserRole } from '../src/types';
import type { StoredUser } from './seed';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SIGNING_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
    district: user.district,
    centreId: user.centreId,
    avatarUrl: user.avatarUrl,
    initials: user.initials,
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signSessionToken(user: StoredUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const headerPart = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadPart = base64UrlEncode(JSON.stringify(payload));
  const data = `${headerPart}.${payloadPart}`;
  const sig = crypto.createHmac('sha256', SIGNING_KEY).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, sigPart] = parts;
    const data = `${headerPart}.${payloadPart}`;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', SIGNING_KEY).update(data).digest()
    );
    const sigBuf = Buffer.from(sigPart);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const parsed = JSON.parse(base64UrlDecode(payloadPart)) as TokenPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthedRequest extends Request {
  authUser?: PublicUser;
}

export function createAuthMiddleware(getUserById: (id: string) => StoredUser | undefined) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    const user = getUserById(payload.sub);
    if (!user) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }
    req.authUser = toPublicUser(user);
    next();
  };
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Access denied. Role '${req.authUser.role}' cannot perform this action (requires: ${allowedRoles.join(', ')}).`,
      });
      return;
    }
    next();
  };
}
