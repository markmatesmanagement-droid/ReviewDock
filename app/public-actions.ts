'use server';
import { redirect } from 'next/navigation';
import { q, one } from '@/lib/db';
import { token } from '@/lib/util';
import { createRequests, tick, ensureStaff } from '@/lib/core';

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

// Kiosk mode: a customer types their own contact details and gets the review request.
export async function kioskSubmit(f: FormData) {
  const short = s(f, 'short');
  const p = await one('select id, kiosk_key, kiosk_private, kiosk_fields from profiles where short=$1', [short]);
  if (!p) redirect('/');
  const k = s(f, 'k');
  if (p.kiosk_private && k !== p.kiosk_key) redirect(`/r/${short}/kiosk`);
  const fields = p.kiosk_fields || {};
  const kq = p.kiosk_private ? `?k=${p.kiosk_key}` : '';
  const first = s(f, 'first_name'), last = s(f, 'last_name');
  const email = s(f, 'email').toLowerCase(), phone = s(f, 'phone');
  const missing = (key: string, v: string) => (fields[key] || 'optional') === 'required' && !v;
  if (missing('first_name', first) || missing('last_name', last) || missing('email', email) || missing('sms', phone) || (!email && !phone)) {
    redirect(`/r/${short}/kiosk${kq}${kq ? '&' : '?'}err=1`);
  }
  const name = [first, last].filter(Boolean).join(' ') || s(f, 'name');
  let c = email ? await one('select id from contacts where profile_id=$1 and email=$2', [p.id, email]) : null;
  if (!c) {
    c = await one(`insert into contacts (profile_id, name, email, phone, sms_opt_in, unsub_token, tags) values ($1,$2,$3,$4,$5,$6,'kiosk') returning id`,
      [p.id, name || null, email || null, phone || null, f.get('sms') === 'on' && !!phone, token(12)]);
  }
  if (email) await createRequests(p.id, [c.id], 'email', 'kiosk');
  if (phone && f.get('sms') === 'on') await createRequests(p.id, [c.id], 'sms', 'kiosk');
  await tick();
  redirect(`/r/${short}/kiosk${kq}${kq ? '&' : '?'}done=1`);
}

export async function scanAction(f: FormData) {
  const business = s(f, 'business'), city = s(f, 'city'), email = s(f, 'email');
  const { googleScan } = await import('@/lib/core');
  const g = await googleScan(business, city);
  const result = { google: g, manual: {
    facebook: s(f, 'fb_rating') ? { rating: Number(s(f, 'fb_rating')), count: Number(s(f, 'fb_count')) || 0 } : null,
    yp: s(f, 'yp_rating') ? { rating: Number(s(f, 'yp_rating')), count: Number(s(f, 'yp_count')) || 0 } : null,
    bbb: s(f, 'bbb_rating') ? { rating: Number(s(f, 'bbb_rating')), count: Number(s(f, 'bbb_count')) || 0 } : null,
  } };
  const row = await one('insert into scans (business, contact_email, result) values ($1,$2,$3::jsonb) returning id',
    [business, email || null, JSON.stringify(result)]);
  redirect(`/scan?id=${row.id}`);
}

// Staff form: team members add customers (one or many lines) without logging in.
export async function staffSubmit(f: FormData) {
  const key = s(f, 'key');
  const p = await one('select id, send_method from profiles where public_key=$1', [key]);
  if (!p) redirect('/');
  const lines: string[][] = [];
  if (s(f, 'name') || s(f, 'email') || s(f, 'phone')) lines.push([s(f, 'name'), s(f, 'email'), s(f, 'phone'), s(f, 'job_id'), s(f, 'employee'), s(f, 'service')]);
  for (const l of String(f.get('bulk') || '').split(/\r?\n/)) {
    const parts = l.split(',').map((x) => x.trim());
    if (parts.some(Boolean)) lines.push(parts);
  }
  const send = f.get('send_now') === 'on';
  let added = 0;
  for (const [name, em, phone, job, employee, service] of lines.slice(0, 200)) {
    const email = (em || '').toLowerCase();
    if (!email && !phone) continue;
    let c = email ? await one('select id from contacts where profile_id=$1 and email=$2', [p.id, email]) : null;
    if (!c) {
      c = await one(`insert into contacts (profile_id, name, email, phone, sms_opt_in, unsub_token, tags, job_id, employee, service) values ($1,$2,$3,$4,$5,$6,'staff',$7,$8,$9) returning id`,
        [p.id, name || null, email || null, phone || null, f.get('sms') === 'on' && !!phone, token(12), job || null, employee || null, service || null]);
      await ensureStaff(p.id, employee);
      added++;
    }
    if (send) {
      const m = p.send_method || 'email';
      if (email && m !== 'sms') await createRequests(p.id, [c.id], 'email', 'staff');
      if (phone && f.get('sms') === 'on' && m !== 'email') await createRequests(p.id, [c.id], 'sms', 'staff');
    }
  }
  if (send) await tick();
  redirect(`/staff/${key}?done=${added}`);
}
