import type { Metadata } from 'next';
import { cancelInvites, createInvite, createReset, saveTeam, updatePerson } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { requireMe } from '@/lib/auth';
import { one, rows } from '@/lib/db';
import { ROLE_LABEL, type Role } from '@/lib/rules';

export const metadata: Metadata = { title: 'People and teams' };

type Person = { id: string; name: string; email: string; role: Role; active: boolean; team: string | null; isSample: boolean };
type Team = { id: string; name: string; manager: string | null; budget: number | null; people: number };

export default async function Page() {
  await requireMe('admin');
  const [people, teams, links] = await Promise.all([
    rows<Person>('SELECT id, name, email, role, active, team_id AS team, is_sample AS "isSample" FROM users ORDER BY active DESC, lower(name)'),
    rows<Team>('SELECT id, name, manager_id AS manager, monthly_budget_paise AS budget, (SELECT count(*) FROM users u WHERE u.team_id = t.id AND u.active) AS people FROM teams t ORDER BY lower(name)'),
    one<{ n: number }>('SELECT count(*) AS n FROM invites WHERE expires_at > now()'),
  ]);
  const bosses = people.filter((p) => p.active && p.role !== 'employee');
  const roles = (Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>);
  const teamOptions = [<option key="" value="">No team</option>, ...teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)];
  const teamFields = (t?: Team) => (
    <>
      <label>Team name<input name="name" defaultValue={t?.name} maxLength={60} /></label>
      <label>Who approves its claims<select name="manager" defaultValue={t?.manager ?? ''}><option value="">Any admin</option>{bosses.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Monthly budget in rupees<span className="hint">Optional. Going over it shows a warning, it does not block claims.</span><input name="budget" inputMode="decimal" defaultValue={t?.budget ? t.budget / 100 : ''} /></label>
    </>
  );
  return (
    <>
      <h1>People and teams</h1>
      <div className="columns">
        <section className="sheet pad section">
          <h2>Invite people</h2>
          <p>Create a link and send it on WhatsApp or email. Whoever opens it makes their own account.</p>
          <ActionForm action={createInvite} submit="Create join link" busy="Creating…">
            <div className="pair"><label>They join as<select name="role">{roles}</select></label><label>Team<select name="team">{teamOptions}</select></label></div>
          </ActionForm>
          {links!.n > 0 && <ActionForm action={cancelInvites} submit="Switch off all join links" buttonClass="plain" confirm="Switch off every join link you have sent? People who already joined are not affected." />}
        </section>
        <section className="sheet pad section">
          <h2>Teams</h2>
          {teams.length === 0 && <p>A team has one person who approves its claims. Add your first team.</p>}
          {teams.map((t) => <details key={t.id}><summary>{t.name} ({t.people} {t.people === 1 ? 'person' : 'people'})</summary><ActionForm action={saveTeam} submit="Save team"><input type="hidden" name="id" value={t.id} />{teamFields(t)}</ActionForm></details>)}
          <details open={teams.length === 0}><summary>Add a team</summary><ActionForm action={saveTeam} submit="Add team" clear>{teamFields()}</ActionForm></details>
        </section>
      </div>
      <section className="section">
        <h2>Everyone</h2>
        <ul className="sheet lines">
          {people.map((p) => (
            <li key={p.id}>
              <ActionForm action={updatePerson} submit="Save" className="person" buttonClass="quiet">
                <div style={{ minWidth: 0, overflowWrap: 'anywhere', alignSelf: 'center' }}><p className="strong">{p.name}{p.isSample && <span className="soft"> (sample)</span>}{!p.active && <span className="soft"> (switched off)</span>}</p><p className="soft small">{p.email}</p></div>
                <input type="hidden" name="id" value={p.id} />
                <label>Role<select name="role" key={p.role} defaultValue={p.role}>{roles}</select></label>
                <label>Team<select name="team" key={p.team} defaultValue={p.team ?? ''}>{teamOptions}</select></label>
                <label className="tick" style={{ minHeight: 46 }}><input type="checkbox" name="active" value="yes" defaultChecked={p.active} /> Can log in</label>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
      <section className="sheet pad section" style={{ maxWidth: 520 }}>
        <h2>Someone forgot their password</h2>
        <ActionForm action={createReset} submit="Create reset link" busy="Creating…" buttonClass="quiet">
          <label>Person<select name="id">{people.filter((p) => p.active && !p.isSample).map((p) => <option key={p.id} value={p.id}>{p.name}, {p.email}</option>)}</select></label>
        </ActionForm>
      </section>
    </>
  );
}
