import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { type Db, hasDatabase, one, rows } from './db';
import type { Role } from './rules';

const COOKIE = 'session';
const DAYS = 30;

export type Me = {
  id: string; name: string; email: string; role: Role; teamId: string | null; teamName: string | null;
  companyName: string; isSample: boolean;
  /** The admin's own name while they look around as a sample person. */
  viewedBy: string | null;
};

export const newToken = () => randomBytes(32).toString('base64url');
export const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex');

export async function startSession(userId: string) {
  const token = newToken();
  await rows('DELETE FROM sessions WHERE expires_at < now()');
  await rows(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${DAYS} days')`, [fingerprint(token), userId]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: DAYS * 86_400, secure: process.env.NODE_ENV === 'production',
  });
}
/** Only an admin, and only into a made-up sample person. A null target goes back to the admin's own view. */
export async function viewAs(targetId: string | null): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  const done = await rows(
    `UPDATE sessions s SET viewing_as = $2 FROM users own
      WHERE s.token_hash = $1 AND own.id = s.user_id AND own.role = 'admin' AND own.active
        AND ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM users WHERE id = $2 AND is_sample AND active)) RETURNING 1`,
    [fingerprint(token), targetId]);
  return done.length === 1;
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await rows('DELETE FROM sessions WHERE token_hash = $1', [fingerprint(token)]);
  jar.delete(COOKIE);
}

export const getMe = cache(async (): Promise<Me | null> => {
  const token = (await cookies()).get(COOKIE)?.value; // read first, so these pages are never frozen at build time
  if (!token || !hasDatabase) return null;
  return (await one<Me>(
    `SELECT u.id, u.name, u.email, u.role, u.team_id AS "teamId", t.name AS "teamName",
            c.name AS "companyName", u.is_sample AS "isSample", CASE WHEN u.id <> own.id THEN own.name END AS "viewedBy"
       FROM sessions s
       JOIN users own ON own.id = s.user_id
       JOIN users u ON u.id = coalesce(s.viewing_as, s.user_id)
       CROSS JOIN company c LEFT JOIN teams t ON t.id = u.team_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND own.active AND u.active`, [fingerprint(token)])) ?? null;
});
export async function requireMe(...roles: Role[]): Promise<Me> {
  const me = await getMe();
  if (!me) redirect('/login');
  if (roles.length && !roles.includes(me.role)) redirect('/home');
  return me;
}

export async function visitorIp() {
  const h = await headers();
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
}
/** Returns false once a visitor has used up the allowed tries. */
export async function allow(key: string, limit: number, minutes: number, db?: Db): Promise<boolean> {
  const hit = await one<{ count: number }>(
    `INSERT INTO rate_limits VALUES ($1, 1, now() + make_interval(mins => $2))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at < now() THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at < now() THEN excluded.reset_at ELSE rate_limits.reset_at END
     RETURNING count`, [key, minutes], db);
  return hit!.count <= limit;
}
