import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
  ? process.env.JWT_SECRET
  : crypto.randomBytes(32).toString('hex');

const revokedTokens = new Set<string>();

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: string;
  society_id: number | null;
  resident_id: number | null;
  staff_id: number | null;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  token?: string;
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      society_id: user.society_id,
    },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

export function revokeToken(token: string): void {
  revokedTokens.add(token);
}

export function loadAuthUserById(userId: number): AuthUser | null {
  const row = db.prepare(`
    SELECT u.id, u.email, u.full_name, u.society_id, u.is_active,
           r.name AS role_name,
           rp.id AS resident_id,
           sp.id AS staff_id
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id
    LEFT JOIN resident_profiles rp ON rp.user_id = u.id
    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
    WHERE u.id = ?
    LIMIT 1
  `).get(userId) as {
    id: number;
    email: string;
    full_name: string;
    society_id: number | null;
    is_active: number;
    role_name: string;
    resident_id: number | null;
    staff_id: number | null;
  } | undefined;

  if (!row || !row.is_active) return null;
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role_name,
    society_id: row.society_id,
    resident_id: row.resident_id,
    staff_id: row.staff_id,
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || revokedTokens.has(token)) {
    res.status(401).json({ error: 'Token expired or invalidated' });
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as unknown as { sub: number };
    const user = loadAuthUserById(Number(decoded.sub));
    if (!user) {
      res.status(401).json({ error: 'Account inactive or not found' });
      return;
    }
    req.user = user;
    req.token = token;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid authentication token' });
  }
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient role permissions for this action' });
      return;
    }
    next();
  };
}

export function logAudit(
  user: AuthUser | null,
  action: string,
  entityType: string,
  entityId: string | number | null,
  details: string,
  societyIdOverride?: number | null
): void {
  const socId = societyIdOverride !== undefined ? societyIdOverride : (user?.society_id ?? null);
  db.prepare(`
    INSERT INTO audit_logs (society_id, user_id, user_name, role_name, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    socId,
    user?.id ?? null,
    user?.full_name ?? 'Public Visitor',
    user?.role ?? 'public',
    action,
    entityType,
    entityId !== null ? String(entityId) : null,
    details
  );
}

export function createNotification(
  societyId: number | null,
  userId: number | null,
  targetRole: string | null,
  type: string,
  title: string,
  message: string
): void {
  db.prepare(`
    INSERT INTO notifications (society_id, user_id, target_role, type, title, message, is_read)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `).run(societyId, userId, targetRole, type, title, message);
}
