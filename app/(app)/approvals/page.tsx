import type { Metadata } from 'next';
import { ClaimList } from '@/components/ClaimList';
import { requireMe } from '@/lib/auth';
import { waitingFor } from '@/lib/claims';

export const metadata: Metadata = { title: 'Approvals' };

export default async function Page() {
  const me = await requireMe('manager', 'admin');
  const claims = await waitingFor(me);
  return (
    <>
      <h1>Approvals</h1>
      {claims.length ? <><p>Oldest first. Open a claim to see its receipt and decide.</p><ClaimList claims={claims} showPerson /></> : <p className="sheet pad">Nothing is waiting for you.</p>}
    </>
  );
}
