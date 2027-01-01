const test = require('node:test');
const assert = require('node:assert');
const X = require('../assets/js/app/app-explore.js');

const spend = (date, amount, description = 'Tea', category = 'food') => ({ date, amount, description, category });
const data = over => ({ expenses: [], incomes: [], savingsTransactions: [], loans: [], finance: {}, ...over });

test('preset ranges, with weeks starting on Monday', () => {
    const today = '2027-01-02'; // a Saturday
    assert.deepStrictEqual(X.presetRange('week', today), { from: '2026-12-28', to: today });
    assert.deepStrictEqual(X.presetRange('lastWeek', today), { from: '2026-12-21', to: '2026-12-27' });
    assert.deepStrictEqual(X.presetRange('lastMonth', today), { from: '2026-12-01', to: '2026-12-31' });
    assert.deepStrictEqual(X.presetRange('quarter', '2026-08-15'), { from: '2026-07-01', to: '2026-08-15' });
    assert.deepStrictEqual(X.presetRange('custom', today, { from: '2026-05-09', to: '2026-05-01' }), { from: '2026-05-01', to: '2026-05-09' });
});

test('a period so far is compared with the same stretch before it', () => {
    const against = (key, today, mode = 'previous') => X.compareRange(key, X.presetRange(key, today), mode);
    assert.deepStrictEqual(against('month', '2026-03-31'), { from: '2026-02-01', to: '2026-02-28' });
    assert.deepStrictEqual(against('month', '2026-05-10'), { from: '2026-04-01', to: '2026-04-10' });
    assert.deepStrictEqual(against('week', '2027-01-02'), { from: '2026-12-21', to: '2026-12-26' });
    assert.deepStrictEqual(against('lastMonth', '2026-03-15'), { from: '2026-01-01', to: '2026-01-31' });
    assert.deepStrictEqual(against('last7', '2026-03-15'), { from: '2026-03-02', to: '2026-03-08' });
    assert.deepStrictEqual(against('year', '2028-02-29', 'lastYear'), { from: '2027-01-01', to: '2027-02-28' });
});

test('totals keep savings apart from spending and count days from the first record', () => {
    const records = data({
        expenses: [spend('2026-05-04', 100.1), spend('2026-05-05', 200.2, 'Bus', 'transport'), spend('2026-05-09', 50)],
        incomes: [{ date: '2026-05-04', amount: 1000 }],
        savingsTransactions: [{ date: '2026-05-06', amount: 300, type: 'deposit' }, { date: '2026-05-07', amount: 100, type: 'withdraw' }]
    });
    const result = X.analyse(records, { from: '2026-05-01', to: '2026-05-31' }, '2026-05-10');
    assert.strictEqual(result.expenses, 350.3);
    assert.strictEqual(result.saved, 200);
    assert.strictEqual(result.cashFlow, 649.7);
    assert.strictEqual(result.savingsRate, 20);
    assert.strictEqual(result.days, 7); // 4 May to 10 May
    assert.strictEqual(result.perDay, 50.04);
    assert.strictEqual(result.perMonth, null); // too few days to guess a month
    assert.strictEqual(result.weekend, 25);
});

test('repeat small purchases and sharp category rises are found', () => {
    const records = data({
        expenses: [
            ...['01', '02', '03'].map(d => spend(`2026-05-${d}`, 20, 'Tea')),
            spend('2026-05-04', 500, 'Shoes', 'shopping'), spend('2026-05-05', 400, 'Bag', 'shopping'),
            spend('2026-05-06', 300, 'Fare', 'transport'), spend('2026-04-06', 100, 'Fare', 'transport')
        ]
    });
    const now = X.analyse(records, { from: '2026-05-01', to: '2026-05-31' }, '2026-05-31');
    const before = X.analyse(records, { from: '2026-04-01', to: '2026-04-30' }, '2026-05-31');
    assert.deepStrictEqual(now.small.map(s => [s.key, s.count, s.total]), [['tea', 3, 60]]);
    const transport = X.categoryChanges(now, before).find(c => c.key === 'transport');
    assert.deepStrictEqual([transport.change, transport.growing], [200, true]);
});

test('health says nothing when there is not enough to say it with', () => {
    const empty = X.health(data(), 0, '2026-05-10');
    for (const name of ['savingsRate', 'spendRatio', 'withinBudget', 'variation', 'change', 'monthsCovered', 'pace']) assert.strictEqual(empty[name], null);
});

test('health uses full months and estimates when the budget runs out', () => {
    const records = data({
        // January is left out: recording began part way through it
        expenses: [spend('2026-01-20', 5000), spend('2026-02-10', 1000), spend('2026-03-10', 1000), spend('2026-04-10', 1300), spend('2026-05-03', 600)],
        incomes: ['02', '03', '04'].map(m => ({ date: `2026-${m}-01`, amount: 2000 })),
        savingsTransactions: ['02', '03', '04'].map(m => ({ date: `2026-${m}-02`, amount: 500, type: 'deposit' }))
    });
    const result = X.health(records, 1200, '2026-05-10');
    assert.strictEqual(result.months, 3);
    assert.strictEqual(result.savingsRate, 25);
    assert.strictEqual(result.spendRatio, 55);
    assert.deepStrictEqual(result.withinBudget, { kept: 2, of: 3 });
    assert.strictEqual(result.change.percent, 30);
    assert.strictEqual(result.monthsCovered, 1.4);
    assert.strictEqual(result.pace.date, '2026-05-20');
});
