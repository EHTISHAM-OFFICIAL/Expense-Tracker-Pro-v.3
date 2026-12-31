// app-reminders.js — What needs attention soon, worked out from your own records.
// Shown on the dashboard; "Hide" is remembered on this device only.
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const isDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date || '');
    const daysUntil = date => Math.round((expenseDay(date) - expenseDay(localDate())) / 864e5);
    const when = days => days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday'
        : days > 0 ? `in ${days} days` : `${-days} days ago`;

    EET.reminders = function () {
        const today = localDate();
        const amount = value => this.formatAmount(value);
        const list = [];
        const add = (id, days, icon, title, text, page) => list.push({ id, days, icon, title, text, page, late: days < 0 });

        this.loans.forEach(loan => {
            if (['paid', 'forgiven'].includes(loan.status) || !(loan.currentBalance > 0) || !isDate(loan.dueDate)) return;
            const days = daysUntil(loan.dueDate);
            if (days > 7) return;
            const title = loan.type === 'lent' ? `${loan.personName} owes you ${amount(loan.currentBalance)}` : `You owe ${loan.personName} ${amount(loan.currentBalance)}`;
            add(`loan:${loan.id}:${loan.dueDate}`, days, 'fa-hand-holding-usd', title, `Due ${when(days)}`, 'loans');
        });
        this.recurringExpenses.forEach(item => {
            if (item.status === 'paused' || !isDate(item.nextDueDate)) return;
            const days = daysUntil(item.nextDueDate);
            if (days > 3) return;
            add(`bill:${item.id}:${item.nextDueDate}`, days, 'fa-redo', `${item.description}, ${amount(item.amount)}`,
                `${item.autoAdd ? 'Will be added' : 'Due'} ${when(days)}`, 'recurring');
        });
        this.liveGoals().forEach(goal => {
            if (goal.status !== 'active') return;
            const plan = goal.recurring;
            if (plan && !plan.auto && isDate(plan.nextDate) && daysUntil(plan.nextDate) <= 3) {
                const days = daysUntil(plan.nextDate);
                add(`plan:${goal.id}:${plan.nextDate}`, days, 'fa-piggy-bank', `Put ${amount(plan.amount)} into ${goal.name}`, `Planned for ${when(days)}`, 'savings');
            }
            const left = goal.target ? Finance.money(goal.target - Finance.goalBalance(this.savingsTransactions, goal.id)) : 0;
            if (left > 0 && isDate(goal.targetDate) && daysUntil(goal.targetDate) <= 30) {
                const days = daysUntil(goal.targetDate);
                add(`goal:${goal.id}:${goal.targetDate}`, days, 'fa-bullseye', `${goal.name} still needs ${amount(left)}`, `Target date is ${when(days)}`, 'savings');
            }
        });
        const income = this.finance.regularIncome;
        if (income && !income.auto && isDate(income.nextDate) && daysUntil(income.nextDate) <= 0) {
            const days = daysUntil(income.nextDate);
            add(`income:${income.nextDate}`, days, 'fa-wallet', `Has your ${amount(income.amount)} arrived?`, `Expected ${when(days)}`, 'savings');
        }
        // A saving streak with the month nearly over
        const streak = this.savingStreak();
        const [year, month, day] = today.split('-').map(Number);
        const left = new Date(year, month, 0).getDate() - day;
        if (streak.current > 0 && !streak.months.at(-1).saved && left <= 10) {
            add(`streak:${today.slice(0, 7)}`, left, 'fa-fire', `Keep your ${streak.current}-month saving streak`,
                left ? `Save any amount in the next ${left} day${left === 1 ? '' : 's'}` : 'Save any amount today', 'savings');
        }
        // In the first week of a month, offer the recap of the one just finished
        const previous = Finance.shiftMonth(today.slice(0, 7), -1);
        if (day <= 7 && this.expenses.some(e => e.date?.startsWith(previous))) {
            add(`recap:${previous}`, 8, 'fa-image', `Your ${this.monthName(previous)} recap is ready`, 'See it and save it as a picture', 'recap');
        }
        // Through the first month of a new year, offer the one that just ended
        const start = this.finance.fyStartMonth;
        const finished = this.currentYear() - 1;
        const range = Finance.yearRange(finished, start);
        const firstMonth = Finance.yearRange(this.currentYear(), start).from.slice(0, 7);
        if (today.startsWith(firstMonth) && this.expenses.some(e => e.date >= range.from && e.date <= range.to)) {
            add(`review:${finished}`, 9, 'fa-calendar-check', `Your ${this.yearName(finished)} in review is ready`, 'The whole year in one picture', 'review');
        }
        return list.sort((a, b) => a.days - b.days);
    };

    const storeKey = tracker => `etp_hidden_${tracker.cloudUid}`;
    const hidden = tracker => {
        try { return JSON.parse(localStorage.getItem(storeKey(tracker))) || []; } catch (error) { return []; }
    };

    EET.renderReminders = function () {
        if (!this.cloudReady) return;
        const hero = document.querySelector('#dashboardPage .hero');
        if (!hero) return;
        let box = document.getElementById('reminders');
        if (!box) {
            box = document.createElement('section');
            box.id = 'reminders';
            box.className = 'card';
            box.setAttribute('aria-label', 'Reminders');
            box.addEventListener('click', event => {
                const open = event.target.closest('[data-open]');
                if (open) {
                    if (open.dataset.open === 'review') return this.openRecap('year');
                    return open.dataset.open === 'recap' ? this.openRecap() : this.switchPage(open.dataset.open);
                }
                if (event.target.closest('[data-more]')) { this.allReminders = !this.allReminders; return this.renderReminders(); }
                const hide = event.target.closest('[data-hide]');
                if (!hide) return;
                try { localStorage.setItem(storeKey(this), JSON.stringify([...hidden(this), hide.dataset.hide].slice(-200))); } catch (error) { /* shown again next time */ }
                this.renderReminders();
            });
            hero.after(box);
        }
        const skip = new Set(hidden(this));
        const all = this.reminders().filter(r => !skip.has(r.id));
        box.hidden = !all.length;
        const shown = this.allReminders ? all : all.slice(0, 3);
        box.innerHTML = `
            <div class="card-header"><h2 class="card-title">Reminders</h2>${all.length > 3 ? `<button type="button" class="rm-more" data-more>${this.allReminders ? 'Show fewer' : `Show all ${all.length}`}</button>` : ''}</div>
            <ul>${shown.map(r => `
                <li class="${r.late ? 'late' : ''}">
                    <i class="fas ${r.icon}" aria-hidden="true"></i>
                    <button type="button" class="rm-open" data-open="${r.page}"><b>${esc(r.title)}</b><small>${r.text}</small></button>
                    <button type="button" class="rm-hide" data-hide="${esc(r.id)}" aria-label="Hide reminder: ${esc(r.title)}">Hide</button>
                </li>`).join('')}
            </ul>`;
    };

    const renderAll = EET.renderAll;
    EET.renderAll = function () {
        renderAll.call(this);
        this.renderReminders();
    };
    const switchPage = EET.switchPage;
    EET.switchPage = function (page) {
        switchPage.call(this, page);
        if (page === 'dashboard') this.renderReminders();
    };
})();
