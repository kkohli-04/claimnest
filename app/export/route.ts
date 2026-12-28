import { getMe } from '@/lib/auth';
import { claimsInMonth } from '@/lib/claims';
import { csvCell } from '@/lib/format';
import { STATUS_LABEL } from '@/lib/rules';

export async function GET(request: Request) {
  const me = await getMe();
  const month = new URL(request.url).searchParams.get('month') ?? '';
  if (!me || me.role === 'employee' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return new Response('Not found', { status: 404 });
  const head = ['Claim', 'Bill date', 'Person', 'Team', 'Shop', 'Category', 'Amount (INR)', 'Status', 'Decided by', 'Paid by', 'Payment reference', 'Note'];
  const lines = (await claimsInMonth(me, month)).map((c) => [c.number, c.spentOn, c.userName, c.teamName, c.merchant, c.category, c.amountPaise / 100, STATUS_LABEL[c.status], c.decidedBy, c.paidBy, c.paymentRef, c.note]);
  // The leading mark tells Excel the file is UTF-8, so names in Hindi and the like open correctly.
  return new Response(`\uFEFF${[head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n')}\r\n`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="expenses-${month}.csv"`, 'Cache-Control': 'private, no-store' },
  });
}
