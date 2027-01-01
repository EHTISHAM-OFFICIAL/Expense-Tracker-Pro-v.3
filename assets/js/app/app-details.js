// app-details.js — Analytics drill-down panel, heatmap, and the insight / forecast / savings sections.
// Reads data only; editing goes through the existing forms.

const dxSum = list => list.reduce((total, e) => total + (Number(e.amount) || 0), 0);
const dxMonth = (offset = 0) => {
    const now = new Date();
    return localDate(new Date(now.getFullYear(), now.getMonth() + offset, 1, 12)).slice(0, 7);
};
const dxMonthName = (key, month = 'long') => new Date(key + '-01T12:00:00').toLocaleDateString('en-US', { month, year: 'numeric' });
const dxDayName = key => cachedFormat(Intl.DateTimeFormat, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(key + 'T12:00:00'));
const dxWeekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dxKey = (...parts) => parts.map(p => encodeURIComponent(p)).join('|');
const dxGroup = (list, keyOf) => {
    const groups = new Map();
    list.forEach(e => {
        const key = keyOf(e);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e);
    });
    return [...groups].map(([key, items]) => ({ key, items, total: dxSum(items) })).sort((a, b) => b.total - a.total);
};
const dxName = e => String(e.description || 'Expense').trim().toLowerCase().replace(/\s+/g, ' ');

const EET = EnhancedExpenseTracker.prototype;
EET.dxMoney = function(amount) { return this.formatAmount(Math.round(amount)); };

// ---- What each clickable item opens ----

// Common breakdown of any list of expenses
EET.dxBreakdown = function(list, { categories = true, names = true, months = false } = {}) {
    const bar = (label, total, note, drill) => ({ label, total, note, drill });
    const count = n => `${n} ${n === 1 ? 'purchase' : 'purchases'}`;
    const sections = [];
    if (categories) {
        const rows = dxGroup(list, e => this.getValidCategory(e.category));
        if (rows.length > 1) sections.push({ heading: 'By category', bars: rows.map(g => bar(
            `${this.categories[g.key].icon} ${this.categories[g.key].name}`, g.total, count(g.items.length), dxKey('cat', g.key))) });
    }
    if (months) {
        const rows = dxGroup(list, e => e.date.slice(0, 7)).sort((a, b) => b.key.localeCompare(a.key)).slice(0, 6);
        if (rows.length > 1) sections.push({ heading: 'By month', bars: rows.map(g => bar(dxMonthName(g.key), g.total, count(g.items.length), dxKey('month', g.key))) });
    }
    if (names) {
        const rows = dxGroup(list, dxName).slice(0, 5);
        if (rows.length > 1) sections.push({ heading: 'Biggest items', bars: rows.map(g => bar(
            g.items[0].description || 'Expense', g.total, count(g.items.length), dxKey('name', g.key))) });
    }
    return sections;
};

