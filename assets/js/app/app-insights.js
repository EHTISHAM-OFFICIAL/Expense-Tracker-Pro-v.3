// app-insights.js — Dashboard insights: month chart, forecast, quick stats, coming up.
// Read-only: nothing here changes or saves data.

const insightDay = text => new Date(text + 'T12:00:00');
const insightShift = (text, days) => {
    const date = insightDay(text);
    date.setDate(date.getDate() + days);
    return localDate(date);
};
const insightSum = list => list.reduce((total, e) => total + (Number(e.amount) || 0), 0);

// Numbers behind the chart. `forecast` is null until there is a week of history.
EnhancedExpenseTracker.prototype.monthOutlook = function() {
    const today = localDate();
    const month = today.slice(0, 7);
    const day = Number(today.slice(8));
    const length = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
    const monthEnd = `${month}-${String(length).padStart(2, '0')}`;
    const inMonth = this.expenses.filter(e => String(e.date).startsWith(month));

    const daily = Array(day).fill(0);
    inMonth.forEach(e => {
        const d = Number(String(e.date).slice(8));
        if (d >= 1 && d <= day) daily[d - 1] += Number(e.amount) || 0;
    });
    let running = 0;
    const cumulative = daily.map(amount => (running += amount));

    // Everyday pace ignores bills and loan payments, so rent is not repeated daily
    const first = this.expenses.reduce((min, e) => (e.date && e.date < min ? e.date : min), today);
    const span = Math.min(30, Math.round((insightDay(today) - insightDay(first)) / 86400000) + 1);
    const since = insightShift(today, -(span - 1));
    const everyday = this.expenses.filter(e => e.date >= since && e.date <= today && !e.recurringId && !e.loanId);
    const rate = insightSum(everyday) / span;

    let bills = 0;
    this.recurringExpenses.forEach(item => {
        if (!item.startDate) return;
        let date = item.nextDueDate || this.nextOccurrence(item, insightShift(today, -1));
        for (let i = 0; i < 40 && date <= monthEnd; i++) {
            if (item.endDate && date > item.endDate) break;
            bills += Number(item.amount) || 0;
            date = this.nextOccurrence(item, date);
        }
    });

    const spent = insightSum(inMonth);
    const forecast = span >= 7 ? spent + rate * (length - day) + bills : null;
    return { today, day, length, daily, cumulative, spent, rate, bills, forecast, inMonth };
};

// Bills and loans you have to pay: overdue ones and the next 14 days
EnhancedExpenseTracker.prototype.upcomingPayments = function() {
    const today = localDate();
    const limit = insightShift(today, 14);
    const list = [];
    this.recurringExpenses.forEach(item => {
        if (!item.startDate) return;
        const date = item.nextDueDate || this.nextOccurrence(item, insightShift(today, -1));
        if (date <= limit && !(item.endDate && date > item.endDate)) {
            list.push({ date, name: item.description, amount: Number(item.amount) || 0, page: 'recurring', icon: 'fa-rotate' });
        }
    });
    this.loans.forEach(loan => {
        if (loan.type !== 'owed' || loan.status === 'paid' || loan.status === 'forgiven') return;
        if (loan.dueDate && loan.dueDate <= limit && loan.currentBalance > 0) {
            list.push({ date: loan.dueDate, name: `Repay ${loan.personName}`, amount: Number(loan.currentBalance), page: 'loans', icon: 'fa-hand-holding-dollar' });
        }
    });
    return list.sort((a, b) => a.date.localeCompare(b.date));
};

EnhancedExpenseTracker.prototype.renderInsights = function() {
    const panel = document.getElementById('monthChart');
    if (!panel) return;
    this.renderMonthChart(panel);
    this.renderQuickStats();
    this.renderUpcoming();
    this.countUp(document.getElementById('monthExpenses'));
};

