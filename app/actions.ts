'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { hashPassword, verifyPassword, startSession, endSession, requireUser, requireProfile } from '@/lib/auth';
import { slugify, token, csvRows, DEFAULT_STEPS } from '@/lib/util';
import { createRequests, tick, syncGoogle, ensureTemplate } from '@/lib/core';

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const back = (id: string, tab: string, msg?: string) =>
  redirect(`/profiles/${id}?tab=${tab}${msg ? `&msg=${encodeURIComponent(msg)}` : ''}`);

/* ---------- auth ---------- */
export async function signup(f: FormData) {
  const email = s(f, 'email').toLowerCase(), pw = s(f, 'password'), org = s(f, 'org') || 'My agency';
  if (!email || pw.length < 8) redirect('/signup?msg=' + encodeURIComponent('Use a valid email and a password of 8+ characters.'));
  if (await one('select 1 from users where email=$1', [email])) redirect('/signup?msg=' + encodeURIComponent('That email already has an account.'));
  const o = await one('insert into orgs (name, brand_name, from_name) values ($1,$1,$1) returning id', [org]);
  const u = await one('insert into users (org_id, email, name, pw_hash) values ($1,$2,$3,$4) returning id',
    [o.id, email, s(f, 'name') || email, hashPassword(pw)]);
  await startSession(u.id);
  redirect('/dashboard');
}
export async function login(f: FormData) {
  const email = s(f, 'email').toLowerCase();
  const u = await one('select id, pw_hash from users where email=$1', [email]);
  if (!u || !verifyPassword(s(f, 'password'), u.pw_hash)) redirect('/login?msg=' + encodeURIComponent('Wrong email or password.'));
  await startSession(u.id);
  redirect('/dashboard');
}
export async function logout() {
  await endSession();
  redirect('/login');
}

/* ---------- org brand (white label) ---------- */
export async function saveBrand(f: FormData) {
  const u = await requireUser();
  await q(`update orgs set brand_name=$2, brand_color=$3, logo_url=$4, custom_domain=$5, from_name=$6, from_email=$7 where id=$1`,
    [u.org_id, s(f, 'brand_name') || u.org_name, s(f, 'brand_color') || '#2563eb', s(f, 'logo_url') || null,
      s(f, 'custom_domain') || null, s(f, 'from_name') || null, s(f, 'from_email') || null]);
  revalidatePath('/', 'layout');
  redirect('/settings?msg=Saved');
}

