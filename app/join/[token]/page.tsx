import type { Metadata } from 'next';
import Link from 'next/link';
import { join } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { Gate } from '@/components/Gate';
import { fingerprint } from '@/lib/auth';
import { hasDatabase, one } from '@/lib/db';

export const metadata: Metadata = { title: 'Join' };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = hasDatabase && (await one<{ company: string; team: string | null }>(
    `SELECT c.name AS company, t.name AS team FROM invites i CROSS JOIN company c LEFT JOIN teams t ON t.id = i.team_id WHERE i.token_hash = $1 AND i.expires_at > now()`, [fingerprint(token)]));
  if (!invite) {
    return <Gate><h1>This link has expired</h1><p>Ask your admin to send you a new one. If you already have an account, <Link href="/login">log in</Link>.</p></Gate>;
  }
  return (
    <Gate company={invite.company}>
      <h1>Join {invite.company}</h1>
      {invite.team && <p>You will be in the {invite.team} team.</p>}
      <ActionForm action={join} submit="Create my account" busy="Creating…">
        <input type="hidden" name="token" value={token} />
        <label>Your name<input name="name" maxLength={80} autoComplete="name" /></label>
        <label>Work email<input type="email" name="email" autoComplete="username" /></label>
        <label>Password<span className="hint">At least 10 characters.</span><input type="password" name="password" autoComplete="new-password" /></label>
      </ActionForm>
    </Gate>
  );
}