EnhancedExpenseTracker.prototype.renderMonthChart = function(panel) {
    const o = this.monthOutlook();
    const money = amount => this.formatAmount(Math.round(amount));
    const monthName = insightDay(o.today).toLocaleDateString('en-US', { month: 'long' });
    const short = insightDay(o.today).toLocaleDateString('en-US', { month: 'short' });

    const headline = document.getElementById('outlookHeadline');
    let text;
    if (!o.spent) text = `Nothing spent yet in ${monthName}. Add an expense to start the chart.`;
    else if (o.forecast === null) text = 'A month-end forecast appears after a week of records.';
    else {
        text = `At this pace ${monthName} ends near ${money(o.forecast)}`;
        if (this.budget > 0) {
            const gap = this.budget - o.forecast;
            text += gap >= 0 ? `, ${money(gap)} under budget.` : `, ${money(-gap)} over budget.`;
        } else text += '.';
        if (o.bills) text += ` That includes ${money(o.bills)} of bills still to pay.`;
    }
    if (headline) {
        headline.textContent = text;
        headline.classList.toggle('is-over', this.budget > 0 && o.forecast !== null && o.forecast > this.budget);
    }

    const top = Math.max(o.spent, o.forecast || 0, this.budget, 1) * 1.08;
    const x = d => ((d - 1) / (o.length - 1)) * 1000;
    const y = v => 240 - (v / top) * 232;
    const line = o.cumulative.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    const end = o.cumulative[o.day - 1] || 0;
    const area = `${line} L${x(o.day).toFixed(1)} 240 L0 240 Z`;

    panel.innerHTML = `
        <div class="mc-plot" tabindex="0" role="img" aria-label="Spending so far in ${monthName}: ${money(o.spent)}. ${text}">
            <svg viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id="mcFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" class="mc-stop-a"/><stop offset="1" class="mc-stop-b"/></linearGradient></defs>
                ${[60, 120, 180].map(g => `<line class="mc-grid" x1="0" x2="1000" y1="${g}" y2="${g}"/>`).join('')}
                ${this.budget > 0 ? `<line class="mc-budget" x1="0" y1="240" x2="1000" y2="${y(this.budget)}"/>` : ''}
                <path class="mc-area" d="${area}" fill="url(#mcFill)"/>
                <path class="mc-line" d="${line}"/>
                ${o.forecast !== null && o.day < o.length ? `<line class="mc-forecast" x1="${x(o.day)}" y1="${y(end)}" x2="1000" y2="${y(o.forecast)}"/>` : ''}
            </svg>
            <span class="mc-cursor"></span>
            <span class="mc-dot" style="left:${x(o.day) / 10}%;top:${y(end) / 2.4}%"></span>
        </div>
        <div class="mc-axis"><span>1 ${short}</span><span>${o.length} ${short}</span></div>
        <p class="mc-readout" aria-live="polite"></p>
        <ul class="mc-key">
            <li class="k-spent">Spent</li>
            ${o.forecast !== null ? '<li class="k-forecast">Forecast</li>' : ''}
            ${this.budget > 0 ? '<li class="k-budget">Even budget pace</li>' : ''}
        </ul>`;

    // Point or use arrow keys to read any day
    const plot = panel.querySelector('.mc-plot');
    const readout = panel.querySelector('.mc-readout');
    const cursor = panel.querySelector('.mc-cursor');
    const dot = panel.querySelector('.mc-dot');
    let selected = o.day;
    const show = d => {
        selected = Math.min(o.day, Math.max(1, d));
        const total = o.cumulative[selected - 1] || 0;
        cursor.style.left = dot.style.left = `${x(selected) / 10}%`;
        dot.style.top = `${y(total) / 2.4}%`;
        readout.innerHTML = `<b>${selected} ${short}</b> <span>${money(o.daily[selected - 1] || 0)} that day</span> <span>${money(total)} so far</span>`;
    };
    plot.onpointermove = plot.onpointerdown = event => {
        const box = plot.getBoundingClientRect();
        show(Math.round((event.clientX - box.left) / box.width * (o.length - 1)) + 1);
    };
    plot.onpointerleave = () => show(o.day);
    plot.onkeydown = event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            show(selected + (event.key === 'ArrowLeft' ? -1 : 1));
        }
    };
    show(o.day);
};

