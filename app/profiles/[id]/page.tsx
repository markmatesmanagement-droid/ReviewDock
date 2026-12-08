import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { q } from '@/lib/db';
import Shell, { Msg } from '@/components/Shell';
import * as A from '@/app/actions';
import { SITES, siteName, appUrl, stars, fmtDate } from '@/lib/util';
import { ensureTemplate, profileStats } from '@/lib/core';

export const dynamic = 'force-dynamic';

const TABS: [string, string][] = [
  ['funnel', 'Review page'], ['requests', 'Requests'], ['templates', 'Templates'], ['feedback', 'Private feedback'],
  ['reviews', 'Reviews'], ['tools', 'Tools & widgets'], ['reports', 'Reports'],
];

export default async function ProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<any> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = sp.tab || 'funnel';
  const { user, profile: p } = await requireProfile(id);
  const hid = <input type="hidden" name="id" value={id} />;
  return (
    <Shell user={user}>
      <p className="small"><Link href="/dashboard">&larr; All profiles</Link></p>
      <h1>{p.name}</h1>
      <div className="muted small">Review page: <a href={`/r/${p.short}`} target="_blank">{appUrl()}/r/{p.short}</a></div>
      <div className="tabs">
        {TABS.map(([k, label]) => <Link key={k} href={`/profiles/${id}?tab=${k}`} className={tab === k ? 'on' : ''}>{label}</Link>)}
      </div>
      <Msg msg={sp.msg} />
      {tab === 'funnel' && <FunnelTab p={p} hid={hid} />}
      {tab === 'requests' && <RequestsTab p={p} hid={hid} />}
      {tab === 'templates' && <TemplatesTab p={p} hid={hid} />}
      {tab === 'feedback' && <FeedbackTab p={p} hid={hid} />}
      {tab === 'reviews' && <ReviewsTab p={p} hid={hid} sp={sp} />}
      {tab === 'tools' && <ToolsTab p={p} />}
      {tab === 'reports' && <ReportsTab p={p} />}
    </Shell>
  );
}