EET.dxSpec = function(drill) {
    const [kind, a, b] = drill.split('|').map(decodeURIComponent);
    const all = this.expenses.filter(e => e.date);
    const money = n => this.dxMoney(n);
    const figures = list => [
        ['Total', money(dxSum(list))],
        ['Purchases', String(list.length)],
        ['Average', money(list.length ? dxSum(list) / list.length : 0)]
    ];
    const spec = (title, subtitle, list, options, extra = {}) => ({
        title, subtitle, figures: figures(list), sections: this.dxBreakdown(list, options), list, ...extra
    });
    const isWeekend = e => [0, 6].includes(new Date(e.date + 'T12:00:00').getDay());

    if (kind === 'all') return spec('All spending', 'Everything you have recorded', all, { months: true });
    if (kind === 'month') return spec(dxMonthName(a), 'Month breakdown', all.filter(e => e.date.startsWith(a)));
    if (kind === 'day') return spec(dxDayName(a), 'One day', all.filter(e => e.date === a), { names: false });
    if (kind === 'cat') {
        const category = this.categories[a] || this.categories.other;
        const list = all.filter(e => this.getValidCategory(e.category) === a && (!b || e.date.startsWith(b)));
        return spec(`${category.icon} ${category.name}`, b ? dxMonthName(b) : 'All time', list, { categories: false, months: !b });
    }
    if (kind === 'name') {
        const list = all.filter(e => dxName(e) === a);
        return spec(list[0]?.description || 'Expense', 'Every time you bought this', list, { categories: false, names: false, months: true });
    }
    if (kind === 'weekday') return spec(`${dxWeekdays[a]}s`, 'All time', all.filter(e => new Date(e.date + 'T12:00:00').getDay() === Number(a)));
    if (kind === 'pay') {
        const method = this.paymentMethods[a] || this.paymentMethods.other;
        return spec(`${method.icon} ${method.name}`, 'Paid this way', all.filter(e => e.paymentMethod === a), { months: true });
    }
    if (kind === 'weekend') return spec('Weekends', 'Saturday and Sunday purchases', all.filter(isWeekend), { months: true });
    if (kind === 'days') {
        const days = dxGroup(all, e => e.date);
        return spec('Most expensive days', 'Your ten biggest spending days', all, { categories: false, names: false }, {
            figures: [['Spending days', String(days.length)], ['Average day', money(days.length ? dxSum(all) / days.length : 0)], ['Biggest', money(days[0]?.total || 0)]],
            sections: [{ heading: 'Tap a day to open it', bars: days.slice(0, 10).map(g => ({ label: dxDayName(g.key), total: g.total, note: `${g.items.length} purchases`, drill: dxKey('day', g.key) })) }],
            list: []
        });
    }
    if (kind === 'quiet') {
        const today = localDate();
        const spent = new Set(all.map(e => e.date));
        const quiet = [];
        for (let day = 1; day <= Number(today.slice(8)); day++) {
            const key = today.slice(0, 8) + String(day).padStart(2, '0');
            if (!spent.has(key)) quiet.push(key);
        }
        return { title: 'No-spend days', subtitle: dxMonthName(today.slice(0, 7)),
            figures: [['Quiet days', String(quiet.length)], ['Days with spending', String(Number(today.slice(8)) - quiet.length)]],
            sections: [{ heading: 'Days you spent nothing', chips: quiet.map(dxDayName) }], list: [] };
    }
    if (kind === 'forecast') {
        const f = this.forecastData();
        const item = f.ahead[Number(a)];
        if (!item) return null;
        const bills = this.billsInMonth(item.key);
        const recent = all.filter(e => f.basis.includes(e.date.slice(0, 7)));
        const total = dxSum(recent) || 1;
        return { title: dxMonthName(item.key), subtitle: 'Estimate, not a promise',
            figures: [['Expected spending', money(item.total)], ['Scheduled bills', money(bills.reduce((s, x) => s + x.amount, 0))]],
            sections: [
                { heading: 'Likely split, based on recent months', bars: dxGroup(recent, e => this.getValidCategory(e.category)).map(g => ({
                    label: `${this.categories[g.key].icon} ${this.categories[g.key].name}`, total: item.total * g.total / total,
                    note: `${Math.round(g.total / total * 100)}% of spending`, drill: dxKey('cat', g.key) })) },
                bills.length ? { heading: 'Bills due that month', bars: bills.map(x => ({ label: x.name, total: x.amount, note: dxDayName(x.date) })) } : null,
                { text: 'The estimate weighs your last completed months, giving the newest one the most weight.' }
            ].filter(Boolean), list: [] };
    }
    if (kind === 'save') {
        const item = this.savingsPlan().find(x => x.key === a);
        if (!item) return null;
        const since = new Date();
        since.setDate(since.getDate() - 90);
        const list = all.filter(e => this.getValidCategory(e.category) === a && e.date >= localDate(since) && e.date <= localDate());
        return spec(`Save on ${item.name}`, 'Based on the last 90 days', list, { categories: false }, {
            figures: [['Now, a month', money(item.monthly)], ['Target', money(item.monthly - item.saving)], ['You keep, a year', money(item.saving * 12)]],
            note: item.tip,
            action: { label: 'Start a challenge for this', run: () => {
                this.switchPage('challenges');
                this.openAddChallengeModal(null, 'custom');
                document.getElementById('customChallengeName').value = `Spend less on ${item.name}`;
                document.getElementById('challengeGoal').value = Math.max(1, Math.round(item.saving));
                document.getElementById('challengeDuration').value = 30;
            } }
        });
    }
    return null;
};

