import { q, one } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function Unsub({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await one('select id from contacts where unsub_token=$1', [token]);
  if (c) {
    await q('update contacts set opted_out=true where id=$1', [c.id]);
    await q(`update messages set status='skipped' where status='pending' and request_id in (select id from requests where contact_id=$1)`, [c.id]);
  }
  return (
    <div className="fun"><div className="box">
      <h1>{c ? 'You are unsubscribed' : 'Link not valid'}</h1>
      <p className="muted">{c ? 'You will not receive further review requests.' : 'This unsubscribe link was not recognized.'}</p>
    </div></div>
  );
}
