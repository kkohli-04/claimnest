import type { Metadata } from 'next';
import { PayCard } from '@/components/PayCard';
import { requireMe } from '@/lib/auth';
import { type Claim, payoutsFor, toPay } from '@/lib/claims';
import { rows } from '@/lib/db';

export const metadata: Metadata = { title: 'Payments' };

export default async function Page() {
  await requireMe('admin');
  const people = new Map<string, Claim[]>();
  for (const c of await toPay()) people.set(c.userId, [...(people.get(c.userId) ?? []), c]);
  const ids = [...people.keys()];
  const [payouts, sample] = await Promise.all([payoutsFor(ids), rows<{ id: string }>('SELECT id FROM users WHERE is_sample AND id = ANY($1)', [ids])]);
  return (
    <>
      <h1>Payments</h1>
      {ids.length ? <p>Send the money from your own bank or UPI app, then mark it as paid here.</p> : <p className="sheet pad">Everyone has been paid.</p>}
      {[...people].map(([id, claims]) => (
        <PayCard
          key={`${id}-${claims.length}`} name={claims[0].userName} payout={payouts.find((p) => p.userId === id)} isSample={sample.some((s) => s.id === id)}
          claims={claims.map((c) => ({ id: c.id, number: c.number, merchant: c.merchant, amountPaise: c.amountPaise }))}
        />
      ))}
    </>
  );
}