// ---- The panel ----

EET.openDetail = function(drill, { back = false } = {}) {
    let panel = document.getElementById('detailPanel');
    if (!panel) {
        panel = document.createElement('div');
        panel.id = 'detailPanel';
        panel.innerHTML = '<div class="dp-sheet" role="dialog" aria-modal="true" aria-labelledby="dpTitle"></div>';
        document.body.appendChild(panel);
        panel.addEventListener('click', event => {
            if (event.target === panel || event.target.closest('[data-dp="close"]')) return this.closeDetail();
            if (event.target.closest('[data-dp="back"]')) {
                this.detailStack.pop();
                return this.openDetail(this.detailStack[this.detailStack.length - 1], { back: true });
            }
            if (event.target.closest('[data-dp="more"]')) {
                this.detailShowAll = true;
                return this.openDetail(this.detailStack[this.detailStack.length - 1], { back: true });
            }
            if (event.target.closest('[data-dp="action"]')) {
                const run = this.detailAction;
                this.closeDetail();
                return run?.();
            }
            const edit = event.target.closest('[data-expense]');
            if (edit) {
                this.closeDetail();
                return this.openEditModal(Number(edit.dataset.expense));
            }
            const next = event.target.closest('[data-drill]');
            if (next) this.openDetail(next.dataset.drill);
        });
    }
    const spec = this.dxSpec(drill);
    if (!spec) return this.closeDetail();
    if (!panel.classList.contains('open')) {
        this.detailStack = [];
        this.detailOpener = document.activeElement;
    }
    if (!back) {
        this.detailShowAll = false;
        this.detailStack.push(drill);
    }
    this.detailAction = spec.action?.run;

    const esc = text => this.escapeHtml(text);
    const sections = spec.sections.map(section => {
        const heading = section.heading ? `<h3>${esc(section.heading)}</h3>` : '';
        if (section.text) return `${heading}<p class="dp-note">${esc(section.text)}</p>`;
        if (section.chips) return `${heading}<ul class="dp-chips">${section.chips.map(c => `<li>${esc(c)}</li>`).join('') || '<li>None yet this month</li>'}</ul>`;
        const max = Math.max(...section.bars.map(x => x.total), 1);
        return `${heading}<div class="dp-bars">${section.bars.map(x => {
            const tag = x.drill ? 'button type="button"' : 'div';
            return `<${tag} class="dp-bar" ${x.drill ? `data-drill="${esc(x.drill)}"` : ''}>
                <span class="dp-bar-label">${esc(x.label)}<small>${esc(x.note || '')}</small></span>
                <b>${this.dxMoney(x.total)}</b>
                <i style="width:${Math.max(2, x.total / max * 100)}%"></i>
            </${x.drill ? 'button' : 'div'}>`;
        }).join('')}</div>`;
    }).join('');

    const sorted = [...spec.list].sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
    const shown = this.detailShowAll ? sorted : sorted.slice(0, 8);
    const rows = shown.map(e => `<button type="button" class="dp-row" data-expense="${Number(e.id)}" title="Edit this expense">
            <span class="dp-icon" style="--c:${this.categories[this.getValidCategory(e.category)].color}">${this.categories[this.getValidCategory(e.category)].icon}</span>
            <span class="dp-bar-label">${esc(e.description || 'Expense')}<small>${dxDayName(e.date)}</small></span>
            <b>${this.formatAmount(Number(e.amount) || 0)}</b></button>`).join('');

    const sheet = panel.firstElementChild;
    sheet.innerHTML = `
        <header class="dp-head">
            ${this.detailStack.length > 1 ? '<button type="button" class="dp-btn" data-dp="back" aria-label="Back"><i class="fas fa-arrow-left"></i></button>' : ''}
            <div><h2 id="dpTitle">${esc(spec.title)}</h2><p>${esc(spec.subtitle)}</p></div>
            <button type="button" class="dp-btn" data-dp="close" aria-label="Close"><i class="fas fa-xmark"></i></button>
        </header>
        <div class="dp-body">
            <dl class="dp-figures">${spec.figures.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
            ${spec.note ? `<p class="dp-tip"><i class="fas fa-lightbulb"></i> ${esc(spec.note)}</p>` : ''}
            ${spec.action ? `<button type="button" class="btn btn-primary dp-action" data-dp="action">${esc(spec.action.label)}</button>` : ''}
            ${sections}
            ${rows ? `<h3>Expenses</h3><div class="dp-rows">${rows}</div>` : ''}
            ${sorted.length > shown.length ? `<button type="button" class="btn btn-secondary dp-action" data-dp="more">Show all ${sorted.length}</button>` : ''}
            ${!spec.list.length && !spec.sections.length ? '<p class="dp-note">Nothing was spent here.</p>' : ''}
        </div>`;
    panel.classList.add('open');
    document.body.classList.add('dp-lock');
    sheet.querySelector('.dp-body').scrollTop = 0;
    sheet.querySelector('[data-dp="close"]').focus({ preventScroll: true });
};

