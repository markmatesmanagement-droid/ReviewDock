import { NextRequest, NextResponse } from 'next/server';
import { requireProfile } from '@/lib/auth';
import { q } from '@/lib/db';
import { toCsv, fmtDate } from '@/lib/util';

export const dynamic = 'force-dynamic';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  const { profile: p } = await requireProfile(id);
  let rows: any[][] = [];
  if (kind === 'reviews') {
    const r = await q('select site, rating, reviewer, text, reviewed_at, status, notes from reviews where profile_id=$1 order by reviewed_at desc', [id]);
    rows = [['site', 'rating', 'reviewer', 'text', 'date', 'status', 'notes'], ...r.map((x: any) => [x.site, x.rating, x.reviewer, x.text, fmtDate(x.reviewed_at), x.status, x.notes])];
  } else if (kind === 'feedback') {
    const r = await q('select created_at, rating, name, email, phone, job_id, text, testimonial_ok, status, notes from feedback where profile_id=$1 order by created_at desc', [id]);
    rows = [['date', 'rating', 'name', 'email', 'phone', 'job_id', 'text', 'ok_to_publish', 'status', 'notes'], ...r.map((x: any) => [fmtDate(x.created_at), x.rating, x.name, x.email, x.phone, x.job_id, x.text, x.testimonial_ok, x.status, x.notes])];
  } else if (kind === 'requests') {
    const r = await q(
      `select r.created_at, c.name, c.email, c.phone, r.status, r.source, r.employee, r.service,
         (select count(*) filter (where m.opened_at is not null)::int from messages m where m.request_id=r.id) as opened,
         (select count(*) filter (where m.clicked_at is not null)::int from messages m where m.request_id=r.id) as clicked,
         (select string_agg(distinct type, ' ') from events e where e.request_id=r.id) as acts
       from requests r join contacts c on c.id=r.contact_id where r.profile_id=$1 order by r.created_at desc`, [id]);
    rows = [['created', 'name', 'email', 'phone', 'employee', 'service', 'status', 'source', 'emails_opened', 'emails_clicked', 'customer_actions'], ...r.map((x: any) => [fmtDate(x.created_at), x.name, x.email, x.phone, x.employee, x.service, x.status, x.source, x.opened, x.clicked, x.acts])];
  } else return new NextResponse('Unknown export', { status: 404 });
  return new NextResponse(toCsv(rows), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${p.short}-${kind}.csv"` },
  });
}
