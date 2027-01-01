// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const F = require('../assets/js/app/app-finance.js');

const data = (x = {}) => ({ expenses: [], incomes: [], savingsTransactions: [], loans: [], challenges: [], finance: {}, ...x });
const e = (date, amount) => ({ date, amount });
const tx = (type, date, amount, goalId = 1, toGoalId) => ({ type, date, amount, goalId, toGoalId });
const start = { openingDate: '2026-01-01', openingBalance: 1000 };

test('savings move money without being income or expense', () => {
    const d = data({ finance: start, incomes: [e('2026-02-01', 500)], expenses: [e('2026-02-02', 200)],
        savingsTransactions: [tx('deposit', '2026-02-03', 300), tx('withdraw', '2026-02-04', 50)] });
    const p = F.position(d, '2026-12-31');
    assert.deepStrictEqual([p.income, p.expenses, p.savings, p.available, p.net], [500, 200, 250, 1050, 1300]);
});

test('transfers between goals change no total', () => {
    const d = data({ finance: start, savingsTransactions: [tx('deposit', '2026-02-01', 300), tx('transfer', '2026-02-02', 120, 1, 2)] });
    const p = F.position(d, '2026-12-31');
    assert.deepStrictEqual([p.savings, p.available, p.net], [300, 700, 1000]);
    assert.deepStrictEqual([F.goalBalance(d.savingsTransactions, 1), F.goalBalance(d.savingsTransactions, 2)], [180, 120]);
});

test('money saved earlier does not leave the balance', () => {
    const p = F.position(data({ finance: start, savingsTransactions: [tx('opening', '2026-02-01', 400)] }), '2026-12-31');
    assert.deepStrictEqual([p.savings, p.available, p.net], [400, 1000, 1400]);
});

test('cents do not drift', () => {
    const d = data({ finance: { openingDate: '2026-01-01', openingBalance: 0 }, incomes: [e('2026-01-02', 0.1), e('2026-01-02', 0.2)] });
    assert.strictEqual(F.position(d, '2026-12-31').available, 0.3);
});

test('records before the starting date or after today do not move the balance', () => {
    const d = data({ finance: start, expenses: [e('2025-12-31', 900), e('2026-03-01', 100), e('2027-01-01', 50)] });
    assert.strictEqual(F.position(d, '2026-12-31').available, 900);
});

test('no starting balance means no available figure, not a wrong one', () => {
    const p = F.position(data({ expenses: [e('2026-01-01', 5)] }), '2026-12-31');
    assert.deepStrictEqual([p.available, p.net], [null, null]);
});

test('loans move cash but not net position, and repayments are counted once', () => {
    const borrowed = { type: 'owed', date: '2026-02-01', amount: 500, currentBalance: 300, status: 'partial',
        paymentHistory: [{ type: 'payment', date: '2026-03-01', amount: 200 }] };
    const lent = { type: 'lent', date: '2026-02-01', amount: 100, currentBalance: 60, status: 'partial',
        paymentHistory: [{ type: 'payment', date: '2026-03-01', amount: 40 }] };
    // repaying what you owe is an expense record in this app
    const d = data({ finance: start, loans: [borrowed, lent], expenses: [e('2026-03-01', 200)] });
    const p = F.position(d, '2026-12-31');
    assert.strictEqual(p.available, 1000 + 500 - 200 - 100 + 40);
    assert.strictEqual(p.net, 1000);
    d.finance = { ...start, countLoans: false };
    assert.strictEqual(F.position(d, '2026-12-31').available, 800);
});

test('forgiving a loan loses the receivable, not more cash', () => {
    const lent = { type: 'lent', date: '2026-02-01', amount: 100, currentBalance: 0, status: 'forgiven', forgivenAsSadaqah: true,
        paymentHistory: [{ type: 'forgiven', date: '2026-04-01', amount: 100 }] };
    const p = F.position(data({ finance: start, loans: [lent] }), '2026-12-31');
    assert.deepStrictEqual([p.available, p.net], [900, 900]);
});

