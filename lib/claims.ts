import 'server-only';
import { type Db, one, rows } from './db';
import type { Me } from './auth';
import type { Status } from './rules';

export type Claim = {
  id: string; number: number; userId: string; userName: string; teamId: string | null; teamName: string | null; managerId: string | null;
  merchant: string; amountPaise: number; spentOn: string; category: string; note: string; status: Status; version: number;
  decidedBy: string | null; paidBy: string | null; paidAt: Date | null; paymentRef: string | null; receiptMime: string | null; createdAt: Date;
};

const SELECT = `
  SELECT c.id, c.number, c.user_id AS "userId", u.name AS "userName", c.team_id AS "teamId", t.name AS "teamName", t.manager_id AS "managerId",
         c.merchant, c.amount_paise AS "amountPaise", c.spent_on AS "spentOn", c.category, c.note, c.status, c.version,
         d.name AS "decidedBy", p.name AS "paidBy", c.paid_at AS "paidAt", c.payment_ref AS "paymentRef", r.mime AS "receiptMime", c.created_at AS "createdAt"
    FROM claims c JOIN users u ON u.id = c.user_id LEFT JOIN teams t ON t.id = c.team_id
    LEFT JOIN users d ON d.id = c.decided_by LEFT JOIN users p ON p.id = c.paid_by LEFT JOIN receipts r ON r.claim_id = c.id`;

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** Locks the row when called inside a transaction, so two people cannot act on one claim at once. */
export const getClaim = async (id: string, db?: Db): Promise<Claim | undefined> =>
  isUuid(id) ? one<Claim>(`${SELECT} WHERE c.id = $1 ${db ? 'FOR UPDATE OF c' : ''}`, [id], db) : undefined;

export const myClaims = (me: Me) => rows<Claim>(`${SELECT} WHERE c.user_id = $1 ORDER BY c.number DESC LIMIT 500`, [me.id]);

/** Admins see every team, managers see the teams they run. Own claims are left out: someone else has to decide them. */
const TEAM_SCOPE = `($2 = 'admin' OR t.manager_id = $1)`;
export const waitingFor = (me: Me) =>
  me.role === 'employee' ? Promise.resolve([]) : rows<Claim>(`${SELECT} WHERE c.status = 'pending' AND c.user_id <> $1 AND ${TEAM_SCOPE} ORDER BY c.number`, [me.id, me.role]);
export const toPay = () => rows<Claim>(`${SELECT} WHERE c.status = 'approved' ORDER BY u.name, c.number`);

export const claimsInMonth = (me: Me, month: string) =>
  rows<Claim>(`${SELECT} WHERE c.spent_on >= $3::date AND c.spent_on < $3::date + interval '1 month' AND ${TEAM_SCOPE} ORDER BY c.spent_on, c.number`, [me.id, me.role, `${month}-01`]);

export const lookAlikes = (c: Claim) =>
  rows<Claim & { sameReceipt: boolean }>(
    `SELECT x.*, coalesce(rx.sha256 = rc.sha256, false) AS "sameReceipt" FROM (${SELECT} WHERE c.id <> $1 AND c.status <> 'rejected') x
       LEFT JOIN receipts rx ON rx.claim_id = x.id LEFT JOIN receipts rc ON rc.claim_id = $1
      WHERE rx.sha256 = rc.sha256 OR (x."amountPaise" = $2 AND x."spentOn" = $3::date AND lower(x.merchant) = lower($4)) LIMIT 5`,
    [c.id, c.amountPaise, c.spentOn, c.merchant]);

export type Event = { id: number; kind: string; body: string; by: string | null; createdAt: Date };
export const history = (claimId: string) =>
  rows<Event>(`SELECT e.id, e.kind, e.body, u.name AS by, e.created_at AS "createdAt" FROM events e LEFT JOIN users u ON u.id = e.user_id WHERE claim_id = $1 ORDER BY e.id`, [claimId]);

export type Budget = { id: string; name: string; budgetPaise: number | null; usedPaise: number };
/** Rejected claims do not count towards a team's budget. */
export const budgets = (me: Me, month: string) =>
  rows<Budget>(
    `SELECT t.id, t.name, t.monthly_budget_paise AS "budgetPaise",
            coalesce(sum(c.amount_paise) FILTER (WHERE c.status <> 'rejected'), 0)::bigint AS "usedPaise"
       FROM teams t LEFT JOIN claims c ON c.team_id = t.id AND c.spent_on >= $3::date AND c.spent_on < $3::date + interval '1 month'
      WHERE ${TEAM_SCOPE} GROUP BY t.id ORDER BY t.name`, [me.id, me.role, `${month}-01`]);

export type Payout = { userId: string; kind: 'upi' | 'bank'; upiId: string | null; accountName: string | null; bankName: string | null; accountNumber: string | null; ifsc: string | null };
const PAYOUT = `SELECT user_id AS "userId", kind, upi_id AS "upiId", account_name AS "accountName", bank_name AS "bankName", account_number AS "accountNumber", ifsc FROM payout_details`;
export const myPayout = (me: Me) => one<Payout>(`${PAYOUT} WHERE user_id = $1`, [me.id]);
export const payoutsFor = (ids: string[]) => rows<Payout>(`${PAYOUT} WHERE user_id = ANY($1)`, [ids]);
