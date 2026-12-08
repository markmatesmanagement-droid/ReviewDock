import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { widgetData } from '@/lib/widget';
import { stars, siteName, fmtDate } from '@/lib/util';
import Carousel from '@/components/Carousel';

export const dynamic = 'force-dynamic';

export default async function Embed({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ min?: string; mode?: string }> }) {
  const { key } = await params;
  const sp = await searchParams;
  const p = await one('select id, name, color from profiles where public_key=$1', [key]);
  if (!p) notFound();
  const d = await widgetData(p.id, Number(sp.min) || 1);
  const items = d.items.map((r: any) => ({ ...r, date: fmtDate(r.date) }));
  if (sp.mode === 'floating') return <Carousel items={items.slice(0, 8)} avg={d.avg} count={d.count} />;
  return (
    <div className="wd">
      <div style={{ marginBottom: 10 }}><span className="stars" style={{ fontSize: 20 }}>{stars(Math.round(d.avg))}</span> <b>{d.avg ? d.avg.toFixed(1) : '-'}</b> <span className="muted small">from {d.count} review(s)</span></div>
      {items.map((r: any, i: number) => (
        <div className="rv" key={i}>
          <span className="stars">{stars(r.rating)}</span> <b>{r.name || 'Customer'}</b> <span className="muted small">{r.site !== 'direct' ? siteName(r.site) + ' · ' : ''}{r.date}</span>
          <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{r.text}</div>
        </div>
      ))}
      {!items.length && <p className="muted">No reviews to show yet.</p>}
    </div>
  );
}
