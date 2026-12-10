import { notFound } from 'next/navigation';
import { q, one } from '@/lib/db';
import { isUuid } from '@/lib/util';
import { recordEvent } from '@/lib/core';
import { siteName } from '@/lib/util';
import Funnel from '@/components/Funnel';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: Promise<{ short: string }>; searchParams: Promise<{ t?: string; m?: string; q?: string }> }) {
  const { short } = await params;
  const { t, m, q: qr } = await searchParams;
  const p = await one(
    `select p.*, o.brand_name, o.brand_color, o.logo_url as org_logo, o.name as org_name from profiles p join orgs o on o.id=p.org_id where p.short=$1`, [short]);
  if (!p) notFound();
  const links = await q('select id, site, url from site_links where profile_id=$1 order by sort, id', [p.id]);
  // ?m=<messageId> is added to every emailed link, so a visit counts as a click (and an open) for that step.
  if (m && isUuid(m)) await q('update messages set clicked_at = coalesce(clicked_at, now()), opened_at = coalesce(opened_at, now()) where id=$1', [m]).catch(() => {});
  await recordEvent(p.id, t, 'view', undefined, undefined, qr);
  return (
    <Funnel
      short={p.short} token={t || ''} qr={qr || ''} sameTab={!!p.same_tab} copyReview={p.copy_review !== false} name={p.name} headline={p.headline} subline={p.subline || ''}
      color={p.color || p.brand_color || '#2563eb'} logo={p.logo_url || p.org_logo || ''} layout={p.layout}
      links={links.map((l: any) => ({ id: l.id, label: siteName(l.site) }))}
      poweredBy={p.brand_name ? `${p.brand_name}` : ''}
      ratingType={p.rating_type || 'stars'} positiveMin={p.positive_min ?? 4} askPhone={!!p.ask_phone} askJob={!!p.ask_job}
      jobLabel={p.job_label || 'Order or invoice number'} consent={!!p.consent_box}
      contactLine={p.show_contact ? [p.address, p.phone].filter(Boolean).join(' · ') : ''}
    />
  );
}
