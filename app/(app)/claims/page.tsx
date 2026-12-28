import type { Metadata } from 'next';
import Link from 'next/link';
import { ClaimList } from '@/components/ClaimList';
import { requireMe } from '@/lib/auth';
import { myClaims } from '@/lib/claims';
import { STATUS_LABEL, type Status } from '@/lib/rules';

export const metadata: Metadata = { title: 'My claims' };

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await requireMe();
  const { status } = await searchParams;
  const all = await myClaims(me);
  const shown = status ? all.filter((c) => c.status === status) : all;
  const used = (Object.keys(STATUS_LABEL) as Status[]).filter((s) => all.some((c) => c.status === s));
  return (
    <>
      <div className="between"><h1>My claims</h1><Link className="button" href="/claims/new">New claim</Link></div>
      {used.length > 1 && (
        <div className="filters">
          <Link href="/claims" aria-current={!status ? 'true' : undefined}>All</Link>
          {used.map((s) => <Link key={s} href={`/claims?status=${s}`} aria-current={status === s ? 'true' : undefined}>{STATUS_LABEL[s]}</Link>)}
        </div>
      )}
      {shown.length ? <ClaimList claims={shown} /> : <p className="sheet pad">{all.length ? 'No claims with this status.' : 'Your claims will show here once you send the first one.'}</p>}
    </>
  );
}
