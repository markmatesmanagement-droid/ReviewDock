'use client';
import { useState } from 'react';

type P = {
  short: string; token: string; name: string; headline: string; subline: string; color: string; logo: string; layout: string;
  links: { id: string; label: string }[]; poweredBy: string;
  ratingType: string; positiveMin: number; askPhone: boolean; askJob: boolean; jobLabel: string; consent: boolean;
  contactLine: string; qr?: string; sameTab?: boolean; copyReview?: boolean;
};

export default function Funnel(p: P) {
  const [rating, setRating] = useState<number | null>(null);
  const [hover, setHover] = useState(0);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState<string[]>([]);
  async function copyDraft() {
    try { await navigator.clipboard.writeText(draft); } catch { /* clipboard blocked: the text stays selected for manual copy */ }
    setCopied(true);
  }

  async function pick(n: number) {
    setRating(n);
    fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ short: p.short, t: p.token, q: p.qr, type: 'rating', rating: n }) }).catch(() => {});
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr('');
    const f = new FormData(e.currentTarget);
    const res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ short: p.short, t: p.token, q: p.qr, rating, name: f.get('name'), email: f.get('email'), phone: f.get('phone'),
        job_id: f.get('job_id'), text: f.get('text'), testimonial_ok: p.consent && f.get('ok') === 'on' }) });
    setBusy(false);
    if (res.ok) setSent(true); else setErr('Could not send. Please try again.');
  }

  const positive = rating !== null && rating >= p.positiveMin;

  const picker = p.ratingType === 'nps' ? (
    <div>
      <div className="npspick" role="group" aria-label="How likely are you to recommend us">
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" className={rating === n ? 'on' : ''} onClick={() => pick(n)}>{n}</button>
        ))}
      </div>
      <div className="small muted npslbl"><span>0 = Not likely</span><span>10 = Very likely</span></div>
    </div>
  ) : p.ratingType === 'thumbs' ? (
    <div className="thumbpick">
      <button type="button" className={rating === 5 ? 'on' : ''} aria-label="Thumbs up" onClick={() => pick(5)}>👍</button>
      <button type="button" className={rating === 1 ? 'on' : ''} aria-label="Thumbs down" onClick={() => pick(1)}>👎</button>
    </div>
  ) : (
    <div className="starpick" aria-label="Rate your experience">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={n <= (hover || rating || 0) ? 'on' : ''} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => pick(n)}>★</button>
      ))}
    </div>
  );

  const copyBox = p.copyReview ? (
    <div style={{ margin: '10px 0' }}>
      <label>Write your review here</label>
      <textarea value={draft} onChange={(e) => { setDraft(e.target.value); setCopied(false); }} placeholder="Tell others about your experience..." />
      <p className="small muted" style={{ margin: '6px 0' }}>Rate us above, then tap a site below. Your review is copied automatically each time, so on the site just paste it (press and hold, then Paste) and post. Each site needs you to be signed in, and most let you continue with Google.</p>
      <button type="button" className="small" disabled={!draft.trim()} onClick={copyDraft}>{copied ? 'Copied! Now pick a site below' : 'Copy my review'}</button>
    </div>
  ) : null;
  const publicLinks = (
    <div className="sites">
      {p.links.map((l) => (
        <a key={l.id} href={`/go/${p.short}/${l.id}?${[p.token && `t=${p.token}`, p.qr && `q=${p.qr}`, p.ratingType === 'stars' && rating && `r=${rating}`].filter(Boolean).join('&')}`} {...(p.sameTab ? {} : { target: '_blank', rel: 'noopener' })}
          onClick={() => { if (p.copyReview && draft.trim()) { copyDraft(); } setOpened((o) => (o.includes(l.id) ? o : [...o, l.id])); }}>
          {p.copyReview && opened.includes(l.id) ? '\u2713 ' : ''}Review us on {l.label}</a>
      ))}
      {!p.links.length && <span className="muted small">No public review links set up yet.</span>}
    </div>
  );

  const privateForm = sent ? (
    <p className="center"><b>Thanks, we received your message.</b></p>
  ) : (
    <form onSubmit={submit}>
      <label>Your message</label><textarea name="text" required placeholder={positive ? 'Anything else you would like us to know?' : 'What went wrong, and what could we do better?'} />
      <div className="row">
        <div><label>Name (optional)</label><input name="name" /></div>
        <div><label>Email (optional)</label><input name="email" type="email" /></div>
      </div>
      {(p.askPhone || p.askJob) && (
        <div className="row">
          {p.askPhone && <div><label>Mobile number (optional)</label><input name="phone" /></div>}
          {p.askJob && <div><label>{p.jobLabel}</label><input name="job_id" /></div>}
        </div>
      )}
      {p.consent && <label style={{ fontWeight: 400 }}><input type="checkbox" name="ok" /> I agree that {p.name} may use my rating and comments for marketing and post them publicly with my name.</label>}
      {err && <p style={{ color: 'var(--bad)' }}>{err}</p>}
      <p><button disabled={busy}>{busy ? 'Sending...' : 'Send feedback'}</button></p>
    </form>
  );

  const body = (
    <>
      {picker}
      {(rating === null || positive) && copyBox}
      {rating !== null && (positive ? (
        <div>
          <h3 className="center">Thank you! We are glad you had a good experience.</h3>
          <p className="center muted small">Would you share it publicly? It helps other customers find us.</p>
          {publicLinks}
          <div className="or">or tell us privately</div>
          {privateForm}
        </div>
      ) : (
        <div>
          <h3 className="center">We are sorry we fell short.</h3>
          <p className="center muted small">Please tell us what happened so we can make it right.</p>
          {privateForm}
          <div className="or">You are also welcome to share your experience publicly</div>
          {publicLinks}
        </div>
      ))}
    </>
  );

  const foot = <div className="powered">{p.contactLine && <div style={{ marginBottom: 6 }}>{p.contactLine}</div>}{p.poweredBy}</div>;
  const style = { ['--brand' as any]: p.color };
  if (p.layout === 'modern') {
    return (
      <div className="fun" style={style}>
        <div className="box modern">
          <div className="hero" style={{ background: p.color }}>
            {p.logo && <img src={p.logo} alt="" className="logo" />}
            <h1>{p.headline}</h1><div style={{ opacity: .9 }}>{p.subline}</div>
          </div>
          <div className="inner">{body}{foot}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="fun" style={style}>
      <div className="box">
        {p.logo && <img src={p.logo} alt="" className="logo" />}
        <div className="muted small">{p.name}</div>
        <h1>{p.headline}</h1><div className="muted">{p.subline}</div>
        {body}
        {foot}
      </div>
    </div>
  );
}
