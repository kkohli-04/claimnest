import type { Metadata } from 'next';
import { resetPassword } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { Gate } from '@/components/Gate';

export const metadata: Metadata = { title: 'New password' };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <Gate>
      <h1>Choose a new password</h1>
      <ActionForm action={resetPassword} submit="Save and log in">
        <input type="hidden" name="token" value={token} />
        <label>New password<span className="hint">At least 10 characters.</span><input type="password" name="password" autoComplete="new-password" /></label>
      </ActionForm>
    </Gate>
  );
}
