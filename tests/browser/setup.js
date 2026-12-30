const H = require('./h'), assert = require('assert');
const results = [];
const t = async (name, fn) => { try { await fn(); results.push('PASS ' + name); } catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n').slice(0, 4).join(' | ')); } };

(async () => {
    const h = await H(8784);
    const p = await h.fresh({ schemaVersion: 2, currency: 'PKR' }, {}, { firstRun: true });
    await h.ready(p);
    const wait = () => p.waitForTimeout(900);
    const state = () => p.evaluate(() => ({ c: JSON.parse(localStorage.getItem('__cloud')), available: Finance.position(tracker.money(), localDate()).available, i: tracker.incomes.length }));

    await t('a new account is greeted with the setup', async () => {
        await p.waitForSelector('#setupModal');
        await p.click('#setupModal [data-who="student"]');
        await p.click('#setupModal [data-next]');
        await p.fill('#suBalance', '-5');
        await p.click('#setupModal [data-next]');
        assert.ok(await p.isVisible('#setupModal .mf-error'));
        await p.fill('#suBalance', '7000');
        await p.fill('#suBudget', '12000');
        await p.click('#setupModal [data-next]');
        await p.fill('#suAmount', '3000');
        await p.click('#setupModal [data-next]');
        await wait();
        const s = await state();
        assert.equal(s.c.finance.persona, 'student');
        assert.equal(s.c.finance.openingBalance, 7000);
        assert.equal(s.c.finance.regularIncome.source, 'pocket');
        assert.equal(s.c.budget, 12000);
        assert.equal(s.available, 7000);
        assert.equal(s.i, 0);
    });
    await t('it does not come back', async () => {
        await h.ready(p);
        assert.equal(await p.locator('#setupModal').count(), 0);
    });
    await t('running it again keeps the starting balance', async () => {
        await p.evaluate(() => tracker.openSetup());
        await p.click('#setupModal [data-next]');
        assert.equal(await p.locator('#suBalance').count(), 0);
        await p.click('#setupModal [data-close]');
        assert.equal((await state()).available, 7000);
    });
    await t('skipping is remembered', async () => {
        const n = await h.fresh({ schemaVersion: 2 }, {}, { firstRun: true });
        await h.ready(n);
        await n.click('#setupModal [data-back]');
        await n.waitForTimeout(900);
        await h.ready(n);
        assert.equal(await n.locator('#setupModal').count(), 0);
    });
    await t('an account with records is never interrupted', async () => {
        const n = await h.fresh({ schemaVersion: 2 }, { 'users/u/expenses/1': { id: 1, date: '2026-01-01', amount: 1, category: 'food', description: 'x' } }, { firstRun: true });
        await h.ready(n);
        assert.equal(await n.locator('#setupModal').count(), 0);
    });

    const top = key => p.evaluate(sel => document.querySelector(sel).getBoundingClientRect().top, key);
    await t('cards can be hidden and reordered, and it persists', async () => {
        await p.click('#dashboardPage .cards-btn');
        await p.uncheck('#cardsModal [data-key="stats"]');
        for (let i = 0; i < 6; i++) {
            const up = p.locator('#cardsModal [data-move="-1"][data-key="expenses"]');
            if (await up.isDisabled()) break;
            await up.click();
        }
        await p.click('#cardsModal [data-save]');
        await wait();
        await h.ready(p);
        assert.ok(await p.isHidden('#quickStats'));
        assert.ok(await top('.main-content') < await top('.summary'));
        assert.ok(await top('#dashboardPage .hero') < await top('.main-content'));
        assert.deepEqual((await state()).c.finance.layout.dashboard.hidden, ['stats']);
    });
    await t('back to normal restores the page without reload', async () => {
        await p.click('#dashboardPage .cards-btn');
        await p.click('#cardsModal [data-reset]');
        await wait();
        assert.ok(await top('.main-content') > await top('.summary'));
        assert.ok(await p.isVisible('#quickStats'));
        assert.ok(!(await state()).c.finance.layout.dashboard);
    });
    await t('savings cards can be hidden too', async () => {
        await p.evaluate(() => tracker.switchPage('savings'));
        await p.waitForTimeout(400);
        await p.click('#savingsPage .cards-btn');
        await p.uncheck('#cardsModal [data-key="income"]');
        await p.click('#cardsModal [data-save]');
        await wait();
        assert.ok(await p.isHidden('#savingsPage .sv-row'));
    });

    console.log(results.join('\n'));
    console.log('page errors:', h.errs);
    if (results.some(r => r.startsWith('FAIL')) || h.errs.length) process.exitCode = 1;
    await h.b.close();
    h.srv.close();
})();
