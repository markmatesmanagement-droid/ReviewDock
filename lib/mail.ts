// Sends email via Resend and SMS via Twilio when configured.
// Without keys, messages are marked as sent through the "outbox" provider so the
// whole flow can be tested locally; the rendered text is stored in messages.body.
export async function sendEmail(opts: { to: string; subject: string; text: string; from?: string; replyTo?: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { provider: 'outbox', ok: true, detail: 'No RESEND_API_KEY; logged only' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: opts.from || process.env.DEFAULT_FROM || 'Reviews <onboarding@resend.dev>',
      to: [opts.to], subject: opts.subject, text: opts.text,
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
