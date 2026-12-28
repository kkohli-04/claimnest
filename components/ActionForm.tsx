'use client';
import { startTransition, useActionState, useRef, useState } from 'react';
import type { Result } from '@/app/actions';

type Props = {
  action: (state: Result, form: FormData) => Promise<Result>;
  children?: React.ReactNode; submit: string; busy?: string; className?: string; buttonClass?: string;
  /** Asked before sending, for steps that cannot be undone. */
  confirm?: string; clear?: boolean;
};

export function ActionForm({ action, children, submit, busy = 'Saving…', className, buttonClass, confirm, clear }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [state, send, pending] = useActionState(async (last: Result, data: FormData) => {
    const next = await action(last, data);
    if (clear && next && !next.error) form.current?.reset();
    return next;
  }, null);
  return (
    <form
      ref={form} className={className}
      onSubmit={(e) => {
        // Sending it ourselves keeps what was typed when there is an error to fix.
        e.preventDefault();
        if (pending || (confirm && !window.confirm(confirm))) return;
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => send(data));
      }}
    >
      {children}
      <Notice state={state} />
      <div><button className={buttonClass} disabled={pending}>{pending ? busy : submit}</button></div>
    </form>
  );
}

export function Notice({ state }: { state: Result }) {
  const [copied, setCopied] = useState('');
  return (
    <div role="status" className="notice">
      {state?.error && <p className="message bad">{state.error}</p>}
      {state?.ok && <p className="message">{state.ok}</p>}
      {state?.link && (
        <div className="copy">
          <input readOnly value={state.link} aria-label="Link to send" onFocus={(e) => e.target.select()} />
          <button type="button" className="quiet" onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(state.link!))}>
            {copied === state.link ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
    </div>
  );
}
