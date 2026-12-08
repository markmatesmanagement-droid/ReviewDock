import { one } from '@/lib/db';
import { scanAction } from '@/app/public-actions';
import { stars } from '@/lib/util';

export const dynamic = 'force-dynamic';

export default async function Scan({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const scan = id ? await one('select * from scans where id::text=$1', [id]) : null;
  const r: any = scan?.result;
  const rows: { site: string; rating?: number; count?: number; note?: string }[] = [];
  if (r) {
    if (r.google?.rating) rows.push({ site: 'Google', rating: r.google.rating, count: r.google.count, note: r.google.address });
    else rows.push({ site: 'Google', note: r.google?.error || 'Automatic lookup needs GOOGLE_PLACES_API_KEY' });
    for (const [k, label] of [['facebook', 'Facebook'], ['yp', 'Yellow Pages'], ['bbb', 'BBB']] as const)
      rows.push(r.manual?.[k] ? { site: label, rating: r.manual[k].rating, count: r.manual[k].count } : { site: label, note: 'Not entered' });
  }
  const rated = rows.filter((x) => x.rating);
  const total = rated.reduce((s, x) => s + (x.count || 0), 0);
  const avg = total ? rated.reduce((s, x) => s + x.rating! * (x.count || 0), 0) / total : rated.length ? rated.reduce((s, x) => s + x.rating!, 0) / rated.length : 0;
  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <h1>Free Review Scan</h1>
      <p className="muted">See how a business looks on the review sites that matter. Google is looked up automatically when configured; other sites can be entered by hand.</p>
      {scan ? (
        <div className="card">
          <h2>{scan.business}</h2>
          <div className="stat" style={{ marginBottom: 12 }}><b>{avg ? avg.toFixed(1) : '-'}</b><span>Weighted average across {rated.length} site(s), {total} review(s)</span></div>
          <table>
            <thead><tr><th>Site</th><th>Rating</th><th>Reviews</th><th>Note</th></tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.site}><td>{x.site}</td><td>{x.rating ? <><span className="stars">{stars(Math.round(x.rating))}</span> {x.rating}</> : '-'}</td><td>{x.count ?? '-'}</td><td className="muted small">{x.note || ''}</td></tr>
            ))}</tbody>
          </table>
          <p><a className="btn ghost" href="/scan">Run another scan</a></p>
        </div>
      ) : (
        <form action={scanAction} className="card">
          <div className="grid g2">
            <div><label>Business name</label><input name="business" required /></div>
            <div><label>City</label><input name="city" /></div>
          </div>
          <h3 style={{ marginTop: 16 }}>Other sites (optional, entered by hand)</h3>
          <div className="grid g3">
            {[['fb', 'Facebook'], ['yp', 'Yellow Pages'], ['bbb', 'BBB']].map(([k, label]) => (
              <div key={k}><label>{label} rating / count</label>
                <div className="row"><input name={`${k}_rating`} placeholder="4.6" /><input name={`${k}_count`} placeholder="38" /></div></div>
            ))}
          </div>
          <label>Email for the report (optional)</label><input name="email" type="email" />
          <p><button>Run scan</button></p>
        </form>
      )}
    </div>
  );
}
