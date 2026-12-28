'use server';
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { allow, endSession, fingerprint, getMe, newToken, requireMe, startSession, viewAs, visitorIp } from '@/lib/auth';
import { getClaim } from '@/lib/claims';
import { CATEGORIES, MAX_RECEIPT_BYTES } from '@/lib/config';
import { type Db, isDuplicate, one, rows, tx } from '@/lib/db';
import { sniff } from '@/lib/files';
import { todayIST, toPaise } from '@/lib/format';
import { checkPassword, hashPassword } from '@/lib/password';
import { canDecide, canEdit, canPay, canView, type Role } from '@/lib/rules';
import { addSample, clearSample } from '@/lib/sample';

export type Result = { error?: string; ok?: string; link?: string } | null;

/** A message meant for the person. Anything else that goes wrong stays a server error. */
class Stop extends Error {}
const attempt = async (work: () => Promise<Result>): Promise<Result> => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Stop) return { error: error.message };
    throw error;
  }
};
const text = (form: FormData, name: string, max = 120) => String(form.get(name) ?? '').trim().slice(0, max);
const need = (form: FormData, name: string, message: string, max?: number) => {
  const value = text(form, name, max);
  if (!value) throw new Stop(message);
  return value;
};
const idOrNull = (value: string) => (/^[0-9a-f-]{36}$/i.test(value) ? value : null);
const email = (form: FormData) => {
  const value = text(form, 'email', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Stop('Enter a full email address, like name@company.com.');
  return value;
};
const password = (form: FormData, name = 'password') => {
  const value = String(form.get(name) ?? '');
  if (value.length < 10) throw new Stop('Use a password of at least 10 characters.');
  if (value.length > 200) throw new Stop('Use a password of 200 characters or fewer.');
  return value;
};
const limit = async (key: string, count: number, minutes: number) => {
  if (!(await allow(key, count, minutes))) throw new Stop('Too many tries. Wait a few minutes, then try again.');
};
const note = (db: Db, claimId: string, userId: string, kind: string, body = '') =>
  rows('INSERT INTO events (claim_id, user_id, kind, body) VALUES ($1, $2, $3, $4)', [claimId, userId, kind, body], db);
const refresh = () => revalidatePath('/', 'layout');
const linkTo = async (path: string) => {
  const h = await headers();
  const host = h.get('host')!;
  return `${host.startsWith('localhost') ? 'http' : 'https'}://${host}${path}`;
};

// ---------------------------------------------------------------- getting in

/** Runs once: the first person names the company and becomes its admin. */
export const setUp = async (_: Result, form: FormData): Promise<Result> => {
  const result = await attempt(async () => {
    const company = need(form, 'company', 'Enter your company name.');
    const name = need(form, 'name', 'Enter your name.');
    const address = email(form);
    const hash = await hashPassword(password(form));
    const id = await tx(async (db) => {
      const made = await one('INSERT INTO company (name) VALUES ($1) ON CONFLICT DO NOTHING RETURNING 1', [company], db);
      if (!made) throw new Stop('This company is already set up. Ask your admin for a join link.');
      const user = await one<{ id: string }>(`INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'admin') RETURNING id`, [name, address, hash], db);
      if (form.get('sample')) await addSample(db);
      return user!.id;
    });
    await startSession(id);
    return null;
  });
  if (result) return result;
  redirect('/home');
};

export const logIn = async (_: Result, form: FormData): Promise<Result> => {
  const result = await attempt(async () => {
    const address = email(form);
    await limit(`login:${await visitorIp()}:${address}`, 8, 15);
    await limit(`login:${address}`, 40, 60);
    const user = await one<{ id: string; password_hash: string; active: boolean }>('SELECT id, password_hash, active FROM users WHERE lower(email) = $1', [address]);
    // Do the same slow check when the email is unknown, so response time does not reveal who has an account.
    const right = await checkPassword(String(form.get('password') ?? ''), user?.password_hash ?? 'AAAAAAAAAAAAAAAAAAAAAA==.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
    if (!user || !right) throw new Stop('That email and password do not match.');
    if (!user.active) throw new Stop('This account is switched off. Ask your admin.');
    await startSession(user.id);
    return null;
  });
  if (result) return result;
  redirect('/home');
};

export async function logOut() {
  await endSession();
  redirect('/login');
}

export const join = async (_: Result, form: FormData): Promise<Result> => {
  const result = await attempt(async () => {
    await limit(`join:${await visitorIp()}`, 60, 60);
    const name = need(form, 'name', 'Enter your name.');
    const address = email(form);
    const hash = await hashPassword(password(form));
    const token = fingerprint(text(form, 'token'));
    const id = await tx(async (db) => {
      const invite = await one<{ team_id: string | null; role: Role; single_use: boolean }>('SELECT * FROM invites WHERE token_hash = $1 AND expires_at > now() FOR UPDATE', [token], db);
      if (!invite) throw new Stop('This link has expired. Ask your admin for a new one.');
      if (invite.single_use) await rows('DELETE FROM invites WHERE token_hash = $1', [token], db);
      const user = await one<{ id: string }>('INSERT INTO users (name, email, password_hash, role, team_id) VALUES ($1, $2, $3, $4, $5) RETURNING id', [name, address, hash, invite.role, invite.team_id], db);
      return user!.id;
    }).catch((error) => {
      if (isDuplicate(error)) throw new Stop('This email already has an account. Log in instead.');
      throw error;
    });
    await startSession(id);
    return null;
  });
  if (result) return result;
  redirect('/home');
};

export const resetPassword = async (_: Result, form: FormData): Promise<Result> => {
  const result = await attempt(async () => {
    await limit(`reset:${await visitorIp()}`, 20, 60);
    const hash = await hashPassword(password(form));
    const id = await tx(async (db) => {
      const reset = await one<{ user_id: string }>('DELETE FROM password_resets WHERE token_hash = $1 AND expires_at > now() RETURNING user_id', [fingerprint(text(form, 'token'))], db);
      if (!reset) throw new Stop('This link has expired. Ask your admin for a new one.');
      await rows('UPDATE users SET password_hash = $2 WHERE id = $1', [reset.user_id, hash], db);
      await rows('DELETE FROM sessions WHERE user_id = $1', [reset.user_id], db);
      return reset.user_id;
    });
    await startSession(id);
    return null;
  });
  if (result) return result;
  redirect('/home');
};

// ------------------------------------------------------------------- claims

async function readClaim(form: FormData) {
  const amount = toPaise(text(form, 'amount'));
  const merchant = need(form, 'merchant', 'Enter where you spent the money.');
  if (!amount) throw new Stop('Enter the amount in rupees, like 1240 or 1240.50.');
  const spentOn = text(form, 'spentOn');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn) || Number.isNaN(Date.parse(spentOn))) throw new Stop('Choose the date on the bill.');
  if (spentOn > todayIST()) throw new Stop('The bill date cannot be in the future.');
  const category = text(form, 'category');
  if (!(CATEGORIES as readonly string[]).includes(category)) throw new Stop('Choose a category.');

  const file = form.get('receipt');
  let receipt: { mime: string; bytes: Buffer; sha: string } | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_RECEIPT_BYTES) throw new Stop('This file is too big. Use one under 3.5 MB.');
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = sniff(bytes);
    if (!mime) throw new Stop('Use a photo (JPG, PNG or WebP) or a PDF for the receipt.');
    receipt = { mime, bytes, sha: createHash('sha256').update(bytes).digest('hex') };
  }
  return { amount, merchant, spentOn, category, note: text(form, 'note', 1000), receipt };
}
const saveReceipt = (db: Db, claimId: string, r: { mime: string; bytes: Buffer; sha: string }) =>
  rows(`INSERT INTO receipts VALUES ($1, $2, $3, $4) ON CONFLICT (claim_id) DO UPDATE SET mime = excluded.mime, bytes = excluded.bytes, sha256 = excluded.sha256`, [claimId, r.mime, r.bytes, r.sha], db);