EET.closeDetail = function() {
    const panel = document.getElementById('detailPanel');
    if (!panel?.classList.contains('open')) return;
    panel.classList.remove('open');
    document.body.classList.remove('dp-lock');
    this.detailStack = [];
    this.detailOpener?.focus?.({ preventScroll: true });
};

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') window.tracker?.closeDetail();
});

// One listener for every clickable item on the Analytics page
document.addEventListener('click', event => {
    const target = event.target.closest('#analyticsPage [data-drill]');
    if (target) window.tracker?.openDetail(target.dataset.drill);
});
document.addEventListener('keydown', event => {
    const target = event.target.closest?.('#analyticsPage [data-drill]:not(button)');
    if (target && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        window.tracker?.openDetail(target.dataset.drill);
    }
});

// Marks the items drawn by the other analytics renderers as clickable
EET.decorateAnalytics = function() {
    const mark = (nodes, drillFor) => nodes.forEach((node, i) => {
        const drill = drillFor(i, node);
        if (!drill) return;
        node.dataset.drill = drill;
        node.tabIndex = 0;
        node.setAttribute('role', 'button');
    });
    const stats = ['all', 'days', 'quiet', 'weekend', 'days', dxKey('month', dxMonth())];
    mark(document.querySelectorAll('#analyticsPatternStats .pattern-stat-card'), i => stats[i]);
    if (!this.expenses.length) return;
    mark(document.querySelectorAll('#weeklyPatterns .insight-item'), i => dxKey('weekday', i));
    const methods = Object.keys(this.expenses.reduce((m, e) => (m[e.paymentMethod] = 1, m), {}));
    mark(document.querySelectorAll('#paymentMethodStats .insight-item'), i => dxKey('pay', methods[i]));
    mark(document.querySelectorAll('#streakStats .streak-row > div'), () => 'quiet');
    const names = Object.fromEntries(Object.entries(this.categories).map(([key, c]) => [c.name, key]));
    mark(document.querySelectorAll('#categoryCompare .cmp-list li'), (i, li) => {
        const text = li.querySelector('.cmp-name').textContent;
        const name = Object.keys(names).find(n => text.endsWith(n));
        return name && dxKey('cat', names[name]);
    });
    mark(document.querySelectorAll('#frequentList li'), (i, li) =>
        dxKey('name', li.querySelector('.freq-name').firstChild.textContent.trim().toLowerCase().replace(/\s+/g, ' ')));
    document.querySelectorAll('#paymentMethodStats .info-tooltip, #weeklyPatterns .info-tooltip').forEach(x => x.remove());
};

const dxRenderAnalytics = EET.renderAnalytics;
EET.renderAnalytics = function() {
    dxRenderAnalytics.call(this);
    this.decorateAnalytics();
};

// Both charts open the panel too
EET.showMonthlyBreakdown = function(index, labels, keys) {
    this.openDetail(dxKey('month', keys[index]));
};
const dxCategoryChart = EET.initCategoryChart;
EET.initCategoryChart = function() {
    dxCategoryChart.call(this);
    const chart = this.categoryChart;
    if (!chart) return;
    const keys = [...new Set(this.expenses.map(e => e.category))];
    chart.options.onClick = (event, hit) => hit.length && this.openDetail(dxKey('cat', this.getValidCategory(keys[hit[0].index])));
    chart.options.onHover = (event, hit) => { event.native.target.style.cursor = hit.length ? 'pointer' : 'default'; };
    chart.options.plugins.legend.onClick = (event, item) => this.openDetail(dxKey('cat', this.getValidCategory(keys[item.index])));
    chart.update('none');
};

