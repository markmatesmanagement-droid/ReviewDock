// Sends email via Resend and SMS via Twilio when configured.
// Without keys, messages are marked as sent through the "outbox" provider so the
// whole flow can be tested locally; the rendered text is stored in messages.body.
export async function sendEmail(opts: { to: string; subject: string; text: string; html?: string; from?: string; replyTo?: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { provider: 'outbox', ok: true, detail: 'No RESEND_API_KEY; logged only' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: opts.from || process.env.DEFAULT_FROM || 'Reviews <onboarding@resend.dev>',
      to: [opts.to], subject: opts.subject, text: opts.text,
      ...(opts.html ? { html: opts.html } : {}),
      ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
    }),
  });
  const body = await res.text();
  return { provider: 'resend', ok: res.ok, detail: body.slice(0, 300) };
}

export async function sendSms(opts: { to: string; text: string }) {
  const sid = process.env.TWILIO_ACCOUNT_SID, tok = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !tok || !from) return { provider: 'outbox', ok: true, detail: 'No Twilio config; logged only' };
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${tok}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: opts.to, From: from, Body: opts.text }),
  });
  const body = await res.text();
  return { provider: 'twilio', ok: res.ok, detail: body.slice(0, 300) };
}

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// Turns the plain text message into a branded HTML email: the review link becomes a button,
// the unsubscribe line is a small footer link, and a 1x1 pixel records opens.
export function renderEmailHtml(text: string, o: { bg?: string; color?: string; radius?: number; label?: string; openUrl?: string }) {
  const bg = /^#[0-9a-f]{3,8}$/i.test(o.bg || '') ? o.bg! : '#2563eb';
  const color = /^#[0-9a-f]{3,8}$/i.test(o.color || '') ? o.color! : '#ffffff';
  const radius = Math.max(0, Math.min(40, Number(o.radius ?? 8)));
  const label = esc(o.label || 'Leave a review');
  const [main, footer] = text.split('\n\n--\n');
  const link = /(https?:\/\/[^\s]+\/r\/[^\s]+)/;
  const button = (url: string) =>
    `<p style="margin:14px 0 16px"><a href="${esc(url)}" style="display:inline-block;padding:14px 30px;background:${bg};color:${color};border-radius:${radius}px;font-weight:600;font-size:16px;text-decoration:none">${label}</a></p>`;
  const body = main.split(/\n{2,}/).map((par) => {
    const m = par.match(link);
    if (m) {
      const before = par.replace(m[1], '').trim();
      return (before ? `<p style="margin:0 0 8px">${esc(before).replace(/\n/g, '<br>')}</p>` : '') + button(m[1]);
    }
    return `<p style="margin:0 0 8px">${esc(par).replace(/\n/g, '<br>')}</p>`;
  }).join('');
  const foot = footer
    ? `<p style="margin:18px 0 0;font-size:12px;color:#94a3b8">${esc(footer).replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" style="color:#94a3b8">unsubscribe</a>').replace(/\n/g, '<br>')}</p>`
    : '';
  const pixel = o.openUrl ? `<img src="${esc(o.openUrl)}" width="1" height="1" alt="" style="display:block;border:0;margin:0;padding:0">` : '';
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.45;color:#0f172a;max-width:520px">${body}${foot}${pixel}</div>`;
}
