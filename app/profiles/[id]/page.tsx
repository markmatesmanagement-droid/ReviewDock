import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { q, one } from '@/lib/db';
import Shell, { Msg } from '@/components/Shell';
import * as A from '@/app/actions';
import { SITES, siteName, appUrl, stars, fmtDate } from '@/lib/util';
import { ensureTemplate, profileStats, npsBucket } from '@/lib/core';
import { PRESETS, presetOf } from '@/lib/integrations';

export const dynamic = 'force-dynamic';

const TABS: [string, string][] = [
  ['funnel', 'Review page'], ['requests', 'Requests'], ['templates', 'Templates'], ['feedback', 'Private feedback'],
  ['automations', 'Automations'], ['reviews', 'Reviews'], ['tools', 'Tools & widgets'], ['reports', 'Reports'],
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
      {tab === 'requests' && <RequestsTab p={p} hid={hid} sp={sp} />}
      {tab === 'templates' && <TemplatesTab p={p} hid={hid} />}
      {tab === 'feedback' && <FeedbackTab p={p} hid={hid} />}
      {tab === 'automations' && <AutomationsTab p={p} hid={hid} />}
      {tab === 'reviews' && <ReviewsTab p={p} hid={hid} sp={sp} />}
      {tab === 'tools' && <ToolsTab p={p} hid={hid} />}
      {tab === 'reports' && <ReportsTab p={p} sp={sp} />}
    </Shell>
  );
}