// ---- Heatmap: green (light day) to red (heavy day) ----

EET.generateSpendingHeatmap = function() {
    const container = document.getElementById('spendingHeatmap');
    if (!container) return;
    const nowYear = new Date().getFullYear();
    const years = [...new Set([nowYear, ...this.expenses.map(e => Number(String(e.date).slice(0, 4))).filter(Boolean)])].sort();
    if (!years.includes(this.heatmapYear)) this.heatmapYear = nowYear;
    const year = this.heatmapYear;
    const list = this.expenses.filter(e => String(e.date).startsWith(year + '-'));
    const days = new Map(dxGroup(list, e => e.date).map(g => [g.key, g]));

    // Five equal-sized groups of spending days, so one huge day doesn't flatten the rest
    const totals = [...days.values()].map(g => g.total).filter(t => t > 0).sort((a, b) => a - b);
    const cuts = [0.2, 0.4, 0.6, 0.8].map(q => totals[Math.min(totals.length - 1, Math.floor(q * totals.length))] || 0);
    const level = total => !(total > 0) ? 0 : 1 + cuts.filter(cut => total > cut).length;
    const short = n => this.currencies[this.currency].symbol + new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
    const ranges = [`Up to ${short(cuts[0])}`, ...[1, 2, 3].map(i => `${short(cuts[i - 1])} to ${short(cuts[i])}`), `Over ${short(cuts[3])}`];
    const names = ['Very low', 'Low', 'Medium', 'High', 'Very high'];

    if (!['small', 'medium', 'large'].includes(this.heatmapSize)) this.heatmapSize = 'large';
    document.querySelectorAll('.heatmap-size-btn').forEach(btn => {
        const active = btn.dataset.size === this.heatmapSize;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
    });

    const biggest = [...days.values()].sort((a, b) => b.total - a.total)[0];
    let markup = `<div class="hm-top">
        <div class="hm-year">
            <button type="button" class="dp-btn" data-year="${year - 1}" aria-label="Previous year" ${year <= years[0] ? 'disabled' : ''}><i class="fas fa-chevron-left"></i></button>
            <strong>${year}</strong>
            <button type="button" class="dp-btn" data-year="${year + 1}" aria-label="Next year" ${year >= years[years.length - 1] ? 'disabled' : ''}><i class="fas fa-chevron-right"></i></button>
        </div>
        <p><b>${days.size}</b> spending days · <b>${this.dxMoney(dxSum(list))}</b> in total${biggest ? ` · biggest day <button type="button" class="hm-link" data-drill="${dxKey('day', biggest.key)}">${dxDayName(biggest.key).replace(/, \d{4}$/, '')}, ${this.dxMoney(biggest.total)}</button>` : ''}</p>
    </div>`;
    if (totals.length) markup += `<div class="hm-legend" role="group" aria-label="Highlight days by spending level">${names.map((name, i) =>
        `<button type="button" data-level="${i + 1}" aria-pressed="false"><i class="l${i + 1}"></i><span>${name}<small>${ranges[i]}</small></span></button>`).join('')}</div>`;

    const today = localDate();
    markup += `<div class="heatmap-calendar ${this.heatmapSize}">`;
    for (let month = 0; month < 12; month++) {
        const key = `${year}-${String(month + 1).padStart(2, '0')}`;
        const count = new Date(year, month + 1, 0).getDate();
        const offset = (new Date(year, month, 1).getDay() + 6) % 7;
        const monthTotal = dxSum(list.filter(e => e.date.startsWith(key)));
        markup += `<section class="heatmap-month-block">
            <button type="button" class="hm-month" data-drill="${dxKey('month', key)}"><span>${new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long' })}</span><b>${monthTotal ? short(monthTotal) : ''}</b></button>
            <div class="heatmap-weekdays">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}</div>
            <div class="heatmap-days-grid">${'<span aria-hidden="true"></span>'.repeat(offset)}`;
        for (let day = 1; day <= count; day++) {
            const date = `${key}-${String(day).padStart(2, '0')}`;
            const total = days.get(date)?.total || 0;
            const tip = `${dxDayName(date)}: ${total ? this.formatAmount(total) : 'no spending'}`;
            markup += `<button type="button" class="hm-day l${level(total)}${date === today ? ' today' : ''}" data-drill="${dxKey('day', date)}" title="${tip}" aria-label="${tip}">${day}</button>`;
        }
        markup += '</div></section>';
    }
    container.innerHTML = markup + '</div>';

    container.onclick = event => {
        const change = event.target.closest('[data-year]');
        if (change) {
            this.heatmapYear = Number(change.dataset.year);
            return this.generateSpendingHeatmap();
        }
        const chip = event.target.closest('[data-level]');
        if (!chip) return;
        const on = chip.getAttribute('aria-pressed') !== 'true';
        container.querySelectorAll('[data-level]').forEach(x => x.setAttribute('aria-pressed', String(on && x === chip)));
        container.querySelector('.heatmap-calendar').dataset.focus = on ? chip.dataset.level : '';
    };

    // On narrow screens months scroll sideways: start at the current one, once laid out
    requestAnimationFrame(() => {
        const calendar = container.querySelector('.heatmap-calendar');
        const month = calendar?.children[year === nowYear ? new Date().getMonth() : 11];
        if (month) calendar.scrollTo({ left: month.offsetLeft - calendar.offsetLeft, behavior: 'instant' });
    });
};

