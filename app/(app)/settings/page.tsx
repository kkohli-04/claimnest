import type { Metadata } from 'next';
import { changePassword, loadSample, removeSample, saveCompany, savePayout } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { PayoutFields } from '@/components/PayoutFields';
import { requireMe } from '@/lib/auth';
import { myPayout } from '@/lib/claims';
import { one } from '@/lib/db';

export const metadata: Metadata = { title: 'Settings' };

export default async function Page() {
  const me = await requireMe();
  const [payout, sample] = await Promise.all([myPayout(me), me.role === 'admin' ? one('SELECT 1 FROM users WHERE is_sample LIMIT 1') : null]);
  return (
    <div className="narrow">
      <h1>Settings</h1>
      <section className="sheet pad section">
        <h2>Where you get paid</h2>
        <p className="soft">Only you and your company’s admins can see this.</p>
        <ActionForm action={savePayout} submit="Save payment details"><PayoutFields key={me.id} now={payout} /></ActionForm>
      </section>
      <section className="sheet pad section">
        <h2>Change password</h2>
        <ActionForm action={changePassword} submit="Change password" buttonClass="quiet" clear>
          <label>Current password<input type="password" name="current" autoComplete="current-password" /></label>
          <label>New password<span className="hint">At least 10 characters.</span><input type="password" name="password" autoComplete="new-password" /></label>
        </ActionForm>
      </section>
      {me.role === 'admin' && (
        <>
          <section className="sheet pad section">
            <h2>Company</h2>
            <ActionForm action={saveCompany} submit="Save name" buttonClass="quiet"><label>Company name<input name="company" defaultValue={me.companyName} maxLength={80} /></label></ActionForm>
          </section>
          <section className="sheet pad section">
            <h2>Sample data</h2>
            {sample ? (
              <><p>Remove the made-up people, teams and claims before your company starts using this. Real people and their claims stay.</p><ActionForm action={removeSample} submit="Remove sample data" busy="Removing…" buttonClass="danger" confirm="Remove all sample people, teams and claims? This cannot be undone." /></>
            ) : (
              <><p>Add made-up people and claims to show someone how this works.</p><ActionForm action={loadSample} submit="Add sample data" busy="Adding…" buttonClass="quiet" /></>
            )}
          </section>
        </>
      )}
    </div>
  );
}
