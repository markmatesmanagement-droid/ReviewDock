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
  return NextResponse.redirect(l.url);
}
