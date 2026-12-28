import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { comment, withdrawClaim } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { Status } from '@/components/ClaimList';
import { Decide } from '@/components/Decide';
import { requireMe } from '@/lib/auth';
import { budgets, getClaim, history, lookAlikes } from '@/lib/claims';
import { day, moment, monthName, rupees } from '@/lib/format';
import { canDecide, canEdit, canPay, canView } from '@/lib/rules';

export const metadata: Metadata = { title: 'Claim' };

const DID: Record<string, string> = {
  submitted: 'sent this claim', edited: 'changed this claim', resubmitted: 'fixed this and sent it again', approved: 'approved this',
  rejected: 'rejected this', needs_info: 'asked for changes', paid: 'paid this', comment: 'wrote',
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMe();
  const c = await getClaim((await params).id);
  if (!c || !canView(me, c)) notFound();
  const deciding = canDecide(me, c);
  const [events, twins, teams] = await Promise.all([history(c.id), deciding ? lookAlikes(c) : [], deciding ? budgets(me, c.spentOn.slice(0, 7)) : []]);
  const team = teams.find((t) => t.id === c.teamId);
  const stamp = { paid: 'Paid', approved: 'Approved', rejected: 'Rejected' }[c.status as string];
  const file = `/receipts/${c.id}?v=${c.version}`;
  return (
    <div className="claim">
      <div className="section" style={{ gap: 28 }}>
        <article className="voucher">
          <div className="between" style={{ alignItems: 'start' }}>
            <div className="section" style={{ gap: 6 }}><p className="soft">Claim {c.number}</p><h1>{c.merchant}</h1></div>
            {stamp ? <span className={`stamp ${c.status}`}>{stamp}</span> : <Status of={c.status} />}
          </div>
          <p className="total">{rupees(c.amountPaise)}</p>
          <dl>
            <div><dt>Claimed by</dt><dd>{c.userName}</dd></div>
            <div><dt>Team</dt><dd>{c.teamName ?? 'No team'}</dd></div>
            <div><dt>Date on the bill</dt><dd>{day(c.spentOn)}</dd></div>
            <div><dt>Category</dt><dd>{c.category}</dd></div>
            {c.status === 'paid' && <div><dt>Paid on</dt><dd>{moment(c.paidAt!)}</dd></div>}
            {c.status === 'paid' && <div><dt>Payment reference</dt><dd>{c.paymentRef}</dd></div>}
          </dl>
          {c.note && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{c.note}</p>}
          {canEdit(me, c) && (
            <div className="row">
              <Link className="button quiet" href={`/claims/${c.id}/edit`}>Change it</Link>
              <ActionForm action={withdrawClaim} submit="Withdraw claim" busy="Removing…" buttonClass="danger" confirm="Withdraw this claim? It will be deleted."><input type="hidden" name="id" value={c.id} /></ActionForm>
            </div>
          )}
        </article>
        <section className="receipt">
          <h2>Receipt</h2>
          {!c.receiptMime && <p className="sheet pad soft">No receipt was added.</p>}
          {c.receiptMime?.startsWith('image/') && <a href={file} target="_blank"><img className="sheet" src={file} alt={`Receipt from ${c.merchant}`} /></a>}
          {c.receiptMime === 'application/pdf' && <p><a className="button quiet" href={file} target="_blank">Open the PDF receipt</a></p>}
        </section>
      </div>
      <aside className="section" style={{ gap: 28 }}>
        {twins.length > 0 && (
          <div className="warn"><p className="strong">Possible duplicate</p>
            {twins.map((t) => <p key={t.id}><Link href={`/claims/${t.id}`}>Claim {t.number}</Link> by {t.userName} has {t.sameReceipt ? 'the same receipt file' : 'the same shop, amount and date'}.</p>)}
          </div>
        )}
        {deciding && (
          <section className="sheet pad section">
            <h2>Your decision</h2>
            {team?.budgetPaise && <p className="small">{team.name} has claimed {rupees(team.usedPaise)} of its {rupees(team.budgetPaise)} budget for {monthName(c.spentOn.slice(0, 7))}, with this claim counted.</p>}
            <Decide key={c.version} id={c.id} version={c.version} />
          </section>
        )}
        {c.status === 'pending' && c.userId === me.id && <p className="sheet pad">{me.role === 'employee' ? 'Your manager will look at this next.' : 'Someone else has to decide on your own claim.'}</p>}
        {canPay(me, c) && <Link className="button" href="/payments">Go to payments</Link>}
        <section className="section">
          <h2>What happened</h2>
          <ul className="story">
            {events.map((e) => (
              <li key={e.id}>
                <p><b>{e.by ?? 'Someone who left'}</b> {DID[e.kind] ?? e.kind}</p>
                {e.body && <p>{e.kind === 'paid' ? `Reference: ${e.body}` : e.body}</p>}
                <p className="soft small">{moment(e.createdAt)}</p>
              </li>
            ))}
          </ul>
          <ActionForm action={comment} submit="Send message" busy="Sending…" buttonClass="quiet" clear>
            <input type="hidden" name="id" value={c.id} />
            <label>Write a message<textarea name="body" maxLength={1000} /></label>
          </ActionForm>
        </section>
      </aside>
    </div>
  );
}
