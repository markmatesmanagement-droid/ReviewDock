import { NextRequest, NextResponse } from 'next/server';
import { q, one } from '@/lib/db';
import { recordEvent, notifyFeedback } from '@/lib/core';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const p = await one('select id, repeat_days from profiles where short=$1', [String(b.short || '')]);
  const text = String(b.text || '').trim();
  if (!p || !text) return NextResponse.json({ ok: false }, { status: 400 });
  const email = String(b.email || '').trim().slice(0, 200).toLowerCase() || null;
  // Repeat-customer rule: ignore new feedback from the same email inside the wait window.
  if (email && p.repeat_days > 0 && await one(
    `select 1 from feedback where profile_id=$1 and lower(email)=$2 and created_at > now() - ($3 || ' days')::interval limit 1`,
    [p.id, email, String(p.repeat_days)])) {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  const reqId = await recordEvent(p.id, b.t || null, 'feedback', undefined, undefined, b.q || null);
  const r = Number(b.rating);
  await q(
    `insert into feedback (profile_id, request_id, rating, name, email, phone, job_id, text, testimonial_ok) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [p.id, reqId, Number.isFinite(r) ? r : null, String(b.name || '').slice(0, 120) || null, email,
      String(b.phone || '').slice(0, 40) || null, String(b.job_id || '').slice(0, 80) || null, text.slice(0, 5000), !!b.testimonial_ok]);
  await notifyFeedback(p.id, { rating: Number.isFinite(r) ? r : null, name: String(b.name || ''), email, text: text.slice(0, 2000) }).catch(() => {});
  return NextResponse.json({ ok: true });
}