async function FunnelTab({ p, hid }: any) {
  const links = await q('select * from site_links where profile_id=$1 order by sort', [p.id]);
  return (
    <>
      <div className="card">
        <h2>Where customers go to review</h2>
        <p className="muted small">Every customer sees all of these links on the review page, whatever rating they give.</p>
        <table>
          <tbody>
            {links.map((l: any) => (
              <tr key={l.id}>
                <td><span className="pill blue">{siteName(l.site)}</span></td>
                <td style={{ wordBreak: 'break-all' }}>{l.url}</td>
                <td style={{ width: 80 }}>
                  <form action={A.deleteSiteLink}>{hid}<input type="hidden" name="link_id" value={l.id} /><button className="ghost small">Remove</button></form>
                </td>
              </tr>
            ))}
            {!links.length && <tr><td className="muted">No review links yet.</td></tr>}
          </tbody>
        </table>
        <form action={A.addSiteLink}>
          {hid}
          <div className="row">
            <div className="auto"><label>Site</label>
              <select name="site">{Object.entries(SITES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label>Review URL</label><input name="url" placeholder="https://g.page/r/.../review" required /></div>
            <div className="auto"><button>Add link</button></div>
          </div>
        </form>
      </div>
      <div className="card">
        <h2>Page content and look</h2>
        <form action={A.saveProfile}>
          {hid}
          <div className="grid g2">
            <div><label>Business name</label><input name="name" defaultValue={p.name} required /></div>
            <div><label>Short name (page URL)</label><input name="short" defaultValue={p.short} required /></div>
            <div><label>Headline</label><input name="headline" defaultValue={p.headline} /></div>
            <div><label>Sub-headline</label><input name="subline" defaultValue={p.subline} /></div>
            <div><label>Accent color</label><input name="color" type="color" defaultValue={p.color || '#2563eb'} style={{ height: 40 }} /></div>
            <div><label>Logo URL</label><input name="logo_url" defaultValue={p.logo_url || ''} /></div>
            <div><label>Layout</label>
              <select name="layout" defaultValue={p.layout}><option value="classic">Classic (centered card)</option><option value="modern">Modern (color header)</option></select></div>
            <div><label>Google Place ID (for review sync)</label><input name="place_id" defaultValue={p.place_id || ''} /></div>
            <div><label>Address</label><input name="address" defaultValue={p.address || ''} /></div>
            <div><label>Phone</label><input name="phone" defaultValue={p.phone || ''} /></div>
          </div>
          <p><button>Save</button></p>
        </form>
      </div>
      <div className="card">
        <form action={A.deleteProfile}>{hid}<button className="danger small">Delete this profile and all its data</button></form>
      </div>
    </>
  );
}

async function RequestsTab({ p, hid }: any) {
  const contacts = await q(
    `select c.*, (select count(*)::int from requests r where r.contact_id=c.id) as reqs from contacts c where c.profile_id=$1 order by c.created_at desc limit 200`, [p.id]);
  const recent = await q(
    `select r.id, r.status, r.token, r.created_at, c.name, c.email, c.phone,
        (select count(*) filter (where status='sent')::int from messages m where m.request_id=r.id) as sent,
        (select count(*)::int from messages m where m.request_id=r.id) as total,
        (select string_agg(distinct type, ', ') from events e where e.request_id=r.id) as acts
       from requests r join contacts c on c.id=r.contact_id where r.profile_id=$1 order by r.created_at desc limit 25`, [p.id]);
  return (
    <>
      <div className="card">
        <div className="row">
          <div><h2>Add contacts</h2></div>
          <form action={A.runTick} className="auto">{hid}<button className="ghost small">Run scheduler now</button></form>
        </div>
        <form action={A.addContact}>
          {hid}
          <div className="row">
            <div><label>Name</label><input name="name" /></div>
            <div><label>Email</label><input name="email" type="email" /></div>
            <div><label>Mobile</label><input name="phone" /></div>
            <div className="auto"><label>SMS consent</label><input type="checkbox" name="sms_opt_in" /></div>
            <div className="auto"><button>Add</button></div>
          </div>
        </form>
        <details style={{ marginTop: 12 }}>
          <summary className="small">Bulk import from CSV</summary>
          <form action={A.importContacts}>
            {hid}
            <label>Columns: name, email, phone, tags, sms_opt_in (yes/no)</label>
            <textarea name="csv" placeholder={'name,email,phone,tags,sms_opt_in\nJane Doe,jane@example.com,+15551234567,vip,yes'} />
            <p><button className="small">Import</button></p>
          </form>
        </details>
      </div>
      <div className="card">
        <h2>Send review requests</h2>
        <form>
          {hid}
          <div className="row">
            <div className="auto"><label>Channel</label><select name="channel"><option value="email">Email drip</option><option value="sms">SMS drip (needs consent)</option></select></div>
            <div className="auto"><button formAction={A.sendRequests}>Send to selected</button></div>
            <div className="auto"><button name="scope" value="all" formAction={A.sendRequests} className="ghost">Send to all new contacts</button></div>
          </div>
          <table style={{ marginTop: 10 }}>
            <thead><tr><th></th><th>Name</th><th>Email</th><th>Mobile</th><th>Requests</th><th></th></tr></thead>
            <tbody>
              {contacts.map((c: any) => (
                <tr key={c.id}>
                  <td><input type="checkbox" name="contact" value={c.id} disabled={c.opted_out} /></td>
                  <td>{c.name}{c.opted_out && <> <span className="pill bad">unsubscribed</span></>}</td>
                  <td>{c.email}</td>
                  <td>{c.phone} {c.phone && (c.sms_opt_in ? <span className="pill good">SMS ok</span> : <span className="pill">no SMS consent</span>)}</td>
                  <td>{c.reqs}</td>
                  <td><button formAction={A.deleteContact} name="contact_id" value={c.id} className="ghost small">Delete</button></td>
                </tr>
              ))}
              {!contacts.length && <tr><td colSpan={6} className="muted">No contacts yet.</td></tr>}
            </tbody>
          </table>
        </form>
      </div>
      <div className="card">
        <h2>Recent requests</h2>
        <table>
          <thead><tr><th>Customer</th><th>Status</th><th>Messages sent</th><th>Customer actions</th><th>Created</th><th>Tracking link</th></tr></thead>
          <tbody>
            {recent.map((r: any) => (
              <tr key={r.id}>
                <td>{r.name || r.email || r.phone}</td>
                <td><span className={`pill ${r.status === 'complete' ? 'good' : r.status === 'active' ? 'blue' : ''}`}>{r.status}</span></td>
                <td>{r.sent}/{r.total}</td><td>{r.acts || '-'}</td><td>{fmtDate(r.created_at)}</td>
                <td><a href={`/r/${p.short}?t=${r.token}`} target="_blank">open</a></td>
              </tr>
            ))}
            {!recent.length && <tr><td colSpan={6} className="muted">Nothing sent yet.</td></tr>}
          </tbody>
        </table>
        <p className="small muted">Without RESEND_API_KEY or Twilio keys, messages are logged in the database instead of delivered. The drip stops as soon as the customer rates, clicks or leaves feedback.</p>
      </div>
    </>
  );
}

async function TemplatesTab({ p, hid }: any) {
  const email = await ensureTemplate(p.id, 'email');
  const sms = await ensureTemplate(p.id, 'sms');
  const form = (t: any, channel: string) => {
    const steps = [...(t.steps || [])];
    while (steps.length < 5) steps.push({ delay_hours: '', subject: '', body: '' });
    return (
      <form action={A.saveTemplate}>
        {hid}<input type="hidden" name="channel" value={channel} />
        {steps.map((s: any, i: number) => (
          <div key={i} style={{ borderTop: '1px solid var(--line)', marginTop: 10, paddingTop: 6 }}>
            <b className="small">Step {i + 1}</b>
            <div className="row">
              <div className="auto" style={{ width: 130 }}><label>Send after (hours)</label><input name={`delay_${i}`} type="number" min={0} defaultValue={s.delay_hours} /></div>
              {channel === 'email' && <div><label>Subject</label><input name={`subject_${i}`} defaultValue={s.subject} /></div>}
            </div>
            <label>Message</label><textarea name={`body_${i}`} defaultValue={s.body} />
          </div>
        ))}
        <p><button>Save {channel} drip</button></p>
      </form>
    );
  };
  return (
    <>
      <div className="card">
        <h2>Email drip</h2>
        <p className="small muted">Variables: <code>{'{{first_name}}'}</code> <code>{'{{business}}'}</code> <code>{'{{link}}'}</code>. Leave a step's message empty to remove it. An unsubscribe link is added to every email automatically.</p>
        {form(email, 'email')}
      </div>
      <div className="card">
        <h2>SMS drip</h2>
        <p className="small muted">Only contacts with recorded SMS consent receive texts. Keep the opt-out line in the first message.</p>
        {form(sms, 'sms')}
      </div>
    </>
  );
}

async function FeedbackTab({ p, hid }: any) {
  const rows = await q('select f.*, c.email as cemail from feedback f left join requests r on r.id=f.request_id left join contacts c on c.id=r.contact_id where f.profile_id=$1 order by f.created_at desc limit 100', [p.id]);
  return (
    <div>
      {rows.map((f: any) => (
        <div className="card" key={f.id}>
          <div className="row" style={{ alignItems: 'start' }}>
            <div>
              <span className="stars">{f.rating ? stars(f.rating) : ''}</span> <b>{f.name || 'Anonymous'}</b> <span className="muted small">{f.email || f.cemail || ''} · {fmtDate(f.created_at)}</span>
              {f.testimonial_ok && <> <span className="pill good">OK to publish</span></>}
              <p style={{ whiteSpace: 'pre-wrap' }}>{f.text}</p>
            </div>
            <form action={A.updateFeedback} style={{ maxWidth: 260 }}>
              {hid}<input type="hidden" name="fid" value={f.id} />
              <select name="status" defaultValue={f.status}><option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select>
              <input name="notes" placeholder="Internal note" defaultValue={f.notes || ''} style={{ marginTop: 6 }} />
              <button className="small" style={{ marginTop: 6 }}>Update</button>
            </form>
          </div>
        </div>
      ))}
      {!rows.length && <div className="card muted">No private feedback yet. It appears here when a customer uses the feedback form on your review page.</div>}
    </div>
  );
}

async function ReviewsTab({ p, hid, sp }: any) {
  const site = sp.site || '', status = sp.status || '';
  const rows = await q(
    `select * from reviews where profile_id=$1 and ($2='' or site=$2) and ($3='' or status=$3) order by reviewed_at desc, created_at desc limit 200`, [p.id, site, status]);
  const sum = await q('select site, count(*)::int n, avg(rating)::float avg from reviews where profile_id=$1 group by site order by n desc', [p.id]);
  const base = `/profiles/${p.id}?tab=reviews`;
  return (
    <>
      <div className="card">
        <h2>Command center</h2>
        <div className="row">
          {sum.map((s: any) => <div className="stat" key={s.site}><b>{s.avg.toFixed(1)}</b><span>{siteName(s.site)} · {s.n} review(s)</span></div>)}
          {!sum.length && <span className="muted">No reviews tracked yet.</span>}
        </div>
        <p className="small">Filter: <Link href={base}>all</Link>{Object.keys(SITES).map((k) => <span key={k}> · <Link href={`${base}&site=${k}`}>{siteName(k)}</Link></span>)}
          {' | '}<Link href={`${base}&status=new`}>new</Link> · <Link href={`${base}&status=needs_reply`}>needs reply</Link> · <Link href={`${base}&status=replied`}>replied</Link></p>
        <div className="row">
          <form action={A.syncGoogleAction} className="auto">{hid}<button className="ghost small">Sync Google reviews</button></form>
        </div>
      </div>
      {rows.map((r: any) => (
        <div className="card" key={r.id}>
          <div className="row" style={{ alignItems: 'start' }}>
            <div>
              <span className="stars">{stars(r.rating)}</span> <span className="pill blue">{siteName(r.site)}</span> <b>{r.reviewer || 'Anonymous'}</b> <span className="muted small">{fmtDate(r.reviewed_at)}</span>
              <p style={{ whiteSpace: 'pre-wrap' }}>{r.text}</p>
            </div>
            <form action={A.updateReview} style={{ maxWidth: 260 }}>
              {hid}<input type="hidden" name="rid" value={r.id} />
              <select name="status" defaultValue={r.status}><option value="new">New</option><option value="needs_reply">Needs reply</option><option value="replied">Replied</option><option value="ignored">Ignored</option></select>
              <input name="notes" placeholder="Internal note" defaultValue={r.notes || ''} style={{ marginTop: 6 }} />
              <button className="small" style={{ marginTop: 6 }}>Update</button>
            </form>
          </div>
        </div>
      ))}
      <div className="grid g2">
        <div className="card">
          <h3>Add a review manually</h3>
          <form action={A.addReview}>
            {hid}
            <div className="row">
              <div><label>Site</label><select name="site">{Object.entries(SITES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label>Rating</label><select name="rating">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></div>
            </div>
            <label>Reviewer</label><input name="reviewer" />
            <label>Date</label><input name="date" type="date" />
            <label>Text</label><textarea name="text" />
            <p><button className="small">Add</button></p>
          </form>
        </div>
        <div className="card">
          <h3>Import reviews from CSV</h3>
          <form action={A.importReviews}>
            {hid}
            <label>Columns: site, rating, reviewer, text, date (YYYY-MM-DD)</label>
            <textarea name="csv" style={{ minHeight: 180 }} placeholder={'site,rating,reviewer,text,date\ngoogle,5,Jane D,Great service,2026-11-02'} />
            <p><button className="small">Import</button></p>
          </form>
          <p className="small muted">Google's Places API returns only a few recent reviews per call, so CSV import is the way to load history.</p>
        </div>
      </div>
    </>
  );
}

async function ToolsTab({ p }: any) {
  const base = appUrl();
  const url = `${base}/r/${p.short}`;
  const button = `<a href="${url}" target="_blank" style="display:inline-block;padding:10px 18px;background:${p.color || '#2563eb'};color:#fff;border-radius:8px;font-family:sans-serif;text-decoration:none">Review us</a>`;
  const signature = `Enjoyed working with us? Leave a review: ${url}`;
  return (
    <div className="grid g2">
      <div className="card">
        <h3>Review page link</h3>
        <pre>{url}</pre>
        <img src={`/api/qr/${p.short}`} alt="QR code" width={180} height={180} />
        <p className="small"><a href={`/api/qr/${p.short}?size=1024`} download={`${p.short}-qr.png`}>Download large QR (PNG)</a> for signs, cards and receipts.</p>
        <p className="small">Self-fill kiosk (customers type their own email or phone): <a href={`/r/${p.short}/kiosk`} target="_blank">{url}/kiosk</a></p>
      </div>
      <div className="card">
        <h3>"Review us" button for your website</h3>
        <pre>{button}</pre>
        <h3>Email signature line</h3>
        <pre>{signature}</pre>
      </div>
      <div className="card">
        <h3>Review stream widget</h3>
        <pre>{`<script src="${base}/embed.js" data-key="${p.public_key}"></script>`}</pre>
        <p className="small muted">Shows your tracked reviews and published testimonials. Add <code>data-min="4"</code> to show only 4 stars and up.</p>
        <p className="small"><a href={`/embed/${p.public_key}`} target="_blank">Preview</a></p>
      </div>
      <div className="card">
        <h3>Floating review carousel</h3>
        <pre>{`<script src="${base}/embed.js" data-key="${p.public_key}" data-mode="floating"></script>`}</pre>
        <h3>Schema markup (JSON-LD)</h3>
        <p className="small muted">Fetch ready-made review schema and paste it into a script tag of type application/ld+json:</p>
        <pre>{`${base}/api/widget/${p.public_key}`}</pre>
        <p className="small muted">Only use review schema on pages that really show those reviews.</p>
      </div>
    </div>
  );
}

async function ReportsTab({ p }: any) {
  const s = await profileStats(p.id);
  const bySite = await q(`select site, count(*)::int n from events where profile_id=$1 and type='click' group by site order by n desc`, [p.id]);
  const dist = await q(`select rating, count(*)::int n from events where profile_id=$1 and type='rating' group by rating order by rating desc`, [p.id]);
  const months = await q(
    `select to_char(date_trunc('month', reviewed_at), 'YYYY-MM') m, count(*)::int n, avg(rating)::float avg
       from reviews where profile_id=$1 group by 1 order by 1 desc limit 6`, [p.id]);
  const steps: [string, number][] = [['Requests created', s.requests], ['Messages sent', s.messagesSent], ['Page views', s.views], ['Ratings given', s.ratings], ['Clicks to review sites', s.clicks], ['Private feedback', s.feedback]];
  const max = Math.max(1, ...steps.map((x) => x[1]));
  const maxM = Math.max(1, ...months.map((m: any) => m.n));
  return (
    <>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat"><b>{s.reviewAvg ? s.reviewAvg.toFixed(1) : '-'}</b><span>Average tracked rating ({s.reviews})</span></div>
        <div className="stat"><b>{s.ratingAvg ? s.ratingAvg.toFixed(1) : '-'}</b><span>Average funnel rating</span></div>
        <div className="stat"><b>{s.requests ? Math.round((s.clicks / s.requests) * 100) : 0}%</b><span>Request to click rate</span></div>
        <div className="stat"><b>{s.feedbackOpen}</b><span>Open private feedback</span></div>
      </div>
      <div className="grid g2">
        <div className="card">
          <h3>Request funnel</h3>
          {steps.map(([label, n]) => (
            <div key={label} style={{ margin: '8px 0' }}>
              <div className="small">{label}: <b>{n}</b></div>
              <div className="bar"><i style={{ width: `${(n / max) * 100}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="card">
          <h3>Clicks by review site</h3>
          <table><tbody>{bySite.map((r: any) => <tr key={r.site}><td>{siteName(r.site)}</td><td>{r.n}</td></tr>)}{!bySite.length && <tr><td className="muted">No clicks yet.</td></tr>}</tbody></table>
          <h3 style={{ marginTop: 14 }}>Funnel ratings</h3>
          <table><tbody>{dist.map((r: any) => <tr key={r.rating}><td className="stars">{stars(r.rating)}</td><td>{r.n}</td></tr>)}{!dist.length && <tr><td className="muted">No ratings yet.</td></tr>}</tbody></table>
        </div>
        <div className="card">
          <h3>New reviews by month</h3>
          {months.map((m: any) => (
            <div key={m.m} style={{ margin: '8px 0' }}>
              <div className="small">{m.m}: <b>{m.n}</b> review(s), avg {m.avg.toFixed(1)}</div>
              <div className="bar"><i style={{ width: `${(m.n / maxM) * 100}%` }} /></div>
            </div>
          ))}
          {!months.length && <span className="muted">No reviews tracked yet.</span>}
        </div>
        <div className="card">
          <h3>Export CSV</h3>
          <p><a className="btn ghost small" href={`/api/export/${p.id}/reviews`}>Reviews</a> <a className="btn ghost small" href={`/api/export/${p.id}/feedback`}>Private feedback</a> <a className="btn ghost small" href={`/api/export/${p.id}/requests`}>Requests</a></p>
        </div>
      </div>
    </>
  );
}
