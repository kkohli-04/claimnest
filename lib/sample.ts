import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { type Db, one, rows } from './db';
import { hashPassword } from './password';
import { CLAIMS, PEOPLE, TEAMS } from './sample-data';

export async function addSample(db: Db) {
  const admin = await one<{ id: string }>(`SELECT id FROM users WHERE role = 'admin' AND active ORDER BY created_at LIMIT 1`, [], db);
  const locked = await hashPassword(randomBytes(32).toString('hex')); // nobody can log in as a sample person
  const team: Record<string, string> = {};
  const user: Record<string, string> = {};
  for (const t of TEAMS) {
    const taken = await one('SELECT 1 FROM teams WHERE lower(name) = lower($1)', [t.name], db);
    team[t.name] = (await one<{ id: string }>('INSERT INTO teams (name, monthly_budget_paise, is_sample) VALUES ($1, $2, true) RETURNING id', [taken ? `${t.name} (sample)` : t.name, t.budget], db))!.id;
  }
  for (const p of PEOPLE) {
    user[p.key] = (await one<{ id: string }>('INSERT INTO users (name, email, password_hash, role, team_id, is_sample) VALUES ($1, $2, $3, $4, $5, true) RETURNING id',
      [p.name, `${p.key}@sample.example`, locked, p.role, team[p.team]], db))!.id;
  }
  for (const t of TEAMS) await rows('UPDATE teams SET manager_id = $2 WHERE id = $1', [team[t.name], user[t.manager]], db);
  await rows(`INSERT INTO payout_details (user_id, kind, upi_id) VALUES ($1, 'upi', 'rohan@sample'), ($2, 'upi', 'kabir@sample')`, [user.rohan, user.kabir], db);
  await rows(`INSERT INTO payout_details (user_id, kind, account_name, bank_name, account_number, ifsc) VALUES ($1, 'bank', 'Isha Menon', 'Sample Bank', '000000001234', 'SMPL0000001')`, [user.isha], db);

  for (const c of [...CLAIMS].sort((a, b) => b.daysAgo - a.daysAgo)) {
    const teamName = PEOPLE.find((p) => p.key === c.who)!.team;
    const boss = TEAMS.find((t) => t.name === teamName)!.manager;
    const decider = boss === c.who ? admin!.id : user[boss];
    const decided = c.status !== 'pending';
    const paid = c.status === 'paid';
    const number = (await one<{ n: number }>('UPDATE company SET last_claim_no = last_claim_no + 1 RETURNING last_claim_no AS n', [], db))!.n;
    const id = (await one<{ id: string }>(
      `INSERT INTO claims (number, user_id, team_id, merchant, amount_paise, spent_on, category, note, status, decided_by, decided_at, paid_by, paid_at, payment_ref, created_at)
       VALUES ($1, $2, $3, $4, $5, (now() AT TIME ZONE 'Asia/Kolkata')::date - $6::int, $7, $8, $9, $10, $11, $12, $13, $14, now() - make_interval(days => $6)) RETURNING id`,
      [number, user[c.who], team[teamName], c.merchant, c.paise, c.daysAgo, c.category, c.note, c.status,
        decided ? decider : null, decided ? new Date(Date.now() - (c.daysAgo - 1) * 86_400_000) : null,
        paid ? admin!.id : null, paid ? new Date(Date.now() - (c.daysAgo - 2) * 86_400_000) : null, paid ? `SAMPLE-${1000 + number}` : null], db))!.id;
    const bytes = Buffer.from(c.png, 'base64');
    await rows('INSERT INTO receipts VALUES ($1, $2, $3, $4)', [id, 'image/png', bytes, createHash('sha256').update(bytes).digest('hex')], db);
    const event = (who: string, kind: string, body: string, days: number) =>
      rows('INSERT INTO events (claim_id, user_id, kind, body, created_at) VALUES ($1, $2, $3, $4, $5)', [id, who, kind, body, new Date(Date.now() - days * 86_400_000)], db);
    await event(user[c.who], 'submitted', '', c.daysAgo);
    if (decided) await event(decider, paid ? 'approved' : c.status, c.message, c.daysAgo - 1);
    if (paid) await event(admin!.id, 'paid', `SAMPLE-${1000 + number}`, c.daysAgo - 2);
  }
}

/** Claims, bills and history of sample people go with them. */
export async function clearSample(db: Db) {
  await rows('DELETE FROM users WHERE is_sample', [], db);
  await rows('DELETE FROM teams WHERE is_sample', [], db);
}
