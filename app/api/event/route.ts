import { NextRequest, NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { recordEvent } from '@/lib/core';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const p = await one('select id from profiles where short=$1', [String(b.short || '')]);
  if (!p || b.type !== 'rating') return NextResponse.json({ ok: false }, { status: 400 });
  const rating = Math.max(1, Math.min(5, Number(b.rating) || 0));
  await recordEvent(p.id, b.t || null, 'rating', undefined, rating);
  return NextResponse.json({ ok: true });
}
