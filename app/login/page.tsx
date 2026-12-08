import Link from 'next/link';
import { login } from '@/app/actions';
import { Msg } from '@/components/Shell';
import { LogoFull } from '@/components/Logo';

export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  return (
    <div className="auth card">
      <LogoFull />
      <h1>Sign in</h1>
      <p className="muted">ReviewDock: review requests, private feedback and monitoring.</p>
      <Msg msg={msg} />
      <form action={login}>
        <label>Email</label><input name="email" type="email" required />
        <label>Password</label><input name="password" type="password" required />
        <p><button>Sign in</button></p>
      </form>
      <p className="small muted">New here? <Link href="/signup">Create an account</Link></p>
    </div>
  );
}
