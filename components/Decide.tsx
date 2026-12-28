'use client';
import { startTransition, useActionState } from 'react';
import { decide } from '@/app/actions';
import { Notice } from './ActionForm';

export function Decide({ id, version }: { id: string; version: number }) {
  const [state, send, pending] = useActionState(decide, null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        if (!pending) startTransition(() => send(data));
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <label>Message to them<span className="hint">Needed only if you send it back or reject it.</span><textarea name="reason" maxLength={1000} /></label>
      <Notice state={state} />
      <div style={{ display: 'grid', gap: 10 }}>
        <button name="decision" value="approved" disabled={pending}>Approve</button>
        <button name="decision" value="needs_info" className="quiet" disabled={pending}>Send back for changes</button>
        <button name="decision" value="rejected" className="danger" disabled={pending}>Reject</button>
      </div>
    </form>
  );
}
