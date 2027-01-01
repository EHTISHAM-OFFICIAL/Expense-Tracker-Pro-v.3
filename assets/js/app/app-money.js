// app-money.js — Shared pieces for income, savings and financial years: dialogs,
// dates, the dashboard overview, the analytics period and the new-year changeover.
// Loaded after the other page scripts, so it can extend them.
(function () {
    const EET = EnhancedExpenseTracker.prototype;

    const SOURCES = Object.fromEntries(Object.entries(Finance.SOURCES).map(([key, [name]]) => [key, name]));
    EET.incomeSources = SOURCES;
    const ORDER = {
        student: ['pocket', 'eidi', 'scholarship', 'stipend', 'tutoring', 'parttime', 'freelance', 'gift'],
        working: ['salary', 'freelance', 'parttime', 'business', 'investment', 'gift'],
        business: ['business', 'investment', 'freelance', 'salary', 'gift'],
        '': ['pocket', 'salary', 'freelance', 'parttime', 'eidi', 'scholarship', 'gift']
    };
    // Every source, with the usual ones for this kind of person first
    EET.sourceOrder = function () {
        const first = ORDER[this.finance.persona] || ORDER[''];
        return [...first, ...Object.keys(SOURCES).filter(key => !first.includes(key))];
    };
    EET.incomeVerb = function () { return this.finance.persona === 'student' ? 'Add pocket money' : 'Add income'; };

    // ---- Dates and numbers ----
    EET.formatDate = function (date) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return 'No date';
        const [y, m, d] = date.split('-');
        switch (this.finance.dateFormat) {
            case 'dmy': return `${d}/${m}/${y}`;
            case 'mdy': return `${m}/${d}/${y}`;
            case 'ymd': return date;
            default: return cachedFormat(Intl.DateTimeFormat, { month: 'short', day: 'numeric', year: 'numeric' }).format(expenseDay(date));
        }
    };
    EET.monthName = function (month, short) {
        return expenseDay(`${month}-01`).toLocaleDateString('en-US', { month: short ? 'short' : 'long', year: short ? '2-digit' : 'numeric' });
    };
    const dayLabel = EET.dayLabel;
    EET.dayLabel = function (date) {
        const label = dayLabel.call(this, date);
        return this.finance.dateFormat === 'auto' || label === 'Today' || label === 'Yesterday' ? label : this.formatDate(date);
    };

    EET.currentYear = function () { return Finance.yearOf(localDate(), this.finance.fyStartMonth); };
    EET.yearName = function (year) { return Finance.yearLabel(year, this.finance.fyStartMonth); };
    EET.money = function () {
        return {
            expenses: this.expenses, incomes: this.incomes, savingsTransactions: this.savingsTransactions,
            loans: this.loans, challenges: this.challenges, finance: this.finance
        };
    };
    EET.newId = function (list) {
        const used = new Set(list.map(item => item.id));
        let id = Date.now();
        while (used.has(id)) id++;
        return id;
    };

    // ---- Messages ----
    // Messages that arrive together share the box, so none hides another
    EET.showNotice = function (message) {
        let notice = document.getElementById('appNotice');
        if (!notice) {
            notice = document.createElement('div');
            notice.id = 'appNotice';
            notice.setAttribute('role', 'status');
            document.body.appendChild(notice);
        }
        if (![...notice.children].some(line => line.textContent === message)) {
            const line = document.createElement('p');
            line.textContent = message;
            notice.append(line);
            while (notice.children.length > 3) notice.firstChild.remove();
        }
        clearTimeout(this.noticeTimer);
        this.noticeTimer = setTimeout(() => notice.remove(), 7000);
    };

    // False (with the reason shown) while the database does not accept these records
    EET.canRecordMoney = function () {
        if (!this.lockedSets.size) return true;
        this.showNotice('Income and savings are off until the database security rules are updated.');
        return false;
    };

    // ---- One dialog for every small form ----
    // fields: {name, label, type, value, options, required, min, max, hint, wide, showIf}
    EET.openForm = function ({ title, intro = '', fields = [], submit = 'Save', danger = false, onSubmit }) {
        document.querySelectorAll('.money-modal').forEach(m => m.remove());
        const esc = text => this.escapeHtml(text);
        const control = f => {
            const id = `mf-${f.name}`;
            const common = `id="${id}" name="${f.name}" ${f.required ? 'required' : ''}`;
            if (f.type === 'select') {
                return `<select class="form-select" ${common}>${f.options.map(([value, label]) =>
                    `<option value="${esc(value)}" ${String(value) === String(f.value ?? '') ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
            }
            if (f.type === 'textarea') return `<textarea class="form-textarea" rows="2" ${common}>${esc(f.value)}</textarea>`;
            if (f.type === 'checkbox') return `<label class="mf-check"><input type="checkbox" ${common} ${f.value ? 'checked' : ''}> <span>${esc(f.check)}</span></label>`;
            const extra = f.type === 'number' ? 'step="0.01" inputmode="decimal"' : '';
            return `<input class="form-input" type="${f.type || 'text'}" ${common} ${extra} value="${esc(f.value ?? '')}"
                ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''}
                ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''} ${f.inputmode ? `inputmode="${f.inputmode}" maxlength="6"` : ''} ${f.type === 'text' || !f.type ? 'maxlength="120"' : ''} autocomplete="off">`;
        };
        const modal = document.createElement('div');
        modal.className = 'modal active money-modal';
        modal.id = 'moneyModal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title">${esc(title)}</h2>
                    <button type="button" class="close-btn" data-close aria-label="Close"><i class="fas fa-times"></i></button>
                </div>
                ${intro ? `<div class="mf-intro">${intro}</div>` : ''}
                <form novalidate>
                    <div class="form-grid">
                        ${fields.map(f => `
                            <div class="form-group ${f.wide ? 'full-width' : ''}" data-field="${f.name}">
                                ${f.type === 'checkbox' ? '' : `<label class="form-label" for="mf-${f.name}">${esc(f.label)}</label>`}
                                ${control(f)}
                                ${f.hint ? `<small class="mf-hint">${esc(f.hint)}</small>` : ''}
                            </div>`).join('')}
                    </div>
                    <p class="mf-error" role="alert" hidden></p>
                    <div class="mf-actions">
                        <button type="button" class="btn btn-secondary" data-close>Cancel</button>
                        <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submit)}</button>
                    </div>
                </form>
            </div>`;
        const form = modal.querySelector('form');
        const error = modal.querySelector('.mf-error');
        const values = () => Object.fromEntries(fields.map(f => {
            const input = form.elements[f.name];
            return [f.name, f.type === 'checkbox' ? input.checked : input.value.trim()];
        }));
        const toggle = () => fields.filter(f => f.showIf).forEach(f => {
            modal.querySelector(`[data-field="${f.name}"]`).hidden = !f.showIf(values());
        });
        form.addEventListener('input', toggle);
        form.addEventListener('change', toggle);
        modal.addEventListener('click', event => {
            if (event.target === modal || event.target.closest('[data-close]')) modal.remove();
        });
        let busy = false; // a second click must not record the same thing twice
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (busy) return;
            const data = values();
            const invalid = fields.find(f => {
                if (f.showIf && !f.showIf(data)) return false;
                const value = data[f.name];
                if (f.type === 'checkbox') return false;
                if (value === '') return f.required;
                if (f.type === 'number') {
                    const n = Number(value);
                    return !Number.isFinite(n) || Math.abs(n) > 1e12 || (f.min !== undefined && n < f.min);
                }
                if (f.type === 'date') return !/^\d{4}-\d{2}-\d{2}$/.test(value) || (f.max && value > f.max) || (f.min && value < f.min);
                return false;
            });
            const fail = message => { error.textContent = message; error.hidden = false; };
            if (invalid) {
                form.elements[invalid.name].focus();
                return fail(`Check “${invalid.label || invalid.check}”.${invalid.type === 'date' && invalid.max ? ' The date cannot be in the future.' : ''}`);
            }
            fields.filter(f => f.type === 'number').forEach(f => {
                if (data[f.name] !== '') data[f.name] = Finance.money(Finance.cents(data[f.name]));
            });
            busy = true;
            form.querySelector('[type="submit"]').disabled = true;
            try {
                const problem = await onSubmit(data);
                if (problem) fail(problem);
                else modal.remove();
            } catch (failure) {
                console.error(failure);
                fail('That did not work. Nothing was changed.');
            }
            busy = false;
            const button = form.querySelector('[type="submit"]');
            if (button) button.disabled = false;
        });
        document.body.appendChild(modal);
        toggle();
        setTimeout(() => form.querySelector('input:not([type="checkbox"]), select')?.focus(), 80);
        return modal;
    };
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') document.querySelector('.money-modal')?.remove();
    });

    // Save, then redraw everything that shows money
    EET.moneyChanged = function () {
        this.saveAllData();
        this.renderAll();
    };

    // ---- Income ----
    EET.openIncomeForm = function (id, preset) {
        if (!this.canRecordMoney()) return;
        const income = this.incomes.find(i => i.id === id);
        this.openForm({
            title: income ? 'Edit income' : 'Add income',
            fields: [
                { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, value: income?.amount },
                { name: 'date', label: 'Date received', type: 'date', required: true, max: localDate(), value: income?.date || localDate() },
                { name: 'source', label: 'Where it came from', type: 'select', options: this.sourceOrder().map(key => [key, SOURCES[key]]), value: income?.source || preset || this.sourceOrder()[0] },
                { name: 'note', label: 'Note (optional)', value: income?.note }
            ],
            submit: income ? 'Save changes' : 'Add income',
            onSubmit: data => {
                if (income) Object.assign(income, data);
                else this.incomes.push({ id: this.newId(this.incomes), ...data, timestamp: new Date().toISOString() });
                this.moneyChanged();
                this.showNotice(income ? 'Income updated.' : `Added ${this.formatAmount(data.amount)} income.`);
            }
        });
    };
    EET.deleteIncome = function (id) {
        const index = this.incomes.findIndex(i => i.id === id);
        if (index === -1) return;
        const [removed] = this.incomes.splice(index, 1);
        this.moneyChanged();
        this.showUndo(`Deleted ${this.formatAmount(removed.amount)} income`, () => {
            this.incomes.splice(index, 0, removed);
            this.moneyChanged();
        });
    };

    // ---- Regular income, such as weekly pocket money ----
    EET.openRegularIncomeForm = function () {
        if (!this.canRecordMoney()) return;
        const plan = this.finance.regularIncome;
        this.openForm({
            title: plan ? 'Regular income' : 'Set up regular income',
            intro: '<p>For money that arrives on a schedule, like pocket money or a stipend. Leave the amount empty to switch it off.</p>',
            fields: [
                { name: 'amount', label: 'Amount', type: 'number', min: 0, value: plan?.amount },
                { name: 'source', label: 'Where it comes from', type: 'select', options: this.sourceOrder().map(key => [key, SOURCES[key]]), value: plan?.source || this.sourceOrder()[0] },
                { name: 'frequency', label: 'How often', type: 'select', options: [['weekly', 'Every week'], ['monthly', 'Every month']], value: plan?.frequency || 'monthly' },
                { name: 'nextDate', label: 'Next one on', type: 'date', value: plan?.nextDate || localDate() },
                { name: 'auto', type: 'checkbox', check: 'Add it automatically on that day', value: plan ? plan.auto : true, wide: true }
            ],
            onSubmit: data => {
                if (data.amount > 0 && !data.nextDate) return 'Choose the date it next arrives.';
                if (data.amount > 0 && data.auto && data.nextDate < localDate() && data.nextDate !== plan?.nextDate) {
                    return 'Choose today or a later date. Add past amounts as separate income.';
                }
                this.finance = Finance.clean({ ...this.finance,
                    regularIncome: data.amount > 0 ? { ...data, day: Number(data.nextDate.slice(8)) } : null });
                this.addDueIncome();
                this.moneyChanged();
                this.showNotice(data.amount > 0 ? 'Regular income saved.' : 'Regular income switched off.');
            }
        });
    };
    // The same date always gives the same ID, so two devices cannot add it twice
    const regularEntry = plan => ({
        id: Finance.contributionId('income', plan.nextDate), amount: plan.amount, date: plan.nextDate, source: plan.source,
        note: `Regular ${plan.frequency} ${SOURCES[plan.source].toLowerCase()}`, timestamp: new Date().toISOString()
    });
    EET.addDueIncome = function () {
        const plan = this.finance.regularIncome;
        if (!plan?.auto || this.lockedSets.size) return 0;
        const today = localDate();
        let added = 0, changed = false;
        for (let i = 0; i < 120 && plan.nextDate <= today; i++) {
            const entry = regularEntry(plan);
            if (!this.incomes.some(item => item.id === entry.id)) { this.incomes.push(entry); added++; }
            plan.nextDate = Finance.nextContribution(plan.nextDate, plan.frequency, plan.day);
            changed = true;
        }
        if (changed) this.saveAllData();
        return added;
    };
    // Due but not automatic: add it now, or skip it
    EET.settleIncome = function (add) {
        const plan = this.finance.regularIncome;
        if (!plan || !this.canRecordMoney()) return;
        const entry = regularEntry(plan);
        if (add && !this.incomes.some(item => item.id === entry.id)) this.incomes.push(entry);
        plan.nextDate = Finance.nextContribution(plan.nextDate, plan.frequency, plan.day);
        this.moneyChanged();
        this.showNotice(add ? `Added ${this.formatAmount(plan.amount)}.` : 'Skipped.');
    };
    const addDueRecurring = EET.addDueRecurring;
    EET.addDueRecurring = function () {
        const added = addDueRecurring.call(this);
        if (this.cloudReady && this.addDueIncome()) setTimeout(() => this.showNotice('Added your regular income.'), 100);
        return added;
    };

    // ---- Starting balance ----
    EET.openBalanceForm = function () {
        const { openingDate, openingBalance, countLoans } = this.finance;
        this.openForm({
            title: openingDate ? 'Starting balance' : 'Set your starting balance',
            intro: '<p>Enter the spending money you had at the start of one day, not counting savings. Income, expenses and savings from that day on are added to it and taken from it.</p>',
            fields: [
                { name: 'openingBalance', label: 'Money you had', type: 'number', required: true, value: openingDate ? openingBalance : '' },
                { name: 'openingDate', label: 'At the start of', type: 'date', required: true, max: localDate(), value: openingDate || localDate() },
                { name: 'countLoans', type: 'checkbox', check: 'Count money lent, borrowed and repaid in the balance', value: countLoans, wide: true }
            ],
            onSubmit: data => {
                this.finance = Finance.clean({ ...this.finance, ...data });
                this.moneyChanged();
                this.showNotice('Starting balance saved.');
            }
        });
    };

    // ---- Dashboard overview ----
    EET.renderMoneyOverview = function () {
        const summary = document.querySelector('#dashboardPage .all-time');
        if (!summary) return;
        let box = document.getElementById('moneyOverview');
        if (!box) {
            box = document.createElement('section');
            box.id = 'moneyOverview';
            box.className = 'mo';
            box.setAttribute('aria-label', 'Your money');
            box.addEventListener('click', event => {
                const act = event.target.closest('[data-act]')?.dataset.act;
                if (act === 'income') this.openIncomeForm();
                else if (act === 'save') { this.switchPage('savings'); this.openContribution(); }
                else if (act === 'balance') this.openBalanceForm();
                else if (act) this.switchPage(act);
            });
            summary.after(box);
        }
        const today = localDate();
        const now = Finance.position(this.money(), today);
        const month = Finance.periodTotals(this.money(), { from: `${today.slice(0, 7)}-01`, to: today });
        const year = Finance.periodTotals(this.money(), Finance.yearRange(this.currentYear(), this.finance.fyStartMonth));
        const amount = value => this.formatAmount(value);
        const tile = (icon, label, value, note, act) => `
            <button type="button" class="mo-tile" data-act="${act}">
                <i class="fas fa-${icon}" aria-hidden="true"></i><span>${label}</span><strong class="${String(value).startsWith('−') ? 'neg' : ''}">${value}</strong><small>${note}</small>
            </button>`;
        box.innerHTML = `
            <div class="mo-tiles">
                ${now.available === null
                    ? tile('wallet', 'Available balance', 'Not set', 'Add your starting balance', 'balance')
                    : tile('wallet', 'Available balance', amount(now.available), 'Money you can spend', 'balance')}
                ${tile('piggy-bank', 'Total savings', amount(now.savings), 'Set aside in goals', 'savings')}
                ${tile('scale-balanced', 'Net position', now.net === null ? 'Not set' : amount(now.net), 'Balance, savings and loans', 'history')}
                ${tile('arrow-down', 'Money in this month', amount(month.income), `${amount(month.saved)} moved to savings`, 'history')}
                ${tile('receipt', `Spent in ${this.yearName(this.currentYear())}`, amount(year.expenses), 'Starts again each year', 'history')}
            </div>
            <div class="mo-actions">
                <button type="button" class="btn btn-secondary" data-act="income"><i class="fas fa-plus" aria-hidden="true"></i> ${this.incomeVerb()}</button>
                <button type="button" class="btn btn-secondary" data-act="save"><i class="fas fa-piggy-bank" aria-hidden="true"></i> Add to savings</button>
            </div>`;
    };

    // ---- Which money page is open ----
    EET.renderMoneyPages = function () {
        const active = document.querySelector('.page.active')?.id;
        if (active === 'savingsPage') this.renderSavings?.();
        if (active === 'historyPage') this.renderHistory?.();
        if (active === 'settingsPage') this.renderSettings?.();
    };

    const renderAll = EET.renderAll;
    EET.renderAll = function () {
        renderAll.call(this);
        this.renderMoneyOverview();
        this.renderMoneyPages();
        if (this.cloudReady && !this.startPageApplied) {
            this.startPageApplied = true;
            if (this.finance.startPage !== 'dashboard') this.switchPage(this.finance.startPage);
        }
    };
    const switchPage = EET.switchPage;
    EET.switchPage = function (page) {
        switchPage.call(this, page);
        document.querySelector('.nav-tabs')?.classList.remove('more-open');
        document.querySelector('.nav-more')?.classList.toggle('active', Boolean(document.querySelector('.nav-tab.active.nav-secondary')));
        this.renderMoneyPages();
        window.scrollTo(0, 0);
    };
    const changeTheme = EET.changeTheme;
    EET.changeTheme = function (theme) {
        changeTheme.call(this, theme);
        this.renderMoneyPages(); // chart colours follow the theme
    };

    // Charts on the new pages
    EET.drawChart = function (id, config) {
        this.moneyCharts = this.moneyCharts || {};
        this.moneyCharts[id]?.destroy();
        const canvas = document.getElementById(id);
        if (!canvas || typeof Chart === 'undefined') return;
        const css = getComputedStyle(document.body);
        const colour = name => css.getPropertyValue(name).trim();
        const axis = { ticks: { color: colour('--text-muted') }, grid: { color: colour('--border-color') } };
        this.moneyCharts[id] = new Chart(canvas, {
            ...config,
            options: {
                responsive: true, maintainAspectRatio: false, animation: false,
                interaction: { mode: 'index', intersect: false },
                scales: { x: { ...axis, grid: { display: false } }, y: { ...axis, beginAtZero: true } },
                plugins: {
                    legend: { display: config.data.datasets.length > 1, labels: { color: colour('--text-secondary'), usePointStyle: true } },
                    tooltip: { callbacks: { label: item => `${item.dataset.label}: ${this.formatAmount(item.parsed.y)}` } }
                }
            }
        });
    };
    EET.themeColour = name => getComputedStyle(document.body).getPropertyValue(name).trim();

    // ---- Analytics: the "All time" cards follow a chosen period ----
    EET.analyticsExpenses = function () {
        const range = Finance.periodRange(this.analyticsPeriod || 'this', this.finance.fyStartMonth, localDate());
        return this.expenses.filter(e => Finance.inRange(e.date, range));
    };
    EET.analyticsPeriodName = function () {
        const key = this.analyticsPeriod || 'this';
        return key === 'all' ? 'All time' : this.yearName(key === 'this' ? this.currentYear() : key === 'last' ? this.currentYear() - 1 : Number(key));
    };
    // Runs `work` as if only the chosen period's expenses existed
    const scoped = (tracker, work) => {
        const all = tracker.expenses;
        tracker.expenses = tracker.analyticsExpenses();
        try { return work(); } finally { tracker.expenses = all; }
    };
    const categoryChart = EET.initCategoryChart;
    EET.initCategoryChart = function () {
        scoped(this, () => categoryChart.call(this));
        const chart = this.categoryChart;
        if (!chart) return;
        const keys = [...new Set(this.analyticsExpenses().map(e => e.category))];
        const open = index => this.openDetail(`scope|cat|${this.getValidCategory(keys[index])}`);
        chart.options.onClick = (event, hit) => hit.length && open(hit[0].index);
        chart.options.plugins.legend.onClick = (event, item) => open(item.index);
        chart.update('none');
    };
    const dxSpec = EET.dxSpec;
    EET.dxSpec = function (drill) {
        if (!drill.startsWith('scope|')) return dxSpec.call(this, drill);
        const spec = scoped(this, () => dxSpec.call(this, drill.slice(6)));
        if (!spec) return spec;
        spec.sections.forEach(section => (section.bars || []).forEach(bar => { if (bar.drill) bar.drill = `scope|${bar.drill}`; }));
        spec.subtitle = [spec.subtitle, this.analyticsPeriodName()].filter(Boolean).join(' · ');
        return spec;
    };

    EET.renderAnalyticsPeriod = function () {
        const split = document.querySelector('#analyticsPage .an-split');
        if (!split) return;
        let bar = document.getElementById('anPeriod');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'anPeriod';
            bar.className = 'an-period';
            bar.innerHTML = '<h2>Breakdown</h2><label>Period <select class="form-select"></select></label>';
            bar.querySelector('select').addEventListener('change', event => {
                this.analyticsPeriod = event.target.value;
                this.renderAnalytics();
            });
            split.before(bar);
        }
        const current = this.currentYear();
        const older = Finance.years(this.money(), this.finance.fyStartMonth, localDate()).filter(y => y < current - 1);
        const options = [['this', `This year (${this.yearName(current)})`], ['last', `Last year (${this.yearName(current - 1)})`],
            ...older.map(y => [String(y), this.yearName(y)]), ['all', 'All time']];
        bar.querySelector('select').innerHTML = options.map(([value, label]) =>
            `<option value="${value}" ${value === (this.analyticsPeriod || 'this') ? 'selected' : ''}>${label}</option>`).join('');
        split.querySelectorAll('.card-note').forEach(note => { note.textContent = this.analyticsPeriodName(); });

        const list = this.analyticsExpenses();
        const rows = (container, entries, prefix, icon) => {
            const node = document.getElementById(container);
            if (!node) return;
            if (!list.length) {
                node.innerHTML = '<p class="an-empty">No spending in this period.</p>';
                return;
            }
            const top = Math.max(...entries.map(e => e.total), 1);
            node.innerHTML = entries.map(e => `
                <button type="button" class="an-row" data-drill="scope|${prefix}|${e.key}">
                    <span>${icon(e)}${e.label}<small>${e.count} ${e.count === 1 ? 'purchase' : 'purchases'}</small></span>
                    <b>${this.formatAmount(e.total)}</b>
                    <i style="width:${e.total / top * 100}%"></i>
                </button>`).join('');
        };
        const sum = items => Finance.money(items.reduce((s, e) => s + Finance.cents(e.amount), 0));
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        rows('weeklyPatterns', days.map((label, key) => {
            const items = list.filter(e => expenseDay(e.date).getDay() === key);
            return { key, label, total: sum(items), count: items.length };
        }), 'weekday', () => '');
        rows('paymentMethodStats', Object.entries(this.paymentMethods).map(([key, method]) => {
            const items = list.filter(e => e.paymentMethod === key);
            return { key, label: method.name, total: sum(items), count: items.length, mark: method.icon };
        }).filter(e => e.count), 'pay', e => `${e.mark} `);
    };
    const renderAnalytics = EET.renderAnalytics;
    EET.renderAnalytics = function () {
        renderAnalytics.call(this);
        this.renderAnalyticsPeriod();
    };

    // ---- A new day or a new year while the app is open ----
    // Nothing is deleted or reset: "this year" is worked out from each record's date
    EET.checkNewYear = function () {
        if (!this.cloudReady) return;
        const year = this.currentYear();
        const seen = this.finance.lastYearSeen;
        if (seen >= year) return;
        const older = this.expenses.some(e => e.date && Finance.yearOf(e.date, this.finance.fyStartMonth) < year);
        this.finance.lastYearSeen = year;
        this.saveAllData();
        if (seen || older) this.showNotice(`${this.yearName(year)} has started. Its totals begin at zero; earlier years are under History.`);
    };
    let day = localDate();
    const onClock = () => {
        const tracker = window.tracker;
        if (!tracker?.cloudReady || localDate() === day) return;
        day = localDate();
        const added = tracker.addDueRecurring();
        tracker.renderAll();
        tracker.announceRecurring(added);
        tracker.checkNewYear();
    };
    setInterval(onClock, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) onClock(); });

    const loadFromFirebase = () => {
        // firebase-sync.js adds its methods after this file runs
        const load = EET.loadFromFirebase;
        if (!load || load.watchesYear) return;
        EET.loadFromFirebase = function (userData) {
            return load.call(this, userData).then(loaded => {
                if (loaded) this.checkNewYear();
                return loaded;
            });
        };
        EET.loadFromFirebase.watchesYear = true;
    };
    document.addEventListener('DOMContentLoaded', () => {
        loadFromFirebase();

        // Phones show five tabs; the rest sit behind "More"
        const nav = document.querySelector('.nav-tabs');
        const more = nav?.querySelector('.nav-more');
        more?.addEventListener('click', event => {
            event.stopPropagation();
            more.setAttribute('aria-expanded', String(nav.classList.toggle('more-open')));
        });
        document.addEventListener('click', event => {
            if (nav && !nav.contains(event.target)) nav.classList.remove('more-open');
        });
    });
})();