// ---- What your spending says ----

EET.generateAdvice = function() {
    const container = document.getElementById('adviceSection');
    if (!container) return;
    const all = this.expenses.filter(e => e.date);
    if (!all.length) {
        container.innerHTML = '<p class="an-empty">Add a few expenses and your habits will show up here.</p>';
        return;
    }
    const money = n => this.dxMoney(n);
    const today = localDate();
    const day = Number(today.slice(8));
    const month = today.slice(0, 7);
    const current = all.filter(e => e.date.startsWith(month));
    const before = all.filter(e => e.date.startsWith(dxMonth(-1)) && Number(e.date.slice(8)) <= day);
    const total = dxSum(all);
    const cards = [];

    const top = dxGroup(current, e => this.getValidCategory(e.category))[0];
    if (top) {
        const name = this.categories[top.key].name;
        const share = top.total / dxSum(current) * 100;
        cards.push({ tone: 'accent', icon: 'fa-layer-group', label: 'Top category', figure: `${Math.round(share)}%`,
            title: `${name} leads this month`, text: `${money(top.total)} of ${money(dxSum(current))} went here.`,
            meter: share, drill: dxKey('cat', top.key, month) });
    }
    if (dxSum(before) > 0 && current.length) {
        const change = (dxSum(current) - dxSum(before)) / dxSum(before) * 100;
        cards.push({ tone: change > 0 ? 'warn' : 'good', icon: change > 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down', label: 'Against last month',
            figure: `${change > 0 ? '+' : '−'}${Math.abs(Math.round(change))}%`,
            title: change > 0 ? 'Spending is rising' : 'Spending is easing',
            text: `${money(dxSum(current))} so far, against ${money(dxSum(before))} by this day last month.`, drill: dxKey('month', month) });
    }
    const days = dxGroup(all, e => e.date);
    const average = total / days.length;
    if (days[0].total > average * 1.8) cards.push({ tone: 'warn', icon: 'fa-bolt', label: 'Standout day',
        figure: `${(days[0].total / average).toFixed(1)}×`, title: 'One unusually expensive day',
        text: `${dxDayName(days[0].key)} reached ${money(days[0].total)}. A usual day is ${money(average)}.`, drill: dxKey('day', days[0].key) });
    const weekend = dxSum(all.filter(e => [0, 6].includes(new Date(e.date + 'T12:00:00').getDay())));
    cards.push({ tone: 'accent', icon: 'fa-calendar-week', label: 'Weekends', figure: `${Math.round(weekend / total * 100)}%`,
        title: weekend / total >= 0.4 ? 'Weekends cost you a lot' : 'You mostly spend on weekdays',
        text: `${money(weekend)} on weekends, ${money(total - weekend)} on weekdays.`, meter: weekend / total * 100, drill: 'weekend' });
    if (this.budget > 0 && current.length) {
        const used = dxSum(current) / this.budget * 100;
        cards.push({ tone: used > 100 ? 'bad' : used > 80 ? 'warn' : 'good', icon: 'fa-bullseye', label: 'Budget used', figure: `${Math.round(used)}%`,
            title: used > 100 ? 'You are over budget' : 'Still within budget',
            text: used > 100 ? `${money(dxSum(current) - this.budget)} over your ${money(this.budget)} budget.` : `${money(this.budget - dxSum(current))} left of ${money(this.budget)}.`,
            meter: Math.min(100, used), drill: dxKey('month', month) });
    }
    const repeat = dxGroup(all, dxName).sort((a, b) => b.items.length - a.items.length)[0];
    if (repeat.items.length > 2) cards.push({ tone: 'accent', icon: 'fa-repeat', label: 'Habit', figure: `${repeat.items.length}×`,
        title: `You often buy “${repeat.items[0].description}”`, text: `${money(repeat.total)} in all, about ${money(repeat.total / repeat.items.length)} each time.`,
        drill: dxKey('name', repeat.key) });

    container.innerHTML = cards.slice(0, 6).map(c => `
        <button type="button" class="say-card tone-${c.tone}" data-drill="${this.escapeHtml(c.drill)}">
            <span class="say-label"><i class="fas ${c.icon}"></i> ${c.label}</span>
            <strong>${c.figure}</strong>
            <span class="say-title">${this.escapeHtml(c.title)}</span>
            <span class="say-text">${this.escapeHtml(c.text)}</span>
            ${c.meter === undefined ? '' : `<span class="say-meter"><i style="width:${c.meter}%"></i></span>`}
            <span class="say-more">See details <i class="fas fa-chevron-right"></i></span>
        </button>`).join('');
};

