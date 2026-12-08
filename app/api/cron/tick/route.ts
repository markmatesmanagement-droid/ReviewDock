import { NextRequest, NextResponse } from 'next/server';
import { tick } from '@/lib/core';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return new NextResponse('Unauthorized', { status: 401 });
  return NextResponse.json(await tick());
}
