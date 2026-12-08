import { notFound } from 'next/navigation';
import { q, one } from '@/lib/db';
import { recordEvent } from '@/lib/core';
import { siteName } from '@/lib/util';
import Funnel from '@/components/Funnel';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: Promise<{ short: string }>; searchParams: Promise<{ t?: string }> }) {
  const { short } = await params;
  const { t } = await searchParams;
  const p = await one(
    `select p.*, o.brand_name, o.brand_color, o.logo_url as org_logo, o.name as org_name from profiles p join orgs o on o.id=p.org_id where p.short=$1`, [short]);
  if (!p) notFound();
  const links = await q('select id, site, url from site_links where profile_id=$1 order by sort', [p.id]);
  await recordEvent(p.id, t, 'view');
  return (
    <Funnel
      short={p.short} token={t || ''} name={p.name} headline={p.headline} subline={p.subline || ''}
      color={p.color || p.brand_color || '#2563eb'} logo={p.logo_url || p.org_logo || ''} layout={p.layout}
      links={links.map((l: any) => ({ id: l.id, label: siteName(l.site) }))}
      poweredBy={p.brand_name ? `${p.brand_name}` : ''}
    />
  );
}
