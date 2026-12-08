'use client';
import { useState } from 'react';

type P = {
  short: string; token: string; name: string; headline: string; subline: string; color: string; logo: string; layout: string;
  links: { id: string; label: string }[]; poweredBy: string;
};

export default function Funnel(p: P) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pick(n: number) {
    setRating(n);
    fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ short: p.short, t: p.token, type: 'rating', rating: n }) }).catch(() => {});
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr('');
    const f = new FormData(e.currentTarget);
    const res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ short: p.short, t: p.token, rating, name: f.get('name'), email: f.get('email'), text: f.get('text'), testimonial_ok: f.get('ok') === 'on' }) });
    setBusy(false);
    if (res.ok) setSent(true); else setErr('Could not send. Please try again.');
  }

  const body = (
    <>
      <div className="starpick" aria-label="Rate your experience">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className={n <= (hover || rating) ? 'on' : ''} aria-label={`${n} star${n > 1 ? 's' : ''}`}
            onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => pick(n)}>★</button>
        ))}
      </div>
      {rating > 0 && (
        <div>
          <h3 className="center">Thank you. Two ways to share more:</h3>
          <div className="sites">
            {p.links.map((l) => (
              <a key={l.id} href={`/go/${p.short}/${l.id}${p.token ? `?t=${p.token}` : ''}`} target="_blank" rel="noopener">Review us on {l.label}</a>
            ))}
            {!p.links.length && <span className="muted small">No public review links set up yet.</span>}
          </div>
          <div className="or">or tell us privately</div>
          {sent ? (
            <p className="center"><b>Thanks, we received your message.</b></p>
          ) : (
            <form onSubmit={submit}>
              <label>Your message</label><textarea name="text" required placeholder="What went well, or what could we do better?" />
              <div className="row">
                <div><label>Name (optional)</label><input name="name" /></div>
                <div><label>Email (optional)</label><input name="email" type="email" /></div>
              </div>
              <label style={{ fontWeight: 400 }}><input type="checkbox" name="ok" /> You may publish this as a testimonial</label>
              {err && <p style={{ color: 'var(--bad)' }}>{err}</p>}
              <p><button disabled={busy}>{busy ? 'Sending...' : 'Send feedback'}</button></p>
            </form>
          )}
        </div>
      )}
    </>
  );

  const style = { ['--brand' as any]: p.color };
  if (p.layout === 'modern') {
    return (
      <div className="fun" style={style}>
        <div className="box modern">
          <div className="hero" style={{ background: p.color }}>
            {p.logo && <img src={p.logo} alt="" className="logo" />}
            <h1>{p.headline}</h1><div style={{ opacity: .9 }}>{p.subline}</div>
          </div>
          <div className="inner">{body}<div className="powered">{p.poweredBy}</div></div>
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
        <div className="powered">{p.poweredBy}</div>
      </div>
    </div>
  );
}
