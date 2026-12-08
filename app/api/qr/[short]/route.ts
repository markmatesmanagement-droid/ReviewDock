import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { one } from '@/lib/db';
import { appUrl } from '@/lib/util';

export async function GET(req: NextRequest, { params }: { params: Promise<{ short: string }> }) {
  const { short } = await params;
  const p = await one('select short from profiles where short=$1', [short]);
  if (!p) return new NextResponse('Not found', { status: 404 });
  const size = Math.min(2000, Math.max(120, Number(req.nextUrl.searchParams.get('size')) || 360));
  const png = await QRCode.toBuffer(`${appUrl()}/r/${p.short}`, { width: size, margin: 2 });
  return new NextResponse(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' } });
}
