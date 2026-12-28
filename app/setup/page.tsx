import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { setUp } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { Gate } from '@/components/Gate';
import { hasDatabase, one } from '@/lib/db';

export const metadata: Metadata = { title: 'Set up' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  if (!hasDatabase || (await one('SELECT 1 FROM company'))) redirect('/login');
  return (
    <Gate>
      <h1>Set up your company</h1>
      <p>This happens once. You become the admin, and everyone else joins with a link you send them.</p>
      <ActionForm action={setUp} submit="Create company" busy="Setting up…">
        <label>Company name<input name="company" maxLength={80} autoComplete="organization" /></label>
        <label>Your name<input name="name" maxLength={80} autoComplete="name" /></label>
        <label>Your work email<input type="email" name="email" autoComplete="username" /></label>
        <label>Password<span className="hint">At least 10 characters.</span><input type="password" name="password" autoComplete="new-password" /></label>
        <label className="tick"><input type="checkbox" name="sample" value="yes" /> Add sample people and claims, so I can look around. I can remove them later.</label>
      </ActionForm>
    </Gate>
  );
}
