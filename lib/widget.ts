import { q } from './db';

// Reviews shown publicly: tracked reviews that are not ignored, plus feedback the customer allowed to publish.
export async function widgetData(profileId: string, min = 1) {
  const reviews = await q(
    `select reviewer as name, rating, text, site, reviewed_at as date from reviews
      where profile_id=$1 and rating >= $2 and status <> 'ignored' and coalesce(text,'') <> '' order by reviewed_at desc limit 30`, [profileId, min]);
  const testimonials = await q(
    `select coalesce(name,'Customer') as name, rating, text, 'direct' as site, created_at as date from feedback
      where profile_id=$1 and testimonial_ok and coalesce(rating,5) >= $2 order by created_at desc limit 30`, [profileId, min]);
  const items = [...reviews, ...testimonials].map((r: any) => ({ ...r, rating: r.rating || 5 }));
  items.sort((a: any, b: any) => +new Date(b.date) - +new Date(a.date));
  const count = items.length;
  const avg = count ? items.reduce((s: number, r: any) => s + r.rating, 0) / count : 0;
  return { items, count, avg };
}
