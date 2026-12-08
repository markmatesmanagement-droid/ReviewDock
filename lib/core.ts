import { q, one } from './db';
import { sendEmail, sendSms } from './mail';
import { appUrl, token, fill, DEFAULT_STEPS, DEFAULT_SMS } from './util';

export async function ensureTemplate(profileId: string, channel: 'email' | 'sms') {
  let t = await one('select * from templates where profile_id = $1 and channel = $2 order by name limit 1', [profileId, channel]);
  if (!t) {
    const steps = channel === 'email' ? DEFAULT_STEPS : DEFAULT_SMS;
    t = await one(
      `insert into templates (profile_id, channel, name, steps) values ($1,$2,$3,$4::jsonb) returning *`,
      [profileId, channel, channel === 'email' ? 'Email drip' : 'SMS drip', JSON.stringify(steps)]);
  }
  return t;
}

function firstName(n?: string) {
  return (n || '').trim().split(/\s+/)[0] || 'there';
}

// Creates a request per contact and schedules one message per template step.
export async function createRequests(profileId: string, contactIds: string[], channel: 'email' | 'sms', source = 'manual') {
  const profile = await one('select * from profiles where id = $1', [profileId]);
  const tpl = await ensureTemplate(profileId, channel);
  const steps: any[] = tpl.steps || [];
  let created = 0, skipped = 0;
  for (const cid of contactIds) {
    const c = await one('select * from contacts where id = $1 and profile_id = $2', [cid, profileId]);
    if (!c || c.opted_out) { skipped++; continue; }
    if (channel === 'email' && !c.email) { skipped++; continue; }
    if (channel === 'sms' && (!c.phone || !c.sms_opt_in)) { skipped++; continue; }
    const tok = token(12);
    const r = await one(
      `insert into requests (profile_id, contact_id, template_id, token, source) values ($1,$2,$3,$4,$5) returning id`,
      [profileId, cid, tpl.id, tok, source]);
    const link = `${appUrl()}/r/${profile.short}?t=${tok}`;
    const vars = { first_name: firstName(c.name), business: profile.name, link, unsubscribe: `${appUrl()}/u/${c.unsub_token}` };
    let i = 0;
    for (const s of steps) {
      let body = fill(s.body || '', vars);
      if (channel === 'email') body += `\n\n--\nTo stop receiving these emails: ${vars.unsubscribe}`;
      await q(
        `insert into messages (request_id, step, channel, subject, body, due_at)
         values ($1,$2,$3,$4,$5, now() + ($6 || ' hours')::interval)`,
        [r.id, i++, channel, fill(s.subject || '', vars), body, String(Number(s.delay_hours) || 0)]);
    }
    created++;
  }
  return { created, skipped };
}

// Sends every due message. Called by the cron route and the dashboard button.
export async function tick() {
  const due = await q(
    `select m.*, r.status as rstatus, r.profile_id, c.email, c.phone, c.opted_out, c.sms_opt_in,
            o.from_name, o.from_email, p.name as business
       from messages m
       join requests r on r.id = m.request_id
       join contacts c on c.id = r.contact_id
       join profiles p on p.id = r.profile_id
       join orgs o on o.id = p.org_id
      where m.status = 'pending' and m.due_at <= now()
      order by m.due_at limit 100`);
  let sent = 0, skipped = 0, failed = 0;
  for (const m of due) {
    if (m.rstatus === 'complete' || m.opted_out || (m.channel === 'sms' && !m.sms_opt_in)) {
      await q(`update messages set status='skipped' where id=$1`, [m.id]);
      skipped++; continue;
    }
    let res: any;
    try {
      if (m.channel === 'email') {
        const from = m.from_email ? `${m.from_name || m.business} <${m.from_email}>` : undefined;
        res = await sendEmail({ to: m.email, subject: m.subject, text: m.body, from });
      } else res = await sendSms({ to: m.phone, text: m.body });
    } catch (e: any) { res = { ok: false, provider: m.channel, detail: String(e?.message || e) }; }
    await q(`update messages set status=$2, provider=$3, detail=$4, sent_at=now() where id=$1`,
      [m.id, res.ok ? 'sent' : 'failed', res.provider, res.detail]);
    if (res.ok) {
      sent++;
      const left = await one(`select count(*)::int as n from messages where request_id=$1 and status='pending'`, [m.request_id]);
      await q(`update requests set status=$2 where id=$1 and status <> 'complete'`, [m.request_id, left.n ? 'active' : 'complete']);
    } else failed++;
  }
  return { due: due.length, sent, skipped, failed };
}

