import { NextRequest, NextResponse } from 'next/server';
import { q, one } from '@/lib/db';
import { recordEvent } from '@/lib/core';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const p = await one('select id from profiles where short=$1', [String(b.short || '')]);
  const text = String(b.text || '').trim();
  if (!p || !text) return NextResponse.json({ ok: false }, { status: 400 });
  const reqId = await recordEvent(p.id, b.t || null, 'feedback');
  await q(
    `insert into feedback (profile_id, request_id, rating, name, email, text, testimonial_ok) values ($1,$2,$3,$4,$5,$6,$7)`,
    [p.id, reqId, Number(b.rating) || null, String(b.name || '').slice(0, 120) || null, String(b.email || '').slice(0, 200) || null,
      text.slice(0, 5000), !!b.testimonial_ok]);
  return NextResponse.json({ ok: true });
}