EnhancedExpenseTracker.prototype.renderQuickStats = function() {
    const container = document.getElementById('quickStats');
    if (!container) return;
    const o = this.monthOutlook();
    const money = amount => this.formatAmount(Math.round(amount * 100) / 100);
    const on = date => this.expenses.filter(e => e.date === date);

    const todays = on(o.today);
    const week = Array.from({ length: 7 }, (_, i) => insightSum(on(insightShift(o.today, i - 6))));
    const weekTotal = week.reduce((a, b) => a + b, 0);
    const prior = insightSum(this.expenses.filter(e => e.date >= insightShift(o.today, -13) && e.date <= insightShift(o.today, -7)));
    const change = prior ? Math.round((weekTotal - prior) / prior * 100) : null;
    const peak = Math.max(...week, 1);

    const quiet = o.daily.filter(amount => !amount).length;
    const biggest = o.inMonth.reduce((max, e) => (!max || e.amount > max.amount ? e : max), null);

    const tile = (label, value, note, extra = '') =>
        `<div class="qs-tile"><span class="qs-label">${label}</span><strong>${value}</strong><span class="qs-note">${note}</span>${extra}</div>`;

    container.innerHTML =
        tile('Today', money(insightSum(todays)),
            todays.length ? `${todays.length} ${todays.length === 1 ? 'expense' : 'expenses'}` : 'Nothing recorded') +
        tile('Last 7 days', money(weekTotal),
            change === null ? 'No earlier week to compare'
                : change === 0 ? 'Same as the week before'
                : `<span class="${change > 0 ? 'up' : 'down'}">${change > 0 ? '▲' : '▼'} ${Math.abs(change)}%</span> vs week before`,
            `<span class="qs-bars" aria-hidden="true">${week.map(v => `<i style="height:${Math.max(6, v / peak * 100)}%"></i>`).join('')}</span>`) +
        tile('No-spend days', this.expenses.length ? quiet : 0, `of ${o.day} so far this month`) +
        tile('Biggest this month', biggest ? money(biggest.amount) : '—',
            biggest ? this.escapeHtml(biggest.description) : 'No expenses yet');
};

