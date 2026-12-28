import { APP_NAME } from '@/lib/config';

/** Frame for the pages people see before they are logged in. */
export const Gate = ({ company, children }: { company?: string; children: React.ReactNode }) => (
  <div className="gate">
    <header><b style={{ fontSize: 22 }}>{company ?? APP_NAME}</b><p>Send a bill, get it approved, get paid back.</p></header>
    <section>{children}</section>
  </div>
);
