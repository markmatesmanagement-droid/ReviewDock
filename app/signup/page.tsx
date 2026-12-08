import Link from 'next/link';
import { signup } from '@/app/actions';
import { Msg } from '@/components/Shell';
import { LogoFull } from '@/components/Logo';

export const dynamic = 'force-dynamic';

export default async function Signup({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  return (
    <div className="auth card">
      <LogoFull />
      <h1>Create your account</h1>
      <p className="muted">One workspace per agency or business. Add client profiles after signing up.</p>
      <Msg msg={msg} />
      <form action={signup}>
        <label>Your name</label><input name="name" />
        <label>Agency or company name</label><input name="org" required />
        <label>Email</label><input name="email" type="email" required />
        <label>Password (8+ characters)</label><input name="password" type="password" minLength={8} required />
        <p><button>Create account</button></p>
      </form>
      <p className="small muted">Already registered? <Link href="/login">Sign in</Link></p>
    </div>
  );
}
