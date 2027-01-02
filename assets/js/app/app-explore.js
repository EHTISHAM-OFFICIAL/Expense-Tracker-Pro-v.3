// app-explore.js — Analytics for any period: totals, comparison, habits and health
// indicators. The sums are pure functions; nothing here changes a record.
(function (root) {
    const Finance = root.Finance || require('./app-finance.js');
    const pad = n => String(n).padStart(2, '0');
    const parse = text => { const [y, m, d] = text.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
    const format = date => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    const addDays = (text, n) => { const d = parse(text); d.setUTCDate(d.getUTCDate() + n); return format(d); };
    const days = (from, to) => Math.round((parse(to) - parse(from)) / 86400000) + 1;
    // The same day some months away; the 31st becomes the month's last day
    const addMonths = (text, n) => {
        const d = parse(text);
        const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0)).getUTCDate();
        return format(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), last))));
    };
    const monthEnd = text => addDays(addMonths(`${text.slice(0, 7)}-01`, 1), -1);
    const cents = value => Math.round((Number(value) || 0) * 100);
    const sum = (list, pick = x => x.amount) => list.reduce((t, x) => t + cents(pick(x)), 0) / 100;
    const round = value => Math.round(value * 100) / 100;
    const percent = (now, before) => (before ? Math.round((now - before) / before * 100) : null);

    const PRESETS = {
        today: 'Today', yesterday: 'Yesterday', last7: 'Last 7 days', last30: 'Last 30 days',
        week: 'This week', lastWeek: 'Last week', month: 'This month', lastMonth: 'Last month',
        quarter: 'This quarter', year: 'This year', custom: 'Custom dates'
    };

    const presetRange = (key, today, custom = {}) => {
        const weekStart = addDays(today, -((parse(today).getUTCDay() + 6) % 7)); // Monday
        const monthStart = `${today.slice(0, 7)}-01`;
        const ranges = {
            today: [today, today],
            yesterday: [addDays(today, -1), addDays(today, -1)],
            last7: [addDays(today, -6), today],
            last30: [addDays(today, -29), today],
            week: [weekStart, today],
            lastWeek: [addDays(weekStart, -7), addDays(weekStart, -1)],
            month: [monthStart, today],
            lastMonth: [addMonths(monthStart, -1), addDays(monthStart, -1)],
            quarter: [`${today.slice(0, 4)}-${pad(Math.floor((Number(today.slice(5, 7)) - 1) / 3) * 3 + 1)}-01`, today],
            year: [`${today.slice(0, 4)}-01-01`, today],
            custom: [custom.from || monthStart, custom.to || today]
        };
        const [from, to] = ranges[key] || ranges.month;
        return from <= to ? { from, to } : { from: to, to: from };
    };

    // What to measure a period against. A month so far is compared with the same
    // days of the month before, not the whole of it.
    const compareRange = (key, range, mode, custom = {}) => {
        if (mode === 'custom' && custom.from && custom.to) {
            return custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: custom.to, to: custom.from };
        }
        const months = mode === 'lastYear' ? -12 : { month: -1, quarter: -3, year: -12 }[key];
        if (months) return { from: addMonths(range.from, months), to: addMonths(range.to, months) };
        if (key === 'lastMonth') {
            const from = addMonths(range.from, -1);
            return { from, to: monthEnd(from) };
        }
        const shift = key === 'week' || key === 'lastWeek' ? 7 : days(range.from, range.to);
        return { from: addDays(range.from, -shift), to: addDays(range.to, -shift) };
    };

    const within = (list, range) => list.filter(x => x.date && x.date >= range.from && x.date <= range.to);
    const group = (list, keyOf) => {
        const groups = new Map();
        list.forEach(x => {
            const key = keyOf(x);
            if (!key) return;
            const found = groups.get(key) || { key, count: 0, cents: 0, sample: x };
            found.count++;
            found.cents += cents(x.amount);
            groups.set(key, found);
        });
        return [...groups.values()].map(g => ({ key: g.key, count: g.count, total: g.cents / 100, sample: g.sample }))
            .sort((a, b) => b.total - a.total);
    };
    const nameOf = e => String(e.description || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const firstDate = data => [...data.expenses, ...data.incomes].reduce((a, x) => (x.date && (!a || x.date < a) ? x.date : a), '');

    // Every figure for one period. Days count only from your first record up to today.
    const analyse = (data, range, today) => {
        const spending = within(data.expenses, range);
        const first = firstDate(data);
        const from = first > range.from ? first : range.from;
        const to = today < range.to ? today : range.to;
        const count = first && from <= to ? days(from, to) : 0;

        // The same sums as History and Savings, so the pages always agree
        const { income, expenses, saved } = Finance.periodTotals(data, range);

        const byDay = group(spending, e => e.date);
        const byMonth = group(spending, e => e.date.slice(0, 7));
        let weekendDays = 0;
        for (let d = from, i = 0; i < count; i++, d = addDays(d, 1)) if ([0, 6].includes(parse(d).getUTCDay())) weekendDays++;
        const weekendSpent = sum(spending.filter(e => e.date <= today && [0, 6].includes(parse(e.date).getUTCDay())));
        const weekdaySpent = round(sum(spending.filter(e => e.date <= today)) - weekendSpent);

        const names = group(spending, nameOf);
        const sorted = spending.map(e => Number(e.amount) || 0).sort((a, b) => a - b);
        const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;

        return {
            range, days: count, count: spending.length,
            income, expenses, saved, cashFlow: round(income - expenses),
            savingsRate: income ? Math.round(saved / income * 100) : null,
            spendRatio: income ? Math.round(expenses / income * 100) : null,
            perDay: count ? round(expenses / count) : null,
            perWeek: count >= 7 ? round(expenses / count * 7) : null,
            perMonth: count >= 28 ? round(expenses / count * 30.44) : null,
            average: spending.length ? round(expenses / spending.length) : null,
            categories: group(spending, e => e.category || 'other'),
            names,
            // Bought again and again, each time no dearer than a typical purchase
            small: names.filter(n => n.count >= 3 && n.total / n.count <= median),
            byDay, byMonth,
            activeDays: [...byDay].sort((a, b) => b.count - a.count || b.total - a.total).slice(0, 3),
            weekend: weekendDays ? round(weekendSpent / weekendDays) : null,
            weekday: count - weekendDays ? round(weekdaySpent / (count - weekendDays)) : null
        };
    };

    // Categories side by side, with the ones that grew unusually marked
    const categoryChanges = (now, before) => {
        const was = new Map(before.categories.map(c => [c.key, c.total]));
        const keys = new Set([...now.categories.map(c => c.key), ...was.keys()]);
        const total = new Map(now.categories.map(c => [c.key, c.total]));
        return [...keys].map(key => {
            const a = total.get(key) || 0, b = was.get(key) || 0;
            return {
                key, total: a, before: b, change: percent(a, b),
                share: now.expenses ? Math.round(a / now.expenses * 100) : 0,
                // Half as much again, and enough to matter
                growing: b > 0 && a >= b * 1.5 && a - b >= now.expenses * 0.05
            };
        }).sort((x, y) => y.total - x.total || y.before - x.before);
    };

    // Plain facts about the last six full months. null means not enough data.
    const health = (data, budget, today) => {
        const first = firstDate(data);
        const start = `${today.slice(0, 7)}-01`;
        const months = [];
        for (let i = 6; i >= 1; i--) {
            const from = addMonths(start, -i);
            const range = { from, to: monthEnd(from) };
            // A month you started recording part way through is not a full month
            if (!first || first > from) continue;
            const { income, expenses, deposited, withdrawn, saved } = Finance.periodTotals(data, range);
            if (!expenses && !income && !deposited && !withdrawn) continue;
            months.push({ month: from.slice(0, 7), expenses, income, saved });
        }
        const recent = months.slice(-3);
        const income = sum(recent, m => m.income);
        const spent = months.filter(m => m.expenses > 0);
        const mean = spent.length ? sum(spent, m => m.expenses) / spent.length : 0;
        const spread = spent.length >= 3
            ? Math.sqrt(spent.reduce((t, m) => t + (m.expenses - mean) ** 2, 0) / spent.length) / mean : null;
        const [previous, last] = spent.slice(-2).length === 2 ? spent.slice(-2) : [null, null];
        const savings = Finance.position(data, today).savings;

        // At this month's pace, when would the budget run out?
        const day = Number(today.slice(8));
        const thisMonth = sum(within(data.expenses, { from: start, to: today }));
        let pace = null;
        if (budget > 0 && day >= 7 && thisMonth > 0) {
            const runsOut = Math.ceil(budget / (thisMonth / day));
            pace = {
                used: Math.round(thisMonth / budget * 100), left: round(budget - thisMonth),
                date: thisMonth < budget && runsOut <= Number(monthEnd(today).slice(8)) ? `${today.slice(0, 7)}-${pad(Math.max(runsOut, day))}` : null,
                over: thisMonth >= budget
            };
        }
        return {
            months: months.length,
            savingsRate: income ? Math.round(sum(recent, m => m.saved) / income * 100) : null,
            spendRatio: income ? Math.round(sum(recent, m => m.expenses) / income * 100) : null,
            withinBudget: budget > 0 && spent.length ? { kept: spent.filter(m => m.expenses <= budget).length, of: spent.length } : null,
            variation: spread === null ? null : Math.round(spread * 100),
            change: last ? { percent: percent(last.expenses, previous.expenses), month: last.month, previous: previous.month } : null,
            monthsCovered: savings > 0 && mean > 0 ? Math.round(savings / mean * 10) / 10 : null,
            savings, pace
        };
    };

    const Explore = { PRESETS, presetRange, compareRange, analyse, categoryChanges, health, addDays };
    root.Explore = Explore;
    if (typeof module !== 'undefined') module.exports = Explore;
    if (typeof EnhancedExpenseTracker === 'undefined') return;

    // ---- The card on the Analytics page ----
    const EET = EnhancedExpenseTracker.prototype;
    const state = { preset: 'month', mode: 'previous', custom: {}, other: {}, open: new Set(['categories']) };
    const key = (...parts) => parts.map(p => encodeURIComponent(p)).join('|');

    EET.renderExplore = function () {
        const anchor = document.getElementById('analyticsPatternStats');
        if (!anchor) return;
        let card = document.getElementById('explore');
        if (!card) {
            card = document.createElement('section');
            card.id = 'explore';
            card.className = 'card ex-card';
            card.setAttribute('aria-label', 'Explore a period');
            anchor.before(card);
        }
        // A redraw keeps the sections you opened
        if (card.firstElementChild) state.open = new Set([...card.querySelectorAll('details[open]')].map(d => d.dataset.part));
        const today = localDate();
        const data = this.money();
        const range = presetRange(state.preset, today, state.custom);
        const against = compareRange(state.preset, range, state.mode, state.other);
        const now = analyse(data, range, today);
        const before = analyse(data, against, today);
        const facts = health(data, this.budget, today);

        const money = n => (n === null ? '—' : this.formatAmount(Math.round(n)));
        const esc = text => this.escapeHtml(text);
        const date = text => this.formatDate(text);
        const span = r => (r.from === r.to ? date(r.from) : `${date(r.from)} to ${date(r.to)}`);
        const category = id => this.categories[this.getValidCategory(id)];
        const drill = (r, kind = '', value = '') => esc(key('span', r.from, r.to, kind, value));

        const delta = (a, b, upIsGood) => {
            if (!before.count && !before.income) return '<em>Nothing to compare</em>';
            const change = percent(a, b);
            if (change === null) return a ? '<em>New</em>' : '<em>Same</em>';
            if (!change) return '<em>Same</em>';
            return `<em class="${(change > 0) === upIsGood ? 'ex-good' : 'ex-bad'}">${change > 0 ? '▲' : '▼'} ${Math.abs(change)}%</em>`;
        };
        const tile = (label, value, note, target) => {
            const tag = target ? `button type="button" data-drill="${target}"` : 'div';
            return `<${tag} class="ex-tile"><span>${label}</span><strong>${value}</strong>${note}</${target ? 'button' : 'div'}>`;
        };
        const row = (label, note, value, target, flag = '') => {
            const tag = target ? `button type="button" data-drill="${target}"` : 'div';
            return `<${tag} class="ex-row"><span>${label}<small>${note}</small></span>${flag}<b>${value}</b></${target ? 'button' : 'div'}>`;
        };
        const part = (id, title, body) => `<details class="ex-part" data-part="${id}" ${state.open.has(id) ? 'open' : ''}>
            <summary>${title}</summary><div>${body}</div></details>`;
        const empty = text => `<p class="ex-empty">${text}</p>`;

        const option = (value, label, chosen) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${label}</option>`;
        const dates = (name, values, r) => `<div class="ex-dates">
            <label>From<input type="date" class="form-input" data-ex="${name}From" value="${esc(values.from || r.from)}"></label>
            <label>To<input type="date" class="form-input" data-ex="${name}To" value="${esc(values.to || r.to)}"></label></div>`;

        const changes = categoryChanges(now, before);
        const categories = changes.length ? changes.map(c => row(
            `${category(c.key).icon} ${category(c.key).name}`,
            c.total ? `${c.share}% of spending, was ${money(c.before)}` : `was ${money(c.before)}`,
            money(c.total), c.total ? drill(range, 'cat', c.key) : drill(against, 'cat', c.key),
            c.growing ? '<i class="ex-flag">Up sharply</i>' : '')).join('') : empty('No expenses in either period.');

        const names = now.names.slice(0, 8);
        const items = names.length ? names.map(n => row(`<bdi translate="no">${esc(n.sample.description)}</bdi>`, `${n.count} ${n.count === 1 ? 'time' : 'times'}`,
            money(n.total), drill(range, 'name', n.key))).join('') : empty('No expenses in this period.');
        const smallTotal = sum(now.small, n => n.total);
        const small = now.small.length
            ? `<p class="ex-note">Small repeat purchases add up to <b>${money(smallTotal)}</b>, ${Math.round(smallTotal / now.expenses * 100)}% of this period.</p>`
                + now.small.slice(0, 6).map(n => row(`<bdi translate="no">${esc(n.sample.description)}</bdi>`, `${n.count} times, about ${money(n.total / n.count)} each`, money(n.total), drill(range, 'name', n.key))).join('')
            : empty('No small purchase was repeated three times or more.');

        const day = d => row(date(d.key), `${d.count} ${d.count === 1 ? 'purchase' : 'purchases'}`, money(d.total), drill({ from: d.key, to: d.key }));
        const patterns = now.byDay.length ? [
            row('A weekday on average', 'Monday to Friday', money(now.weekday)),
            row('A weekend day on average', 'Saturday and Sunday', money(now.weekend)),
            '<h4>Highest and lowest spending days</h4>', day(now.byDay[0]),
            now.byDay.length > 1 ? day(now.byDay[now.byDay.length - 1]) : '',
            now.byMonth.length > 1 ? '<h4>Highest and lowest months</h4>' + [now.byMonth[0], now.byMonth[now.byMonth.length - 1]]
                .map(m => row(this.monthName(m.key), `${m.count} ${m.count === 1 ? 'purchase' : 'purchases'}`, money(m.total))).join('') : '',
            '<h4>Most purchases in a day</h4>', now.activeDays.map(day).join('')
        ].join('') : empty('No expenses in this period.');

        const need = text => `Needs ${text}`;
        const indicator = (label, value, why) => row(label, why, value);
        const indicators = [
            indicator('Savings rate', facts.savingsRate === null ? '—' : `${facts.savingsRate}%`,
                facts.savingsRate === null ? need('recorded income in a full month') : 'Money moved into savings, out of money in, last 3 full months'),
            indicator('Spending against income', facts.spendRatio === null ? '—' : `${facts.spendRatio}%`,
                facts.spendRatio === null ? need('recorded income in a full month') : 'Expenses as a share of money in, last 3 full months'),
            indicator('Months within budget', facts.withinBudget ? `${facts.withinBudget.kept} of ${facts.withinBudget.of}` : '—',
                facts.withinBudget ? 'Full months at or under today\'s budget' : need('a budget and a full month of records')),
            indicator('Month to month swing', facts.variation === null ? '—' : `${facts.variation}%`,
                facts.variation === null ? need('3 full months') : 'How far a typical month is from your average. Lower is steadier'),
            indicator('Last full month', !facts.change || facts.change.percent === null ? '—' : `${facts.change.percent > 0 ? '▲' : facts.change.percent < 0 ? '▼' : ''} ${Math.abs(facts.change.percent)}%`,
                facts.change ? `Spending in ${this.monthName(facts.change.month)} against ${this.monthName(facts.change.previous)}` : need('2 full months')),
            indicator('Savings would cover', facts.monthsCovered === null ? '—' : `${facts.monthsCovered} months`,
                facts.monthsCovered === null ? need('savings and a full month of spending') : `${money(facts.savings)} saved, at your average monthly spending`),
            facts.pace ? indicator('Budget this month', `${facts.pace.used}%`, facts.pace.over
                ? `Over by ${money(-facts.pace.left)}`
                : facts.pace.date ? `Estimate: used up around ${date(facts.pace.date)} at this pace` : `Estimate: lasts the month at this pace, ${money(facts.pace.left)} left now`) : ''
        ].join('');

        card.innerHTML = `
            <div class="ex-head">
                <h2 class="card-title">Explore a period</h2>
                <div class="ex-controls">
                    <label>Period<select class="form-select" data-ex="preset">${Object.entries(PRESETS).map(([v, l]) => option(v, l, state.preset)).join('')}</select></label>
                    <label>Compare with<select class="form-select" data-ex="mode">${option('previous', 'The period before', state.mode)}${option('lastYear', 'A year earlier', state.mode)}${option('custom', 'Other dates', state.mode)}</select></label>
                </div>
                ${state.preset === 'custom' ? dates('custom', state.custom, range) : ''}
                ${state.mode === 'custom' ? dates('other', state.other, against) : ''}
                <p class="ex-spans">${span(range)}, against ${span(against)}</p>
            </div>
            <div class="ex-tiles">
                ${tile('Spent', money(now.expenses), delta(now.expenses, before.expenses, false), drill(range))}
                ${tile('Money in', money(now.income), delta(now.income, before.income, true))}
                ${tile('Put into savings', money(now.saved), delta(now.saved, before.saved, true))}
                ${tile('Cash flow', money(now.cashFlow), `<em>Money in less spending</em>`)}
                ${tile('A day', money(now.perDay), delta(now.perDay, before.perDay, false))}
                ${tile('A purchase', money(now.average), `<em>${now.count} ${now.count === 1 ? 'purchase' : 'purchases'}</em>`)}
            </div>
            ${now.perWeek === null ? '' : `<p class="ex-spans">That is about ${money(now.perWeek)} a week${now.perMonth === null ? '' : ` and ${money(now.perMonth)} a month`}.</p>`}
            ${part('categories', 'Categories', categories)}
            ${part('items', 'Where the money went', items)}
            ${part('small', 'Small purchases that add up', small)}
            ${part('patterns', 'Days and patterns', patterns)}
            ${part('health', 'Money health', indicators)}`;
    };

    document.addEventListener('change', event => {
        const field = event.target.closest?.('#explore [data-ex]');
        if (!field) return;
        const name = field.dataset.ex;
        if (name === 'preset' || name === 'mode') state[name] = field.value;
        else {
            const [, group, end] = name.match(/^(custom|other)(From|To)$/);
            state[group][end.toLowerCase()] = field.value;
        }
        window.tracker.renderExplore();
        document.querySelector(`#explore [data-ex="${name}"]`)?.focus();
    });
    // Dashboard: how far along your goals are
    EET.renderGoalsCard = function () {
        const card = document.getElementById('goalsCard');
        if (!card) return;
        const goals = (this.savingsGoals || []).filter(g => g.status !== 'deleted' && g.target > 0)
            .map(g => ({ ...g, balance: Finance.goalBalance(this.savingsTransactions, g.id) }))
            .sort((a, b) => (a.balance >= a.target) - (b.balance >= b.target) || b.balance / b.target - a.balance / a.target);
        card.hidden = !goals.length;
        document.getElementById('goalsList').innerHTML = goals.slice(0, 3).map(g => {
            const percent = Math.max(0, Math.min(100, Math.floor(g.balance / g.target * 100)));
            return `<li><p><span translate="no">${this.escapeHtml(g.name)}</span><b>${percent}%</b></p>
                <div class="mn-bar"><i style="width:${percent}%"></i></div>
                <small>${this.formatAmount(g.balance)} of ${this.formatAmount(g.target)}</small></li>`;
        }).join('');
    };
    document.addEventListener('click', event => {
        if (event.target.closest?.('[data-goals-open]')) window.tracker.switchPage('savings');
    });
    const renderUpcoming = EET.renderUpcoming;
    EET.renderUpcoming = function () {
        renderUpcoming.call(this);
        this.renderGoalsCard();
    };

    // Rows open the same detail panel as the rest of Analytics
    const dxSpec = EET.dxSpec;
    EET.dxSpec = function (drill) {
        const [kind, from, to, by, value] = drill.split('|').map(decodeURIComponent);
        if (kind !== 'span') return dxSpec.call(this, drill);
        let list = within(this.expenses, { from, to });
        let title = 'Spending';
        if (by === 'cat') {
            list = list.filter(e => (e.category || 'other') === value);
            const category = this.categories[this.getValidCategory(value)];
            title = `${category.icon} ${category.name}`;
        }
        if (by === 'name') {
            list = list.filter(e => nameOf(e) === value);
            title = list[0]?.description || 'Expense';
        }
        const total = sum(list);
        return {
            title, subtitle: from === to ? this.formatDate(from) : `${this.formatDate(from)} to ${this.formatDate(to)}`,
            figures: [['Total', this.dxMoney(total)], ['Purchases', String(list.length)], ['Average', this.dxMoney(list.length ? total / list.length : 0)]],
            sections: by ? [] : this.dxBreakdown(list, { names: from !== to }).map(s => ({ ...s, bars: s.bars.map(({ drill, ...bar }) => bar) })),
            list
        };
    };

    const renderAnalytics = EET.renderAnalytics;
    EET.renderAnalytics = function () {
        renderAnalytics.call(this);
        this.renderExplore();
    };
})(typeof window !== 'undefined' ? window : globalThis);