// ---- Next three months ----

EET.forecastData = function() {
    const totals = {};
    this.expenses.forEach(e => {
        if (e.date) totals[e.date.slice(0, 7)] = (totals[e.date.slice(0, 7)] || 0) + (Number(e.amount) || 0);
    });
    const basis = [-5, -4, -3, -2, -1].map(dxMonth).filter(key => totals[key] !== undefined).slice(-3);
    if (basis.length < 2) return { totals, basis, ahead: [] };
    const values = basis.map(key => totals[key]);
    const weighted = values.reduce((s, v, i) => s + v * (i + 1), 0) / values.reduce((s, v, i) => s + i + 1, 0);
    const trend = values[0] > 0 ? Math.max(-0.25, Math.min(0.25, (values[values.length - 1] - values[0]) / values[0] / (values.length - 1))) : 0;
    const forecast = weighted * (1 + trend * 0.35);
    return { totals, basis, ahead: [1, 2, 3].map(i => ({ key: dxMonth(i), total: Math.max(0, forecast * (1 + trend * (i - 1) * 0.2)) })) };
};

EET.billsInMonth = function(month) {
    const bills = [];
    this.recurringExpenses.forEach(item => {
        if (!item.startDate) return;
        let date = item.nextDueDate || this.nextOccurrence(item, localDate());
        for (let i = 0; i < 500 && date.slice(0, 7) <= month; i++) {
            if (item.endDate && date > item.endDate) break;
            if (date.startsWith(month)) bills.push({ date, name: item.description, amount: Number(item.amount) || 0 });
            date = this.nextOccurrence(item, date);
        }
    });
    return bills.sort((a, b) => a.date.localeCompare(b.date));
};

