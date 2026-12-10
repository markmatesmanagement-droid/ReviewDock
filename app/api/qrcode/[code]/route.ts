import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { one } from '@/lib/db';
import { appUrl } from '@/lib/util';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const c = await one('select code, label from qr_codes where code=$1', [code]);
  if (!c) return new NextResponse('Not found', { status: 404 });
  const url = `${appUrl()}/q/${c.code}`;
  const fmt = req.nextUrl.searchParams.get('fmt') === 'svg' ? 'svg' : 'png';
  const dl = req.nextUrl.searchParams.get('dl') ? { 'Content-Disposition': `attachment; filename="qr-${c.code}.${fmt}"` } : {};
  if (fmt === 'svg') {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 2 });
    return new NextResponse(svg, { headers: { 'Content-Type': 'image/svg+xml', ...dl } });
  }
  const size = Math.min(2000, Math.max(120, Number(req.nextUrl.searchParams.get('size')) || 600));
  const png = await QRCode.toBuffer(url, { width: size, margin: 2 });
  return new NextResponse(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', ...dl } });
}
