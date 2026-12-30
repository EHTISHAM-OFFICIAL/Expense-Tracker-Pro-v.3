const test = require('node:test');
const assert = require('node:assert');
const Finance = require('../assets/js/app/app-finance.js');

const data = extra => ({
    expenses: [], incomes: [], savingsTransactions: [], loans: [], savingsGoals: [],
    finance: Finance.clean({ openingDate: '2026-01-01', openingBalance: 1000 }), ...extra
});

test('a split bill adds up to the last paisa', () => {
    assert.deepStrictEqual(Finance.splitShares(100, 2, true), { each: 33.33, yours: 33.34 });
    assert.deepStrictEqual(Finance.splitShares(100, 2, false), { each: 33.33, yours: 33.33 });
});

test('a friend paying: no phantom money, and repaying is counted once', () => {
    const loan = { id: 1, type: 'owed', amount: 300, currentBalance: 300, date: '2026-03-01', shareRecorded: true, paymentHistory: [] };
    const expenses = [{ id: 1, date: '2026-03-01', amount: 300 }];
    assert.strictEqual(Finance.position(data({ expenses, loans: [loan] }), '2026-03-02').available, 1000);
    const repaid = { ...loan, currentBalance: 0, status: 'paid', paymentHistory: [{ id: 2, date: '2026-03-02', amount: 300, type: 'payment' }] };
    assert.strictEqual(Finance.position(data({ expenses, loans: [repaid] }), '2026-03-03').available, 700);
});

test('money until the next income sets aside what is spoken for', () => {
    const r = Finance.runway(data({
        loans: [{ id: 1, type: 'owed', amount: 100, currentBalance: 100, date: '2025-12-01', dueDate: '2026-03-05', paymentHistory: [] }],
        savingsGoals: [{ id: 1, status: 'active', recurring: { amount: 50, nextDate: '2026-03-08' } }],
        expenses: [{ id: 1, date: '2026-03-01', amount: 200 }]
    }), '2026-03-01', '2026-03-11', 150);
    // 1000 opening + 100 borrowed before the start date is not counted, - 200 spent
    assert.strictEqual(r.available, 800);
    assert.strictEqual(r.free, 500);
    assert.strictEqual(r.days, 10);
    assert.strictEqual(r.perDay, 50);
    assert.strictEqual(r.lasts, 2);
    assert.strictEqual(r.enough, false);
});

test('no starting balance means no runway', () => {
    assert.strictEqual(Finance.runway(data({ finance: Finance.clean({}) }), '2026-03-01', '2026-04-01'), null);
});

test('a semester plan is cleaned and divided by the weeks left', () => {
    const plan = Finance.clean({ semester: { start: '2026-03-29', costs: { fee: '40000', books: -5, junk: 9 } } }).semester;
    assert.deepStrictEqual(plan.costs, { fee: 40000 });
    const p = Finance.semesterPlan(plan, 8000, '2026-03-01');
    assert.deepStrictEqual([p.left, p.days, p.perWeek], [32000, 28, 8000]);
    assert.strictEqual(Finance.clean({ semester: { start: 'soon', costs: { fee: 1 } } }).semester, null);
});
