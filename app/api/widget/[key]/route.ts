import { NextRequest, NextResponse } from 'next/server';
import { one } from '@/lib/db';
import { widgetData } from '@/lib/widget';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const min = Number(req.nextUrl.searchParams.get('min')) || 1;
  const p = await one('select id, name, address, phone from profiles where public_key=$1', [key]);
  if (!p) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const d = await widgetData(p.id, min);
  const jsonld = d.count ? {
    '@context': 'https://schema.org', '@type': 'LocalBusiness', name: p.name,
    ...(p.address ? { address: p.address } : {}), ...(p.phone ? { telephone: p.phone } : {}),
    aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(d.avg.toFixed(1)), reviewCount: d.count },
    review: d.items.slice(0, 10).map((r: any) => ({
      '@type': 'Review', author: { '@type': 'Person', name: r.name || 'Customer' },
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 }, reviewBody: r.text || '',
    })),
  } : null;
  return NextResponse.json({ name: p.name, rating: d.avg, count: d.count, reviews: d.items, jsonld },
    { headers: { 'Access-Control-Allow-Origin': '*' } });
}
