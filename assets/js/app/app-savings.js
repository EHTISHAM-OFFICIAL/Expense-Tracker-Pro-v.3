// app-savings.js — Savings goals, their history and suggestions from your own records.
// Moving money into savings is not an expense, and taking it out is not income.
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const KIND_ICONS = {
        'Emergency fund': '🛟', Laptop: '💻', Phone: '📱', 'Semester fee': '🎓', Books: '📚', Bike: '🏍️', Travel: '✈️',
        Gadget: '🎧', Home: '🏠', Vehicle: '🚗', Education: '✏️', Wedding: '💍', 'Hajj or Umrah': '🕋', Family: '👨‍👩‍👧', Other: '🐷'
    };
    const GOAL_KINDS = Object.keys(KIND_ICONS);
    const TEMPLATES = {
        student: ['Laptop', 'Phone', 'Semester fee', 'Books', 'Bike', 'Travel'],
        working: ['Emergency fund', 'Travel', 'Vehicle', 'Home', 'Wedding', 'Hajj or Umrah'],
        business: ['Emergency fund', 'Vehicle', 'Home', 'Family', 'Hajj or Umrah', 'Travel'],
        '': ['Emergency fund', 'Laptop', 'Phone', 'Travel', 'Bike', 'Semester fee']
    };
    const PEOPLE = [['student', 'Student'], ['working', 'Job'], ['business', 'Business'], ['other', 'Other']];
    const TX_KINDS = ['Pocket money', 'Eidi', 'Salary', 'Scholarship', 'Side income', 'Bonus', 'Gift', 'Leftover budget', 'Emergency', 'Purchase', 'Other'];
    const TYPE_NAMES = { deposit: 'Added', opening: 'Already saved', withdraw: 'Taken out', transfer: 'Moved' };

    const sum = (list, pick = t => t.amount) => Finance.money(list.reduce((s, item) => s + Finance.cents(pick(item)), 0));
    const monthEnd = month => `${month}-31`;

    EET.goalById = function (id) { return this.savingsGoals.find(g => g.id === id); };
    EET.liveGoals = function () { return this.savingsGoals.filter(g => g.status !== 'deleted'); };
    EET.goalName = function (id) {
        const goal = this.goalById(id);
        return goal ? `${goal.name}${goal.status === 'deleted' ? ' (deleted)' : ''}` : 'Unknown goal';
    };

    // A message if this list of entries would take a goal below zero
    EET.savingsProblem = function (entries) {
        const short = Finance.overdraft(entries);
        return short ? `“${this.goalName(short.goalId)}” would be ${this.formatAmount(short.short)} short on ${this.formatDate(short.date)}.` : '';
    };

    // Deposit, withdrawal or transfer; `id` edits an existing entry
    EET.openContribution = function ({ goalId, type = 'deposit', id } = {}) {
        if (!this.canRecordMoney()) return;
        const entry = this.savingsTransactions.find(t => t.id === id);
        const open = this.liveGoals();
        if (!entry && !open.length) return this.openGoalForm();
        const choices = [...open, ...this.savingsGoals.filter(g => g.status === 'deleted' && entry && (g.id === entry.goalId || g.id === entry.toGoalId))];
        const names = choices.map(g => [g.id, `${g.name} (${this.formatAmount(Finance.goalBalance(this.savingsTransactions, g.id))})`]);
        const kind = entry?.type || type;
        const first = entry?.goalId ?? goalId ?? (open.find(g => g.status === 'active') || open[0])?.id;
        const titles = { deposit: 'Add to savings', opening: 'Add to savings', withdraw: 'Take money out', transfer: 'Move between goals' };
        const types = kind === 'transfer' ? [['transfer', 'Move to another goal']]
            : [['deposit', 'Move from available balance'], ['opening', 'Already saved earlier (balance unchanged)'], ['withdraw', 'Take out, back to available balance']];

        this.openForm({
            title: entry ? 'Edit savings entry' : titles[kind],
            fields: [
                { name: 'goalId', label: kind === 'transfer' ? 'From' : 'Goal', type: 'select', options: names, value: first },
                kind === 'transfer'
                    ? { name: 'toGoalId', label: 'To', type: 'select', options: names, value: entry?.toGoalId ?? open.find(g => g.id !== first)?.id }
                    : { name: 'type', label: 'What happened', type: 'select', options: types, value: kind },
                { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, value: entry?.amount },
                { name: 'date', label: 'Date', type: 'date', required: true, max: localDate(), value: entry?.date || localDate() },
                { name: 'category', label: 'Category', type: 'select', options: [['', 'None'], ...TX_KINDS.map(k => [k, k])], value: entry?.category },
                { name: 'note', label: 'Note (optional)', value: entry?.note }
            ],
            submit: entry ? 'Save changes' : kind === 'withdraw' ? 'Take out' : kind === 'transfer' ? 'Move' : 'Add',
            onSubmit: data => {
                const type = kind === 'transfer' ? 'transfer' : data.type;
                const next = {
                    ...(entry || { id: this.newId(this.savingsTransactions), timestamp: new Date().toISOString() }),
                    goalId: Number(data.goalId), type, amount: data.amount, date: data.date, category: data.category, note: data.note
                };
                if (type === 'transfer') {
                    next.toGoalId = Number(data.toGoalId);
                    if (!next.toGoalId || next.toGoalId === next.goalId) return 'Choose two different goals.';
                } else delete next.toGoalId;

                const entries = entry ? this.savingsTransactions.map(t => (t === entry ? next : t)) : [...this.savingsTransactions, next];
                const problem = this.savingsProblem(entries);
                if (problem) return problem;

                const without = { ...this.money(), savingsTransactions: this.savingsTransactions.filter(t => t !== entry) };
                const available = Finance.position(without, localDate()).available;
                if (type === 'deposit' && available !== null && next.date >= this.finance.openingDate && next.amount > available
                    && !confirm(`Your available balance is ${this.formatAmount(available)}. Adding ${this.formatAmount(next.amount)} will make it negative. Continue?`)) {
                    return 'Nothing was added.';
                }
                this.savingsTransactions = entries;
                this.moneyChanged();
                this.showNotice(entry ? 'Savings entry updated.' : `${TYPE_NAMES[type]} ${this.formatAmount(next.amount)}.`);
            }
        });
    };

    EET.deleteSavingsEntry = function (id) {
        const entry = this.savingsTransactions.find(t => t.id === id);
        if (!entry) return;
        const rest = this.savingsTransactions.filter(t => t !== entry);
        const problem = this.savingsProblem(rest);
        if (problem) return this.showNotice(`Not deleted. ${problem}`);
        this.savingsTransactions = rest;
        this.moneyChanged();
        this.showUndo(`Deleted a ${this.formatAmount(entry.amount)} savings entry`, () => {
            this.savingsTransactions = [...this.savingsTransactions, entry];
            this.moneyChanged();
        });
    };

    EET.openGoalForm = function (id, preset) {
        if (!this.canRecordMoney()) return;
        const goal = this.goalById(id);
        const repeat = goal?.recurring;
        this.openForm({
            title: goal ? 'Edit goal' : 'New savings goal',
            fields: [
                { name: 'name', label: 'Name', required: true, value: goal?.name || preset, placeholder: 'New laptop', wide: true },
                { name: 'category', label: 'Category', type: 'select', options: GOAL_KINDS.map(k => [k, `${KIND_ICONS[k]} ${k}`]), value: goal?.category || preset || 'Other' },
                { name: 'target', label: 'Target amount', type: 'number', min: 0, value: goal?.target || '', hint: 'Leave empty for an open-ended pot' },
                { name: 'targetDate', label: 'Target date (optional)', type: 'date', value: goal?.targetDate },
                ...(goal ? [] : [{ name: 'already', label: 'Already saved (optional)', type: 'number', min: 0, hint: 'Does not come out of your balance' }]),
                { name: 'every', label: 'Regular contribution', type: 'number', min: 0, value: repeat?.amount || '', hint: 'Optional' },
                { name: 'frequency', label: 'How often', type: 'select', options: [['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']], value: repeat?.frequency || 'monthly', showIf: v => Number(v.every) > 0 },
                { name: 'nextDate', label: 'Next one on', type: 'date', value: repeat?.nextDate || localDate(), showIf: v => Number(v.every) > 0 },
                { name: 'auto', type: 'checkbox', check: 'Add it automatically on that day', value: repeat ? repeat.auto : false, wide: true, showIf: v => Number(v.every) > 0 },
                { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: goal?.notes, wide: true }
            ],
            submit: goal ? 'Save changes' : 'Create goal',
            onSubmit: data => {
                if (data.every > 0 && !data.nextDate) return 'Choose the date of the next contribution.';
                // An automatic schedule never back-fills months that already passed
                if (data.every > 0 && data.auto && data.nextDate < localDate() && data.nextDate !== repeat?.nextDate) {
                    return 'Choose today or a later date. Add past amounts as separate entries.';
                }
                const recurring = data.every > 0
                    ? { amount: data.every, frequency: data.frequency, day: Number(data.nextDate.slice(8)), nextDate: data.nextDate, auto: data.auto }
                    : null;
                const fields = { name: data.name, category: data.category, target: Number(data.target) || 0, targetDate: data.targetDate, notes: data.notes, recurring };
                if (goal) Object.assign(goal, fields);
                else {
                    const created = { id: this.newId(this.savingsGoals), ...fields, status: 'active', createdAt: new Date().toISOString() };
                    this.savingsGoals.push(created);
                    if (data.already > 0) {
                        this.savingsTransactions.push({
                            id: this.newId(this.savingsTransactions), goalId: created.id, type: 'opening', amount: data.already,
                            date: localDate(), category: '', note: 'Saved before tracking', timestamp: new Date().toISOString()
                        });
                    }
                }
                this.addDueContributions();
                this.moneyChanged();
                this.showNotice(goal ? 'Goal updated.' : `Created “${data.name}”.`);
            }
        });
    };

    EET.setGoalStatus = function (id, status) {
        const goal = this.goalById(id);
        if (!goal) return;
        // Resuming starts from today, without adding what was missed
        if (status === 'active' && goal.recurring) {
            while (goal.recurring.nextDate < localDate()) {
                goal.recurring.nextDate = Finance.nextContribution(goal.recurring.nextDate, goal.recurring.frequency, goal.recurring.day);
            }
        }
        goal.status = status;
        this.moneyChanged();
        this.showNotice(`“${goal.name}” is now ${status}.`);
    };

    EET.deleteGoal = function (id) {
        const goal = this.goalById(id);
        if (!goal) return;
        const balance = Finance.goalBalance(this.savingsTransactions, id);
        const hasHistory = this.savingsTransactions.some(t => t.goalId === id || t.toGoalId === id);
        const others = this.liveGoals().filter(g => g.id !== id);
        this.openForm({
            title: `Delete “${goal.name}”?`,
            intro: `<p>${balance > 0 ? `It holds <strong>${this.formatAmount(balance)}</strong>. Choose where that money goes. ` : ''}${hasHistory ? 'Its past entries stay in History.' : ''}</p>`,
            fields: balance > 0 ? [{ name: 'to', label: 'Move the money to', type: 'select', wide: true,
                options: [['', 'Available balance'], ...others.map(g => [g.id, g.name])] }] : [],
            submit: 'Delete goal',
            danger: true,
            onSubmit: data => {
                if (balance > 0) {
                    this.savingsTransactions.push({
                        id: this.newId(this.savingsTransactions), goalId: id, amount: balance, date: localDate(), category: '',
                        type: data.to ? 'transfer' : 'withdraw', ...(data.to ? { toGoalId: Number(data.to) } : {}),
                        note: 'Goal deleted', timestamp: new Date().toISOString()
                    });
                }
                if (hasHistory) Object.assign(goal, { status: 'deleted', recurring: null });
                else this.savingsGoals = this.savingsGoals.filter(g => g !== goal);
                this.moneyChanged();
                this.showNotice(`Deleted “${goal.name}”.`);
            }
        });
    };

    // ---- Regular contributions ----
    EET.addDueContributions = function () {
        if (this.lockedSets.size) return 0;
        const today = localDate();
        const known = new Set(this.savingsTransactions.map(t => t.id));
        let added = 0, changed = false;
        this.savingsGoals.forEach(goal => {
            const plan = goal.recurring;
            if (!plan?.auto || goal.status !== 'active') return;
            for (let i = 0; i < 120 && plan.nextDate <= today; i++) {
                const id = Finance.contributionId(goal.id, plan.nextDate);
                const reached = goal.target && Finance.goalBalance(this.savingsTransactions, goal.id) >= goal.target;
                if (!reached && !known.has(id)) {
                    this.savingsTransactions.push({
                        id, goalId: goal.id, type: 'deposit', amount: plan.amount, date: plan.nextDate,
                        category: '', note: `Regular ${plan.frequency} contribution`, timestamp: new Date().toISOString()
                    });
                    known.add(id);
                    added++;
                }
                plan.nextDate = Finance.nextContribution(plan.nextDate, plan.frequency, plan.day);
                changed = true;
            }
        });
        if (changed) this.saveAllData();
        return added;
    };
    const addDueRecurring = EET.addDueRecurring;
    EET.addDueRecurring = function () {
        const added = addDueRecurring.call(this);
        if (this.cloudReady && this.addDueContributions()) {
            setTimeout(() => this.showNotice('Added your regular savings contributions.'), 100);
        }
        return added;
    };

    // A contribution that is due but not automatic: add it now, or skip it
    EET.settleDue = function (id, add) {
        const goal = this.goalById(id);
        const plan = goal?.recurring;
        if (!plan || !this.canRecordMoney()) return;
        const entryId = Finance.contributionId(goal.id, plan.nextDate);
        if (add && !this.savingsTransactions.some(t => t.id === entryId)) {
            this.savingsTransactions.push({
                id: entryId, goalId: goal.id, type: 'deposit', amount: plan.amount, date: plan.nextDate,
                category: '', note: `Regular ${plan.frequency} contribution`, timestamp: new Date().toISOString()
            });
        }
        plan.nextDate = Finance.nextContribution(plan.nextDate, plan.frequency, plan.day);
        this.moneyChanged();
        this.showNotice(add ? `Added ${this.formatAmount(plan.amount)}.` : 'Skipped.');
    };

    // ---- One tap: put a small amount into a goal, with undo ----
    EET.quickAmounts = function () {
        return this.currency === 'PKR' || this.currency === 'INR' ? [100, 500, 1000] : [5, 10, 50];
    };
    EET.quickAdd = function (goalId, amount) {
        const goal = this.goalById(goalId);
        if (!goal || !this.canRecordMoney()) return;
        const available = Finance.position(this.money(), localDate()).available;
        if (available !== null && amount > available
            && !confirm(`Your available balance is ${this.formatAmount(available)}. Adding ${this.formatAmount(amount)} will make it negative. Continue?`)) return;
        const entry = { id: this.newId(this.savingsTransactions), goalId, type: 'deposit', amount, date: localDate(), category: '', note: 'Quick add', timestamp: new Date().toISOString() };
        this.savingsTransactions = [...this.savingsTransactions, entry];
        this.moneyChanged();
        this.showUndo(`Added ${this.formatAmount(amount)} to ${goal.name}`, () => this.deleteSavingsEntryQuietly(entry.id));
    };
    EET.deleteSavingsEntryQuietly = function (id) {
        const rest = this.savingsTransactions.filter(t => t.id !== id);
        if (this.savingsProblem(rest)) return this.showNotice('That money has already been moved on.');
        this.savingsTransactions = rest;
        this.moneyChanged();
    };

    // Months in a row that ended with more saved than taken out, from real entries
    EET.savingStreak = function () {
        const today = localDate();
        const saved = new Set(Finance.monthly(this.money(), today).filter(r => r.saved > 0).map(r => r.month));
        const month = today.slice(0, 7);
        let current = 0, best = 0, run = 0;
        // This month not saved yet does not break the run
        for (let m = saved.has(month) ? month : Finance.shiftMonth(month, -1); saved.has(m); m = Finance.shiftMonth(m, -1)) current++;
        [...saved].sort().forEach((m, i, all) => {
            run = i && Finance.shiftMonth(all[i - 1], 1) === m ? run + 1 : 1;
            best = Math.max(best, run);
        });
        const last = Array.from({ length: 12 }, (_, i) => Finance.shiftMonth(month, i - 11));
        return { current, best, months: last.map(m => ({ month: m, saved: saved.has(m) })) };
    };

    EET.savingBadges = function () {
        const entries = this.savingsTransactions;
        const total = Finance.savingsTotal(entries, localDate());
        const small = this.currency === 'PKR' || this.currency === 'INR';
        const steps = small ? [1000, 10000, 100000] : [100, 500, 5000];
        const { best } = this.savingStreak();
        const reached = this.savingsGoals.some(g => g.target && Finance.goalBalance(entries, g.id) >= g.target);
        const monthly = this.finance.savingsTargetMonthly;
        return [
            ['seedling', 'First saving', entries.some(t => t.type === 'deposit' || t.type === 'opening')],
            ...steps.map((step, i) => [['coins', 'sack-dollar', 'gem'][i], `${this.formatAmount(step)} saved`, total >= step]),
            ['fire', '3 months in a row', best >= 3],
            ['bolt', '6 months in a row', best >= 6],
            ['bullseye', 'Month target hit', monthly > 0 && Finance.monthly(this.money(), localDate()).some(r => r.saved >= monthly)],
            ['trophy', 'Goal reached', reached]
        ].map(([icon, label, earned]) => ({ icon, label, earned }));
    };

    // ---- Suggestions, worked out on this device from your own records ----
    EET.savingsInsights = function () {
        const today = localDate();
        const month = today.slice(0, 7);
        const day = today.slice(8);
        const past = [1, 2, 3].map(n => Finance.shiftMonth(month, -n));
        const amount = value => this.formatAmount(Math.round(value));
        const out = [];
        const add = (tone, title, why) => out.push({ tone, title, why });
        const now = Finance.periodTotals(this.money(), { from: `${month}-01`, to: today });
        const tracked = past.filter(m => this.expenses.some(e => e.date.startsWith(m)));

        if (now.income) {
            add(now.rate >= 20 ? 'good' : 'note', `${Math.round(now.rate)}% of this month’s income has gone to savings`,
                `${amount(now.saved)} saved out of ${amount(now.income)} received since ${this.formatDate(`${month}-01`)}.`);
        }

        // This month so far against the same days of earlier months
        if (tracked.length) {
            const upTo = (m, category) => sum(this.expenses.filter(e => e.date.startsWith(m) && e.date.slice(8) <= day && (!category || e.category === category)), e => e.amount);
            const usual = category => tracked.reduce((s, m) => s + upTo(m, category), 0) / tracked.length;
            const rises = Object.keys(this.categories)
                .map(key => ({ key, now: upTo(month, key), usual: usual(key) }))
                .filter(c => c.usual > 0 && c.now > c.usual * 1.25)
                .sort((a, b) => (b.now - b.usual) - (a.now - a.usual));
            const total = upTo(month), typical = usual();
            if (typical > 0 && total > typical * 1.2) {
                add('warn', `Spending is ${Math.round((total / typical - 1) * 100)}% above usual for this point in the month`,
                    `${amount(total)} so far, against an average of ${amount(typical)} by day ${Number(day)} over ${tracked.length} earlier month(s). This may leave less for your goals.`);
            }
            rises.slice(0, 2).forEach(c => add('warn', `${this.categories[c.key].name} is ${amount(c.now - c.usual)} above usual`,
                `${amount(c.now)} this month against about ${amount(c.usual)} by the same day before.`));
        }

        // Goals with a date: what they need each month against what has been added
        const goals = this.liveGoals().filter(g => g.status === 'active')
            .map(goal => ({ goal, ...Finance.goalProgress(goal, this.savingsTransactions, today) }));
        goals.filter(g => g.track === 'behind').forEach(g => add('warn', `“${g.goal.name}” needs ${amount(g.required)} a month`,
            `${amount(g.remaining)} is left with ${g.monthsLeft} month(s) to ${this.formatDate(g.goal.targetDate)}. Recently you added about ${amount(g.pace)} a month.`));
        goals.filter(g => g.track === 'late').forEach(g => add('warn', `“${g.goal.name}” is past its target date`,
            `${amount(g.remaining)} is still to save. Pick a new date to get a monthly figure.`));
        goals.filter(g => g.track === 'ontrack').forEach(g => add('good', `“${g.goal.name}” is on track`,
            `About ${amount(g.pace)} a month recently, and ${amount(g.required)} a month is enough.`));

        // What a realistic monthly contribution looks like
        const surpluses = past.map(m => Finance.periodTotals(this.money(), { from: `${m}-01`, to: monthEnd(m) }))
            .filter(t => t.income > 0).map(t => t.income - t.expenses);
        if (surpluses.length) {
            const surplus = surpluses.reduce((a, b) => a + b, 0) / surpluses.length;
            const needed = goals.reduce((s, g) => s + (g.required || 0), 0);
            if (surplus <= 0) {
                add('warn', 'Recent months left nothing over',
                    `Expenses were about ${amount(-surplus)} a month above income over ${surpluses.length} month(s), so bringing spending down comes before saving more.`);
            } else {
                const suggestion = needed ? Math.min(needed, surplus) : surplus * 0.5;
                add('note', `A realistic contribution is about ${amount(suggestion)} a month`,
                    needed
                        ? `Your dated goals need ${amount(needed)} a month and you typically have ${amount(surplus)} left after expenses.`
                        : `Half of the ${amount(surplus)} you typically have left after expenses (${surpluses.length} month average).`);
            }
        }

        // Where saving could come from
        if (tracked.length) {
            const flexible = ['food', 'entertainment', 'shopping', 'other']
                .map(key => ({ key, monthly: sum(this.expenses.filter(e => e.category === key && tracked.includes(e.date.slice(0, 7))), e => e.amount) / tracked.length }))
                .sort((a, b) => b.monthly - a.monthly)[0];
            if (flexible?.monthly > 0) {
                add('note', `10% less on ${this.categories[flexible.key].name} frees ${amount(flexible.monthly * 0.1)} a month`,
                    `You spend about ${amount(flexible.monthly)} a month there, your largest flexible category.`);
            }
        }
        return out;
    };

    // ---- Page ----
    const page = () => {
        let element = document.getElementById('savingsPage');
        if (element && !element.dataset.bound) {
            element.dataset.bound = '1';
            element.addEventListener('click', event => {
                const button = event.target.closest('[data-act]');
                if (!button) return;
                const tracker = window.tracker;
                const id = Number(button.dataset.id);
                const actions = {
                    goal: () => tracker.openGoalForm(),
                    income: () => tracker.openIncomeForm(),
                    'income-from': () => tracker.openIncomeForm(undefined, button.dataset.v),
                    persona: () => { tracker.saveFinance({ persona: button.dataset.v }); },
                    regular: () => tracker.openRegularIncomeForm(),
                    'regular-add': () => tracker.settleIncome(true),
                    'regular-skip': () => tracker.settleIncome(false),
                    quick: () => tracker.quickAdd(id, Number(button.dataset.v)),
                    template: () => tracker.openGoalForm(undefined, button.dataset.v),
                    'add-any': () => tracker.openContribution(),
                    add: () => tracker.openContribution({ goalId: id }),
                    withdraw: () => tracker.openContribution({ goalId: id, type: 'withdraw' }),
                    transfer: () => tracker.openContribution({ goalId: id, type: 'transfer' }),
                    edit: () => tracker.openGoalForm(id),
                    pause: () => tracker.setGoalStatus(id, 'paused'),
                    resume: () => tracker.setGoalStatus(id, 'active'),
                    complete: () => tracker.setGoalStatus(id, 'completed'),
                    remove: () => tracker.deleteGoal(id),
                    log: () => { tracker.savingsFilter = tracker.savingsFilter === id ? null : id; tracker.savingsShown = 10; tracker.renderSavings(); tracker.showSection?.(document.getElementById('svLog')); document.getElementById('svLog')?.scrollIntoView({ behavior: 'smooth' }); },
                    all: () => { tracker.savingsFilter = null; tracker.renderSavings(); },
                    more: () => { tracker.savingsShown = (tracker.savingsShown || 10) + 20; tracker.renderSavings(); },
                    'edit-entry': () => tracker.openContribution({ id }),
                    'delete-entry': () => tracker.deleteSavingsEntry(id),
                    'due-add': () => tracker.settleDue(id, true),
                    'due-skip': () => tracker.settleDue(id, false),
                    targets: () => tracker.switchPage('settings')
                };
                actions[button.dataset.act]?.();
            });
        }
        return element;
    };

    EET.renderSavings = function () {
        const root = page();
        if (!root) return;
        const esc = text => this.escapeHtml(text);
        const amount = value => this.formatAmount(value);
        const today = localDate();
        const month = today.slice(0, 7);
        const start = this.finance.fyStartMonth;
        const year = this.currentYear();
        const entries = this.savingsTransactions;
        const total = Finance.savingsTotal(entries, today);
        const goals = this.liveGoals();
        const period = range => Finance.periodTotals(this.money(), range);
        const thisMonth = period({ from: `${month}-01`, to: today });
        const lastMonthKey = Finance.shiftMonth(month, -1);
        const lastMonth = period({ from: `${lastMonthKey}-01`, to: monthEnd(lastMonthKey) });
        const thisYear = period(Finance.yearRange(year, start));
        const lastYear = period(Finance.yearRange(year - 1, start));
        const allTime = period(Finance.ALL_TIME);
        const targeted = goals.filter(g => g.target);
        const targetSum = sum(targeted, g => g.target);
        const reachedSum = sum(targeted, g => Math.min(g.target, Math.max(0, Finance.goalBalance(entries, g.id))));
        const completion = targetSum ? Math.round(reachedSum / targetSum * 100) : null;

        const tile = (label, value, note = '') => `<div class="mn-tile"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
        const bar = percent => `<div class="mn-bar" role="img" aria-label="${Math.round(percent)} percent"><i style="width:${Math.min(100, Math.max(0, percent))}%"></i></div>`;
        const targetRow = (label, saved, target) => `
            <div class="sv-target"><p><b>${label}</b><span>${amount(saved)} of ${amount(target)}</span></p>${bar(saved / target * 100)}</div>`;
        const yearTarget = this.finance.yearTargets[year]?.savings;

        const student = this.finance.persona === 'student';
        const ring = (percent, size, label) => `
            <div class="sv-ring" style="--size:${size}px; --fill:${Math.min(100, Math.max(0, percent || 0))}" role="img" aria-label="${label}"><span>${Math.floor(percent || 0)}%</span></div>`;

        const card = goal => {
            const p = Finance.goalProgress(goal, entries, today);
            const due = goal.status === 'active' && goal.recurring && !goal.recurring.auto && goal.recurring.nextDate <= today && p.track !== 'reached';
            const facts = [];
            if (p.remaining) facts.push(['Still to save', amount(p.remaining)]);
            if (p.required && goal.status === 'active') {
                const days = Math.max(1, Math.round((expenseDay(goal.targetDate) - expenseDay(today)) / 86400000));
                // Pocket money usually arrives by the week
                if (student && p.track !== 'late') facts.push(['Needed a week', amount(Math.ceil(p.remaining / Math.max(1, days / 7)))]);
                else facts.push(['Needed a month', amount(p.required)]);
            }
            if (p.pace > 0) facts.push(['Adding a month', amount(p.pace)]);
            if (goal.targetDate) facts.push(['Target date', this.formatDate(goal.targetDate)]);
            else if (p.eta) facts.push(['Reached around', this.monthName(p.eta)]);
            if (goal.recurring) facts.push([goal.recurring.auto ? 'Next automatic' : 'Next planned', `${amount(goal.recurring.amount)} on ${this.formatDate(goal.recurring.nextDate)}`]);
            const state = goal.status !== 'active' ? goal.status
                : { reached: 'Target reached', ontrack: 'On track', behind: 'Behind', late: 'Past date', none: '' }[p.track];
            const tone = p.track === 'behind' || p.track === 'late' ? 'warn' : p.track === 'reached' || p.track === 'ontrack' ? 'good' : '';
            const button = (act, label, cls = 'btn-secondary', value = '') => `<button type="button" class="btn ${cls} btn-sm" data-act="${act}" data-id="${goal.id}" ${value ? `data-v="${value}"` : ''}>${label}</button>`;
            const small = (act, label, icon) => `<button type="button" data-act="${act}" data-id="${goal.id}"><i class="fas fa-${icon}" aria-hidden="true"></i> ${label}</button>`;
            return `
                <article class="card sv-goal is-${goal.status} ${tone}">
                    <header>
                        <span class="sv-icon" aria-hidden="true">${KIND_ICONS[goal.category] || '🐷'}</span>
                        <div><h3>${esc(goal.name)}</h3><p>${esc(goal.category)}</p></div>
                        ${state ? `<span class="mn-chip ${tone}">${state}</span>` : ''}
                    </header>
                    <div class="sv-money">
                        <p class="sv-amount"><strong>${amount(p.balance)}</strong><span>${p.target ? `of ${amount(p.target)}` : 'open-ended'}</span></p>
                        ${p.target ? ring(p.percent, 74, `${Math.floor(p.percent)} percent saved`) : ''}
                    </div>
                    ${p.target ? `<div class="sv-steps">${[25, 50, 75, 100].map(step => `<i class="${p.percent >= step ? 'on' : ''}" title="${step}%"></i>`).join('')}</div>` : ''}
                    ${facts.length ? `<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
                    ${goal.notes ? `<p class="sv-note">${esc(goal.notes)}</p>` : ''}
                    ${due ? `<div class="sv-due"><span>${amount(goal.recurring.amount)} is due</span>${button('due-add', 'Add it', 'btn-primary')}${button('due-skip', 'Skip')}</div>` : ''}
                    ${goal.status === 'active' && p.track !== 'reached' ? `
                        <div class="sv-quick" aria-label="Quick add">
                            ${this.quickAmounts().map(v => `<button type="button" data-act="quick" data-id="${goal.id}" data-v="${v}">+${amount(v)}</button>`).join('')}
                        </div>` : ''}
                    <div class="sv-main">
                        ${button('add', '<i class="fas fa-plus" aria-hidden="true"></i> Add money', 'btn-primary')}
                        ${button('withdraw', 'Take out')}
                    </div>
                    <footer>
                        ${small('log', 'History', 'clock-rotate-left')}
                        ${goals.length > 1 ? small('transfer', 'Move', 'right-left') : ''}
                        ${small('edit', 'Edit', 'pen')}
                        ${goal.status === 'active' ? small('pause', 'Pause', 'pause') : small('resume', 'Resume', 'play')}
                        ${goal.status !== 'completed' ? small('complete', 'Done', 'check') : ''}
                        ${small('remove', 'Delete', 'trash')}
                    </footer>
                </article>`;
        };

        // ---- Money coming in, streak, badges ----
        const persona = this.finance.persona;
        const monthIncome = this.incomes.filter(i => i.date.startsWith(month) && i.date <= today);
        const bySource = Object.entries(Finance.SOURCES)
            .map(([key, [name, mark]]) => ({ key, name, mark, total: sum(monthIncome.filter(i => i.source === key)) }))
            .filter(x => x.total > 0).sort((a, b) => b.total - a.total);
        const regular = this.finance.regularIncome;
        const regularDue = regular && !regular.auto && regular.nextDate <= today;
        const moneyIn = `
            <section class="card sv-in">
                <div class="card-header"><h2 class="card-title">Money coming in</h2><span class="card-note">${this.monthName(month)}</span></div>
                <p class="sv-in-total"><strong>${amount(thisMonth.income)}</strong><span>${thisMonth.income ? `${amount(thisMonth.saved)} of it saved` : 'Nothing added yet this month'}</span></p>
                <div class="sv-chips">
                    ${this.sourceOrder().slice(0, 6).map(key => `<button type="button" data-act="income-from" data-v="${key}"><span aria-hidden="true">${Finance.SOURCES[key][1]}</span>${Finance.SOURCES[key][0]}</button>`).join('')}
                    <button type="button" data-act="income"><span aria-hidden="true">＋</span>More</button>
                </div>
                ${bySource.map(x => `<div class="sv-source"><p><span>${x.mark} ${x.name}</span><b>${amount(x.total)}</b></p><div class="mn-bar"><i style="width:${x.total / bySource[0].total * 100}%"></i></div></div>`).join('')}
                <div class="sv-regular">
                    <span><i class="fas fa-repeat" aria-hidden="true"></i> ${regular
                        ? `${amount(regular.amount)} ${esc(this.incomeSources[regular.source].toLowerCase())} ${regularDue ? 'is due' : `next on ${this.formatDate(regular.nextDate)}`}`
                        : 'Get pocket money or a stipend on a schedule?'}</span>
                    ${regularDue ? '<button type="button" class="btn btn-primary btn-sm" data-act="regular-add">Add it</button><button type="button" class="btn btn-secondary btn-sm" data-act="regular-skip">Skip</button>' : ''}
                    <button type="button" class="btn btn-secondary btn-sm" data-act="regular">${regular ? 'Change' : 'Set up'}</button>
                </div>
                <div class="sv-who"><span>I am a</span>${PEOPLE.map(([v, l]) => `<button type="button" data-act="persona" data-v="${v}" aria-pressed="${persona === v}">${l}</button>`).join('')}</div>
            </section>`;
        const streak = this.savingStreak();
        const badges = this.savingBadges();
        const habits = `
            <section class="card sv-streak">
                <div class="card-header"><h2 class="card-title">Saving streak</h2><span class="card-note">Best: ${streak.best}</span></div>
                <p class="sv-flame"><i class="fas fa-fire" aria-hidden="true"></i><strong>${streak.current}</strong><span>${streak.current === 1 ? 'month' : 'months'} in a row</span></p>
                <ol>${streak.months.map(m => `<li class="${m.saved ? 'on' : ''}" title="${this.monthName(m.month)}: ${m.saved ? 'saved' : 'nothing saved'}"><i></i><small>${expenseDay(`${m.month}-01`).toLocaleDateString('en-US', { month: 'narrow' })}</small></li>`).join('')}</ol>
                <p class="sv-streak-note">${thisMonth.saved > 0 ? 'This month counts. Keep it going.' : 'Save any amount this month to keep the streak.'}</p>
            </section>
            <section class="card sv-badges">
                <div class="card-header"><h2 class="card-title">Badges</h2><span class="card-note">${badges.filter(b => b.earned).length} of ${badges.length}</span></div>
                <ul>${badges.map(b => `<li class="${b.earned ? 'on' : ''}"><i class="fas fa-${b.earned ? b.icon : 'lock'}" aria-hidden="true"></i><span>${b.label}</span></li>`).join('')}</ul>
            </section>`;
        const used = new Set(goals.map(g => g.category));
        const ideas = (TEMPLATES[persona] || TEMPLATES['']).filter(kind => !used.has(kind));
        const templates = ideas.length ? `
            <div class="sv-ideas"><h2>Start something new</h2>
                ${ideas.map(kind => `<button type="button" data-act="template" data-v="${kind}"><span aria-hidden="true">${KIND_ICONS[kind]}</span>${kind}</button>`).join('')}
            </div>` : '';

        const monthTarget = this.finance.savingsTargetMonthly;
        const hero = `
            <section class="sv-hero" aria-label="Savings summary">
                <div class="sv-hero-main">
                    <h2>Total saved</h2>
                    <p class="sv-hero-amount">${amount(total)}</p>
                    <dl>
                        <div><dt>This month</dt><dd>${amount(thisMonth.saved)}</dd></div>
                        <div><dt>In ${this.yearName(year)}</dt><dd>${amount(thisYear.saved)}</dd></div>
                        <div><dt>Savings rate</dt><dd>${thisMonth.rate === null ? '—' : `${Math.round(thisMonth.rate)}%`}</dd></div>
                        <div><dt>Taken out</dt><dd>${amount(allTime.withdrawn)}</dd></div>
                    </dl>
                </div>
                <div class="sv-hero-ring">
                    ${ring(completion, 148, completion === null ? 'No goal has a target' : `${completion} percent of all targets`)}
                    <p>${completion === null ? 'Set a target on a goal' : `${amount(reachedSum)} of ${amount(targetSum)}`}</p>
                </div>
                <div class="sv-hero-foot">
                    ${monthTarget ? `<div class="sv-hero-target"><p><span>This month’s target</span><span>${amount(thisMonth.saved)} of ${amount(monthTarget)}</span></p>${bar(thisMonth.saved / monthTarget * 100)}</div>` : ''}
                    ${yearTarget ? `<div class="sv-hero-target"><p><span>${this.yearName(year)} target</span><span>${amount(thisYear.saved)} of ${amount(yearTarget)}</span></p>${bar(thisYear.saved / yearTarget * 100)}</div>` : ''}
                    <button type="button" class="btn" data-act="targets">${monthTarget || yearTarget ? 'Change targets' : 'Set a target'}</button>
                </div>
            </section>`;

        const change = (now, before) => {
            const difference = Finance.money(Finance.cents(now) - Finance.cents(before));
            return difference === 0 ? 'No change' : `${difference > 0 ? '+' : ''}${amount(difference)}`;
        };
        const active = Finance.monthly(this.money(), today).filter(r => r.deposited || r.withdrawn);
        const best = active.reduce((top, r) => (!top || r.saved > top.saved ? r : top), null);
        const worst = active.length > 1 ? active.reduce((low, r) => (!low || r.saved < low.saved ? r : low), null) : null;

        const filtered = entries
            .filter(t => !this.savingsFilter || t.goalId === this.savingsFilter || t.toGoalId === this.savingsFilter)
            .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
        const shown = filtered.slice(0, this.savingsShown || 10);
        const insights = entries.length || this.expenses.length ? this.savingsInsights() : [];
        const first = entries.reduce((min, t) => (t.date < min ? t.date : min), today).slice(0, 7);

        root.innerHTML = `
            <header class="ln-head">
                <div><h1>Savings</h1>
                <p>${goals.length ? `${goals.length} ${goals.length === 1 ? 'goal' : 'goals'} on the go. Every little bit counts.` : 'Set money aside for the things that matter.'}</p></div>
                <div class="mn-actions">
                    <button type="button" class="btn btn-secondary" data-act="income">${this.incomeVerb()}</button>
                    ${goals.length ? '<button type="button" class="btn btn-secondary" data-act="add-any"><i class="fas fa-piggy-bank" aria-hidden="true"></i> Save money</button>' : ''}
                    <button type="button" class="btn btn-primary" data-act="goal"><i class="fas fa-plus" aria-hidden="true"></i> New goal</button>
                </div>
            </header>
            ${this.lockedSets.size ? '<p class="mn-banner" role="alert">Savings are switched off: the database security rules have not been updated yet. Deploy the new <code>firestore.rules</code>, then reload.</p>' : ''}
            ${hero}
            ${!goals.length && !entries.length ? `
                <div class="card mn-empty">
                    <i class="fas fa-piggy-bank" aria-hidden="true"></i>
                    <h2>No savings goals yet</h2>
                    <p>Create a goal, then add money to it. Saving is not counted as spending; it moves money from your available balance into the goal.</p>
                    <button type="button" class="btn btn-primary" data-act="goal">Create your first goal</button>
                </div>` : `<div class="sv-goals">${goals.map(card).join('')}</div>`}
            ${templates}
            <div class="sv-row">${moneyIn}${habits}</div>
            ${insights.length ? `
            <section class="card">
                <div class="card-header"><h2 class="card-title">What your records suggest</h2><span class="card-note">Worked out on this device, nothing is sent anywhere</span></div>
                <ul class="sv-insights">${insights.map(i => `<li class="${i.tone}"><b>${esc(i.title)}</b><span>${esc(i.why)}</span></li>`).join('')}</ul>
            </section>` : ''}
            ${entries.length ? `
            <div class="mn-two">
                <section class="card"><div class="card-header"><h2 class="card-title">Savings over time</h2></div><div class="mn-chart"><canvas id="svGrowth"></canvas></div></section>
                <section class="card"><div class="card-header"><h2 class="card-title">Added and taken out</h2><span class="card-note">Last 12 months</span></div><div class="mn-chart"><canvas id="svFlow"></canvas></div></section>
            </div>
            <div class="mn-two">
                <section class="card">
                    <div class="card-header"><h2 class="card-title">Comparisons</h2></div>
                    <table class="mn-table"><thead><tr><th scope="col">Saved</th><th scope="col">Now</th><th scope="col">Before</th><th scope="col">Change</th></tr></thead><tbody>
                        <tr><th scope="row">Month</th><td>${amount(thisMonth.saved)}</td><td>${amount(lastMonth.saved)}</td><td>${change(thisMonth.saved, lastMonth.saved)}</td></tr>
                        <tr><th scope="row">Year</th><td>${amount(thisYear.saved)}</td><td>${amount(lastYear.saved)}</td><td>${change(thisYear.saved, lastYear.saved)}</td></tr>
                    </tbody></table>
                    ${best ? `<p class="sv-best">Best month: <b>${this.monthName(best.month)}</b> (${amount(best.saved)})${worst && worst.month !== best.month ? `<br>Lowest month: <b>${this.monthName(worst.month)}</b> (${amount(worst.saved)})` : ''}</p>` : ''}
                </section>
                <section class="card">
                    <div class="card-header"><h2 class="card-title">Goal by goal</h2></div>
                    <div class="mn-scroll"><table class="mn-table"><thead><tr><th scope="col">Goal</th><th scope="col">Put in</th><th scope="col">Taken out</th><th scope="col">Holds</th></tr></thead><tbody>
                        ${this.savingsGoals.filter(g => entries.some(t => t.goalId === g.id || t.toGoalId === g.id)).map(g => {
                            const putIn = sum(entries.filter(t => (t.goalId === g.id && (t.type === 'deposit' || t.type === 'opening')) || t.toGoalId === g.id));
                            const out = sum(entries.filter(t => t.goalId === g.id && (t.type === 'withdraw' || t.type === 'transfer')));
                            return `<tr><th scope="row">${esc(this.goalName(g.id))}</th><td>${amount(putIn)}</td><td>${amount(out)}</td><td>${amount(Finance.goalBalance(entries, g.id))}</td></tr>`;
                        }).join('')}
                    </tbody></table></div>
                </section>
            </div>
            <section class="card" id="svLog">
                <div class="card-header"><h2 class="card-title">${this.savingsFilter ? `History: ${esc(this.goalName(this.savingsFilter))}` : 'Savings history'}</h2>
                    ${this.savingsFilter ? '<button type="button" class="btn btn-secondary btn-sm" data-act="all">Show all goals</button>' : ''}</div>
                <ul class="mn-list">
                    ${shown.map(t => `
                        <li>
                            <em class="mn-mark ${t.type}" aria-hidden="true"><i class="fas fa-${{ deposit: 'arrow-down', opening: 'box-archive', withdraw: 'arrow-up', transfer: 'right-left' }[t.type]}"></i></em>
                            <div><b>${t.type === 'transfer' ? `${esc(this.goalName(t.goalId))} to ${esc(this.goalName(t.toGoalId))}` : esc(this.goalName(t.goalId))}</b>
                            <small>${[TYPE_NAMES[t.type], this.formatDate(t.date), t.category, t.note].filter(Boolean).map(esc).join(' · ')}</small></div>
                            <strong class="${t.type === 'withdraw' ? 'neg' : t.type === 'transfer' ? '' : 'pos'}">${t.type === 'withdraw' ? '−' : t.type === 'transfer' ? '' : '+'}${amount(t.amount)}</strong>
                            <span><button type="button" class="icon-btn" data-act="edit-entry" data-id="${t.id}" aria-label="Edit entry"><i class="fas fa-pen"></i></button>
                            <button type="button" class="icon-btn" data-act="delete-entry" data-id="${t.id}" aria-label="Delete entry"><i class="fas fa-trash"></i></button></span>
                        </li>`).join('') || '<li><small>No entries for this goal yet.</small></li>'}
                </ul>
                ${filtered.length > shown.length ? `<button type="button" class="btn btn-secondary mn-more" data-act="more">Show more (${filtered.length - shown.length} left)</button>` : ''}
            </section>` : ''}`;

        if (!entries.length) return;
        const months = [];
        for (let m = first; m <= month && months.length < 600; m = Finance.shiftMonth(m, 1)) months.push(m);
        this.drawChart('svGrowth', {
            type: 'line',
            data: {
                labels: months.map(m => this.monthName(m, true)),
                datasets: [{ label: 'Total savings', data: months.map(m => Finance.savingsTotal(entries, m === month ? today : monthEnd(m))),
                    borderColor: this.themeColour('--accent-1'), backgroundColor: this.themeColour('--accent-1'), tension: 0.25, pointRadius: months.length > 24 ? 0 : 3 }]
            }
        });
        const recent = Array.from({ length: 12 }, (_, i) => Finance.shiftMonth(month, i - 11));
        const rows = Object.fromEntries(Finance.monthly(this.money(), today).map(r => [r.month, r]));
        this.drawChart('svFlow', {
            type: 'bar',
            data: {
                labels: recent.map(m => this.monthName(m, true)),
                datasets: [
                    { label: 'Added', data: recent.map(m => rows[m]?.deposited || 0), backgroundColor: this.themeColour('--success'), borderRadius: 4 },
                    { label: 'Taken out', data: recent.map(m => rows[m]?.withdrawn || 0), backgroundColor: this.themeColour('--warning'), borderRadius: 4 }
                ]
            }
        });
    };
})();
