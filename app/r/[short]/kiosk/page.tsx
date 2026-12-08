import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { kioskSubmit } from '@/app/public-actions';

export const dynamic = 'force-dynamic';

export default async function Kiosk({ params, searchParams }: { params: Promise<{ short: string }>; searchParams: Promise<{ done?: string }> }) {
  const { short } = await params;
  const { done } = await searchParams;
  const p = await one('select name, color from profiles where short=$1', [short]);
  if (!p) notFound();
  return (
    <div className="fun" style={{ ['--brand' as any]: p.color || '#2563eb' }}>
      <div className="box">
        <h1>{p.name}</h1>
        {done ? (
          <p><b>Thank you!</b> We will send you a short review request.</p>
        ) : (
          <>
            <p className="muted">Enter your email or mobile number and we will send you a quick way to share your experience.</p>
            <form action={kioskSubmit}>
              <input type="hidden" name="short" value={short} />
              <label>Name</label><input name="name" />
              <label>Email</label><input name="email" type="email" />
              <label>Mobile (optional)</label><input name="phone" />
              <label style={{ fontWeight: 400 }}><input type="checkbox" name="sms" /> Text me too (message and data rates may apply; reply STOP to opt out)</label>
              <p><button>Send me the link</button></p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
