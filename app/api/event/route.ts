import { NextRequest, NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { recordEvent, schedulePublicReviewReminder, notifyLowRating } from '@/lib/core';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const p = await one('select id, rating_type from profiles where short=$1', [String(b.short || '')]);
  if (!p || b.type !== 'rating') return NextResponse.json({ ok: false }, { status: 400 });
  const n = Number(b.rating);
  if (!Number.isFinite(n)) return NextResponse.json({ ok: false }, { status: 400 });
  const rating = p.rating_type === 'nps' ? Math.max(0, Math.min(10, Math.round(n))) : Math.max(1, Math.min(5, Math.round(n)));
  const reqId = await recordEvent(p.id, b.t || null, 'rating', undefined, rating, b.q || null);
  await schedulePublicReviewReminder(p.id, reqId, rating);
  await notifyLowRating(p.id, rating, reqId).catch(() => {});
  return NextResponse.json({ ok: true });
}
