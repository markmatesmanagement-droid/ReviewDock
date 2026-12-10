import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { kioskSubmit } from '@/app/public-actions';

export const dynamic = 'force-dynamic';

export default async function Kiosk({ params, searchParams }: { params: Promise<{ short: string }>; searchParams: Promise<{ done?: string; k?: string; err?: string }> }) {
  const { short } = await params;
  const { done, k, err } = await searchParams;
  const p = await one('select name, color, kiosk_key, kiosk_private, kiosk_offer, kiosk_fields from profiles where short=$1', [short]);
  if (!p) notFound();
  const fields = { first_name: 'optional', last_name: 'off', email: 'optional', sms: 'optional', ...(p.kiosk_fields || {}) } as Record<string, string>;
  const style = { ['--brand' as any]: p.color || '#2563eb' };
  // A private kiosk only opens with its current key, so a regenerated link retires the old one.
  if (p.kiosk_private && k !== p.kiosk_key) {
    return (
      <div className="fun" style={style}><div className="box">
        <h1>{p.name}</h1>
        <p className="muted">This kiosk link is private or has changed. Please ask the business for the current link.</p>
      </div></div>
    );
  }
  const req = (key: string) => fields[key] === 'required';
  return (
    <div className="fun" style={style}>
      <div className="box">
        <h1>{p.name}</h1>
        {p.kiosk_offer && <div className="msg" style={{ textAlign: 'center' }}>{p.kiosk_offer}</div>}
        {done ? (
          <p><b>Thank you!</b> We will send you a short review request.</p>
        ) : (
          <>
            <p className="muted">Enter your details and we will send you a quick way to share your experience.</p>
            {err && <p style={{ color: 'var(--bad)' }}>Please fill in the required fields and give an email or mobile number.</p>}
            <form action={kioskSubmit}>
              <input type="hidden" name="short" value={short} />
              <input type="hidden" name="k" value={p.kiosk_private ? p.kiosk_key : ''} />
              {fields.first_name !== 'off' && <><label>First name{req('first_name') ? ' *' : ''}</label><input name="first_name" required={req('first_name')} /></>}
              {fields.last_name !== 'off' && <><label>Last name{req('last_name') ? ' *' : ''}</label><input name="last_name" required={req('last_name')} /></>}
              {fields.email !== 'off' && <><label>Email{req('email') ? ' *' : ''}</label><input name="email" type="email" required={req('email')} /></>}
              {fields.sms !== 'off' && <>
                <label>Mobile{req('sms') ? ' *' : ' (optional)'}</label><input name="phone" required={req('sms')} />
                <label style={{ fontWeight: 400 }}><input type="checkbox" name="sms" /> Text me too (message and data rates may apply; reply STOP to opt out)</label>
              </>}
              <p><button>Send me the link</button></p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
