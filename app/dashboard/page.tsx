import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import Shell, { Msg } from '@/components/Shell';
import { createProfile } from '@/app/actions';
import { stars } from '@/lib/util';

export const dynamic = 'force-dynamic';

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await requireUser();
  const { msg } = await searchParams;
  const rows = await q(
    `select p.id, p.name, p.short,
        (select count(*)::int from requests r where r.profile_id=p.id) as requests,
        (select count(*)::int from events e where e.profile_id=p.id and e.type='click') as clicks,
        (select count(*)::int from feedback f where f.profile_id=p.id and f.status='new') as open_fb,
        (select count(*)::int from reviews v where v.profile_id=p.id) as reviews,
        (select coalesce(avg(rating),0)::float from reviews v where v.profile_id=p.id) as avg
     from profiles p where p.org_id=$1 order by p.created_at desc`, [user.org_id]);
  const totals = rows.reduce((a: any, r: any) => ({ requests: a.requests + r.requests, clicks: a.clicks + r.clicks, open: a.open + r.open_fb, reviews: a.reviews + r.reviews }),
    { requests: 0, clicks: 0, open: 0, reviews: 0 });
  return (
    <Shell user={user}>
      <h1>Profiles</h1>
      <p className="muted">One profile per business or location. Each has its own review page, contacts, requests and reviews.</p>
      <Msg msg={msg} />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat"><b>{rows.length}</b><span>Profiles</span></div>
        <div className="stat"><b>{totals.requests}</b><span>Review requests</span></div>
        <div className="stat"><b>{totals.clicks}</b><span>Clicks to review sites</span></div>
        <div className="stat"><b>{totals.open}</b><span>Open private feedback</span></div>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Business</th><th>Requests</th><th>Clicks</th><th>Reviews</th><th>Avg</th><th>Open feedback</th></tr></thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={r.id}>
                <td><Link href={`/profiles/${r.id}`}><b>{r.name}</b></Link><div className="small muted">/r/{r.short}</div></td>
                <td>{r.requests}</td><td>{r.clicks}</td><td>{r.reviews}</td>
                <td>{r.reviews ? <span className="stars">{stars(Math.round(r.avg))}</span> : '-'} {r.reviews ? r.avg.toFixed(1) : ''}</td>
                <td>{r.open_fb ? <span className="pill warn">{r.open_fb}</span> : '0'}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="muted">No profiles yet. Add your first business below.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Add a business profile</h2>
        <form action={createProfile}>
          <div className="row">
            <div><label>Business name</label><input name="name" required /></div>
            <div><label>Address</label><input name="address" /></div>
            <div><label>Phone</label><input name="phone" /></div>
            <div className="auto"><button>Add profile</button></div>
          </div>
        </form>
      </div>
    </Shell>
  );
}
