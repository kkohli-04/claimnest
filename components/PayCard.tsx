'use client';
import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { markPaid } from '@/app/actions';
import type { Claim, Payout } from '@/lib/claims';
import { rupees } from '@/lib/format';
import { ActionForm } from './ActionForm';

export function PayCard({ name, claims, payout, isSample }: { name: string; claims: Pick<Claim, 'id' | 'number' | 'merchant' | 'amountPaise'>[]; payout?: Payout; isSample: boolean }) {
  const [off, setOff] = useState<string[]>([]);
  const chosen = claims.filter((c) => !off.includes(c.id));
  const total = chosen.reduce((sum, c) => sum + c.amountPaise, 0);
  const upi = payout?.upiId && total && !isSample
    ? `upi://pay?${new URLSearchParams({ pa: payout.upiId, pn: name, am: (total / 100).toFixed(2), cu: 'INR', tn: `Expense ${chosen.map((c) => c.number).join(' ')}`.slice(0, 50) }).toString().replace(/\+/g, '%20').replace('%40', '@')}` : '';
  const [qr, setQr] = useState('');
  useEffect(() => {
    if (upi) QRCode.toString(upi, { type: 'svg', margin: 1 }).then(setQr);
    else setQr('');
  }, [upi]);

  return (
    <section className="sheet pad section" aria-label={`Pay ${name}`}>
      <div className="between"><h2>{name}</h2><p className="strong" style={{ fontSize: 24 }}>{rupees(total)}</p></div>
      <div className="pay">
        <ActionForm action={markPaid} submit="Mark as paid" confirm={`Mark ${rupees(total)} to ${name} as paid? Do this only after the money has been sent.`}>
          <ul className="lines">
            {claims.map((c) => (
              <li key={c.id} className="between" style={{ flexWrap: 'nowrap', padding: '8px 0' }}>
                <span className="tick" style={{ minWidth: 0 }}>
                  <input type="checkbox" name="claim" value={c.id} aria-label={`Include claim ${c.number}`} checked={!off.includes(c.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== c.id) : [...off, c.id])} />
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><Link href={`/claims/${c.id}`}>{c.merchant}</Link> <span className="soft small">claim {c.number}</span></span>
                </span>
                <span className="num">{rupees(c.amountPaise)}</span>
              </li>
            ))}
          </ul>
          <label>Payment reference<span className="hint">The number your bank or UPI app shows after paying.</span><input name="ref" maxLength={80} autoComplete="off" /></label>
        </ActionForm>
        <div className="small">
          {!payout && <p className="warn">{name} has not added a UPI ID or bank account yet. Ask them to add it in Settings.</p>}
          {payout?.kind === 'upi' && (
            <div className="qr">
              {qr && <div role="img" aria-label={`UPI code to pay ${name} ${rupees(total)}`} dangerouslySetInnerHTML={{ __html: qr }} />}
              {isSample && <p className="warn">For a real person, a UPI code to scan appears here.</p>}
              {qr && <p>Scan with any UPI app. The amount is filled in.</p>}
              <p className="strong">{payout.upiId}</p>
              {upi && <a href={upi}>Open UPI app on this phone</a>}
            </div>
          )}
          {payout?.kind === 'bank' && (
            <dl style={{ display: 'grid', gap: 8 }}>
              {[['Name', payout.accountName], ['Bank', payout.bankName], ['Account number', payout.accountNumber], ['IFSC', payout.ifsc]].map(([k, v]) => (
                <div key={k}><dt className="soft">{k}</dt><dd className="strong" style={{ overflowWrap: 'anywhere' }}>{v}</dd></div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}
