import { NextRequest, NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { recordEvent } from '@/lib/core';
import { appUrl } from '@/lib/util';

export const dynamic = 'force-dynamic';

// Scan landing: record a scan, then send the visitor to the profile's review page with the code attached.
export async function GET(_: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const c = await one('select c.code, p.id as pid, p.short from qr_codes c join profiles p on p.id=c.profile_id where c.code=$1', [code]);
  if (!c) return NextResponse.redirect(new URL('/', appUrl()));
  await recordEvent(c.pid, null, 'scan', undefined, undefined, c.code);
  return NextResponse.redirect(`${appUrl()}/r/${c.short}?q=${c.code}`);
}
