'use client';
import { useState } from 'react';
import type { Payout } from '@/lib/claims';

export function PayoutFields({ now }: { now?: Payout }) {
  const [kind, setKind] = useState(now?.kind ?? 'upi');
  return (
    <>
      <div className="row" role="radiogroup" aria-label="How to pay you">
        <label className="tick"><input type="radio" name="kind" value="upi" checked={kind === 'upi'} onChange={() => setKind('upi')} /> UPI</label>
        <label className="tick"><input type="radio" name="kind" value="bank" checked={kind === 'bank'} onChange={() => setKind('bank')} /> Bank account</label>
      </div>
      {kind === 'upi' ? (
        <label>UPI ID<input key="upi" name="upiId" defaultValue={now?.upiId ?? ''} placeholder="name@bank" autoCapitalize="none" autoComplete="off" /></label>
      ) : (
        <>
          <label>Name on the account<input name="accountName" defaultValue={now?.accountName ?? ''} autoComplete="off" /></label>
          <label>Bank<input name="bankName" defaultValue={now?.bankName ?? ''} autoComplete="off" /></label>
          <div className="pair">
            <label>Account number<input name="accountNumber" defaultValue={now?.accountNumber ?? ''} inputMode="numeric" autoComplete="off" /></label>
            <label>IFSC code<input name="ifsc" defaultValue={now?.ifsc ?? ''} autoCapitalize="characters" autoComplete="off" /></label>
          </div>
        </>
      )}
    </>
  );
}