export const saveClaim = async (_: Result, form: FormData): Promise<Result> => {
  const me = await requireMe();
  let id = text(form, 'id');
  const result = await attempt(async () => {
    const c = await readClaim(form);
    await tx(async (db) => {
      if (id) {
        const old = await getClaim(id, db);
        if (!old || !canEdit(me, old)) throw new Stop('This claim can no longer be changed.');
        await rows(`UPDATE claims SET merchant = $2, amount_paise = $3, spent_on = $4, category = $5, note = $6, status = 'pending', version = version + 1 WHERE id = $1`,
          [id, c.merchant, c.amount, c.spentOn, c.category, c.note], db);
        await note(db, id, me.id, old.status === 'needs_info' ? 'resubmitted' : 'edited');
      } else {
        if (!c.receipt && !form.get('noReceipt')) throw new Stop('Add the receipt, or tick “I have no receipt”.');
        const next = await one<{ n: number }>('UPDATE company SET last_claim_no = last_claim_no + 1 RETURNING last_claim_no AS n', [], db);
        id = (await one<{ id: string }>('INSERT INTO claims (number, user_id, team_id, merchant, amount_paise, spent_on, category, note) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
          [next!.n, me.id, me.teamId, c.merchant, c.amount, c.spentOn, c.category, c.note], db))!.id;
        await note(db, id, me.id, 'submitted');
      }
      if (c.receipt) await saveReceipt(db, id, c.receipt);
    });
    return null;
  });
  if (result) return result;
  refresh();
  redirect(`/claims/${id}`);
};

