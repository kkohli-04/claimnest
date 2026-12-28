import Link from 'next/link';
import type { Claim } from '@/lib/claims';
import { day, rupees } from '@/lib/format';
import { STATUS_LABEL } from '@/lib/rules';

export const Status = ({ of }: { of: Claim['status'] }) => <span className={`status ${of}`}>{STATUS_LABEL[of]}</span>;

export function ClaimList({ claims, showPerson }: { claims: Claim[]; showPerson?: boolean }) {
  return (
    <ul className="sheet lines">
      {claims.map((c) => (
        <li key={c.id}>
          <Link className="line" href={`/claims/${c.id}`}>
            <span className="strong">{c.merchant}</span>
            <span className="strong num">{rupees(c.amountPaise)}</span>
            <span className="soft small">{showPerson ? `${c.userName}, ` : ''}{c.category}, {day(c.spentOn)}{c.receiptMime ? '' : ', no receipt'}</span>
            <span className="num"><Status of={c.status} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
