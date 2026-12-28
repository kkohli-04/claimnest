import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { logIn } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { Gate } from '@/components/Gate';
import { getMe } from '@/lib/auth';
import { hasDatabase, one } from '@/lib/db';

export const metadata: Metadata = { title: 'Log in' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  if (!hasDatabase) {
    return (
      <Gate>
        <h1>Connect a database to finish</h1>
        <ol style={{ listStyle: 'decimal', paddingLeft: 24, display: 'grid', gap: 8 }}>
          <li>In your Vercel project, open Storage and create a Neon database.</li>
          <li>Connect it to this project.</li>
          <li>Open Deployments and redeploy the latest one.</li>
        </ol>
      </Gate>
    );
  }
  const company = await one<{ name: string }>('SELECT name FROM company');
  if (!company) redirect('/setup');
  if (await getMe()) redirect('/home');
  return (
    <Gate company={company.name}>
      <h1>Log in</h1>
      <ActionForm action={logIn} submit="Log in" busy="Checking…">
        <label>Work email<input type="email" name="email" autoComplete="username" /></label>
        <label>Password<input type="password" name="password" autoComplete="current-password" /></label>
      </ActionForm>
      <p className="soft">New here, or forgot your password? Ask your company’s admin for a link.</p>
    </Gate>
  );
}
