import { notFound } from 'next/navigation';
import { q, one } from '@/lib/db';
import { staffSubmit } from '@/app/public-actions';

export const dynamic = 'force-dynamic';

export default async function Staff({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ done?: string }> }) {
  const { key } = await params;
  const { done } = await searchParams;
  const p = await one('select name, color, ask_job, job_label from profiles where public_key=$1', [key]);
  if (!p) notFound();
  const staff = await q('select id, name from staff where profile_id=(select id from profiles where public_key=$1) and active order by name', [key]);
  return (
    <div className="fun" style={{ ['--brand' as any]: p.color || '#2563eb' }}>
      <div className="box staff" style={{ textAlign: 'left', maxWidth: 560 }}>
        <h1>{p.name}: add customers</h1>
        <p className="muted small">Team form. Add customers here without logging in. Each customer you add can get a review request.</p>
        {done !== undefined && <div className="msg">{Number(done)} new customer(s) added.</div>}
        <form action={staffSubmit}>
          <input type="hidden" name="key" value={key} />
          <label>Name</label><input name="name" />
          <div className="row">
            <div><label>Email</label><input name="email" type="email" /></div>
            <div><label>Mobile</label><input name="phone" /></div>
          </div>
          {p.ask_job && <><label>{p.job_label}</label><input name="job_id" /></>}
          <div className="row">
            <div><label>Employee (optional)</label><input name="employee" list="staff-list" /></div>
            <div><label>Service (optional)</label><input name="service" /></div>
          </div>
          <datalist id="staff-list">{staff.map((x: any) => <option key={x.id} value={x.name} />)}</datalist>
          <label>Or paste many (one per line: name, email, mobile, job id, employee, service)</label>
          <textarea name="bulk" rows={4} placeholder="Ayesha Khan, ayesha@example.com, +923001234567" />
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="send_now" defaultChecked /> Send the review request now</label>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="sms" /> The customer agreed to receive text messages</label>
          <p><button>Add customers</button></p>
        </form>
      </div>
    </div>
  );
}
