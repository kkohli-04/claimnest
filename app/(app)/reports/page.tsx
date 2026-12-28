import type { Metadata } from 'next';
import { ClaimList } from '@/components/ClaimList';
import { requireMe } from '@/lib/auth';
import { budgets, type Claim, claimsInMonth } from '@/lib/claims';
import { monthName, rupees, todayIST } from '@/lib/format';

export const metadata: Metadata = { title: 'Reports' };

function Bars({ title, claims, by }: { title: string; claims: Claim[]; by: (c: Claim) => string }) {
  const sums = new Map<string, number>();
  for (const c of claims) sums.set(by(c), (sums.get(by(c)) ?? 0) + c.amountPaise);
  const list = [...sums].sort((a, b) => b[1] - a[1]);
  return (
    <section className="sheet pad section">
      <h2>{title}</h2>
      <ul className="bars">
        {list.map(([name, sum]) => <li key={name}><div className="between" style={{ flexWrap: 'nowrap' }}><span>{name}</span><span className="strong num">{rupees(sum)}</span></div><div className="bar"><i style={{ width: `${(sum / list[0][1]) * 100}%` }} /></div></li>)}
      </ul>
    </section>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireMe('manager', 'admin');
  const asked = (await searchParams).month ?? '';
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : todayIST().slice(0, 7);
  const [all, teams] = await Promise.all([claimsInMonth(me, month), budgets(me, month)]);
  const counted = all.filter((c) => c.status !== 'rejected');
  const sum = (...s: string[]) => rupees(all.filter((c) => s.includes(c.status)).reduce((n, c) => n + c.amountPaise, 0));
  return (
    <>
      <div className="between">
        <h1>{monthName(month)}</h1>
        <div className="row">
          <form method="get" className="row"><label className="row" style={{ flexWrap: 'nowrap' }}>Month<input type="month" name="month" defaultValue={month} max={todayIST().slice(0, 7)} /></label><button className="quiet">Show</button></form>
          {all.length > 0 && <a className="button quiet" href={`/export?month=${month}`} download>Download for Excel</a>}
        </div>
      </div>
      {all.length === 0 ? <p className="sheet pad">No claims with a bill date in this month.</p> : (
        <>
          <div className="sheet pad figures">
            <div><b>{sum('paid')}</b>paid back</div><div><b>{sum('approved')}</b>approved, to be paid</div><div><b>{sum('pending', 'needs_info')}</b>not decided yet</div><div><b>{sum('rejected')}</b>rejected</div>
          </div>
          {teams.some((t) => t.budgetPaise) && (
            <section className="sheet pad section">
              <h2>Team budgets</h2>
              <ul className="bars">
                {teams.filter((t) => t.budgetPaise).map((t) => {
                  const part = t.usedPaise / t.budgetPaise!;
                  return <li key={t.id}><div className="between"><span>{t.name}</span><span><b>{rupees(t.usedPaise)}</b> of {rupees(t.budgetPaise!)}{part > 1 && ', over budget'}</span></div><div className="bar"><i className={part > 1 ? 'over' : ''} style={{ width: `${Math.min(part, 1) * 100}%` }} /></div></li>;
                })}
              </ul>
            </section>
          )}
          {counted.length > 0 && <div className="columns"><Bars title="By category" claims={counted} by={(c) => c.category} /><Bars title="By person" claims={counted} by={(c) => c.userName} /></div>}
          <section className="section"><h2>All claims</h2><ClaimList claims={all} showPerson /></section>
        </>
      )}
    </>
  );
}
