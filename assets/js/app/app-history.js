// app-history.js — Any period of your records: this year, earlier years or all of them
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const KINDS = [['all', 'Everything'], ['income', 'Income'], ['expense', 'Expenses'], ['savings', 'Savings'], ['loan', 'Loans']];
    const sum = (list, pick = x => x.amount) => Finance.money(list.reduce((s, item) => s + Finance.cents(pick(item)), 0));

    EET.historyRange = function () {
        const h = this.history;
        return Finance.periodRange(h.period, this.finance.fyStartMonth, localDate(), h);
    };

    // Every record as one list, newest first
    EET.historyRecords = function (range) {
        const rows = [];
        this.incomes.forEach(i => rows.push({ kind: 'income', id: i.id, date: i.date, amount: i.amount, title: this.incomeSources[i.source] || 'Income', meta: i.note, sign: 1 }));
        this.expenses.forEach(e => {
            const category = this.categories[e.category] || this.categories.other;
            rows.push({ kind: 'expense', id: e.id, date: e.date, amount: e.amount, title: e.description, meta: [category.name, e.notes].filter(Boolean).join(' · '), category: e.category, sign: -1 });
        });
        this.savingsTransactions.forEach(t => rows.push({
            kind: 'savings', id: t.id, date: t.date, amount: t.amount,
            title: t.type === 'transfer' ? `Moved: ${this.goalName(t.goalId)} to ${this.goalName(t.toGoalId)}`
                : `${{ deposit: 'Saved to', opening: 'Already saved in', withdraw: 'Taken from' }[t.type]} ${this.goalName(t.goalId)}`,
            meta: [t.category, t.note].filter(Boolean).join(' · '), goalId: t.goalId, toGoalId: t.toGoalId, sign: 0
        }));
        Finance.loanFlows(this.loans).forEach(f => rows.push({
            kind: 'loan', id: f.loan.id, date: f.date, amount: Math.abs(f.amount),
            title: { lent: `Lent to ${f.loan.personName}`, borrowed: f.loan.shareRecorded ? `${f.loan.personName} paid for you` : `Borrowed from ${f.loan.personName}`,
                'repaid to you': `${f.loan.personName} repaid you`, 'repaid by you': `You repaid ${f.loan.personName}` }[f.kind],
            meta: f.loan.purpose, sign: Math.sign(f.amount)
        }));
        return rows.filter(r => Finance.inRange(r.date, range)).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    };

    const SORTS = [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['largest', 'Largest first'], ['smallest', 'Smallest first']];

    // The records the filters currently show, in the chosen order
    EET.historyShown = function () {
        const h = this.history;
        const search = h.search.trim().toLowerCase();
        const rows = this.historyRecords(this.historyRange()).filter(r =>
            (h.kind === 'all' || r.kind === h.kind)
            && (h.kind !== 'expense' || !h.category || r.category === h.category)
            && (h.kind !== 'savings' || !h.goal || r.goalId === Number(h.goal) || r.toGoalId === Number(h.goal))
            && (!search || `${r.title} ${r.meta || ''}`.toLowerCase().includes(search)));
        if (h.sort === 'oldest') rows.reverse();
        if (h.sort === 'largest') rows.sort((a, b) => b.amount - a.amount);
        if (h.sort === 'smallest') rows.sort((a, b) => a.amount - b.amount);
        return rows;
    };

    EET.downloadHistory = function () {
        const lines = this.historyShown().map(r =>
            [r.date, r.kind, csvText(r.title), r.sign < 0 ? -r.amount : r.amount, csvText(r.meta)].join(','));
        if (!lines.length) return;
        this.downloadFile(['Date,Type,Description,Amount,Details', ...lines].join('\n'), `records-${localDate()}.csv`, 'text/csv');
    };

    const bind = root => {
        if (root.dataset.bound) return;
        root.dataset.bound = '1';
        root.addEventListener('change', event => {
            const field = event.target.dataset.filter;
            if (!field) return;
            const tracker = window.tracker;
            tracker.history[field] = event.target.value;
            tracker.history.shown = 50;
            tracker.renderHistory();
            root.querySelector(`[data-filter="${field}"]`)?.focus();
        });
        let typing;
        root.addEventListener('input', event => {
            if (event.target.dataset.filter !== 'search') return;
            clearTimeout(typing);
            typing = setTimeout(() => {
                window.tracker.history.search = event.target.value;
                window.tracker.history.shown = 50;
                window.tracker.renderHistoryList();
            }, 150);
        });
        root.addEventListener('click', event => {
            const button = event.target.closest('[data-act]');
            if (!button) return;
            const tracker = window.tracker;
            const id = Number(button.dataset.id);
            const { act, kind } = button.dataset;
            if (act === 'more') { tracker.history.shown += 100; tracker.renderHistoryList(); }
            if (act === 'year') { tracker.history.period = button.dataset.year; tracker.renderHistory(); window.scrollTo(0, 0); }
            if (act === 'income') tracker.openIncomeForm();
            if (act === 'download') tracker.downloadHistory();
            if (act === 'edit') {
                if (kind === 'income') tracker.openIncomeForm(id);
                if (kind === 'savings') tracker.openContribution({ id });
                if (kind === 'expense') tracker.openEditModal(id);
                if (kind === 'loan') tracker.switchPage('loans');
            }
            if (act === 'delete') {
                if (kind === 'income') tracker.deleteIncome(id);
                if (kind === 'savings') tracker.deleteSavingsEntry(id);
                if (kind === 'expense') tracker.deleteExpense(id);
            }
        });
    };

    EET.renderHistoryList = function () {
        const list = document.getElementById('hsList');
        if (!list) return;
        const h = this.history;
        const esc = text => this.escapeHtml(text);
        const rows = this.historyShown();
        const total = h.kind === 'income' || h.kind === 'expense' ? ` · ${this.formatAmount(sum(rows))}` : '';
        document.getElementById('hsCount').textContent = `${rows.length} ${rows.length === 1 ? 'record' : 'records'}${total}`;
        list.innerHTML = rows.slice(0, h.shown).map(r => `
            <li>
                <div><b>${esc(r.title)}</b><small>${[this.formatDate(r.date), r.meta].filter(Boolean).map(esc).join(' · ')}</small></div>
                <strong class="${r.sign > 0 ? 'pos' : r.sign < 0 ? 'neg' : ''}">${r.sign > 0 ? '+' : r.sign < 0 ? '−' : ''}${this.formatAmount(r.amount)}</strong>
                <span><button type="button" class="icon-btn" data-act="edit" data-kind="${r.kind}" data-id="${r.id}" aria-label="${r.kind === 'loan' ? 'Open loans' : 'Edit'}"><i class="fas fa-${r.kind === 'loan' ? 'arrow-right' : 'pen'}"></i></button>
                ${r.kind === 'loan' ? '' : `<button type="button" class="icon-btn" data-act="delete" data-kind="${r.kind}" data-id="${r.id}" aria-label="Delete"><i class="fas fa-trash"></i></button>`}</span>
            </li>`).join('') || '<li><small>No records match this period and filter.</small></li>';
        const more = document.getElementById('hsMore');
        more.hidden = rows.length <= h.shown;
        more.textContent = `Show more (${rows.length - h.shown} left)`;
    };

    EET.renderHistory = function () {
        const root = document.getElementById('historyPage');
        if (!root) return;
        bind(root);
        this.history = this.history || { period: 'this', kind: 'all', category: '', goal: '', search: '', sort: 'newest', from: '', to: '', shown: 50 };
        const h = this.history;
        const esc = text => this.escapeHtml(text);
        const amount = value => this.formatAmount(value);
        const data = this.money();
        const today = localDate();
        const start = this.finance.fyStartMonth;
        const current = this.currentYear();
        const years = Finance.years(data, start, today);
        const range = this.historyRange();
        const totals = Finance.periodTotals(data, range);
        const year = h.period === 'this' ? current : h.period === 'last' ? current - 1 : /^\d+$/.test(h.period) ? Number(h.period) : null;
        const before = year === null ? null : Finance.periodTotals(data, Finance.yearRange(year - 1, start));
        const targets = year === null ? {} : this.finance.yearTargets[year] || {};

        const versus = key => {
            if (!before || !before[key]) return '';
            const percent = Math.round((totals[key] - before[key]) / Math.abs(before[key]) * 100);
            return `${percent > 0 ? '+' : ''}${percent}% on ${this.yearName(year - 1)}${year === current ? ' (full year)' : ''}`;
        };
        const icons = { income: 'arrow-down', expenses: 'receipt', saved: 'piggy-bank', left: 'wallet' };
        const tile = (label, key, target) => `<div class="mn-tile"><i class="fas fa-${icons[key]}" aria-hidden="true"></i><span>${label}</span><strong class="${totals[key] < 0 ? 'neg' : ''}">${amount(totals[key])}</strong>
            <small>${target ? `Target ${amount(target)}, ${Math.round(totals[key] / target * 100)}%` : versus(key)}</small></div>`;

        const periods = [['this', `This year (${this.yearName(current)})`], ['last', `Last year (${this.yearName(current - 1)})`],
            ...years.filter(y => y < current - 1).map(y => [String(y), this.yearName(y)]), ['all', 'All time'], ['custom', 'Custom dates']];
        const select = (filter, label, options, value) => `<label>${label}<select class="form-select" data-filter="${filter}">
            ${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

        const periodName = h.period === 'all' ? 'All time' : h.period === 'custom' ? 'Custom dates' : this.yearName(year);
        const months = Finance.monthly(data, today, range);
        const categories = Object.entries(this.categories).map(([key, c]) => ({
            key, c, total: sum(this.expenses.filter(e => e.category === key && Finance.inRange(e.date, range)))
        })).filter(x => x.total > 0).sort((a, b) => b.total - a.total);

        root.innerHTML = `
            <header class="ln-head">
                <div><h1>History</h1><p>Every year stays here. A new year starts its totals at zero without removing anything.</p></div>
                <div class="rcp-head-actions">
                    <button type="button" class="btn btn-secondary" data-recap><i class="fas fa-image" aria-hidden="true"></i> Monthly recap</button>
                    <button type="button" class="btn btn-secondary" data-recap="year"><i class="fas fa-calendar-check" aria-hidden="true"></i> Year in review</button>
                    <button type="button" class="btn btn-primary" data-act="income"><i class="fas fa-plus" aria-hidden="true"></i> ${this.incomeVerb()}</button>
                </div>
            </header>
            <div class="card hs-filters">
                ${select('period', 'Period', periods, h.period)}
                ${h.period === 'custom' ? `
                    <label>From<input type="date" class="form-input" data-filter="from" value="${esc(h.from)}"></label>
                    <label>To<input type="date" class="form-input" data-filter="to" value="${esc(h.to)}"></label>` : ''}
            </div>
            <section class="hs-hero" aria-label="Period summary">
                <div><h2>${esc(periodName)}</h2><p>${amount(totals.left)}</p><span>left after expenses and savings</span></div>
                <ul>${[['Money in', totals.income], ['Spent', totals.expenses], ['Saved', totals.saved]].map(([label, value]) => `
                    <li><p><span>${label}</span><b>${amount(value)}</b></p><div class="mn-bar"><i style="width:${Math.max(0, value) / Math.max(totals.income, totals.expenses, totals.saved, 1) * 100}%"></i></div></li>`).join('')}</ul>
            </section>
            <div class="mn-tiles">
                ${tile('Money in', 'income', targets.income)}
                ${tile('Expenses', 'expenses', targets.spending)}
                ${tile('Saved', 'saved', targets.savings)}
                ${tile('Left over', 'left')}
                <div class="mn-tile"><i class="fas fa-percent" aria-hidden="true"></i><span>Savings rate</span><strong>${totals.rate === null ? '—' : `${Math.round(totals.rate)}%`}</strong><small>${totals.rate === null ? 'Needs recorded income' : 'Of income'}</small></div>
            </div>
            ${months.length ? `<section class="card"><div class="card-header"><h2 class="card-title">Month by month</h2></div><div class="mn-chart"><canvas id="hsChart"></canvas></div></section>` : ''}
            <div class="mn-two">
                <section class="card">
                    <div class="card-header"><h2 class="card-title">Years compared</h2><span class="card-note">Select a year to open it</span></div>
                    <div class="mn-scroll"><table class="mn-table"><thead><tr><th scope="col">Year</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Saved</th></tr></thead><tbody>
                        ${years.map(y => {
                            const t = Finance.periodTotals(data, Finance.yearRange(y, start));
                            return `<tr><th scope="row"><button type="button" class="hs-year" data-act="year" data-year="${y}">${this.yearName(y)}</button></th><td>${amount(t.income)}</td><td>${amount(t.expenses)}</td><td>${amount(t.saved)}</td></tr>`;
                        }).join('')}
                    </tbody></table></div>
                </section>
                <section class="card">
                    <div class="card-header"><h2 class="card-title">Expenses by category</h2></div>
                    ${categories.map(x => `<div class="hs-cat"><p><span>${x.c.icon} ${x.c.name}</span><b>${amount(x.total)}</b></p>
                        <div class="mn-bar"><i style="width:${x.total / categories[0].total * 100}%;background:${x.c.color}"></i></div></div>`).join('') || '<p class="card-note">No expenses in this period.</p>'}
                </section>
            </div>
            ${months.length ? `<details class="card hs-months"><summary>Monthly figures (${months.length})</summary>
                <div class="mn-scroll"><table class="mn-table"><thead><tr><th scope="col">Month</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Saved</th><th scope="col">Rate</th></tr></thead><tbody>
                    ${[...months].reverse().map(m => `<tr><th scope="row">${this.monthName(m.month)}</th><td>${amount(m.income)}</td><td>${amount(m.expenses)}</td><td>${amount(m.saved)}</td><td>${m.rate === null ? '—' : `${Math.round(m.rate)}%`}</td></tr>`).join('')}
                </tbody></table></div></details>` : ''}
            <section class="card">
                <div class="card-header"><h2 class="card-title">Records</h2><span class="card-note" id="hsCount"></span></div>
                <div class="hs-filters">
                    ${select('kind', 'Show', KINDS, h.kind)}
                    ${h.kind === 'expense' ? select('category', 'Category', [['', 'All categories'], ...Object.entries(this.categories).map(([k, c]) => [k, c.name])], h.category) : ''}
                    ${h.kind === 'savings' ? select('goal', 'Goal', [['', 'All goals'], ...this.savingsGoals.map(g => [g.id, this.goalName(g.id)])], h.goal) : ''}
                    <label>Search<input type="search" class="form-input" data-filter="search" value="${esc(h.search)}" placeholder="Description or note"></label>
                    ${select('sort', 'Sort', SORTS, h.sort)}
                </div>
                <button type="button" class="btn btn-secondary btn-sm" data-act="download"><i class="fas fa-download" aria-hidden="true"></i> Download these as CSV</button>
                <ul class="mn-list" id="hsList"></ul>
                <button type="button" class="btn btn-secondary mn-more" id="hsMore" data-act="more" hidden></button>
            </section>`;
        this.renderHistoryList();

        if (!months.length) return;
        // Very long histories are drawn as years
        const byYear = months.length > 36;
        const groups = byYear
            ? [...years].reverse().map(y => ({ label: this.yearName(y), ...Finance.periodTotals(data, intersect(range, Finance.yearRange(y, start))) }))
            : months.map(m => ({ label: this.monthName(m.month, true), ...m }));
        this.drawChart('hsChart', {
            type: 'bar',
            data: {
                labels: groups.map(g => g.label),
                datasets: [['Income', 'income', '--success'], ['Expenses', 'expenses', '--error'], ['Saved', 'saved', '--accent-3']]
                    .map(([label, key, colour]) => ({ label, data: groups.map(g => g[key]), backgroundColor: this.themeColour(colour), borderRadius: 4 }))
            }
        });
    };
    const intersect = (a, b) => ({ from: a.from > b.from ? a.from : b.from, to: a.to < b.to ? a.to : b.to });
})();
