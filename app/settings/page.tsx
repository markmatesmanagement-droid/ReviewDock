import { requireUser } from '@/lib/auth';
import Shell, { Msg } from '@/components/Shell';
import { saveBrand } from '@/app/actions';
import { appUrl } from '@/lib/util';

export const dynamic = 'force-dynamic';

export default async function Settings({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const user = await requireUser();
  const { msg } = await searchParams;
  return (
    <Shell user={user}>
      <h1>Brand &amp; settings</h1>
      <p className="muted">White label: your name, color and logo appear in the dashboard, on review pages and in email sender names.</p>
      <Msg msg={msg} />
      <div className="card">
        <form action={saveBrand}>
          <div className="grid g2">
            <div><label>Brand name</label><input name="brand_name" defaultValue={user.brand_name || ''} /></div>
            <div><label>Brand color</label><input name="brand_color" type="color" defaultValue={user.brand_color || '#2563eb'} style={{ height: 40 }} /></div>
            <div><label>Logo URL</label><input name="logo_url" defaultValue={user.logo_url || ''} placeholder="https://..." /></div>
            <div><label>Custom domain for review pages</label><input name="custom_domain" defaultValue={user.custom_domain || ''} placeholder="reviews.youragency.com" /></div>
            <div><label>Email sender name</label><input name="from_name" defaultValue={user.from_name || ''} /></div>
            <div><label>Email sender address</label><input name="from_email" defaultValue={user.from_email || ''} placeholder="reviews@yourdomain.com" /></div>
          </div>
          <p><button>Save</button></p>
        </form>
      </div>
      <div className="card small">
        <h3>Custom domain setup</h3>
        <p className="muted">Point a CNAME for your domain at your deployment host, add the domain to the hosting project, and set <code>APP_URL</code> to it.
          Review links use <code>{appUrl()}/r/&lt;short-name&gt;</code>. The sender address must be verified with your email provider (Resend) before real email goes out.</p>
      </div>
    </Shell>
  );
}
