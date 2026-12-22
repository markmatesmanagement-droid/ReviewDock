import { NextRequest, NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { recordEvent } from '@/lib/core';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ short: string; linkId: string }> }) {
  const { short, linkId } = await params;
  const l = await one(
    `select l.url, l.site, p.id as pid from site_links l join profiles p on p.id=l.profile_id where l.id::text=$1 and p.short=$2`, [linkId, short]);
  if (!l) return NextResponse.redirect(new URL('/', req.url));
  await recordEvent(l.pid, req.nextUrl.searchParams.get('t'), 'click', l.site, undefined, req.nextUrl.searchParams.get('q'));
  let url: string = l.url;
  // Trustpilot can open straight on the review form when it is told the star rating the customer already chose.
  const r = Number(req.nextUrl.searchParams.get('r'));
  if (l.site === 'trustpilot' && Number.isInteger(r) && r >= 1 && r <= 5) {
    try { const u = new URL(url); u.searchParams.set('stars', String(r)); url = u.toString(); } catch { /* keep the saved link */ }
  }
  return NextResponse.redirect(url);
}
