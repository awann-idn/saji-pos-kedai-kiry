import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { fromNodeHeaders } from 'better-auth/node';
import { getAuth } from '../auth/index.js';
import { getCache, setCache } from '../utils/cache.js';

export type UserRole = 'owner' | 'kasir' | 'dapur';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const tokenKey = `${req.headers.cookie || ''}|${req.headers.authorization || ''}`;
    const cacheKey =
      tokenKey.length > 1
        ? `sess_${crypto.createHash('sha256').update(tokenKey).digest('hex')}`
        : null;

    if (cacheKey) {
      const cached = getCache<AuthUser>(cacheKey);
      if (cached) {
        req.authUser = cached;
        next();
        return;
      }
    }

    const auth = getAuth();
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user) {
      res.status(401).json({ error: 'Sesi tidak valid atau belum login' });
      return;
    }

    const rawRole = (session.user as { role?: string }).role || 'kasir';
    const authUser: AuthUser = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: (['owner', 'kasir', 'dapur'].includes(rawRole) ? rawRole : 'kasir') as UserRole,
    };

    if (cacheKey) {
      setCache(cacheKey, authUser, 30_000);
    }

    req.authUser = authUser;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(401).json({ error: 'Autentikasi gagal' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Belum terautentikasi' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Akses ditolak. Fitur ini khusus role: ${allowedRoles.join(', ')}`,
      });
      return;
    }
    next();
  };
}
