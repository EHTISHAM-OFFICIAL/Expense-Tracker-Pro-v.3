// app-planner.js — Will the money last, splitting bills with friends, and
// getting ready for a semester. Uses the records the app already keeps.
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

    // ---- Will the money last? ----
    // Until the next regular income, or the start of next month
    EET.runwayEnd = function () {
        const today = localDate();
        const income = this.finance.regularIncome;
        if (income && income.nextDate > today) return { date: income.nextDate, income: true };
        return { date: `${Finance.shiftMonth(today.slice(0, 7), 1)}-01`, income: false };
    };

    EET.billsBefore = function (until) {
        let cents = 0;
        this.recurringExpenses.forEach(item => {
            if (item.status === 'paused') return;
            let due = item.nextDueDate;
            for (let i = 0; i < 100 && due && due < until; i++) {
                if (item.endDate && due > item.endDate) break;
                cents += Finance.cents(item.amount);
                const next = this.nextOccurrence(item, due);
                due = next > due ? next : null;
            }
        });
        return Finance.money(cents);
    };

    EET.renderRunway = function () {
        if (!this.cloudReady) return;
        const after = document.getElementById('moneyOverview') || document.querySelector('#dashboardPage .all-time');
        if (!after) return;
        let box = document.getElementById('runway');
        if (!box) {
            box = document.createElement('section');
            box.id = 'runway';
            box.className = 'card';
            box.setAttribute('aria-label', 'Will your money last');
            box.addEventListener('click', event => {
                const act = event.target.closest('[data-act]')?.dataset.act;
                if (act === 'balance') this.openBalanceForm();
                if (act === 'regular') this.openRegularIncomeForm();
            });
            after.after(box);
        }
        const end = this.runwayEnd();
        const goals = this.savingsGoals.filter(g => g.status === 'active');
        const data = { ...this.money(), savingsGoals: goals };
        const r = Finance.runway(data, localDate(), end.date, this.billsBefore(end.date));
        const amount = value => this.formatAmount(value);
        const name = this.finance.persona === 'student' ? 'pocket money' : 'income';
        const title = end.income ? `Until your next ${name}` : `Until ${this.formatDate(end.date)}`;
        if (!r) {
            box.innerHTML = `<div class="card-header"><h2 class="card-title">Will my money last?</h2></div>
                <p class="rw-note">Tell the app how much you have now, and it works out what you can spend each day.</p>
                <button type="button" class="btn btn-primary" data-act="balance">Set starting balance</button>`;
            return;
        }
        const aside = [['bills', r.bills], ['loans to repay', r.dues], ['planned savings', r.planned]].filter(([, v]) => v > 0);
        const runsOut = r.lasts !== null && r.lasts < r.days;
        const verdict = r.free <= 0
            ? `What is already set aside is more than you have, short by ${amount(-r.free)}.`
            : r.lasts === null ? 'Add a few expenses and this will also show how long it lasts at your pace.'
                : runsOut ? `At your recent ${amount(r.pace)} a day it runs out in ${r.lasts} day${r.lasts === 1 ? '' : 's'}, around ${this.formatDate(shiftDay(localDate(), r.lasts))}.`
                    : `At your recent ${amount(r.pace)} a day, it lasts.`;
        box.classList.toggle('short', !r.enough);
        box.innerHTML = `
            <div class="card-header"><h2 class="card-title">${title}</h2><span class="card-note">${r.days} day${r.days === 1 ? '' : 's'}</span></div>
            <p class="rw-big"><strong>${amount(r.perDay)}</strong> <span>${r.days === 1 ? 'left in your balance for the last day' : 'safe to spend a day, from your balance'}</span></p>
            <p class="rw-verdict">${verdict}</p>
            <p class="rw-note">Balance ${amount(r.available)}${aside.map(([label, value]) => `, less ${amount(value)} for ${label}`).join('')}.
                ${end.income ? '' : `<button type="button" data-act="regular">Add when your ${name} arrives</button>`}</p>`;
    };

    // ---- Split a bill ----
    EET.openSplitForm = function () {
        if (!this.canRecordMoney()) return;
        this.openForm({
            title: 'Split a bill',
            intro: '<p>Your share is saved as an expense. What friends owe you, or you owe them, goes to Loans.</p>',
            fields: [
                { name: 'what', label: 'What was it?', required: true, placeholder: 'Pizza night', wide: true },
                { name: 'total', label: 'Total bill', type: 'number', min: 0.01, required: true },
                { name: 'category', label: 'Category', type: 'select', options: Object.entries(this.categories).map(([k, c]) => [k, `${c.icon} ${c.name}`]), value: 'food' },
                { name: 'friends', label: 'Friends sharing it, without you', required: true, placeholder: 'Ali, Sara', hint: 'Separate names with commas', wide: true },
                { name: 'payer', label: 'Who paid?', placeholder: 'Leave empty if you paid' },
                { name: 'method', label: 'You paid with', type: 'select', options: [['cash', 'Cash'], ['card', 'Card'], ['bank', 'Bank transfer'], ['other', 'Other']], value: this.expenses[0]?.paymentMethod || 'cash', showIf: v => !v.payer },
                { name: 'date', label: 'Date', type: 'date', required: true, value: localDate(), max: localDate() },
                { name: 'dueDate', label: 'Settle up by', type: 'date', required: true, value: shiftDay(localDate(), 7) }
            ],
            submit: 'Split it',
            onSubmit: data => this.saveSplit(data)
        });
    };

    EET.saveSplit = function (data) {
        const same = (a, b) => a.toLowerCase() === b.toLowerCase();
        const payer = data.payer.trim();
        const friends = [];
        [...data.friends.split(','), payer].map(n => n.trim()).filter(n => n && !/^(me|i|you|myself)$/i.test(n)).forEach(n => {
            if (!friends.some(f => same(f, n))) friends.push(n);
        });
        const youPaid = !payer || /^(me|i|you|myself)$/i.test(payer);
        if (!friends.length) return 'Add at least one friend.';
        if (friends.length > 30) return 'That is more than 30 people.';
        const { each, yours } = Finance.splitShares(data.total, friends.length, youPaid);
        if (!(each > 0)) return 'The bill is too small to split that many ways.';
        if (data.dueDate < data.date) return 'The settle-up date cannot be before the bill.';

        const expense = {
            id: this.newId(this.expenses), description: data.what, amount: yours, category: data.category, date: data.date,
            paymentMethod: youPaid ? data.method : 'other',
            notes: `Your share of ${this.formatAmount(data.total)}, split with ${friends.join(', ')}`,
            timestamp: new Date().toISOString()
        };
        let id = this.newId(this.loans);
        const people = youPaid ? friends : friends.filter(f => same(f, payer));
        const loans = people.map(personName => ({
            id: id++, type: youPaid ? 'lent' : 'owed', personName, amount: each, currentBalance: each,
            date: data.date, dueDate: data.dueDate, purpose: data.what, intention: 'Split bill', witnesses: [], notes: '',
            status: 'active', isOverdue: data.dueDate < localDate(), paymentHistory: [],
            forgivenAsSadaqah: false, forgivenDate: null, completedDate: null,
            ...(youPaid ? {} : { shareRecorded: true })
        }));
        this.expenses.unshift(expense);
        this.loans.push(...loans);
        this.saveAllData();
        this.renderAll();
        this.renderLoans();

        const loanIds = new Set(loans.map(l => l.id));
        this.showUndo(youPaid ? `Your share is ${this.formatAmount(yours)}. Each friend owes ${this.formatAmount(each)}`
            : `Your share is ${this.formatAmount(yours)}, owed to ${people[0]}`, () => {
            if (this.loans.some(l => loanIds.has(l.id) && l.paymentHistory.length)) {
                return this.showNotice('A payment is already recorded, so change this on the Loans page.');
            }
            this.expenses = this.expenses.filter(e => e.id !== expense.id);
            this.loans = this.loans.filter(l => !loanIds.has(l.id));
            this.saveAllData();
            this.renderAll();
            this.renderLoans();
        });
    };

    const addSplitButton = () => {
        const head = document.querySelector('#loansPage .ln-head');
        if (!head || head.querySelector('.ln-split-btn')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-secondary ln-split-btn';
        button.innerHTML = '<i class="fas fa-users" aria-hidden="true"></i> Split a bill';
        button.addEventListener('click', () => window.tracker?.openSplitForm());
        head.lastElementChild.before(button);
    };

    // ---- Semester planner ----
    EET.semesterGoal = function () {
        const id = this.finance.semester?.goalId;
        return id ? this.liveGoals().find(g => g.id === id) : null;
    };

    EET.openSemesterForm = function () {
        if (!this.canRecordMoney()) return;
        const plan = this.finance.semester;
        this.openForm({
            title: plan ? 'Edit semester plan' : 'Plan a semester',
            intro: '<p>Fill in what you expect to pay. Leave the rest empty.</p>',
            fields: [
                { name: 'name', label: 'Semester', value: plan?.name, placeholder: 'Spring semester' },
                { name: 'start', label: 'Money needed by', type: 'date', required: true, value: plan?.start },
                ...Object.entries(Finance.SEMESTER_COSTS).map(([key, label]) => ({ name: key, label, type: 'number', min: 0, value: plan?.costs[key] }))
            ],
            submit: 'Save plan',
            onSubmit: data => {
                if (data.start <= localDate() && data.start !== plan?.start) return 'Choose a date after today.';
                const costs = Object.fromEntries(Object.keys(Finance.SEMESTER_COSTS).map(key => [key, data[key]]));
                const next = Finance.clean({ ...this.finance, semester: { name: data.name, start: data.start, costs, goalId: plan?.goalId } });
                if (!next.semester) return 'Enter at least one cost.';
                this.finance = next;
                // The linked goal follows the plan
                const goal = this.semesterGoal();
                if (goal) Object.assign(goal, { target: Finance.semesterPlan(next.semester, 0, localDate()).total, targetDate: data.start });
                this.moneyChanged();
                this.showNotice('Semester plan saved.');
            }
        });
    };

    EET.createSemesterGoal = function () {
        const plan = this.finance.semester;
        if (!plan || this.semesterGoal() || !this.canRecordMoney()) return;
        const goal = {
            id: this.newId(this.savingsGoals), name: plan.name, category: 'Semester fee',
            target: Finance.semesterPlan(plan, 0, localDate()).total, targetDate: plan.start,
            notes: '', recurring: null, status: 'active', createdAt: new Date().toISOString()
        };
        this.savingsGoals.push(goal);
        this.finance = Finance.clean({ ...this.finance, semester: { ...plan, goalId: goal.id } });
        this.moneyChanged();
        this.showNotice(`Created the goal “${goal.name}”.`);
    };

    EET.renderSemester = function () {
        const row = document.querySelector('#savingsPage .sv-row');
        if (!row) return;
        document.getElementById('semester')?.remove();
        const plan = this.finance.semester;
        // Offered to students; anyone with a plan keeps seeing it
        if (!plan && !['student', ''].includes(this.finance.persona)) return;
        const box = document.createElement('section');
        box.id = 'semester';
        box.className = 'card';
        const amount = value => this.formatAmount(value);
        if (!plan) {
            box.innerHTML = `<div class="card-header"><h2 class="card-title">Semester planner</h2></div>
                <p class="rw-note">Add up fees, books and transport, and see how much to set aside each week.</p>
                <button type="button" class="btn btn-primary" data-sem="edit">Plan a semester</button>`;
        } else {
            const goal = this.semesterGoal();
            const p = Finance.semesterPlan(plan, goal ? Finance.goalBalance(this.savingsTransactions, goal.id) : 0, localDate());
            box.innerHTML = `
                <div class="card-header"><h2 class="card-title">${esc(plan.name)}</h2><span class="card-note">${p.days > 0 ? `${p.days} days to go` : 'Date has arrived'}</span></div>
                <div class="sm-cols">
                    <ul>${Object.entries(plan.costs).map(([key, value]) => `<li><span>${Finance.SEMESTER_COSTS[key]}</span><b>${amount(value)}</b></li>`).join('')}
                        <li class="sm-total"><span>Total</span><b>${amount(p.total)}</b></li></ul>
                    <div>
                        <p class="rw-big"><strong>${amount(p.left === 0 ? 0 : p.perWeek ?? p.left)}</strong> <span>${p.left === 0 ? 'left to save. You are ready.' : p.perWeek === null ? 'still needed' : 'to set aside each week'}</span></p>
                        <div class="mn-bar"><i style="width:${Math.min(100, p.saved / p.total * 100)}%"></i></div>
                        <p class="rw-note">${amount(p.saved)} saved, ${amount(p.left)} to go${p.left && p.perMonth !== null ? `, about ${amount(p.perMonth)} a month` : ''}.</p>
                        <div class="sm-actions">
                            ${goal ? '' : '<button type="button" class="btn btn-primary" data-sem="goal">Create a savings goal</button>'}
                            <button type="button" class="btn btn-secondary" data-sem="edit">Edit plan</button>
                            <button type="button" class="btn btn-secondary" data-sem="remove">Remove plan</button>
                        </div>
                    </div>
                </div>`;
        }
        box.addEventListener('click', event => {
            const act = event.target.closest('[data-sem]')?.dataset.sem;
            if (act === 'edit') this.openSemesterForm();
            if (act === 'goal') this.createSemesterGoal();
            if (act === 'remove' && confirm('Remove this plan? Your savings goal and its money stay.')) {
                this.finance = Finance.clean({ ...this.finance, semester: null });
                this.moneyChanged();
            }
        });
        row.after(box);
    };

    const after = (name, extra) => {
        const original = EET[name];
        EET[name] = function (...args) {
            const result = original.apply(this, args);
            extra.apply(this, args);
            return result;
        };
    };
    after('renderAll', function () { this.renderRunway(); });
    after('renderSavings', function () { this.renderSemester(); });
    after('renderLoans', addSplitButton);
    after('switchPage', function (page) {
        if (page === 'dashboard') this.renderRunway();
        if (page === 'loans') addSplitButton();
    });
})();