EnhancedExpenseTracker.prototype.renderUpcoming = function() {
    const card = document.getElementById('upcomingCard');
    const list = document.getElementById('upcomingList');
    if (!card || !list) return;
    const all = this.upcomingPayments();
    card.hidden = !all.length;
    if (!all.length) return;

    const today = insightDay(localDate());
    const total = document.getElementById('upcomingTotal');
    if (total) total.textContent = this.formatAmount(Math.round(insightSum(all)));
    list.innerHTML = all.slice(0, 5).map(item => {
        const days = Math.round((insightDay(item.date) - today) / 86400000);
        const when = days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} late` : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
        return `<li><button type="button" data-page-link="${item.page}" class="${days < 0 ? 'is-late' : ''}">
            <i class="fas ${item.icon}" aria-hidden="true"></i>
            <span class="up-name">${this.escapeHtml(item.name)}<small>${when}</small></span>
            <b>${this.formatAmount(item.amount)}</b></button></li>`;
    }).join('') + (all.length > 5 ? `<li class="up-more">and ${all.length - 5} more</li>` : '');
    list.onclick = event => {
        const button = event.target.closest('[data-page-link]');
        if (button) this.switchPage(button.dataset.pageLink);
    };
};

// Roll the headline figure up to its value when it changes
EnhancedExpenseTracker.prototype.countUp = function(element) {
    if (!element || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const target = this.monthOutlook().spent;
    if (this.countedUp === target || !target) return;
    this.countedUp = target;
    const start = performance.now();
    const step = now => {
        const t = Math.min(1, (now - start) / 700);
        // Stop if something else has written to the element in the meantime
        if (this.countedUp !== target) return;
        element.textContent = this.formatAmount(t < 1 ? Math.round(target * (1 - Math.pow(1 - t, 3))) : target);
        if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
};

// ---- Analytics: month comparison, frequent purchases, no-spend streaks ----

EnhancedExpenseTracker.prototype.renderAnalyticsInsights = function() {
    const compare = document.getElementById('categoryCompare');
    const frequent = document.getElementById('frequentList');
    const streaks = document.getElementById('streakStats');
    if (!compare || !frequent || !streaks) return;
    const money = amount => this.formatAmount(Math.round(amount));
    const today = localDate();
    const day = Number(today.slice(8));
    const now = insightDay(today);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);

    // Same number of days in both months, so the comparison is fair
    const byCategory = month => {
        const totals = {};
        this.expenses.forEach(e => {
            if (String(e.date).slice(0, 7) !== month || Number(e.date.slice(8)) > day) return;
            const key = this.getValidCategory(e.category);
            totals[key] = (totals[key] || 0) + (Number(e.amount) || 0);
        });
        return totals;
    };
    const current = byCategory(today.slice(0, 7));
    const previous = byCategory(localDate(lastMonth).slice(0, 7));
    const keys = Object.keys({ ...previous, ...current })
        .sort((a, b) => (current[b] || 0) - (current[a] || 0) || (previous[b] || 0) - (previous[a] || 0));
    const max = Math.max(...keys.map(k => Math.max(current[k] || 0, previous[k] || 0)), 1);
    const thisName = now.toLocaleDateString('en-US', { month: 'long' });
    const lastName = lastMonth.toLocaleDateString('en-US', { month: 'long' });

    compare.innerHTML = !keys.length
        ? `<p class="an-empty">Record expenses to compare ${thisName} with ${lastName}.</p>`
        : `<ul class="cmp-key"><li class="now">${thisName}</li><li class="before">${lastName}</li></ul>
           <ul class="cmp-list">${keys.map(key => {
            const a = current[key] || 0, b = previous[key] || 0;
            const diff = a - b;
            const change = !b ? 'New' : !a ? 'None yet' : diff === 0 ? 'Same' : `${diff > 0 ? '▲' : '▼'} ${money(Math.abs(diff))}`;
            const category = this.categories[key];
            return `<li>
                <span class="cmp-name">${category.icon} ${category.name}</span>
                <span class="cmp-amount">${money(a)}</span>
                <span class="cmp-change ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${change}</span>
                <span class="cmp-bars" title="${lastName}: ${money(b)}"><i class="now" style="width:${a / max * 100}%"></i><i class="before" style="width:${b / max * 100}%"></i></span>
            </li>`;
        }).join('')}</ul>`;

    // Descriptions that repeat in the last 90 days
    const since = insightShift(today, -89);
    const groups = new Map();
    this.expenses.forEach(e => {
        const name = String(e.description || '').trim();
        if (!name || e.date < since || e.date > today) return;
        const key = name.toLowerCase().replace(/\s+/g, ' ');
        const group = groups.get(key) || { name, count: 0, total: 0 };
        group.count++;
        group.total += Number(e.amount) || 0;
        groups.set(key, group);
    });
    const top = [...groups.values()].filter(g => g.count > 1)
        .sort((a, b) => b.count - a.count || b.total - a.total).slice(0, 5);
    frequent.innerHTML = top.length
        ? `<ol class="freq-list">${top.map(g => `<li>
              <span class="freq-name">${this.escapeHtml(g.name)}<small>${g.count} times, about ${money(g.total / g.count)} each</small></span>
              <b>${money(g.total)}</b></li>`).join('')}</ol>`
        : '<p class="an-empty">Purchases you repeat will show up here.</p>';

    // Runs of days without any spending, counted only since records began
    const spendDays = new Set(this.expenses.filter(e => e.date <= today).map(e => e.date));
    if (!spendDays.size) {
        streaks.innerHTML = '<p class="an-empty">Add an expense to start counting.</p>';
        return;
    }
    const first = [...spendDays].sort()[0];
    let run = 0, longest = 0;
    for (let date = first > since ? first : since; date <= today; date = insightShift(date, 1)) {
        run = spendDays.has(date) ? 0 : run + 1;
        longest = Math.max(longest, run);
    }
    const stat = (value, label) => `<div><strong>${value}<em>${value === 1 ? 'day' : 'days'}</em></strong><span>${label}</span></div>`;
    streaks.innerHTML = `<div class="streak-row">${stat(run, 'Current run without spending')}${stat(longest, 'Longest run, last 90 days')}</div>`;
};

// ---- Challenges: overall ring, saving-day calendar, badges ----

EnhancedExpenseTracker.prototype.challengeSummary = function() {
    const perDay = {};
    let saved = 0, goal = 0, towards = 0, completed = 0;
    this.challenges.forEach(c => {
        const amount = Number(c.totalSaved) || 0;
        const target = Number(c.goal) || 0;
        saved += amount;
        goal += target;
        towards += Math.min(amount, target);
        if (c.completed || (target > 0 && amount >= target)) completed++;
        (c.progress || []).forEach(p => {
            if (p.amount > 0) perDay[p.date] = (perDay[p.date] || 0) + Number(p.amount);
        });
    });
    let best = 0, run = 0, previous = null;
    Object.keys(perDay).sort().forEach(date => {
        run = previous && insightShift(previous, 1) === date ? run + 1 : 1;
        best = Math.max(best, run);
        previous = date;
    });
    return { perDay, saved, goal, percent: goal ? towards / goal * 100 : 0, completed, best };
};

EnhancedExpenseTracker.prototype.renderChallengeStats = function() {
    const container = document.getElementById('challengeStats');
    if (!container) return;
    if (!this.challenges.length) { container.innerHTML = ''; return; }
    const s = this.challengeSummary();
    const money = amount => this.formatAmount(Math.round(amount * 100) / 100);
    const today = localDate();

    // Five calendar weeks, Monday first, ending with this week
    const weekday = (insightDay(today).getDay() + 6) % 7;
    const start = insightShift(today, -(weekday + 28));
    const max = Math.max(...Object.values(s.perDay), 1);
    let savedDays = 0;
    const cells = Array.from({ length: 35 }, (_, i) => {
        const date = insightShift(start, i);
        if (date > today) return '<span class="cal-cell is-future"></span>';
        const amount = s.perDay[date] || 0;
        if (amount) savedDays++;
        const level = amount ? Math.ceil(amount / max * 3) : 0;
        const label = `${insightDay(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${amount ? money(amount) + ' saved' : 'nothing saved'}`;
        return `<button type="button" class="cal-cell level-${level}${date === today ? ' is-today' : ''}" title="${label}" aria-label="${label}"></button>`;
    }).join('');

    const badges = [
        ['fa-seedling', 'First deposit', s.saved > 0],
        ['fa-coins', `${money(1000)} saved`, s.saved >= 1000],
        ['fa-sack-dollar', `${money(10000)} saved`, s.saved >= 10000],
        ['fa-gem', `${money(50000)} saved`, s.saved >= 50000],
        ['fa-fire', '3 days in a row', s.best >= 3],
        ['fa-bolt', '7 days in a row', s.best >= 7],
        ['fa-flag-checkered', 'First goal reached', s.completed >= 1],
        ['fa-trophy', '3 goals reached', s.completed >= 3]
    ];
    const earned = badges.filter(b => b[2]).length;
    const circle = 2 * Math.PI * 52;

    container.innerHTML = `
        <section class="ci-card ci-ring">
            <div class="ring">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                    <circle class="ring-track" cx="60" cy="60" r="52"/>
                    ${s.percent ? `<circle class="ring-value" cx="60" cy="60" r="52" stroke-dasharray="${circle * s.percent / 100} ${circle}"/>` : ''}
                </svg>
                <strong>${Math.floor(s.percent)}%</strong>
            </div>
            <div><h2>All goals together</h2><p><b>${money(s.saved)}</b> saved of ${money(s.goal)}</p></div>
        </section>
        <section class="ci-card">
            <h2>Saving days</h2>
            <div class="cal-head" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
            <div class="cal-grid">${cells}</div>
            <p class="cal-readout" aria-live="polite">${savedDays} saving ${savedDays === 1 ? 'day' : 'days'} in the last five weeks</p>
        </section>
        <section class="ci-card ci-badges">
            <h2>Badges <span>${earned} of ${badges.length}</span></h2>
            <ul>${badges.map(([icon, label, done]) =>
                `<li class="${done ? 'earned' : ''}"><i class="fas ${done ? icon : 'fa-lock'}" aria-hidden="true"></i><span>${label}</span><em class="sr-only">${done ? 'earned' : 'locked'}</em></li>`).join('')}</ul>
        </section>`;

    container.onclick = event => {
        const cell = event.target.closest('button.cal-cell');
        if (cell) container.querySelector('.cal-readout').textContent = cell.title;
    };
};

// ---- Recurring: bill calendar, cost by category, yearly total ----

EnhancedExpenseTracker.prototype.recurringSummary = function() {
    const today = localDate();
    const weekday = (insightDay(today).getDay() + 6) % 7;
    const start = insightShift(today, -weekday);
    const end = insightShift(start, 34);
    const perMonth = { daily: 365 / 12, weekly: 52 / 12, monthly: 1, yearly: 1 / 12 };
    const dates = {};
    const categories = {};
    let monthly = 0;
    this.recurringExpenses.forEach(item => {
        if (!item.startDate) return;
        let date = item.nextDueDate || this.nextOccurrence(item, insightShift(today, -1));
        if (item.endDate && date > item.endDate) return;
        const amount = Number(item.amount) || 0;
        const share = amount * (perMonth[item.frequency] || 1);
        const category = this.getValidCategory(item.category);
        monthly += share;
        categories[category] = (categories[category] || 0) + share;
        for (let i = 0; i < 60 && date <= end; i++) {
            if (item.endDate && date > item.endDate) break;
            if (date >= start) (dates[date] = dates[date] || []).push({ name: item.description, amount });
            date = this.nextOccurrence(item, date);
        }
    });
    return { today, start, dates, categories, monthly };
};

EnhancedExpenseTracker.prototype.renderRecurringStats = function() {
    const container = document.getElementById('recurringStats');
    if (!container) return;
    const s = this.recurringSummary();
    if (!s.monthly) { container.innerHTML = ''; return; }
    const money = amount => this.formatAmount(Math.round(amount));
    const long = date => insightDay(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const describe = date => {
        const due = s.dates[date] || [];
        return `${long(date)}: ${due.length ? due.map(d => `${d.name} ${money(d.amount)}`).join(', ') : 'nothing due'}`;
    };

    const cells = Array.from({ length: 35 }, (_, i) => {
        const date = insightShift(s.start, i);
        const due = s.dates[date] || [];
        const day = insightDay(date);
        const month = i === 0 || day.getDate() === 1 ? `<small>${day.toLocaleDateString('en-US', { month: 'short' })}</small>` : '';
        return `<button type="button" class="bill-cell${due.length ? ' has-bill' : ''}${date === s.today ? ' is-today' : ''}${date < s.today ? ' is-past' : ''}" data-date="${date}" aria-label="${this.escapeHtml(describe(date))}">
            ${month}<span>${day.getDate()}</span>${due.length ? `<i>${due.length > 1 ? due.length : ''}</i>` : ''}</button>`;
    }).join('');

    const next = Object.keys(s.dates).filter(date => date >= s.today).sort()[0];
    const rows = Object.entries(s.categories).sort((a, b) => b[1] - a[1]);

    container.innerHTML = `
        <section class="ci-card">
            <h2>Bill calendar <span>Next five weeks</span></h2>
            <div class="bill-head" aria-hidden="true"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
            <div class="bill-grid">${cells}</div>
            <p class="bill-readout" aria-live="polite"></p>
        </section>
        <section class="ci-card">
            <div class="year-total"><span>Over a year</span><strong>${money(s.monthly * 12)}</strong><em>${money(s.monthly)} a month on average</em></div>
            <h2>By category <span>Per month</span></h2>
            <ul class="share-list">${rows.map(([key, amount]) => {
                const category = this.categories[key];
                const percent = amount / s.monthly * 100;
                return `<li><span>${category.icon} ${category.name}</span><b>${money(amount)}</b><em>${percent < 1 ? '<1' : Math.round(percent)}%</em>
                    <span class="share-bar"><i style="width:${percent}%"></i></span></li>`;
            }).join('')}</ul>
        </section>`;

    const readout = container.querySelector('.bill-readout');
    readout.textContent = next ? `Next: ${describe(next)}` : 'Nothing due in the next five weeks.';
    container.onclick = event => {
        const cell = event.target.closest('.bill-cell');
        if (cell) readout.textContent = describe(cell.dataset.date);
    };
};

// ---- Loans: paid-back progress, due-date timeline and pace estimate ----

// Money actually paid back on one side; forgiven amounts are not repayments
EnhancedExpenseTracker.prototype.loanProgress = function(type) {
    let total = 0, paid = 0, forgiven = 0;
    this.loans.filter(l => (l.type === 'owed') === (type === 'owed')).forEach(l => {
        const amount = Number(l.amount) || 0;
        const gone = (l.paymentHistory || []).filter(h => h.type === 'forgiven')
            .reduce((sum, h) => sum + (Number(h.amount) || 0), 0);
        total += amount;
        forgiven += gone;
        paid += Math.max(0, amount - (Number(l.currentBalance) || 0) - gone);
    });
    const due = total - forgiven;
    return { total, paid, forgiven, percent: due > 0 ? Math.min(100, paid / due * 100) : 0 };
};

// When the balance would reach zero at the average speed so far
EnhancedExpenseTracker.prototype.loanClearDate = function(loan) {
    const paid = (loan.paymentHistory || []).filter(h => h.type === 'payment')
        .reduce((sum, h) => sum + (Number(h.amount) || 0), 0);
    if (!paid || !loan.date || !(loan.currentBalance > 0)) return null;
    const today = localDate();
    const age = Math.max(30, Math.round((insightDay(today) - insightDay(loan.date)) / 86400000));
    const days = Math.ceil(loan.currentBalance / (paid / age));
    return days > 3650 ? null : insightShift(today, days);
};

EnhancedExpenseTracker.prototype.renderLoanStats = function() {
    const container = document.getElementById('loanStats');
    if (!container) return;
    if (!this.loans.length) { container.innerHTML = ''; return; }
    const money = amount => this.formatAmount(Math.round(amount));
    const short = date => insightDay(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const today = insightDay(localDate());
    const circle = 2 * Math.PI * 52;

    const ring = (type, title, verb) => {
        const p = this.loanProgress(type);
        return `<div class="pb ${type === 'owed' ? 'ln-owed' : 'ln-lent'}">
            <div class="ring">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                    <circle class="ring-track" cx="60" cy="60" r="52"/>
                    ${p.percent ? `<circle class="ring-value" cx="60" cy="60" r="52" stroke-dasharray="${circle * p.percent / 100} ${circle}"/>` : ''}
                </svg>
                <strong>${Math.floor(p.percent)}%</strong>
            </div>
            <h3>${title}</h3>
            <p>${p.total ? `${money(p.paid)} ${verb} of ${money(p.total - p.forgiven)}` : 'Nothing yet'}</p>
        </div>`;
    };

    const open = this.loans
        .filter(l => l.status !== 'paid' && l.status !== 'forgiven' && l.currentBalance > 0 && l.dueDate)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    // Each marker sits by how far off the due date is, on a shared scale
    const offsets = open.map(l => Math.round((insightDay(l.dueDate) - today) / 86400000));
    const furthest = Math.max(30, ...offsets);

    const rows = open.map((loan, i) => {
        const days = offsets[i];
        const clear = this.loanClearDate(loan);
        const when = days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} late` : days === 0 ? 'Today' : `${days} ${days === 1 ? 'day' : 'days'}`;
        const pace = !clear ? 'No payments yet to estimate from'
            : `At your pace, clear by ${short(clear)}${clear > loan.dueDate ? ', after the due date' : ''}`;
        return `<li class="${loan.type === 'owed' ? 'ln-owed' : 'ln-lent'}${days < 0 ? ' is-late' : ''}">
            <span class="tl-name">${this.escapeHtml(loan.personName)}<small>${loan.type === 'owed' ? 'You owe' : 'Owes you'} ${money(loan.currentBalance)}</small></span>
            <span class="tl-when">${when}<small>${short(loan.dueDate)}</small></span>
            <span class="tl-track"><i style="left:${Math.max(0, days) / furthest * 100}%"></i></span>
            <span class="tl-pace">${pace}</span></li>`;
    }).join('');

    container.innerHTML = `
        <section class="ci-card">
            <h2>Paid back</h2>
            <div class="pb-row">${ring('owed', 'You borrowed', 'repaid')}${ring('lent', 'You lent', 'returned')}</div>
        </section>
        <section class="ci-card">
            <h2>Due dates <span>Today to ${insightDay(insightShift(localDate(), furthest)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span></h2>
            ${rows ? `<ul class="tl-list">${rows}</ul>` : '<p class="an-empty">Every loan is settled.</p>'}
        </section>`;
};
