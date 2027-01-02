// The "Explore a period" card on Analytics
const H = require('./h');
(async () => {
    const h = await H(8797);
    const p = await h.fresh({}, 'u-explore', { viewport: { width: 360, height: 740 } });
    await h.ready(p);
    await p.evaluate(() => {
        const t = window.tracker, today = localDate();
        const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return localDate(d); };
        t.budget = 5000;
        for (let i = 0; i < 120; i++) t.expenses.push({ id: i + 1, date: day(i), amount: 40 + i % 7 * 10, description: i % 3 ? 'Tea' : '<img src=x>', category: i % 2 ? 'food' : 'transport', paymentMethod: 'cash' });
        t.switchPage('analytics');
        t.renderAnalytics();
    });
    let failed = 0;
    const check = (name, ok) => { console.log(`${ok ? 'ok' : 'FAIL'} ${name}`); if (!ok) failed++; };
    const card = p.locator('#explore');
    check('card shows', await card.isVisible());
    check('record text stays text', await p.locator('#explore img').count() === 0);
    await card.locator('[data-ex="preset"]').selectOption('last30');
    check('30 days counted', (await card.locator('.ex-tiles').innerText()).includes('30 purchases'));
    await card.locator('[data-ex="preset"]').selectOption('custom');
    await card.locator('[data-ex="customFrom"]').fill(await p.evaluate(() => localDate()));
    check('custom date applies', (await card.locator('.ex-tiles').innerText()).includes('1 purchase'));
    await card.locator('[data-ex="mode"]').selectOption('custom');
    check('two sets of dates', await card.locator('input[type="date"]').count() === 4);
    await card.locator('[data-ex="preset"]').selectOption('last30');
    await card.locator('[data-part="categories"] button.ex-row').first().click();
    check('category opens detail', await p.locator('#detailPanel.open').isVisible());
    check('detail lists expenses', await p.locator('#detailPanel [data-expense]').count() > 0);
    await p.keyboard.press('Escape');
    for (const part of ['items', 'small', 'patterns', 'health']) await card.locator(`[data-part="${part}"] summary`).click();
    await p.evaluate(() => window.tracker.renderAnalytics());
    check('open parts stay open', await card.locator('details[open]').count() === 5);
    for (const width of [320, 360, 1280]) {
        await p.setViewportSize({ width, height: 740 });
        const over = await p.evaluate(() => {
            const card = document.getElementById('explore');
            return document.documentElement.scrollWidth - innerWidth + [...card.querySelectorAll('*')].filter(el => el.getBoundingClientRect().right > card.getBoundingClientRect().right + 1).length;
        });
        check(`no overflow at ${width}px`, over <= 0);
        if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/explore-${width}.png` });
    }
    await p.setViewportSize({ width: 360, height: 740 });
    await p.evaluate(() => {
        const t = window.tracker;
        t.savingsGoals.push({ id: 1, name: 'Laptop', target: 1000, status: 'active' });
        t.savingsTransactions.push({ id: 1, goalId: 1, type: 'deposit', amount: 250, date: localDate() });
        t.switchPage('dashboard');
        t.renderUpcoming();
    });
    check('goal progress on dashboard', (await p.locator('#goalsCard').innerText()).includes('25%'));
    if (process.env.SHOTS) await p.locator('#goalsCard').screenshot({ path: `${process.env.SHOTS}/goals.png` });
    await p.click('[data-goals-open]');
    check('opens savings', await p.locator('#savingsPage.active').count() === 1);
    await p.evaluate(() => window.tracker.switchPage('history'));
    await p.evaluate(() => window.tracker.showSection(document.getElementById('hsList')));
    await p.selectOption('#historyPage [data-filter="period"]', 'all');
    await p.selectOption('#historyPage [data-filter="sort"]', 'smallest');
    check('smallest first', /Rs\.?\s?40|₨\s?40/.test(await p.locator('#hsList li').first().innerText()));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/history.png` });
    const [download] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.click('[data-act="download"]')]);
    const csv = require('fs').readFileSync(await download.path(), 'utf8').split('\n');
    check('csv holds what is shown', csv[0].startsWith('Date,Type') && csv.length === 122);
    check('no page errors', !h.errs.length);
    if (h.errs.length) console.log(h.errs);
    await h.b.close();
    h.srv.close();
    process.exit(failed ? 1 : 0);
})();
