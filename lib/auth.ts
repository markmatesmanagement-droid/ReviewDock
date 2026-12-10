import crypto from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { one } from './db';

const SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';
const COOKIE = 'rd_session';

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(test, 'hex'));
}
function sign(v: string) {
  return crypto.createHmac('sha256', SECRET).update(v).digest('hex');
}
export async function startSession(userId: string) {
  const c = await cookies();
  c.set(COOKIE, `${userId}.${sign(userId)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === 'production',
  });
}
export async function endSession() {
  (await cookies()).delete(COOKIE);
}
export async function currentUser() {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, sig] = raw.split('.');
  if (!id || !sig || sign(id) !== sig) return null;
  return one(
    `select u.id, u.email, u.name, u.role, u.org_id, o.name as org_name, o.brand_name, o.brand_color, o.logo_url,
            o.custom_domain, o.from_name, o.from_email, o.cta_bg, o.cta_text, o.cta_radius, o.cta_label
     from users u join orgs o on o.id = u.org_id where u.id = $1`, [id]);
}
export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect('/login');
  return u;
}
// Load a profile only if it belongs to the signed-in user's org.
export async function requireProfile(id: string) {
  const u = await requireUser();
  const p = await one('select * from profiles where id = $1 and org_id = $2', [id, u.org_id]);
  if (!p) redirect('/dashboard');
  return { user: u, profile: p };
}
