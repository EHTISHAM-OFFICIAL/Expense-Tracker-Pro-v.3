const test = require('node:test');
const assert = require('node:assert');
const Finance = require('../assets/js/app/app-finance.js');

const spend = (date, amount, description = 'Lunch', category = 'food') => ({ date, amount, description, category });
const data = {
    incomes: [{ date: '2026-11-01', amount: 1000 }],
    savingsTransactions: [{ date: '2026-11-03', type: 'deposit', amount: 200, goalId: 1 }],
    loans: [],
    expenses: [spend('2026-10-20', 100), spend('2026-11-02', 0.1, 'Tea'), spend('2026-11-02', 0.2, 'tea '),
        spend('2026-11-05', 149.7, 'Books', 'education'), spend('2026-12-01', 999)]
};

test('recap totals one month in exact amounts', () => {
    const r = Finance.recap(data, '2026-11', '2026-12-30');
    assert.equal(r.totals.expenses, 150);
    assert.equal(r.totals.saved, 200);
    assert.equal(r.previous, 100);
    assert.equal(r.change, 50);
    assert.equal(r.categories[0].name, 'education');
    assert.deepEqual(r.habit, { name: 'Tea', count: 2, total: 0.3 });
    assert.equal(r.biggest.name, 'Books');
    assert.equal(r.days, 30);
    assert.equal(r.noSpendDays, 28);
});

test('no-spend days start at the first record and stop today', () => {
    const r = Finance.recap(data, '2026-10', '2026-12-30');
    assert.equal(r.days, 12); // 20th to 31st
    assert.equal(r.noSpendDays, 11);
    assert.equal(r.change, null);
    assert.equal(Finance.recap(data, '2026-12', '2026-12-10').days, 10);
});

test('a month with nothing, or before any record, is empty', () => {
    const r = Finance.recap(data, '2026-09', '2026-12-30');
    assert.equal(r.empty, true);
    assert.equal(r.days, 0);
    assert.equal(r.habit, null);
    assert.equal(r.biggest, null);
});

test('a year review adds up twelve months and compares with the year before', () => {
    const r = Finance.yearReview({ ...data, expenses: [...data.expenses, spend('2025-03-01', 1000)] }, 2026, 1, '2027-01-01');
    assert.equal(r.totals.expenses, 1249);
    assert.equal(r.previous, 1000);
    assert.equal(r.change, 25);
    assert.equal(r.current, false);
    assert.equal(r.months.length, 12);
    assert.equal(r.months[0].month, '2026-01');
    assert.equal(r.months[10].expenses, 150);
    assert.equal(r.biggestMonth.month, '2026-12');
    assert.equal(r.days, 365);
    assert.equal(r.noSpendDays, 361);
});

test('a year review follows the month the financial year starts in', () => {
    const r = Finance.yearReview(data, 2026, 11, '2026-12-15');
    assert.equal(r.months[0].month, '2026-11');
    assert.equal(r.months[11].month, '2027-10');
    assert.equal(r.totals.expenses, 1149);
    assert.equal(r.previous, 100);
    assert.equal(r.current, true);
    assert.equal(r.days, 45);
});

test('a year with nothing in it has no biggest month', () => {
    const r = Finance.yearReview(data, 2024, 1, '2027-01-01');
    assert.equal(r.biggestMonth, null);
    assert.equal(r.change, null);
    assert.equal(r.days, 0);
    assert.equal(r.empty, true);
});
