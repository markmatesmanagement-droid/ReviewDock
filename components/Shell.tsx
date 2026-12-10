import Link from 'next/link';
import { logout } from '@/app/actions';
import { LogoMark } from '@/components/Logo';

export default function Shell({ user, children }: { user: any; children: React.ReactNode }) {
  const brand = user.brand_name || user.org_name;
  const color = user.brand_color || '#2563eb';
  return (
    <div style={{ ['--brand' as any]: color }}>
      <div className="top">
        <Link href="/dashboard" className="logo">
          {user.logo_url ? <img src={user.logo_url} alt="" /> : <LogoMark size={30} />}
          <span>{brand}</span>
        </Link>
        <nav>
          <Link href="/dashboard">Profiles</Link>
          <Link href="/scan" target="_blank">Review Scan</Link>
          <Link href="/settings">Brand &amp; settings</Link>
          <form action={logout}><button className="ghost small">Sign out</button></form>
        </nav>
      </div>
      <div className="wrap">{children}</div>
    </div>
  );
}

export function Msg({ msg }: { msg?: string }) {
  return msg ? <div className="msg">{msg}</div> : null;
}
