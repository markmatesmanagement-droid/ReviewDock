import { NextRequest, NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { runAutomation } from '@/lib/core';

export const dynamic = 'force-dynamic';

async function handle(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const auto = await one('select * from automations where token=$1', [token]);
  if (!auto) return NextResponse.json({ ok: false, error: 'Unknown webhook' }, { status: 404 });
  let payload: any = {};
  const ct = req.headers.get('content-type') || '';
  try {
    if (ct.includes('application/json')) payload = await req.json();
    else if (ct.includes('form')) payload = Object.fromEntries((await req.formData()).entries());
    else {
      const text = await req.text();
      try { payload = JSON.parse(text); } catch { payload = Object.fromEntries(new URLSearchParams(text || req.nextUrl.search)); }
    }
  } catch { payload = {}; }
  if (req.method === 'GET') payload = Object.fromEntries(req.nextUrl.searchParams.entries());
  const r = await runAutomation(auto, payload);
  return NextResponse.json({ ok: r.status !== 'failed', status: r.status, detail: r.detail });
}
export const POST = handle;
export const GET = handle;