test('calendar and July financial years, leap years and the year boundary', () => {
    assert.strictEqual(F.yearOf('2026-12-31'), 2026);
    assert.strictEqual(F.yearOf('2027-01-01'), 2027);
    assert.strictEqual(F.yearOf('2027-06-30', 7), 2026);
    assert.strictEqual(F.yearOf('2027-07-01', 7), 2027);
    assert.deepStrictEqual(F.yearRange(2027, 3), { from: '2027-03-01', to: '2028-02-29' });
    assert.deepStrictEqual(F.yearRange(2026, 3), { from: '2026-03-01', to: '2027-02-28' });
    assert.strictEqual(F.yearLabel(2026, 7), 'FY 2026–27');
});

test('a new year starts at zero while all-time keeps everything', () => {
    const d = data({ expenses: [e('2026-12-31', 70), e('2027-01-01', 5)], incomes: [e('2026-12-31', 100)] });
    const thisYear = F.periodTotals(d, F.periodRange('this', 1, '2027-01-01'));
    const lastYear = F.periodTotals(d, F.periodRange('last', 1, '2027-01-01'));
    const all = F.periodTotals(d, F.periodRange('all', 1, '2027-01-01'));
    assert.deepStrictEqual([thisYear.expenses, thisYear.income, lastYear.expenses, all.expenses], [5, 0, 70, 75]);
    // nothing opened on 1 January: still zero in March
    assert.strictEqual(F.periodTotals(d, F.periodRange('this', 1, '2027-03-10')).expenses, 5);
});

test('monthly rows fill gaps and give a savings rate only with income', () => {
    const d = data({ incomes: [e('2026-01-05', 200)], savingsTransactions: [tx('deposit', '2026-01-06', 50), tx('deposit', '2026-03-06', 10)] });
    const rows = F.monthly(d, '2026-03-20');
    assert.deepStrictEqual(rows.map(r => [r.month, r.saved, r.rate]), [['2026-01', 50, 25], ['2026-02', 0, null], ['2026-03', 10, null]]);
});

test('overdraft is found by date, not by entry order', () => {
    assert.strictEqual(F.overdraft([tx('withdraw', '2026-02-01', 10), tx('deposit', '2026-02-01', 10)]), null);
    assert.deepStrictEqual(F.overdraft([tx('deposit', '2026-03-01', 10), tx('withdraw', '2026-02-01', 4)]), { goalId: 1, date: '2026-02-01', short: 4 });
});

test('goal progress and on-track check', () => {
    const goal = { id: 1, target: 1200, targetDate: '2026-12-31' };
    const list = [tx('deposit', '2026-03-05', 100), tx('deposit', '2026-04-05', 100), tx('deposit', '2026-05-05', 100)];
    const p = F.goalProgress(goal, list, '2026-06-15');
    assert.deepStrictEqual([p.balance, p.remaining, p.percent, p.pace, p.required, p.track], [300, 900, 25, 100, 128.58, 'behind']);
});

test('contributions keep the month day and have stable IDs', () => {
    assert.strictEqual(F.nextContribution('2027-01-31', 'monthly', 31), '2027-02-28');
    assert.strictEqual(F.nextContribution('2027-02-28', 'monthly', 31), '2027-03-31');
    assert.strictEqual(F.contributionId(5, '2027-01-01'), F.contributionId(5, '2027-01-01'));
    assert.ok(Number.isSafeInteger(F.contributionId(Date.now(), '2027-01-01')));
});

const history = () => data({ finance: { openingDate: '2025-01-01', openingBalance: 1000 },
    incomes: [e('2025-05-01', 500), e('2026-05-01', 700)],
    expenses: [e('2025-06-01', 200), e('2026-06-01', 100)],
    savingsTransactions: [tx('deposit', '2025-07-01', 300), tx('withdraw', '2026-07-01', 250), tx('deposit', '2026-08-01', 40)],
    loans: [{ type: 'owed', date: '2025-02-01', amount: 50, currentBalance: 50, status: 'active', paymentHistory: [] }],
    challenges: [{ startDate: '2025-02-01' }] });