/* ---------- profiles ---------- */
export async function createProfile(f: FormData) {
  const u = await requireUser();
  const name = s(f, 'name');
  if (!name) redirect('/dashboard');
  let short = slugify(name);
  if (await one('select 1 from profiles where short=$1', [short])) short += '-' + token(2).toLowerCase().replace(/[^a-z0-9]/g, 'x');
  const p = await one(
    `insert into profiles (org_id, name, short, public_key, address, phone) values ($1,$2,$3,$4,$5,$6) returning id`,
    [u.org_id, name, short, token(10), s(f, 'address') || null, s(f, 'phone') || null]);
  await ensureTemplate(p.id, 'email');
  redirect(`/profiles/${p.id}?tab=funnel&msg=Profile created. Add your review links next.`);
}
export async function saveProfile(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  let short = slugify(s(f, 'short'));
  if (await one('select 1 from profiles where short=$1 and id<>$2', [short, id])) short += '-' + token(2).toLowerCase().replace(/[^a-z0-9]/g, 'x');
  await q(
    `update profiles set name=$2, short=$3, address=$4, phone=$5, place_id=$6, color=$7, logo_url=$8, headline=$9, subline=$10, layout=$11 where id=$1`,
    [id, s(f, 'name'), short, s(f, 'address') || null, s(f, 'phone') || null, s(f, 'place_id') || null,
      s(f, 'color') || null, s(f, 'logo_url') || null, s(f, 'headline') || 'How was your experience?',
      s(f, 'subline') || '', s(f, 'layout') || 'classic']);
  back(id, 'funnel', 'Saved');
}
export async function deleteProfile(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('delete from profiles where id=$1', [id]);
  redirect('/dashboard');
}
export async function addSiteLink(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const url = s(f, 'url');
  if (!/^https?:\/\//i.test(url)) back(id, 'funnel', 'Enter a full URL starting with https://');
  const n = await one('select coalesce(max(sort),0)+1 as n from site_links where profile_id=$1', [id]);
  await q('insert into site_links (profile_id, site, url, sort) values ($1,$2,$3,$4)', [id, s(f, 'site'), url, n.n]);
  back(id, 'funnel', 'Review link added');
}
export async function deleteSiteLink(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('delete from site_links where id=$1 and profile_id=$2', [s(f, 'link_id'), id]);
  back(id, 'funnel');
}

/* ---------- contacts & requests ---------- */
export async function addContact(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  if (!s(f, 'email') && !s(f, 'phone')) back(id, 'requests', 'Add an email or a phone number');
  await q(`insert into contacts (profile_id, name, email, phone, tags, sms_opt_in, unsub_token) values ($1,$2,$3,$4,$5,$6,$7)`,
    [id, s(f, 'name') || null, s(f, 'email').toLowerCase() || null, s(f, 'phone') || null, s(f, 'tags') || null,
      f.get('sms_opt_in') === 'on', token(12)]);
  back(id, 'requests', 'Contact added');
}
export async function importContacts(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const rows = csvRows(String(f.get('csv') || ''));
  let n = 0;
  for (const r of rows) {
    const email = (r.email || '').toLowerCase(), phone = r.phone || '';
    if (!email && !phone) continue;
    if (email && await one('select 1 from contacts where profile_id=$1 and email=$2', [id, email])) continue;
    await q(`insert into contacts (profile_id, name, email, phone, tags, sms_opt_in, unsub_token) values ($1,$2,$3,$4,$5,$6,$7)`,
      [id, r.name || null, email || null, phone || null, r.tags || null, /^(y|yes|true|1)$/i.test(r.sms_opt_in || ''), token(12)]);
    n++;
  }
  back(id, 'requests', `Imported ${n} contact(s). Duplicates by email were skipped.`);
}
export async function deleteContact(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('delete from contacts where id=$1 and profile_id=$2', [s(f, 'contact_id'), id]);
  back(id, 'requests');
}
export async function sendRequests(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const channel = s(f, 'channel') === 'sms' ? 'sms' : 'email';
  let ids = f.getAll('contact').map(String);
  if (s(f, 'scope') === 'all') {
    ids = (await q(
      `select c.id from contacts c where c.profile_id=$1 and not exists (select 1 from requests r where r.contact_id=c.id)`, [id])).map((x: any) => x.id);
  }
  if (!ids.length) back(id, 'requests', 'Pick at least one contact');
  const r = await createRequests(id, ids, channel as any, 'manual');
  const t = await tick(); // send step-1 messages that are already due
  back(id, 'requests', `Queued ${r.created} request(s), skipped ${r.skipped}. Sent ${t.sent} message(s) now; the rest follow the drip schedule.`);
}
export async function saveTemplate(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const channel = s(f, 'channel') === 'sms' ? 'sms' : 'email';
  const steps: any[] = [];
  for (let i = 0; i < 5; i++) {
    const body = s(f, `body_${i}`);
    if (!body) continue;
    steps.push({ delay_hours: Number(s(f, `delay_${i}`)) || 0, subject: s(f, `subject_${i}`), body });
  }
  const t = await ensureTemplate(id, channel as any);
  await q('update templates set steps=$2::jsonb where id=$1', [t.id, JSON.stringify(steps.length ? steps : DEFAULT_STEPS)]);
  back(id, 'templates', 'Template saved. It applies to new requests.');
}
export async function runTick(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const t = await tick();
  back(id, 'requests', `Scheduler ran: ${t.sent} sent, ${t.skipped} skipped, ${t.failed} failed.`);
}

/* ---------- feedback & reviews ---------- */
export async function updateFeedback(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('update feedback set status=$3, notes=$4 where id=$1 and profile_id=$2', [s(f, 'fid'), id, s(f, 'status'), s(f, 'notes') || null]);
  back(id, 'feedback', 'Updated');
}
export async function addReview(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const rating = Math.max(1, Math.min(5, Number(s(f, 'rating')) || 5));
  await q(`insert into reviews (profile_id, site, rating, reviewer, text, reviewed_at) values ($1,$2,$3,$4,$5,$6)`,
    [id, s(f, 'site') || 'google', rating, s(f, 'reviewer') || null, s(f, 'text') || null, s(f, 'date') || new Date().toISOString().slice(0, 10)]);
  back(id, 'reviews', 'Review added');
}
export async function importReviews(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  let n = 0;
  for (const r of csvRows(String(f.get('csv') || ''))) {
    const rating = Number(r.rating);
    if (!rating) continue;
    await q(`insert into reviews (profile_id, site, rating, reviewer, text, reviewed_at) values ($1,$2,$3,$4,$5,$6)`,
      [id, (r.site || 'google').toLowerCase(), Math.max(1, Math.min(5, rating)), r.reviewer || null, r.text || null,
        /^\d{4}-\d{2}-\d{2}/.test(r.date || '') ? r.date.slice(0, 10) : new Date().toISOString().slice(0, 10)]);
    n++;
  }
  back(id, 'reviews', `Imported ${n} review(s)`);
}
export async function updateReview(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('update reviews set status=$3, notes=$4 where id=$1 and profile_id=$2', [s(f, 'rid'), id, s(f, 'status'), s(f, 'notes') || null]);
  back(id, 'reviews', 'Updated');
}
export async function syncGoogleAction(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const r = await syncGoogle(id);
  back(id, 'reviews', r.msg);
}