export const withdrawClaim = async (_: Result, form: FormData): Promise<Result> => {
  const me = await requireMe();
  const result = await attempt(async () => {
    await tx(async (db) => {
      const c = await getClaim(text(form, 'id'), db);
      if (!c || !canEdit(me, c)) throw new Stop('This claim can no longer be withdrawn.');
      await rows('DELETE FROM claims WHERE id = $1', [c.id], db);
    });
    return null;
  });
  if (result) return result;
  refresh();
  redirect('/claims');
};

const DECISIONS = { approved: 'Claim approved.', rejected: 'Claim rejected.', needs_info: 'Sent back for changes.' } as const;

export const decide = async (_: Result, form: FormData): Promise<Result> => {
  const me = await requireMe();
  return attempt(async () => {
    const decision = text(form, 'decision') as keyof typeof DECISIONS;
    if (!Object.hasOwn(DECISIONS, decision)) throw new Stop('Choose approve, send back or reject.');
    const reason = text(form, 'reason', 1000);
    if (decision !== 'approved' && !reason) throw new Stop('Write a short reason, so they know what to do next.');
    await tx(async (db) => {
      const c = await getClaim(text(form, 'id'), db);
      if (!c || !canView(me, c)) throw new Stop('This claim no longer exists.');
      if (!canDecide(me, c)) throw new Stop(c.userId === me.id ? 'Someone else has to decide on your own claim.' : 'This claim has already been decided.');
      if (c.version !== Number(form.get('version'))) throw new Stop('This claim was just edited. Reload the page and check it again.');
      await rows('UPDATE claims SET status = $2, decided_by = $3, decided_at = now(), version = version + 1 WHERE id = $1', [c.id, decision, me.id], db);
      await note(db, c.id, me.id, decision, reason);
    });
    refresh();
    return { ok: DECISIONS[decision] };
  });
};

export const comment = async (_: Result, form: FormData): Promise<Result> => {
  const me = await requireMe();
  return attempt(async () => {
    const body = need(form, 'body', 'Write a message first.', 1000);
    const c = await getClaim(text(form, 'id'));
    if (!c || !canView(me, c)) throw new Stop('This claim no longer exists.');
    await rows('INSERT INTO events (claim_id, user_id, kind, body) VALUES ($1, $2, $3, $4)', [c.id, me.id, 'comment', body]);
    refresh();
    return { ok: 'Message added.' };
  });
};