test('resetting a past year removes it but keeps today’s balances', () => {
    const d = history();
    const plan = F.planReset(d, 2025, '2026-12-28');
    assert.deepStrictEqual(plan.counts, { expenses: 1, incomes: 1, savingsTransactions: 1, loans: 0, challenges: 1 });
    assert.deepStrictEqual([plan.after.available, plan.after.savings, plan.after.net], [plan.before.available, plan.before.savings, plan.before.net]);
    assert.strictEqual(F.overdraft(plan.next.savingsTransactions), null);
    assert.strictEqual(plan.next.loans.length, 1, 'open loan kept');
    assert.strictEqual(d.expenses.length, 2, 'planning changes nothing');
});

test('resetting the current year returns balances to the start of the year', () => {
    const d = history();
    const plan = F.planReset(d, 2026, '2026-12-28');
    const atStart = F.position(d, '2025-12-31');
    assert.deepStrictEqual([plan.after.available, plan.after.savings], [atStart.available, atStart.savings]);
    assert.strictEqual(plan.next.expenses.length, 1);
});

test('stored settings are cleaned before use', () => {
    const F = require('../assets/js/app/app-finance.js');
    const cleaned = F.clean({ openingDate: 'soon', openingBalance: '12.345', fyStartMonth: 13, yearTargets: { 2027: { savings: -5, spending: '100' }, bad: { savings: 1 } }, startPage: 'x' });
    assert.equal(cleaned.openingDate, '');
    assert.equal(cleaned.openingBalance, 12.35);
    assert.equal(cleaned.fyStartMonth, 1);
    assert.deepEqual(cleaned.yearTargets, { 2027: { spending: 100 } });
    assert.equal(cleaned.startPage, 'dashboard');
    assert.equal(F.clean(null).countLoans, true);
});

test('a due recurring payment has one ID everywhere, close to its date', () => {
    const id = Finance.dueId(5, '2027-01-01');
    assert.equal(id, Finance.dueId(5, '2027-01-01'));
    assert.notEqual(id, Finance.dueId(6, '2027-01-01'));
    assert.ok(id >= Date.UTC(2027, 0, 1) && id < Date.UTC(2027, 0, 2));
});

test('a loan paid on two devices keeps both payments', () => {
    const base = { id: 1, amount: 500, currentBalance: 500, status: 'pending', paymentHistory: [] };
    const paid = (id, amount) => ({ ...base, currentBalance: 500 - amount, status: 'partial', paymentHistory: [{ id, amount, type: 'payment' }] });
    const { record, conflicts } = Finance.mergeRecord(base, paid(11, 50), paid(12, 100));
    assert.deepEqual(record.paymentHistory.map(p => p.amount), [100, 50]);
    assert.equal(record.currentBalance, 350);
    assert.equal(record.status, 'partial');
    assert.deepEqual(conflicts, []);
});

test('separate edits join; the same field changed twice is reported', () => {
    const base = { id: 2, amount: 100, description: 'Net', lastAdded: '2026-12-01' };
    const joined = Finance.mergeRecord(base, { ...base, amount: 120 }, { ...base, lastAdded: '2027-01-01' });
    assert.deepEqual(joined.record, { id: 2, amount: 120, description: 'Net', lastAdded: '2027-01-01' });
    assert.deepEqual(joined.conflicts, []);
    const clash = Finance.mergeRecord(base, { ...base, amount: 120 }, { ...base, amount: 130 });
    assert.equal(clash.record.amount, 130);
    assert.deepEqual(clash.conflicts, ['amount']);
});

test('field order alone is not a change', () => {
    const base = { id: 3, recurring: { amount: 10, day: 1 } };
    const cloud = { recurring: { day: 1, amount: 10 }, id: 3 };
    const local = { id: 3, recurring: { amount: 20, day: 1 } };
    const { record, conflicts } = Finance.mergeRecord(base, local, cloud);
    assert.equal(record.recurring.amount, 20);
    assert.deepEqual(conflicts, []);
});
