import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sniff } from '../lib/files.ts';
import { csvCell, rupees, toPaise } from '../lib/format.ts';
import { checkPassword, hashPassword } from '../lib/password.ts';
import { type ClaimFacts, canDecide, canEdit, canPay, canView, type Role } from '../lib/rules.ts';

const who = (id: string, role: Role) => ({ id, role });
const claim = (over: Partial<ClaimFacts> = {}): ClaimFacts => ({ userId: 'emp', managerId: 'boss', status: 'pending', ...over });

test('only the owner, their team manager and admins can see a claim', () => {
  assert.ok(canView(who('emp', 'employee'), claim()));
  assert.ok(canView(who('boss', 'manager'), claim()));
  assert.ok(canView(who('x', 'admin'), claim()));
  assert.ok(!canView(who('x', 'employee'), claim()));
  assert.ok(!canView(who('x', 'manager'), claim()));
  assert.ok(!canView(who('boss', 'employee'), claim()), 'a former manager loses access');
});
test('nobody decides on their own claim', () => {
  for (const role of ['employee', 'manager', 'admin'] as const) assert.ok(!canDecide(who('emp', role), claim({ managerId: 'emp' })));
  assert.ok(canDecide(who('boss', 'manager'), claim()));
});
test('only waiting claims can be decided, and only approved ones paid', () => {
  for (const status of ['needs_info', 'approved', 'rejected', 'paid'] as const) assert.ok(!canDecide(who('a', 'admin'), claim({ status })));
  for (const status of ['pending', 'needs_info', 'rejected', 'paid'] as const) assert.ok(!canPay(who('a', 'admin'), claim({ status })));
  assert.ok(canPay(who('a', 'admin'), claim({ status: 'approved' })));
  assert.ok(!canPay(who('boss', 'manager'), claim({ status: 'approved' })));
});
test('a claim is locked once it is approved', () => {
  assert.ok(canEdit(who('emp', 'employee'), claim()));
  assert.ok(!canEdit(who('emp', 'employee'), claim({ status: 'approved' })));
  assert.ok(!canEdit(who('a', 'admin'), claim()));
});
test('money is read as exact paise', () => {
  assert.equal(toPaise('1,240.5'), 124050);
  assert.equal(toPaise('₹ 0.07'), 7);
  for (const bad of ['', '0', '-5', '1.234', 'abc', '1e5', '99999999999']) assert.equal(toPaise(bad), null, bad);
  assert.equal(rupees(12345600), '₹1,23,456');
  assert.equal(rupees(124050), '₹1,240.50');
});
test('spreadsheet cells cannot run as formulas', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell(-5), '-5');
});
test('receipts are recognised by content', () => {
  assert.equal(sniff(new TextEncoder().encode('%PDF-1.7')), 'application/pdf');
  assert.equal(sniff(new TextEncoder().encode('<svg onload=alert(1)>')), null);
  assert.equal(sniff(new Uint8Array()), null);
});
test('passwords', async () => {
  const stored = await hashPassword('correct horse');
  assert.ok(await checkPassword('correct horse', stored));
  assert.ok(!(await checkPassword('wrong horse', stored)));
});