/** Marks one person's approved claims as paid together. All of them, or none. */
export const markPaid = async (_: Result, form: FormData): Promise<Result> => {
  const me = await requireMe();
  return attempt(async () => {
    const ref = need(form, 'ref', 'Enter the payment reference, so it can be traced later.');
    const ids = [...new Set(form.getAll('claim').map(String))].sort();
    if (!ids.length) throw new Stop('Choose at least one claim.');
    await tx(async (db) => {
      let person = '';
      for (const id of ids) {
        const c = await getClaim(id, db);
        if (!c || !canPay(me, c)) throw new Stop('One of these claims is already paid or has changed. Nothing was saved. Reload and check.');
        if (person && person !== c.userId) throw new Stop('Pay one person at a time.');
        person = c.userId;
        await rows(`UPDATE claims SET status = 'paid', paid_by = $2, paid_at = now(), payment_ref = $3, version = version + 1 WHERE id = $1`, [id, me.id, ref], db);
        await note(db, id, me.id, 'paid', ref);
      }
    });
    refresh();
    return { ok: 'Marked as paid.' };
  });
};

// ------------------------------------------------------- people and settings

export const createInvite = async (_: Result, form: FormData): Promise<Result> => {
  await requireMe('admin');
  return attempt(async () => {
    const role = text(form, 'role') as Role;
    if (!['employee', 'manager', 'admin'].includes(role)) throw new Stop('Choose a role.');
    const token = newToken();
    // One link can bring in a whole team of employees. A link that gives extra power works once.
    await rows(`INSERT INTO invites VALUES ($1, $2, $3, $4, now() + interval '7 days')`, [fingerprint(token), idOrNull(text(form, 'team')), role, role !== 'employee']);
    return { ok: role === 'employee' ? 'Send this link to your team. It works for 7 days.' : 'Send this link to one person. It works once, within 7 days.', link: await linkTo(`/join/${token}`) };
  });
};
export const cancelInvites = async (): Promise<Result> => {
  await requireMe('admin');
  await rows('DELETE FROM invites');
  return { ok: 'All join links have been switched off.' };
};

export const createReset = async (_: Result, form: FormData): Promise<Result> => {
  await requireMe('admin');
  return attempt(async () => {
    const id = idOrNull(text(form, 'id'));
    if (!id || !(await one('SELECT 1 FROM users WHERE id = $1 AND active', [id]))) throw new Stop('This person does not have an active account.');
    const token = newToken();
    await rows('DELETE FROM password_resets WHERE user_id = $1 OR expires_at < now()', [id]);
    await rows(`INSERT INTO password_resets VALUES ($1, $2, now() + interval '1 day')`, [fingerprint(token), id]);
    return { ok: 'Send this link only to them. It works once, within 24 hours.', link: await linkTo(`/reset/${token}`) };
  });
};

export const updatePerson = async (_: Result, form: FormData): Promise<Result> => {
  await requireMe('admin');
  return attempt(async () => {
    const id = idOrNull(text(form, 'id'));
    const role = text(form, 'role') as Role;
    if (!id || !['employee', 'manager', 'admin'].includes(role)) throw new Stop('Choose a role.');
    const active = form.get('active') === 'yes';
    await tx(async (db) => {
      await rows('SELECT pg_advisory_xact_lock(724002)', [], db); // two admins cannot remove each other at the same moment
      await rows('UPDATE users SET role = $2, team_id = $3, active = $4 WHERE id = $1', [id, role, idOrNull(text(form, 'team')), active], db);
      if (!(await one(`SELECT 1 FROM users WHERE role = 'admin' AND active`, [], db))) throw new Stop('The company needs at least one admin. Make someone else an admin first.');
      if (role === 'employee' || !active) await rows('UPDATE teams SET manager_id = NULL WHERE manager_id = $1', [id], db);
      if (!active) await rows('DELETE FROM sessions WHERE user_id = $1', [id], db);
    });
    refresh();
    return { ok: 'Saved.' };
  });
};