async function FunnelTab({ p, hid }: any) {
  const links = await q('select * from site_links where profile_id=$1 order by sort, id', [p.id]);
  return (
    <>
      <div className="card">
        <h2>Where customers go to review</h2>
        <p className="muted small">Every customer sees all of these links on the review page, whatever rating they give. Use the arrows to set the order they appear in.</p>
        <table>
          <tbody>
            {links.map((l: any) => (
              <tr key={l.id}>
                <td><span className="pill blue">{siteName(l.site)}</span></td>
                <td style={{ wordBreak: 'break-all' }}>{l.url}</td>
                <td style={{ width: 110, whiteSpace: 'nowrap' }}>
                  <form action={A.moveSiteLink} style={{ display: 'inline' }}>{hid}<input type="hidden" name="link_id" value={l.id} /><button name="dir" value="up" className="ghost small" aria-label="Move up">&uarr;</button></form>{' '}
                  <form action={A.moveSiteLink} style={{ display: 'inline' }}>{hid}<input type="hidden" name="link_id" value={l.id} /><button name="dir" value="down" className="ghost small" aria-label="Move down">&darr;</button></form>
                </td>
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
        <h2>Feedback settings</h2>
        <p className="muted small">Controls the rating type, what counts as a positive rating, and the extra fields on your review page.</p>
        <form action={A.saveFeedbackSettings}>
          {hid}
          <div className="grid g2">
            <div><label>Rating type</label>
              <select name="rating_type" defaultValue={p.rating_type || 'stars'}>
                <option value="stars">Stars (1 to 5)</option>
                <option value="nps">NPS (0 to 10)</option>
                <option value="thumbs">Thumbs up / down</option>
              </select></div>
            <div><label>Positive rating is this or higher (stars: 1-5, NPS: 0-10)</label>
              <input name="positive_min" type="number" min={0} max={10} defaultValue={p.positive_min ?? 4} /></div>
            <div><label>Default send method</label>
              <select name="send_method" defaultValue={p.send_method || 'email'}>
                <option value="email">Email</option><option value="sms">SMS (needs consent)</option><option value="both">Both</option>
              </select></div>
            <div><label>Remind happy customers to post publicly after (hours, 0 = off)</label>
              <input name="review_reminder_hours" type="number" min={0} max={720} defaultValue={p.review_reminder_hours ?? 4} /></div>
            <div><label>Repeat customer wait (days, 0 = off)</label>
              <input name="repeat_days" type="number" min={0} max={365} defaultValue={p.repeat_days || 0} /></div>
            <div><label>Job / order field label</label><input name="job_label" defaultValue={p.job_label || 'Order or invoice number'} /></div>
          </div>
          <p>
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="ask_phone" defaultChecked={!!p.ask_phone} /> Ask for the customer's mobile number (optional field)</label>
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="ask_job" defaultChecked={!!p.ask_job} /> Ask for a job, order or invoice number</label>
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="consent_box" defaultChecked={!!p.consent_box} /> Show a permission checkbox to post the review and use it for marketing</label>
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="show_contact" defaultChecked={!!p.show_contact} /> Show business address and phone on the review page</label>
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="copy_review" defaultChecked={p.copy_review !== false} /> Let happy customers write their review once and copy it to paste on each site</label>
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="same_tab" defaultChecked={!!p.same_tab} /> Open review sites in the same tab (default is a new tab)</label>
          </p>
          <p className="muted small">Everyone sees the public review links, whatever their rating. Unhappy customers see the private form first and the public links below it.</p>
          <p><button>Save feedback settings</button></p>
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

async function RequestsTab({ p, hid, sp }: any) {
  const search = String(sp.cq || '').trim();
  const like = `%${search.toLowerCase()}%`;
  const contacts = await q(
    `select c.*, (select count(*)::int from requests r where r.contact_id=c.id) as reqs,
        (select r.source from requests r where r.contact_id=c.id order by r.created_at desc limit 1) as source,
        (select e.rating from events e join requests r on r.id=e.request_id where r.contact_id=c.id and e.type='rating' order by e.created_at desc limit 1) as last_rating
       from contacts c where c.profile_id=$1
        and ($2='' or lower(coalesce(c.name,'')||' '||coalesce(c.email,'')||' '||coalesce(c.phone,'')||' '||coalesce(c.employee,'')||' '||coalesce(c.service,'')) like $3)
       order by c.created_at desc limit 200`, [p.id, search, like]);
  const staff = await q('select * from staff where profile_id=$1 order by name', [p.id]);
  const recent = await q(
    `select r.id, r.status, r.token, r.created_at, c.name, c.email, c.phone,
        r.employee, r.service,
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
          </div>
          <div className="row">
            <div><label>Employee (optional)</label><input name="employee" list="staff-list" /></div>
            <div><label>Service (optional)</label><input name="service" /></div>
          </div>
          <datalist id="staff-list">{staff.filter((x: any) => x.active).map((x: any) => <option key={x.id} value={x.name} />)}</datalist>
          <div className="row">
            <div><label>Job / order ID (optional)</label><input name="job_id" /></div>
            <div><label>Notes (only you see them)</label><input name="notes" /></div>
            <div className="auto"><label>Send now</label><input type="checkbox" name="send_now" /></div>
            <div className="auto"><button>Add</button></div>
          </div>
        </form>
        <p className="muted small" style={{ marginTop: 10 }}>
          Staff form (no login needed, share with your team): <a href={`/staff/${p.public_key}`} target="_blank">{appUrl()}/staff/{p.public_key}</a>
        </p>
        <details style={{ marginTop: 12 }}>
          <summary className="small">Bulk import from CSV</summary>
          <form action={A.importContacts}>
            {hid}
            <label>Columns: name, email, phone, tags, sms_opt_in (yes/no), job_id, notes, employee, service</label>
            <textarea name="csv" placeholder={'name,email,phone,tags,sms_opt_in\nJane Doe,jane@example.com,+15551234567,vip,yes'} />
            <p><button className="small">Import</button></p>
          </form>
        </details>
      </div>
      <div className="card">
        <h2>Staff</h2>
        <p className="muted small">Name the employee who served a customer and use <code>{'{{employee}}'}</code> in your email. Employees you type on an invite are added here automatically.</p>
        <table><tbody>
          {staff.map((x: any) => (
            <tr key={x.id}><td>{x.name}</td><td className="muted">{x.department || ''}</td>
              <td style={{ width: 90 }}><form action={A.removeStaff}>{hid}<input type="hidden" name="staff_id" value={x.id} /><button className="ghost small">Remove</button></form></td></tr>
          ))}
          {!staff.length && <tr><td className="muted">No staff yet.</td></tr>}
        </tbody></table>
        <form action={A.addStaff}>
          {hid}
          <div className="row">
            <div><label>Name</label><input name="name" required /></div>
            <div><label>Department (optional)</label><input name="department" /></div>
            <div className="auto"><button>Add staff</button></div>
          </div>
        </form>
      </div>
      <div className="card">
        <h2>Send review requests</h2>
        <form method="get" className="row" style={{ marginBottom: 8 }}>
          <input type="hidden" name="tab" value="requests" />
          <div><input name="cq" defaultValue={search} placeholder="Search customers by name, email, mobile, employee or service" /></div>
          <div className="auto"><button className="ghost small">Search</button></div>
        </form>
        <form>
          {hid}
          <div className="row">
            <div className="auto"><label>Channel</label><select name="channel"><option value="email">Email drip</option><option value="sms">SMS drip (needs consent)</option></select></div>
            <div className="auto"><button formAction={A.sendRequests}>Send to selected</button></div>
            <div className="auto"><button name="scope" value="all" formAction={A.sendRequests} className="ghost">Send to all new contacts</button></div>
          </div>
          <table style={{ marginTop: 10 }}>
            <thead><tr><th></th><th>Name</th><th>Email</th><th>Mobile</th><th>Employee</th><th>Source</th><th>Last rating</th><th>Requests</th><th></th></tr></thead>
            <tbody>
              {contacts.map((c: any) => (
                <tr key={c.id}>
                  <td><input type="checkbox" name="contact" value={c.id} disabled={c.opted_out} /></td>
                  <td>{c.name}{c.opted_out && <> <span className="pill bad">unsubscribed</span></>}</td>
                  <td>{c.email}</td>
                  <td>{c.phone} {c.phone && (c.sms_opt_in ? <span className="pill good">SMS ok</span> : <span className="pill">no SMS consent</span>)}</td>
                  <td>{c.employee || '-'}</td>
                  <td>{c.source || '-'}</td>
                  <td>{c.last_rating ?? '-'}</td>
                  <td>{c.reqs}</td>
                  <td><button formAction={A.deleteContact} name="contact_id" value={c.id} className="ghost small">Delete</button></td>
                </tr>
              ))}
              {!contacts.length && <tr><td colSpan={9} className="muted">{search ? 'No customers match your search.' : 'No contacts yet.'}</td></tr>}
            </tbody>
          </table>
        </form>
      </div>
      <div className="card">
        <h2>Recent requests</h2>
        <table>
          <thead><tr><th>Customer</th><th>Employee</th><th>Service</th><th>Status</th><th>Messages sent</th><th>Customer actions</th><th>Created</th><th>Tracking link</th></tr></thead>
          <tbody>
            {recent.map((r: any) => (
              <tr key={r.id}>
                <td>{r.name || r.email || r.phone}</td>
                <td>{r.employee || '-'}</td><td>{r.service || '-'}</td>
                <td><span className={`pill ${r.status === 'complete' ? 'good' : r.status === 'active' ? 'blue' : ''}`}>{r.status}</span></td>
                <td>{r.sent}/{r.total}</td><td>{r.acts || '-'}</td><td>{fmtDate(r.created_at)}</td>
                <td><a href={`/r/${p.short}?t=${r.token}`} target="_blank">open</a></td>
              </tr>
            ))}
            {!recent.length && <tr><td colSpan={8} className="muted">Nothing sent yet.</td></tr>}
          </tbody>
        </table>
        <p className="small muted">Without RESEND_API_KEY or Twilio keys, messages are logged in the database instead of delivered. The drip stops as soon as the customer rates, clicks or leaves feedback.</p>
      </div>
    </>
  );
}

async function TemplatesTab({ p, hid }: any) {
  const win = (from: string, to: string) => q(
    `select count(*) filter (where m.status='sent')::int sent, count(m.opened_at)::int opened, count(m.clicked_at)::int clicked
       from messages m join requests r on r.id=m.request_id
      where r.profile_id=$1 and m.channel='email' and m.sent_at >= now() - $2::interval and m.sent_at < now() - $3::interval`, [p.id, from, to]);
  const hrs = (from: string, to: string) => q(
    `select avg(extract(epoch from (x.t - r.created_at))/3600)::float h from requests r
       join lateral (select min(e.created_at) t from events e where e.request_id=r.id and e.type='click') x on x.t is not null
      where r.profile_id=$1 and r.created_at >= now() - $2::interval and r.created_at < now() - $3::interval`, [p.id, from, to]);
  const [[cur], [prev], [hCur], [hPrev]] = await Promise.all([win('7 days', '0 seconds'), win('14 days', '7 days'), hrs('7 days', '0 seconds'), hrs('14 days', '7 days')]);
  const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
  const delta = (now: number, was: number, unit = '%', lowerBetter = false) => {
    const d = now - was;
    if (!Math.round(d * 10)) return <span className="muted small">no change vs previous 7 days</span>;
    const good = lowerBetter ? d < 0 : d > 0;
    return <span className={`small ${good ? '' : 'muted'}`} style={{ color: good ? 'var(--good, #15803d)' : undefined }}>{d > 0 ? '+' : ''}{d.toFixed(1)}{unit} vs previous 7 days</span>;
  };
  const stepStats = await q(
    `select m.step, count(*) filter (where m.status='sent')::int sent, count(m.opened_at)::int opened, count(m.clicked_at)::int clicked
       from messages m join requests r on r.id=m.request_id where r.profile_id=$1 and m.channel='email' and m.kind='drip' group by m.step order by m.step`, [p.id]);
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
  const openNow = pct(cur.opened, cur.sent), openWas = pct(prev.opened, prev.sent);
  const clickNow = pct(cur.clicked, cur.sent), clickWas = pct(prev.clicked, prev.sent);
  return (
    <>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat"><b>{openNow.toFixed(0)}%</b><span>Open rate, last 7 days</span><div>{delta(openNow, openWas)}</div></div>
        <div className="stat"><b>{clickNow.toFixed(0)}%</b><span>Click rate, last 7 days</span><div>{delta(clickNow, clickWas)}</div></div>
        <div className="stat"><b>{hCur?.h != null ? hCur.h.toFixed(1) : '-'}</b><span>Avg hours to review click</span><div>{hCur?.h != null && hPrev?.h != null ? delta(hCur.h, hPrev.h, 'h', true) : <span className="muted small">no earlier data</span>}</div></div>
        <div className="stat"><b>{cur.sent}</b><span>Emails sent, last 7 days</span><div>{delta(cur.sent, prev.sent, '', false)}</div></div>
      </div>
      <div className="card">
        <h2>Automation results by step</h2>
        <table>
          <thead><tr><th>Email step</th><th>Sent</th><th>Opened</th><th>Clicked</th></tr></thead>
          <tbody>
            {stepStats.map((x: any) => (
              <tr key={x.step}><td>Step {x.step + 1}</td><td>{x.sent}</td>
                <td>{x.opened} ({x.sent ? Math.round((x.opened / x.sent) * 100) : 0}%)</td>
                <td>{x.clicked} ({x.sent ? Math.round((x.clicked / x.sent) * 100) : 0}%)</td></tr>
            ))}
            {!stepStats.length && <tr><td colSpan={4} className="muted">No emails sent yet.</td></tr>}
          </tbody>
        </table>
        <p className="small muted">Opens are counted when the email's tiny image loads, so they are a good estimate and not exact. A click is counted when the customer opens the review page from the email.</p>
      </div>
      <div className="card">
        <h2>Email drip</h2>
        <p className="small muted">Variables: <code>{'{{first_name}}'}</code> <code>{'{{business}}'}</code> <code>{'{{link}}'}</code> <code>{'{{employee}}'}</code> <code>{'{{service}}'}</code>. The link is shown as a button in the email. Leave a step's message empty to remove it. An unsubscribe link is added to every email automatically.</p>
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
              <span className="stars">{f.rating ? stars(f.rating) : ''}</span> <b>{f.name || 'Anonymous'}</b> <span className="muted small">{f.email || f.cemail || ''}{f.phone ? ` · ${f.phone}` : ''}{f.job_id ? ` · Job ${f.job_id}` : ''} · {fmtDate(f.created_at)}</span>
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

async function ToolsTab({ p, hid }: any) {
  const base = appUrl();
  const qrs = await q(
    `select c.*, (select count(*)::int from events e where e.qr_id=c.id and e.type='scan') as scans from qr_codes c where c.profile_id=$1 order by c.created_at desc`, [p.id]);
  const staff = await q('select name from staff where profile_id=$1 and active order by name', [p.id]);
  const kf = { first_name: 'optional', last_name: 'off', email: 'optional', sms: 'optional', ...(p.kiosk_fields || {}) } as Record<string, string>;
  const kioskUrl = `${base}/r/${p.short}/kiosk${p.kiosk_private ? `?k=${p.kiosk_key}` : ''}`;
  const modeSel = (name: string, v: string) => (
    <select name={name} defaultValue={v}><option value="off">Hide</option><option value="optional">Optional</option><option value="required">Required</option></select>
  );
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
        <p className="small">Self-fill kiosk (customers type their own details): <a href={kioskUrl} target="_blank">{kioskUrl}</a></p>
      </div>
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <h3>QR codes for departments and employees</h3>
        <p className="muted small">Each code opens your review page and counts scans, ratings and clicks for that department or person. Print one per desk or team.</p>
        <table>
          <thead><tr><th>Label</th><th>Department</th><th>Employee</th><th>Scans</th><th>Download</th><th></th></tr></thead>
          <tbody>
            {qrs.map((c: any) => (
              <tr key={c.id}>
                <td><img src={`/api/qrcode/${c.code}`} alt="" width={56} height={56} style={{ verticalAlign: 'middle', marginRight: 8 }} />{c.label}</td>
                <td>{c.department || '-'}</td><td>{c.employee || '-'}</td><td>{c.scans}</td>
                <td className="small"><a href={`/api/qrcode/${c.code}?size=1024&dl=1`}>PNG</a> · <a href={`/api/qrcode/${c.code}?fmt=svg&dl=1`}>SVG</a></td>
                <td><form action={A.deleteQr}>{hid}<input type="hidden" name="qr_id" value={c.id} /><button className="ghost small">Delete</button></form></td>
              </tr>
            ))}
            {!qrs.length && <tr><td colSpan={6} className="muted">No QR codes yet.</td></tr>}
          </tbody>
        </table>
        <form action={A.createQr}>
          {hid}
          <div className="row">
            <div><label>Label</label><input name="label" placeholder="Front desk" /></div>
            <div><label>Department</label><input name="department" /></div>
            <div><label>Employee</label><input name="employee" list="qr-staff" /></div>
            <div className="auto"><button>Create QR code</button></div>
          </div>
          <datalist id="qr-staff">{staff.map((x: any) => <option key={x.name} value={x.name} />)}</datalist>
        </form>
      </div>
      <div className="card">
        <h3>Kiosk settings</h3>
        <form action={A.saveKiosk}>
          {hid}
          <div className="grid g2">
            <div><label>First name</label>{modeSel('k_first', kf.first_name)}</div>
            <div><label>Last name</label>{modeSel('k_last', kf.last_name)}</div>
            <div><label>Email</label>{modeSel('k_email', kf.email)}</div>
            <div><label>Mobile</label>{modeSel('k_sms', kf.sms)}</div>
          </div>
          <label>Offer shown on the kiosk (optional)</label>
          <input name="kiosk_offer" defaultValue={p.kiosk_offer || ''} placeholder="Review us and get 10% off your next visit" />
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="kiosk_private" defaultChecked={!!p.kiosk_private} /> Private kiosk: only the link with the secret key opens it</label>
          <p><button className="small">Save kiosk settings</button></p>
        </form>
        <form action={A.regenKiosk}>{hid}<button className="ghost small">Regenerate kiosk link</button></form>
        <p className="small muted">Regenerating changes the secret key. When the kiosk is private, the old link stops working.</p>
      </div>
      <div className="card">
        <h3>Notifications</h3>
        <form action={A.saveNotifications}>
          {hid}
          <label>Send alerts and summaries to</label><input name="notify_email" type="email" defaultValue={p.notify_email || ''} placeholder="you@yourbusiness.com" />
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="notify_instant" defaultChecked={!!p.notify_instant} /> Instant alert for new private feedback and low ratings (stars 1 to 3, NPS 0 to 6)</label>
          <label>Summary email</label>
          <select name="notify_summary" defaultValue={p.notify_summary || 'off'}>
            <option value="off">Off</option><option value="daily">Daily</option><option value="weekly">Weekly (Mondays)</option><option value="monthly">Monthly (1st)</option>
          </select>
          <p><button className="small">Save notifications</button></p>
        </form>
        <p className="small muted">Summaries go out when the scheduler runs. Without RESEND_API_KEY, notifications are recorded in the database instead of delivered.</p>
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

async function ReportsTab({ p, sp }: any) {
  const s = await profileStats(p.id);
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const qrRep = await q(
    `select c.label, c.department, c.employee,
        count(*) filter (where e.type='scan')::int scans, count(*) filter (where e.type='view')::int views,
        count(*) filter (where e.type='rating')::int ratings, count(*) filter (where e.type='click')::int clicks
       from qr_codes c left join events e on e.qr_id=c.id and e.created_at > now() - ($2 || ' days')::interval
      where c.profile_id=$1 group by c.id order by scans desc, c.label`, [p.id, String(days)]);
  const byEmp = await q(
    `select r.employee, count(*)::int reqs,
        (select count(*)::int from events e join requests r2 on r2.id=e.request_id where r2.profile_id=$1 and r2.employee=r.employee and e.type='rating') ratings,
        (select avg(e.rating)::float from events e join requests r2 on r2.id=e.request_id where r2.profile_id=$1 and r2.employee=r.employee and e.type='rating') avg,
        (select count(*)::int from events e join requests r2 on r2.id=e.request_id where r2.profile_id=$1 and r2.employee=r.employee and e.type='click') clicks
       from requests r where r.profile_id=$1 and r.employee is not null group by r.employee order by reqs desc`, [p.id]);
  const split = await one(
    `select count(*)::int n, count(*) filter (where rating>=4)::int pos, count(*) filter (where rating=3)::int neu, count(*) filter (where rating<=2)::int neg,
            count(*) filter (where status='replied')::int replied from reviews where profile_id=$1`, [p.id]);
  const autoM = await q(
    `with m as (select to_char(date_trunc('month', coalesce(m.sent_at, m.due_at)), 'YYYY-MM') mo, m.status, m.opened_at, m.clicked_at
                  from messages m join requests r on r.id=m.request_id where r.profile_id=$1 and m.channel='email' and m.kind='drip')
     select mo, count(*) filter (where status='sent')::int sent, count(opened_at)::int opened, count(clicked_at)::int clicked from m group by mo order by mo desc limit 6`, [p.id]);
  const pctOf = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const bySite = await q(`select site, count(*)::int n from events where profile_id=$1 and type='click' group by site order by n desc`, [p.id]);
  const dist = await q(`select rating, count(*)::int n from events where profile_id=$1 and type='rating' group by rating order by rating desc`, [p.id]);
  const months = await q(
    `select to_char(date_trunc('month', reviewed_at), 'YYYY-MM') m, count(*)::int n, avg(rating)::float avg
       from reviews where profile_id=$1 group by 1 order by 1 desc limit 6`, [p.id]);
  const rtype = p.rating_type || 'stars';
  const rr = await q(`select to_char(date_trunc('month', created_at), 'YYYY-MM') m, rating from events where profile_id=$1 and type='rating' and rating is not null`, [p.id]);
  const nb: any = { promoter: 0, passive: 0, detractor: 0 };
  const byMonth: Record<string, any> = {};
  for (const r of rr) {
    const b = npsBucket(rtype, r.rating);
    nb[b]++;
    (byMonth[r.m] ||= { promoter: 0, passive: 0, detractor: 0 })[b]++;
  }
  const nTot = nb.promoter + nb.passive + nb.detractor;
  const nps = nTot ? Math.round(((nb.promoter - nb.detractor) / nTot) * 100) : 0;
  const npsMonths = Object.entries(byMonth).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 6).map(([m, v]: any) => {
    const t = v.promoter + v.passive + v.detractor;
    return { m, t, score: Math.round(((v.promoter - v.detractor) / t) * 100) };
  });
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
          <table><tbody>{dist.map((r: any) => <tr key={r.rating}><td className="stars">{rtype === 'nps' ? `${r.rating} / 10` : stars(r.rating)}</td><td>{r.n}</td></tr>)}{!dist.length && <tr><td className="muted">No ratings yet.</td></tr>}</tbody></table>
        </div>
        <div className="card">
          <h3>Net Promoter Score</h3>
          <div style={{ fontSize: 34, fontWeight: 800 }}>{nTot ? nps : '-'}</div>
          <div className="small muted">Promoters minus detractors, from {nTot} funnel rating(s). {rtype === 'nps' ? 'Promoters 9-10, passives 7-8, detractors 0-6.' : rtype === 'thumbs' ? 'Thumbs up counts as promoter, down as detractor.' : 'Promoters 5 stars, passives 4, detractors 1-3.'}</div>
          <table style={{ marginTop: 8 }}><tbody>
            <tr><td><span className="pill good">Promoters</span></td><td>{nb.promoter}</td><td>{nTot ? Math.round((nb.promoter / nTot) * 100) : 0}%</td></tr>
            <tr><td><span className="pill blue">Passives</span></td><td>{nb.passive}</td><td>{nTot ? Math.round((nb.passive / nTot) * 100) : 0}%</td></tr>
            <tr><td><span className="pill bad">Detractors</span></td><td>{nb.detractor}</td><td>{nTot ? Math.round((nb.detractor / nTot) * 100) : 0}%</td></tr>
          </tbody></table>
          {npsMonths.length > 0 && <><h3 style={{ marginTop: 14 }}>Month by month</h3>
            <table><tbody>{npsMonths.map((m) => <tr key={m.m}><td>{m.m}</td><td>{m.t} rating(s)</td><td><b>{m.score}</b></td></tr>)}</tbody></table></>}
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
          <h3>Review quality</h3>
          <table><tbody>
            <tr><td><span className="pill good">Positive (4-5)</span></td><td>{split.pos}</td><td>{pctOf(split.pos, split.n)}%</td></tr>
            <tr><td><span className="pill blue">Neutral (3)</span></td><td>{split.neu}</td><td>{pctOf(split.neu, split.n)}%</td></tr>
            <tr><td><span className="pill bad">Negative (1-2)</span></td><td>{split.neg}</td><td>{pctOf(split.neg, split.n)}%</td></tr>
            <tr><td>Replied</td><td>{split.replied}</td><td>{pctOf(split.replied, split.n)}%</td></tr>
          </tbody></table>
          {!split.n && <p className="muted small">No tracked reviews yet.</p>}
        </div>
        <div className="card">
          <h3>Automation by month</h3>
          <table>
            <thead><tr><th>Month</th><th>Sent</th><th>Opened</th><th>Clicked</th></tr></thead>
            <tbody>
              {autoM.map((m: any) => <tr key={m.mo}><td>{m.mo}</td><td>{m.sent}</td><td>{m.opened} ({pctOf(m.opened, m.sent)}%)</td><td>{m.clicked} ({pctOf(m.clicked, m.sent)}%)</td></tr>)}
              {!autoM.length && <tr><td colSpan={4} className="muted">No emails sent yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>Results by employee</h3>
          <table>
            <thead><tr><th>Employee</th><th>Requests</th><th>Ratings</th><th>Avg</th><th>Clicks</th></tr></thead>
            <tbody>
              {byEmp.map((e: any) => <tr key={e.employee}><td>{e.employee}</td><td>{e.reqs}</td><td>{e.ratings}</td><td>{e.avg ? e.avg.toFixed(1) : '-'}</td><td>{e.clicks}</td></tr>)}
              {!byEmp.length && <tr><td colSpan={5} className="muted">Add an employee on an invite to see results here.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>QR code report</h3>
          <p className="small">Show: {[7, 30, 90].map((d) => <span key={d}> <Link href={`/profiles/${p.id}?tab=reports&days=${d}`} style={d === days ? { fontWeight: 700 } : undefined}>{d} days</Link> </span>)}</p>
          <table>
            <thead><tr><th>Code</th><th>Scans</th><th>Page views</th><th>Ratings</th><th>Redirects to review sites</th></tr></thead>
            <tbody>
              {qrRep.map((c: any, i: number) => <tr key={i}><td>{c.label}{c.employee ? ` (${c.employee})` : c.department ? ` (${c.department})` : ''}</td><td>{c.scans}</td><td>{c.views}</td><td>{c.ratings}</td><td>{c.clicks}</td></tr>)}
              {!qrRep.length && <tr><td colSpan={5} className="muted">No QR codes yet. Create them on the Tools tab.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>Export CSV</h3>
          <p><a className="btn ghost small" href={`/api/export/${p.id}/reviews`}>Reviews</a> <a className="btn ghost small" href={`/api/export/${p.id}/feedback`}>Private feedback</a> <a className="btn ghost small" href={`/api/export/${p.id}/requests`}>Requests</a></p>
        </div>
      </div>
    </>
  );
}


async function AutomationsTab({ p, hid }: any) {
  const base = appUrl();
  const autos = await q(
    `select a.*, (select count(*)::int from automation_runs r where r.automation_id=a.id and r.status='sent') sent
       from automations a where a.profile_id=$1 order by a.created_at desc`, [p.id]);
  const runs = await q(
    `select r.*, a.name from automation_runs r join automations a on a.id=r.automation_id where a.profile_id=$1 order by r.created_at desc limit 15`, [p.id]);
  return (
    <>
      <div className="card">
        <h2>Automations</h2>
        <p className="muted small">Connect your CRM, shop or project tool. When a lead is updated, a task is completed or an order is fulfilled, it calls the webhook URL of an automation. The customer is added and gets the review email, followed by your follow-up emails (set on the Templates tab) until they rate, click or leave feedback.</p>
        <p className="small">Works with {PRESETS.map((x) => x.label).join(', ')}.</p>
      </div>
      {autos.map((a: any) => {
        const pr = presetOf(a.source);
        const url = `${base}/api/hooks/${a.token}`;
        return (
          <div className="card" key={a.id}>
            <div className="row" style={{ alignItems: 'start' }}>
              <div>
                <h3 style={{ margin: 0 }}>{a.name} <span className={`pill ${a.enabled ? 'good' : ''}`}>{a.enabled ? 'on' : 'off'}</span> <span className="pill blue">{pr.label}</span></h3>
                <div className="muted small">{a.event ? `Trigger: ${a.event}. ` : ''}{a.delay_hours > 0 ? `Waits ${a.delay_hours}h. ` : 'Sends right away. '}{a.followups ? 'Follow-up emails on. ' : 'No follow-ups. '}Skips customers asked in the last {a.dedupe_days} days. {a.sent} sent so far.</div>
              </div>
              <div className="auto" style={{ display: 'flex', gap: 6 }}>
                <form action={A.toggleAutomation}>{hid}<input type="hidden" name="aid" value={a.id} /><button className="ghost small">{a.enabled ? 'Turn off' : 'Turn on'}</button></form>
                <form action={A.deleteAutomation}>{hid}<input type="hidden" name="aid" value={a.id} /><button className="ghost small">Delete</button></form>
              </div>
            </div>
            <label>Webhook URL (paste into {pr.label}; keep it private)</label>
            <pre style={{ wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>{url}</pre>
            <details>
              <summary className="small">How to connect {pr.label}</summary>
              <ol className="small">{pr.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
              {pr.note && <p className="small muted">{pr.note}</p>}
              {a.match_field && <p className="small muted">Filter: only runs when <code>{a.match_field}</code> is one of: {a.match_value}.</p>}
            </details>
            <form action={A.testAutomation} className="row" style={{ marginTop: 8 }}>
              {hid}<input type="hidden" name="aid" value={a.id} />
              <div><input name="email" type="email" placeholder="Send a test review request to this email" /></div>
              <div className="auto"><button className="small">Send test</button></div>
            </form>
          </div>
        );
      })}
      <div className="card">
        <h3>New automation</h3>
        <form action={A.createAutomation}>
          {hid}
          <div className="grid g2">
            <div><label>Name</label><input name="name" placeholder="Shopify orders fulfilled" /></div>
            <div><label>Connect to</label>
              <select name="source">{PRESETS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></div>
            <div><label>Triggered when (a note for you)</label>
              <input name="event" list="events" placeholder="Order fulfilled, Task completed, Lead updated..." />
              <datalist id="events">{Array.from(new Set(PRESETS.flatMap((x) => x.events))).map((e) => <option key={e} value={e} />)}</datalist></div>
            <div><label>Wait before the first email (hours)</label><input name="delay_hours" type="number" min={0} max={720} defaultValue={0} /></div>
            <div><label>Only run when this field ... (optional)</label><input name="match_field" placeholder="status" /></div>
            <div><label>... is one of (comma separated)</label><input name="match_value" placeholder="complete, closed" /></div>
            <div><label>Do not ask the same person again for (days)</label><input name="dedupe_days" type="number" min={0} max={365} defaultValue={30} /></div>
          </div>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="followups" defaultChecked /> Send follow-up emails if the customer does not respond</label>
          <p><button>Create automation</button></p>
        </form>
      </div>
      <div className="card">
        <h3>Recent activity</h3>
        <table>
          <thead><tr><th>When</th><th>Automation</th><th>Result</th><th>Details</th></tr></thead>
          <tbody>
            {runs.map((r: any) => (
              <tr key={r.id}><td>{fmtDate(r.created_at)}</td><td>{r.name}</td>
                <td><span className={`pill ${r.status === 'sent' ? 'good' : r.status === 'failed' ? 'bad' : ''}`}>{r.status}</span></td><td>{r.detail}</td></tr>
            ))}
            {!runs.length && <tr><td colSpan={4} className="muted">Nothing has triggered yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
