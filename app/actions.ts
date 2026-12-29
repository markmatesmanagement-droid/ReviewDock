'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { hashPassword, verifyPassword, startSession, endSession, requireUser, requireProfile } from '@/lib/auth';
import { slugify, token, csvRows, DEFAULT_STEPS } from '@/lib/util';
import { createRequests, tick, syncGoogle, ensureTemplate, ensureStaff, runAutomation } from '@/lib/core';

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
export async function saveFeedbackSettings(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const type = ['stars', 'nps', 'thumbs'].includes(s(f, 'rating_type')) ? s(f, 'rating_type') : 'stars';
  const max = type === 'nps' ? 10 : 5;
  const min = type === 'nps' ? 0 : 1;
  let pos = Math.round(Number(s(f, 'positive_min')));
  if (type === 'thumbs') pos = 5;
  if (!Number.isFinite(pos)) pos = type === 'nps' ? 9 : 4;
  pos = Math.max(min, Math.min(max, pos));
  const method = ['email', 'sms', 'both'].includes(s(f, 'send_method')) ? s(f, 'send_method') : 'email';
  await q(
    `update profiles set rating_type=$2, positive_min=$3, ask_phone=$4, ask_job=$5, job_label=$6, consent_box=$7, show_contact=$8, repeat_days=$9, send_method=$10, review_reminder_hours=$11, same_tab=$12, copy_review=$13 where id=$1`,
    [id, type, pos, f.get('ask_phone') === 'on', f.get('ask_job') === 'on', s(f, 'job_label') || 'Order or invoice number',
      f.get('consent_box') === 'on', f.get('show_contact') === 'on',
      Math.max(0, Math.min(365, Math.round(Number(s(f, 'repeat_days'))) || 0)), method,
      Math.max(0, Math.min(720, Math.round(Number(s(f, 'review_reminder_hours'))) || 0)), f.get('same_tab') === 'on', f.get('copy_review') === 'on']);
  back(id, 'funnel', 'Feedback settings saved');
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
  const { profile } = await requireProfile(id);
  if (!s(f, 'email') && !s(f, 'phone')) back(id, 'requests', 'Add an email or a phone number');
  const c = await one(`insert into contacts (profile_id, name, email, phone, tags, sms_opt_in, unsub_token, job_id, notes, employee, service) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
    [id, s(f, 'name') || null, s(f, 'email').toLowerCase() || null, s(f, 'phone') || null, s(f, 'tags') || null,
      f.get('sms_opt_in') === 'on', token(12), s(f, 'job_id') || null, s(f, 'notes') || null, s(f, 'employee') || null, s(f, 'service') || null]);
  await ensureStaff(id, s(f, 'employee'));
  if (f.get('send_now') === 'on') {
    const method = profile.send_method || 'email';
    if (method !== 'sms') await createRequests(id, [c.id], 'email', 'manual');
    if (method !== 'email') await createRequests(id, [c.id], 'sms', 'manual');
    await tick();
    back(id, 'requests', 'Contact added and request sent');
  }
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
    await q(`insert into contacts (profile_id, name, email, phone, tags, sms_opt_in, unsub_token, job_id, notes, employee, service) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, r.name || null, email || null, phone || null, r.tags || null, /^(y|yes|true|1)$/i.test(r.sms_opt_in || ''), token(12), r.job_id || null, r.notes || null, r.employee || null, r.service || null]);
    await ensureStaff(id, r.employee);
    n++;
  }
  back(id, 'requests', `Imported ${n} contact(s). Duplicates by email were skipped.`);
}
export async function deleteContact(contactId: string, f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const cid = contactId || s(f, 'contact_id');
  if (!UUID.test(cid)) back(id, 'requests', 'Could not delete: contact not found. Refresh the page and try again.');
  await q('delete from contacts where id=$1 and profile_id=$2', [cid, id]);
  back(id, 'requests', 'Contact deleted');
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

/* ---------- staff, QR codes, email style, notifications, kiosk ---------- */
export async function addStaff(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const name = s(f, 'name');
  if (!name) back(id, 'requests', 'Enter a name');
  await ensureStaff(id, name);
  if (s(f, 'department')) await q('update staff set department=$3 where profile_id=$1 and lower(name)=lower($2)', [id, name, s(f, 'department')]);
  back(id, 'requests', 'Staff member saved');
}
export async function removeStaff(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('delete from staff where id=$1 and profile_id=$2', [s(f, 'staff_id'), id]);
  back(id, 'requests', 'Staff member removed');
}
export async function saveEmailStyle(f: FormData) {
  const u = await requireUser();
  const hex = (v: string, d: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
  await q('update orgs set cta_bg=$2, cta_text=$3, cta_radius=$4, cta_label=$5 where id=$1',
    [u.org_id, hex(s(f, 'cta_bg'), '#2563eb'), hex(s(f, 'cta_text'), '#ffffff'),
      Math.max(0, Math.min(40, Math.round(Number(s(f, 'cta_radius'))) || 0)), s(f, 'cta_label').slice(0, 40) || 'Leave a review']);
  redirect('/settings?msg=Email button style saved');
}
export async function saveNotifications(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const sum = ['off', 'daily', 'weekly', 'monthly'].includes(s(f, 'notify_summary')) ? s(f, 'notify_summary') : 'off';
  await q('update profiles set notify_email=$2, notify_instant=$3, notify_summary=$4 where id=$1',
    [id, s(f, 'notify_email') || null, f.get('notify_instant') === 'on', sum]);
  back(id, 'tools', 'Notification settings saved');
}
export async function moveSiteLink(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  // Renumber first so duplicate sort values can never block a swap.
  const rows = await q('select id from site_links where profile_id=$1 order by sort, id', [id]);
  const ids = rows.map((r: any) => r.id);
  const i = ids.indexOf(s(f, 'link_id'));
  const j = s(f, 'dir') === 'up' ? i - 1 : i + 1;
  if (i >= 0 && j >= 0 && j < ids.length) [ids[i], ids[j]] = [ids[j], ids[i]];
  for (let k = 0; k < ids.length; k++) await q('update site_links set sort=$2 where id=$1', [ids[k], k + 1]);
  back(id, 'funnel', 'Order updated');
}
export async function createQr(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const label = s(f, 'label') || s(f, 'employee') || s(f, 'department') || 'QR code';
  await q('insert into qr_codes (profile_id, code, label, department, employee) values ($1,$2,$3,$4,$5)',
    [id, token(8), label, s(f, 'department') || null, s(f, 'employee') || null]);
  back(id, 'tools', 'QR code created');
}
export async function deleteQr(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('delete from qr_codes where id=$1 and profile_id=$2', [s(f, 'qr_id'), id]);
  back(id, 'tools', 'QR code deleted');
}
export async function saveKiosk(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const mode = (k: string, d: string) => (['off', 'optional', 'required'].includes(s(f, k)) ? s(f, k) : d);
  const fields = { first_name: mode('k_first', 'optional'), last_name: mode('k_last', 'off'), email: mode('k_email', 'optional'), sms: mode('k_sms', 'optional') };
  await q('update profiles set kiosk_private=$2, kiosk_offer=$3, kiosk_fields=$4::jsonb where id=$1',
    [id, f.get('kiosk_private') === 'on', s(f, 'kiosk_offer').slice(0, 300) || null, JSON.stringify(fields)]);
  back(id, 'tools', 'Kiosk settings saved');
}
export async function regenKiosk(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('update profiles set kiosk_key=$2 where id=$1', [id, token(12)]);
  back(id, 'tools', 'New kiosk link created. The old link no longer works if the kiosk is private.');
}

/* ---------- automations ---------- */
export async function createAutomation(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const source = s(f, 'source') || 'custom';
  await q(`insert into automations (profile_id, name, source, event, token, delay_hours, followups, match_field, match_value, dedupe_days) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id, s(f, 'name') || `${source} automation`, source, s(f, 'event') || null, token(18),
      Math.max(0, Math.min(720, Math.round(Number(s(f, 'delay_hours'))) || 0)), f.get('followups') === 'on',
      s(f, 'match_field') || null, s(f, 'match_value') || null, Math.max(0, Math.min(365, Math.round(Number(s(f, 'dedupe_days'))) || 0))]);
  back(id, 'automations', 'Automation created. Copy its webhook URL into your app.');
}
export async function toggleAutomation(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('update automations set enabled = not enabled where id=$1 and profile_id=$2', [s(f, 'aid'), id]);
  back(id, 'automations');
}
export async function deleteAutomation(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  await q('delete from automations where id=$1 and profile_id=$2', [s(f, 'aid'), id]);
  back(id, 'automations', 'Automation deleted');
}
export async function testAutomation(f: FormData) {
  const id = s(f, 'id');
  await requireProfile(id);
  const auto = await one('select * from automations where id=$1 and profile_id=$2', [s(f, 'aid'), id]);
  const email = s(f, 'email').toLowerCase();
  if (!auto || !email) back(id, 'automations', 'Enter an email address for the test');
  const payload: any = { email, name: 'Test Customer', status: auto.match_value ? auto.match_value.split(',')[0].trim() : undefined };
  if (auto.match_field) payload[auto.match_field] = payload.status;
  const r = await runAutomation(auto, payload);
  back(id, 'automations', `Test ${r.status}: ${r.detail}`);
}
