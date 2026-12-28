import { saveClaim } from '@/app/actions';
import type { Claim } from '@/lib/claims';
import { CATEGORIES } from '@/lib/config';
import { todayIST } from '@/lib/format';
import { ActionForm } from './ActionForm';
import { ReceiptInput } from './ReceiptInput';

export function ClaimForm({ claim }: { claim?: Claim }) {
  return (
    <ActionForm action={saveClaim} submit={claim ? 'Send again' : 'Send for approval'} busy="Sending…" className="sheet pad">
      {claim && <input type="hidden" name="id" value={claim.id} />}
      <ReceiptInput hasOne={Boolean(claim?.receiptMime)} />
      <label>Where did you spend it?<input name="merchant" defaultValue={claim?.merchant} maxLength={120} placeholder="Shop, hotel or app name" /></label>
      <div className="pair">
        <label>Amount in rupees<input name="amount" inputMode="decimal" defaultValue={claim ? claim.amountPaise / 100 : ''} placeholder="1240" autoComplete="off" /></label>
        <label>Date on the bill<input type="date" name="spentOn" max={todayIST()} defaultValue={claim?.spentOn ?? todayIST()} /></label>
      </div>
      <label>Category
        <select name="category" defaultValue={claim?.category ?? ''}>
          <option value="" disabled>Choose one</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>What was it for?<span className="hint">Optional, but it helps your manager approve faster.</span><textarea name="note" defaultValue={claim?.note} maxLength={1000} /></label>
    </ActionForm>
  );
}
