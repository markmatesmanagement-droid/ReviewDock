import { q, one } from './db';
import crypto from 'crypto';
import { sendEmail, sendSms, renderEmailHtml } from './mail';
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
      `insert into requests (profile_id, contact_id, template_id, token, source, employee, service) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [profileId, cid, tpl.id, tok, source, c.employee || null, c.service || null]);
    let i = 0;
    for (const s of steps) {
      const mid = crypto.randomUUID();
      // Each message carries its own id in the link so opens and clicks are counted per step.
      const link = `${appUrl()}/r/${profile.short}?t=${tok}&m=${mid}`;
      const vars = {
        first_name: firstName(c.name), business: profile.name, link, unsubscribe: `${appUrl()}/u/${c.unsub_token}`,
        employee: c.employee || '', service: c.service || '',
      };
      let body = fill(s.body || '', vars);
      if (channel === 'email') body += `\n\n--\nTo stop receiving these emails: ${vars.unsubscribe}`;
      await q(
        `insert into messages (id, request_id, step, channel, subject, body, due_at)
         values ($1,$2,$3,$4,$5,$6, now() + ($7 || ' hours')::interval)`,
        [mid, r.id, i++, channel, fill(s.subject || '', vars), body, String(Number(s.delay_hours) || 0)]);
    }
    created++;
  }
  return { created, skipped };
}

// Sends every due message. Called by the cron route and the dashboard button.
export async function tick() {
  const due = await q(
    `select m.*, r.status as rstatus, r.profile_id, c.email, c.phone, c.opted_out, c.sms_opt_in,
            o.from_name, o.from_email, o.cta_bg, o.cta_text, o.cta_radius, o.cta_label, p.name as business
       from messages m
       join requests r on r.id = m.request_id
       join contacts c on c.id = r.contact_id
       join profiles p on p.id = r.profile_id
       join orgs o on o.id = p.org_id
      where m.status = 'pending' and m.due_at <= now()
      order by m.due_at limit 100`);
  let sent = 0, skipped = 0, failed = 0;
  for (const m of due) {
    let clicked = false;
    if (m.kind === 'review_reminder') {
      clicked = !!(await one(`select 1 from events where request_id=$1 and type='click' limit 1`, [m.request_id]));
    }
    if ((m.kind !== 'review_reminder' && m.rstatus === 'complete') || clicked || m.opted_out || (m.channel === 'sms' && !m.sms_opt_in)) {
      await q(`update messages set status='skipped' where id=$1`, [m.id]);
      skipped++; continue;
    }
    let res: any;
    try {
      if (m.channel === 'email') {
        const from = m.from_email ? `${m.from_name || m.business} <${m.from_email}>` : undefined;
        const html = renderEmailHtml(m.body, { bg: m.cta_bg, color: m.cta_text, radius: m.cta_radius, label: m.cta_label, openUrl: `${appUrl()}/api/open/${m.id}` });
        res = await sendEmail({ to: m.email, subject: m.subject, text: m.body, html, from });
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
  const summaries = await runSummaries();
  return { due: due.length, sent, skipped, failed, summaries };
}

// Records a funnel event; customer engagement stops further reminders.
export async function recordEvent(profileId: string, tok: string | null | undefined, type: string, site?: string, rating?: number, qrCode?: string | null) {
  let reqId: string | null = null;
  if (tok) {
    const r = await one('select id from requests where token = $1 and profile_id = $2', [tok, profileId]);
    reqId = r?.id || null;
  }
  let qrId: string | null = null;
  if (qrCode) qrId = (await one('select id from qr_codes where code=$1 and profile_id=$2', [qrCode, profileId]))?.id || null;
  await q('insert into events (profile_id, request_id, type, site, rating, qr_id) values ($1,$2,$3,$4,$5,$6)',
    [profileId, reqId, type, site || null, rating ?? null, qrId]);
  if (reqId && ['rating', 'click', 'feedback'].includes(type)) {
    await q(`update requests set status='complete' where id=$1`, [reqId]);
    // Rating or feedback stops the reminder drip; only a click also cancels the public-review reminder.
    await q(`update messages set status='skipped' where request_id=$1 and status='pending' and ($2 or kind='drip')`, [reqId, type === 'click']);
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


// GatherUp-style positive flow: after a positive rating, remind the customer by email to post publicly.
export async function schedulePublicReviewReminder(profileId: string, reqId: string | null, rating: number) {
  if (!reqId) return;
  const p = await one('select * from profiles where id=$1', [profileId]);
  if (!p || rating < (p.positive_min ?? 4) || !(p.review_reminder_hours > 0)) return;
  if (await one(`select 1 from messages where request_id=$1 and kind='review_reminder'`, [reqId])) return;
  const c = await one(`select c.* from requests r join contacts c on c.id=r.contact_id where r.id=$1`, [reqId]);
  const r = await one('select token from requests where id=$1', [reqId]);
  if (!c?.email || c.opted_out) return;
  const mid = crypto.randomUUID();
  const link = `${appUrl()}/r/${p.short}?t=${r.token}&m=${mid}`;
  const body = `Hi ${firstName(c.name)},\n\nThank you for your kind rating of ${p.name}. If you have a minute, would you share it publicly so others can find us?\n\n${link}\n\nThank you,\n${p.name}\n\n--\nTo stop receiving these emails: ${appUrl()}/u/${c.unsub_token}`;
  await q(`insert into messages (id, request_id, step, channel, subject, body, due_at, kind) values ($1,$2,99,'email',$3,$4, now() + ($5 || ' hours')::interval, 'review_reminder')`,
    [mid, reqId, `Would you share your experience with ${p.name}?`, body, String(p.review_reminder_hours)]);
}

// NPS-style breakdown that works for stars, 0-10 and thumbs ratings.
export function npsBucket(type: string, rating: number): 'promoter' | 'passive' | 'detractor' {
  if (type === 'nps') return rating >= 9 ? 'promoter' : rating >= 7 ? 'passive' : 'detractor';
  if (type === 'thumbs') return rating >= 4 ? 'promoter' : 'detractor';
  return rating >= 5 ? 'promoter' : rating === 4 ? 'passive' : 'detractor';
}


// Adds a staff member by name if missing (used when someone types a new employee on an invite or import).
export async function ensureStaff(profileId: string, name?: string | null) {
  const n = (name || '').trim();
  if (!n) return;
  if (!(await one('select 1 from staff where profile_id=$1 and lower(name)=lower($2)', [profileId, n]))) {
    await q('insert into staff (profile_id, name) values ($1,$2)', [profileId, n]);
  }
}

// Sends (or logs, when RESEND_API_KEY is missing) a notification email and records it in notification_log.
export async function notify(profileId: string, kind: string, subject: string, text: string) {
  const p = await one('select notify_email from profiles where id=$1', [profileId]);
  if (!p?.notify_email) return false;
  let res: any;
  try { res = await sendEmail({ to: p.notify_email, subject, text }); }
  catch (e: any) { res = { ok: false, provider: 'resend', detail: String(e?.message || e) }; }
  await q('insert into notification_log (profile_id, kind, to_email, subject, body, provider, detail) values ($1,$2,$3,$4,$5,$6,$7)',
    [profileId, kind, p.notify_email, subject, text, res.provider, res.ok ? (res.provider === 'outbox' ? 'logged only, no email key set' : 'sent') : res.detail]);
  return true;
}

export function isLowRating(type: string, rating: number) {
  if (type === 'nps') return rating <= 6;
  if (type === 'thumbs') return rating <= 2;
  return rating <= 3;
}

export async function notifyLowRating(profileId: string, rating: number, reqId: string | null) {
  const p = await one('select name, notify_instant, notify_email, rating_type, id from profiles where id=$1', [profileId]);
  if (!p?.notify_instant || !p.notify_email || !isLowRating(p.rating_type || 'stars', rating)) return;
  const who = reqId ? await one(`select c.name, c.email from requests r join contacts c on c.id=r.contact_id where r.id=$1`, [reqId]) : null;
  await notify(profileId, 'low_rating', `Low rating for ${p.name}: ${rating}`,
    `A customer gave a rating of ${rating} (${p.rating_type === 'nps' ? '0 to 10' : '1 to 5'}).\nCustomer: ${who?.name || 'unknown'} ${who?.email || ''}\n\nOpen the profile: ${appUrl()}/profiles/${p.id}?tab=feedback`);
}

export async function notifyFeedback(profileId: string, f: { rating?: number | null; name?: string | null; email?: string | null; text: string }) {
  const p = await one('select name, notify_instant, notify_email, id from profiles where id=$1', [profileId]);
  if (!p?.notify_instant || !p.notify_email) return;
  await notify(profileId, 'feedback', `New private feedback for ${p.name}`,
    `Rating: ${f.rating ?? 'none'}\nFrom: ${f.name || 'Anonymous'} ${f.email || ''}\n\n${f.text}\n\nReply and track it: ${appUrl()}/profiles/${p.id}?tab=feedback`);
}

// Daily, weekly (Mondays) or monthly (1st) summary emails. Runs from tick(), at most once per day per profile.
export async function runSummaries() {
  const now = new Date();
  const dow = now.getUTCDay(), dom = now.getUTCDate();
  const rows = await q(`select * from profiles where notify_summary in ('daily','weekly','monthly') and notify_email is not null and notify_email <> ''
                          and (last_summary_on is null or last_summary_on < current_date)`);
  let sent = 0;
  for (const p of rows) {
    const due = p.notify_summary === 'daily' || (p.notify_summary === 'weekly' && dow === 1) || (p.notify_summary === 'monthly' && dom === 1);
    if (!due) continue;
    const span = p.notify_summary === 'daily' ? '1 day' : p.notify_summary === 'weekly' ? '7 days' : '1 month';
    const [rv, inv, ck, fb] = await Promise.all([
      one(`select count(*)::int n, coalesce(avg(rating),0)::float avg from reviews where profile_id=$1 and created_at > now() - $2::interval`, [p.id, span]),
      one(`select count(*)::int n from requests where profile_id=$1 and created_at > now() - $2::interval`, [p.id, span]),
      one(`select count(*)::int n from events where profile_id=$1 and type='click' and created_at > now() - $2::interval`, [p.id, span]),
      one(`select count(*)::int n from feedback where profile_id=$1 and created_at > now() - $2::interval`, [p.id, span]),
    ]);
    await notify(p.id, 'summary', `${p.name}: your ${p.notify_summary} review summary`,
      `Summary for ${p.name}, last ${span}.\n\nNew reviews: ${rv.n}${rv.n ? ` (average ${rv.avg.toFixed(1)})` : ''}\nInvites sent: ${inv.n}\nClicks to review sites: ${ck.n}\nNew private feedback: ${fb.n}\n\nOpen the dashboard: ${appUrl()}/profiles/${p.id}?tab=reports`);
    await q('update profiles set last_summary_on=current_date where id=$1', [p.id]);
    sent++;
  }
  return sent;
}


/* ---------- automations (webhook triggers) ---------- */
function walk(obj: any, cb: (k: string, v: any) => boolean, depth = 0): boolean {
  if (!obj || typeof obj !== 'object' || depth > 5) return false;
  for (const [k, v] of Object.entries(obj)) {
    if (cb(k, v)) return true;
    if (v && typeof v === 'object' && walk(v, cb, depth + 1)) return true;
  }
  return false;
}
// Finds the first string or number stored under any of the key names, at any depth.
export function pickField(payload: any, keys: string[]): string {
  const want = keys.map((k) => k.toLowerCase());
  for (const k of want) {
    let found = '';
    walk(payload, (key, v) => {
      if (key.toLowerCase() === k && (typeof v === 'string' || typeof v === 'number') && String(v).trim()) { found = String(v).trim(); return true; }
      return false;
    });
    if (found) return found;
  }
  return '';
}
export function extractLead(payload: any) {
  let email = pickField(payload, ['email', 'customer_email', 'contact_email', 'email_address', 'e-mail']);
  if (!email) { // last resort: any email-looking value in the payload
    walk(payload, (_k, v) => { if (typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) { email = v.trim(); return true; } return false; });
  }
  let name = pickField(payload, ['full_name', 'customer_name', 'contact_name', 'name']);
  if (!name) name = [pickField(payload, ['first_name', 'firstname']), pickField(payload, ['last_name', 'lastname'])].filter(Boolean).join(' ');
  return {
    email: email.toLowerCase(), name,
    phone: pickField(payload, ['phone', 'mobile', 'phone_number', 'customer_phone']),
    employee: pickField(payload, ['employee', 'assigned_to', 'assignee_name']),
    service: pickField(payload, ['service', 'product', 'product_name']) || String(payload?.line_items?.[0]?.title || ''),
  };
}

async function logRun(autoId: string, status: string, detail: string) {
  await q('insert into automation_runs (automation_id, status, detail) values ($1,$2,$3)', [autoId, status, detail.slice(0, 300)]);
  return { status, detail };
}

export async function runAutomation(auto: any, payload: any) {
  if (!auto.enabled) return logRun(auto.id, 'skipped', 'Automation is turned off');
  if (auto.match_field && auto.match_value) {
    const got = pickField(payload, [auto.match_field]).toLowerCase();
    const ok = auto.match_value.split(',').map((x: string) => x.trim().toLowerCase()).filter(Boolean).includes(got);
    if (!ok) return logRun(auto.id, 'skipped', `Filter did not match (${auto.match_field} = "${got || 'missing'}")`);
  }
  const lead = extractLead(payload);
  if (!lead.email) return logRun(auto.id, 'failed', 'No email address found in the data that was sent');
  const pid = auto.profile_id;
  let c = await one('select id, opted_out from contacts where profile_id=$1 and email=$2', [pid, lead.email]);
  if (c?.opted_out) return logRun(auto.id, 'skipped', `${lead.email} unsubscribed earlier`);
  if (!c) {
    c = await one(`insert into contacts (profile_id, name, email, phone, unsub_token, tags, employee, service) values ($1,$2,$3,$4,$5,'automation',$6,$7) returning id`,
      [pid, lead.name || null, lead.email, lead.phone || null, token(12), lead.employee || null, lead.service || null]);
  } else if (lead.employee || lead.service) {
    await q('update contacts set employee=coalesce($2, employee), service=coalesce($3, service) where id=$1', [c.id, lead.employee || null, lead.service || null]);
  }
  await ensureStaff(pid, lead.employee);
  const recent = await one(`select 1 from requests where contact_id=$1 and created_at > now() - ($2 || ' days')::interval limit 1`, [c.id, String(auto.dedupe_days ?? 30)]);
  if (recent) return logRun(auto.id, 'skipped', `${lead.email} already got a request in the last ${auto.dedupe_days} days`);
  await createRequests(pid, [c.id], 'email', `automation:${auto.source}`);
  const r = await one('select id from requests where contact_id=$1 order by created_at desc limit 1', [c.id]);
  if (r) {
    if (!auto.followups) await q(`update messages set status='skipped' where request_id=$1 and step>0`, [r.id]);
    if (auto.delay_hours > 0) await q(`update messages set due_at = due_at + ($2 || ' hours')::interval where request_id=$1`, [r.id, String(auto.delay_hours)]);
  }
  await tick();
  return logRun(auto.id, 'sent', `Review request queued for ${lead.email}${auto.delay_hours > 0 ? `, sends in ${auto.delay_hours}h` : ''}`);
}
