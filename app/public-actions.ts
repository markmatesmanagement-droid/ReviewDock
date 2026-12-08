'use server';
import { redirect } from 'next/navigation';
import { q, one } from '@/lib/db';
import { token } from '@/lib/util';
import { createRequests, tick } from '@/lib/core';

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

// Kiosk mode: a customer types their own contact details and gets the review request.
export async function kioskSubmit(f: FormData) {
  const short = s(f, 'short');
  const p = await one('select id from profiles where short=$1', [short]);
  if (!p) redirect('/');
  const email = s(f, 'email').toLowerCase(), phone = s(f, 'phone');
  if (!email && !phone) redirect(`/r/${short}/kiosk`);
  let c = email ? await one('select id from contacts where profile_id=$1 and email=$2', [p.id, email]) : null;
  if (!c) {
    c = await one(`insert into contacts (profile_id, name, email, phone, sms_opt_in, unsub_token, tags) values ($1,$2,$3,$4,$5,$6,'kiosk') returning id`,
      [p.id, s(f, 'name') || null, email || null, phone || null, f.get('sms') === 'on', token(12)]);
  }
  if (email) await createRequests(p.id, [c.id], 'email', 'kiosk');
  if (phone && f.get('sms') === 'on') await createRequests(p.id, [c.id], 'sms', 'kiosk');
  await tick();
  redirect(`/r/${short}/kiosk?done=1`);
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