export const saveTeam = async (_: Result, form: FormData): Promise<Result> => {
  await requireMe('admin');
  return attempt(async () => {
    const id = idOrNull(text(form, 'id'));
    const name = need(form, 'name', 'Enter a team name.', 60);
    const manager = idOrNull(text(form, 'manager'));
    const typed = text(form, 'budget');
    const budget = typed ? toPaise(typed) : null;
    if (typed && !budget) throw new Stop('Enter the budget in rupees, like 50000, or leave it empty.');
    if (manager && !(await one(`SELECT 1 FROM users WHERE id = $1 AND active AND role <> 'employee'`, [manager]))) throw new Stop('Choose a manager or admin to run this team.');
    try {
      if (id) await rows('UPDATE teams SET name = $2, manager_id = $3, monthly_budget_paise = $4 WHERE id = $1', [id, name, manager, budget]);
      else await rows('INSERT INTO teams (name, manager_id, monthly_budget_paise) VALUES ($1, $2, $3)', [name, manager, budget]);
    } catch (error) {
      if (isDuplicate(error)) throw new Stop('A team with this name already exists.');
      throw error;
    }
    refresh();
    return { ok: id ? 'Saved.' : 'Team added.' };
  });
};

export const savePayout = async (_: Result, form: FormData): Promise<Result> => {
  const me = await requireMe();
  return attempt(async () => {
    let row: (string | null)[];
    if (text(form, 'kind') === 'upi') {
      const upi = text(form, 'upiId').toLowerCase();
      if (!/^[a-z0-9._-]{2,}@[a-z0-9]{2,}$/.test(upi)) throw new Stop('Enter a UPI ID like name@bank.');
      row = ['upi', upi, null, null, null, null];
    } else {
      const number = text(form, 'accountNumber').replace(/\s/g, '');
      const ifsc = text(form, 'ifsc').toUpperCase();
      if (!/^\d{6,18}$/.test(number)) throw new Stop('Enter the account number using digits only.');
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new Stop('Enter the 11-character IFSC code from your cheque book, like ABCD0123456.');
      row = ['bank', null, need(form, 'accountName', 'Enter the name on the account.'), need(form, 'bankName', 'Enter the bank name.'), number, ifsc];
    }
    await rows(
      `INSERT INTO payout_details VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (user_id) DO UPDATE SET kind = excluded.kind, upi_id = excluded.upi_id,
         account_name = excluded.account_name, bank_name = excluded.bank_name, account_number = excluded.account_number, ifsc = excluded.ifsc, updated_at = now()`, [me.id, ...row]);
    refresh();
    return { ok: 'Saved. Your claims will be paid here.' };
  });
};

export const changePassword = async (_: Result, form: FormData): Promise<Result> => {
  const me = await requireMe();
  return attempt(async () => {
    if (me.viewedBy) throw new Stop('Sample people do not have a password.');
    await limit(`password:${me.id}`, 8, 15);
    const user = await one<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [me.id]);
    if (!(await checkPassword(String(form.get('current') ?? ''), user!.password_hash))) throw new Stop('Your current password is not right.');
    const hash = await hashPassword(password(form));
    await rows('UPDATE users SET password_hash = $2 WHERE id = $1', [me.id, hash]);
    await rows('DELETE FROM sessions WHERE user_id = $1', [me.id]); // signs out every other device
    await startSession(me.id);
    return { ok: 'Password changed. Other devices have been logged out.' };
  });
};

export const saveCompany = async (_: Result, form: FormData): Promise<Result> => {
  await requireMe('admin');
  return attempt(async () => {
    await rows('UPDATE company SET name = $1', [need(form, 'company', 'Enter the company name.')]);
    refresh();
    return { ok: 'Saved.' };
  });
};

// -------------------------------------------------------------- sample data

export const loadSample = async (): Promise<Result> => {
  await requireMe('admin');
  return attempt(async () => {
    await tx(async (db) => {
      await rows('SELECT pg_advisory_xact_lock(724003)', [], db);
      if (await one('SELECT 1 FROM users WHERE is_sample', [], db)) throw new Stop('Sample data is already here.');
      await addSample(db);
    });
    refresh();
    return { ok: 'Sample data added.' };
  });
};
export const removeSample = async (): Promise<Result> => {
  await requireMe('admin');
  await tx(clearSample);
  refresh();
  return { ok: 'Sample data removed. Real people and claims were not touched.' };
};
export async function switchView(form: FormData) {
  await getMe();
  await viewAs(idOrNull(text(form, 'person')));
  refresh();
  redirect('/home');
}