// Records a funnel event; customer engagement stops further reminders.
export async function recordEvent(profileId: string, tok: string | null | undefined, type: string, site?: string, rating?: number) {
  let reqId: string | null = null;
  if (tok) {
    const r = await one('select id from requests where token = $1 and profile_id = $2', [tok, profileId]);
    reqId = r?.id || null;
  }
  await q('insert into events (profile_id, request_id, type, site, rating) values ($1,$2,$3,$4,$5)',
    [profileId, reqId, type, site || null, rating ?? null]);
  if (reqId && ['rating', 'click', 'feedback'].includes(type)) {
    await q(`update requests set status='complete' where id=$1`, [reqId]);
    await q(`update messages set status='skipped' where request_id=$1 and status='pending'`, [reqId]);
  }
  return reqId;
}

export async function profileStats(profileId: string) {
  const [req, msg, ev, fb, rv] = await Promise.all([
    one(`select count(*)::int total, count(*) filter (where status='complete')::int complete from requests where profile_id=$1`, [profileId]),
    one(`select count(*) filter (where m.status='sent')::int sent from messages m join requests r on r.id=m.request_id where r.profile_id=$1`, [profileId]),
    q(`select type, count(*)::int n, avg(rating)::float avg from events where profile_id=$1 group by type`, [profileId]),
    one(`select count(*)::int total, count(*) filter (where status='new')::int open from feedback where profile_id=$1`, [profileId]),
    one(`select count(*)::int total, coalesce(avg(rating),0)::float avg from reviews where profile_id=$1`, [profileId]),
  ]);
  const e: any = Object.fromEntries(ev.map((x: any) => [x.type, x]));
  return {
    requests: req.total, completed: req.complete, messagesSent: msg.sent,
    views: e.view?.n || 0, ratings: e.rating?.n || 0, ratingAvg: e.rating?.avg || 0, clicks: e.click?.n || 0,
    feedback: fb.total, feedbackOpen: fb.open, reviews: rv.total, reviewAvg: rv.avg,
  };
}

// Pulls up to 5 recent Google reviews through the Places API (v1) when configured.
export async function syncGoogle(profileId: string) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  const p = await one('select place_id from profiles where id=$1', [profileId]);
  if (!key) return { ok: false, msg: 'Set GOOGLE_PLACES_API_KEY to enable Google sync.' };
  if (!p?.place_id) return { ok: false, msg: 'Add a Google Place ID to this profile first.' };
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(p.place_id)}`, {
    headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'reviews,rating,userRatingCount' },
  });
  if (!res.ok) return { ok: false, msg: `Google returned ${res.status}: ${(await res.text()).slice(0, 200)}` };
  const data: any = await res.json();
  let added = 0;
  for (const r of data.reviews || []) {
    const rows = await q(
      `insert into reviews (profile_id, site, external_id, rating, reviewer, text, reviewed_at)
       values ($1,'google',$2,$3,$4,$5,$6) on conflict (profile_id, site, external_id) do nothing returning id`,
      [profileId, r.name, r.rating, r.authorAttribution?.displayName || null, r.text?.text || r.originalText?.text || null,
        (r.publishTime || new Date().toISOString()).slice(0, 10)]);
    added += rows.length;
  }
  return { ok: true, msg: `Added ${added} new review(s). Google shows at most 5 per call; use CSV import for the rest.`, rating: data.rating, count: data.userRatingCount };
}

export async function googleScan(business: string, city: string) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return null;
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'X-Goog-Api-Key': key, 'Content-Type': 'application/json',
      'X-Goog-FieldMask': 'places.id,places.displayName,places.rating,places.userRatingCount,places.formattedAddress',
    },
    body: JSON.stringify({ textQuery: `${business} ${city}`.trim(), pageSize: 1 }),
  });
  if (!res.ok) return { error: `Google returned ${res.status}` };
  const d: any = await res.json();
  const pl = d.places?.[0];
  if (!pl) return { error: 'No Google listing found.' };
  return { id: pl.id, name: pl.displayName?.text, rating: pl.rating, count: pl.userRatingCount, address: pl.formattedAddress };
}