EET.generatePredictions = function() {
    const container = document.getElementById('monthlyPredictions');
    if (!container) return;
    const f = this.forecastData();
    if (!f.ahead.length) {
        container.innerHTML = '<p class="an-empty">Record at least two completed months to see a forecast.</p>';
        return;
    }
    const columns = [
        ...[-3, -2, -1].map(i => ({ key: dxMonth(i), total: f.totals[dxMonth(i)] || 0, note: 'Actual', drill: dxKey('month', dxMonth(i)) })),
        { key: dxMonth(0), total: f.totals[dxMonth(0)] || 0, note: 'So far', drill: dxKey('month', dxMonth(0)), now: true },
        ...f.ahead.map((m, i) => ({ ...m, note: 'Expected', drill: dxKey('forecast', i), ahead: true }))
    ];
    const max = Math.max(...columns.map(c => c.total), 1);
    const average = f.ahead.reduce((s, m) => s + m.total, 0) / 3;
    container.innerHTML = `<p class="fc-lead">Expect about <b>${this.dxMoney(average)}</b> a month.${this.budget > 0
        ? ` That is ${this.dxMoney(Math.abs(average - this.budget))} ${average > this.budget ? 'over' : 'under'} your budget.` : ''} Tap a month to open it.</p>
        <div class="fc-chart">${columns.map(c => `
        <button type="button" class="fc-col${c.ahead ? ' ahead' : ''}${c.now ? ' now' : ''}" data-drill="${c.drill}" title="${dxMonthName(c.key)}: ${this.dxMoney(c.total)}">
            <b>${this.currencies[this.currency].symbol}${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(c.total)}</b>
            <span class="fc-track"><i style="height:${Math.max(2, c.total / max * 100)}%"></i></span>
            <span class="fc-month">${dxMonthName(c.key, 'short').split(' ')[0]}<small>${c.note}</small></span>
        </button>`).join('')}</div>`;
};

// ---- Where you could save ----

EET.savingsPlan = function() {
    const since = new Date();
    since.setDate(since.getDate() - 90);
    const recent = this.expenses.filter(e => e.date >= localDate(since) && e.date <= localDate());
    if (recent.length < 5) return [];
    const oldest = recent.reduce((min, e) => e.date < min ? e.date : min, localDate());
    const months = Math.max(1, (new Date() - new Date(`${oldest}T00:00:00`)) / (86400000 * 30.4));
    const rules = {
        food: [0.1, 1000, 'Cook at home for two of the meals you would order out each month.'],
        entertainment: [0.15, 500, 'Swap one paid outing a month for a free one.'],
        shopping: [0.2, 500, 'Wait 24 hours before buying anything you did not plan.'],
        transport: [0.1, 500, 'Share a ride or take public transport once a week.']
    };
    return Object.entries(rules).map(([key, [rate, floor, tip]]) => {
        const monthly = dxSum(recent.filter(e => this.getValidCategory(e.category) === key)) / months;
        return { key, rate, tip, monthly, saving: monthly * rate, floor, name: this.categories[key].name };
    }).filter(x => x.monthly > x.floor).sort((a, b) => b.saving - a.saving);
};

EET.generateSavingsPotential = function() {
    const container = document.getElementById('savingsPotential');
    if (!container) return;
    const plan = this.savingsPlan().slice(0, 4);
    if (!plan.length) {
        container.innerHTML = `<p class="an-empty">${this.expenses.length < 5 ? 'Add a few more expenses to get savings ideas.' : 'Nothing stands out to cut right now. Nicely done.'}</p>`;
        return;
    }
    const monthly = plan.reduce((s, x) => s + x.saving, 0);
    container.innerHTML = `<div class="sv-total"><strong>${this.dxMoney(monthly * 12)}</strong><span>a year you could keep, about ${this.dxMoney(monthly)} a month</span></div>
        <div class="sv-grid">${plan.map(x => `
        <button type="button" class="sv-card" data-drill="${dxKey('save', x.key)}">
            <span class="sv-head"><span class="dp-icon" style="--c:${this.categories[x.key].color}">${this.categories[x.key].icon}</span><span>${x.name}<small>Cut ${Math.round(x.rate * 100)}%</small></span><b>+${this.dxMoney(x.saving)}<small>a month</small></b></span>
            <span class="sv-bar"><i style="width:${100 - x.rate * 100}%"></i></span>
            <span class="sv-range"><span>Target ${this.dxMoney(x.monthly - x.saving)}</span><span>Now ${this.dxMoney(x.monthly)}</span></span>
            <span class="sv-tip">${x.tip}</span>
        </button>`).join('')}</div>`;
};
