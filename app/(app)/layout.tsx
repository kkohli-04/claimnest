import { switchView } from '@/app/actions';
import { Nav } from '@/components/Nav';
import { requireMe } from '@/lib/auth';
import { toPay, waitingFor } from '@/lib/claims';
import { one, rows } from '@/lib/db';
import { ROLE_LABEL, type Role } from '@/lib/rules';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const [approvals, payments, mine, sample] = await Promise.all([
    waitingFor(me),
    me.role === 'admin' ? toPay() : [],
    one<{ n: number }>(`SELECT count(*) AS n FROM claims WHERE user_id = $1 AND status = 'needs_info'`, [me.id]),
    me.role === 'admin' || me.viewedBy ? rows<{ id: string; name: string; role: Role }>('SELECT id, name, role FROM users WHERE is_sample AND active ORDER BY role, name') : [],
  ]);
  const items = [
    { href: '/home', label: 'Home' },
    { href: '/claims', label: 'My claims', count: mine!.n },
    ...(me.role !== 'employee' ? [{ href: '/approvals', label: 'Approvals', count: approvals.length }] : []),
    ...(me.role === 'admin' ? [{ href: '/payments', label: 'Payments', count: payments.length }] : []),
    ...(me.role !== 'employee' ? [{ href: '/reports', label: 'Reports' }] : []),
    ...(me.role === 'admin' ? [{ href: '/people', label: 'People and teams' }] : []),
    { href: '/settings', label: 'Settings' },
  ];
  return (
    <div className="shell">
      <Nav company={me.companyName} name={me.name} role={ROLE_LABEL[me.role]} items={items} />
      <div style={{ minWidth: 0 }}>
        {sample.length > 0 && (
          <div className="sample">
            <span>Sample data is on.</span>
            <form action={switchView}>
              <label>See the site as
                <select name="person" key={me.id} defaultValue={me.viewedBy ? me.id : ''}>
                  <option value="">{me.viewedBy ?? me.name} (you)</option>
                  {sample.map((p) => <option key={p.id} value={p.id}>{p.name} ({ROLE_LABEL[p.role].toLowerCase()})</option>)}
                </select>
              </label>
              <button className="plain">Switch</button>
            </form>
          </div>
        )}
        <main>{children}</main>
      </div>
    </div>
  );
}
