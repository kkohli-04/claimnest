import type { Metadata } from 'next';
import Link from 'next/link';
import { ClaimList } from '@/components/ClaimList';
import { requireMe } from '@/lib/auth';
import { myClaims, myPayout, toPay, waitingFor } from '@/lib/claims';
import { one } from '@/lib/db';
import { rupees } from '@/lib/format';

export const metadata: Metadata = { title: 'Home' };

export default async function Page() {
  const me = await requireMe();
  const [mine, waiting, pay, payout, people] = await Promise.all([
    myClaims(me), waitingFor(me), me.role === 'admin' ? toPay() : [], myPayout(me), one<{ n: number }>('SELECT count(*) AS n FROM users WHERE active'),
  ]);
  const sum = (list: { amountPaise: number }[]) => rupees(list.reduce((n, c) => n + c.amountPaise, 0));
  const fix = mine.filter((c) => c.status === 'needs_info');
  const owed = mine.filter((c) => c.status === 'approved' || c.status === 'pending');
  return (
    <>
      <div className="between"><h1>Hello, {me.name.split(' ')[0]}</h1><Link className="button" href="/claims/new">New claim</Link></div>
      {me.role === 'admin' && people!.n === 1 && (
        <section className="sheet empty"><h2>Bring in your company</h2><p>Add your teams, then send each team a link to join.</p><Link className="button quiet" href="/people">Add people</Link></section>
      )}
      {mine.length > 0 && !payout && <p className="warn">Add your UPI ID or bank account, so you can be paid back. <Link href="/settings">Add it in Settings</Link></p>}
      {fix.length > 0 && <section className="section"><h2>Your claims that need changes</h2><ClaimList claims={fix} /></section>}
      {me.role !== 'employee' && (
        <section className="section">
          <div className="between"><h2>Waiting for your approval</h2>{waiting.length > 0 && <Link href="/approvals">{`See all ${waiting.length}, ${sum(waiting)}`}</Link>}</div>
          {waiting.length ? <ClaimList claims={waiting.slice(0, 4)} showPerson /> : <p className="sheet pad soft">Nothing is waiting.</p>}
        </section>
      )}
      {me.role === 'admin' && pay.length > 0 && (
        <section className="sheet pad between"><div><h2>{sum(pay)} approved and not yet paid</h2><p className="soft">{new Set(pay.map((c) => c.userId)).size} people are waiting for money.</p></div><Link className="button quiet" href="/payments">Pay them</Link></section>
      )}
      <section className="section">
        <div className="between"><h2>My latest claims</h2>{owed.length > 0 && <p className="soft">{sum(owed)} still to come</p>}</div>
        {mine.length ? <ClaimList claims={mine.slice(0, 5)} /> : <div className="sheet empty"><p>You have not claimed anything yet. Take a photo of a bill to start.</p></div>}
      </section>
    </>
  );
}
