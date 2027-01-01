// app-finance.js — Every money calculation for balances, savings, financial years and resets.
// Pure functions: they read plain data and change nothing, so they can be tested on their own.
//
// Sums are made in whole cents so that 0.1 + 0.2 stays 0.3.
//
// FORMULAS (up to a given day)
//   available balance = starting balance + income − expenses
//                       − money moved into savings + money taken out of savings
//                       + loan money in − loan money out
//   total savings     = deposits + already-saved amounts − withdrawals   (transfers cancel out)
//   net position      = available + total savings + money owed to you − money you owe
// Only records dated on or after the starting date move the available balance:
// anything earlier is already inside the starting balance.

(function (root) {
    const cents = value => Math.round((Number(value) || 0) * 100);
    const money = value => value / 100;
    const total = (list, pick) => list.reduce((sum, item) => sum + cents(pick(item)), 0);

    // ---- Financial years. `startMonth` 1 means the calendar year. ----
    const pad = n => String(n).padStart(2, '0');
    const yearOf = (date, startMonth = 1) =>
        Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < startMonth ? 1 : 0);
    const yearRange = (year, startMonth = 1) => {
        const end = new Date(year + 1, startMonth - 1, 0, 12);
        return {
            from: `${year}-${pad(startMonth)}-01`,
            to: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`
        };
    };
    const yearLabel = (year, startMonth = 1) =>
        startMonth === 1 ? String(year) : `FY ${year}–${String(year + 1).slice(2)}`;
    const inRange = (date, range) => Boolean(date) && date >= range.from && date <= range.to;
    const ALL_TIME = { from: '0000-00-00', to: '9999-99-99' };

    // 'this' | 'last' | 'all' | 'custom' | a year number
    const periodRange = (key, startMonth, today, custom = {}) => {
        if (key === 'all') return ALL_TIME;
        if (key === 'custom') {
            const from = custom.from || ALL_TIME.from, to = custom.to || ALL_TIME.to;
            return from <= to ? { from, to } : { from: to, to: from };
        }
        const current = yearOf(today, startMonth);
        return yearRange(key === 'this' ? current : key === 'last' ? current - 1 : Number(key), startMonth);
    };

    const monthsBetween = (from, to) =>
        (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
    const shiftMonth = (month, by) => {
        const date = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1, 12);
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
    };

    // ---- Savings ----
    // Money types: deposit (from your balance), opening (saved before, balance untouched),
    // withdraw (back to your balance), transfer (between goals).
    const goalEffect = (tx, goalId) => {
        if (tx.type === 'transfer') {
            return (tx.toGoalId === goalId ? cents(tx.amount) : 0) - (tx.goalId === goalId ? cents(tx.amount) : 0);
        }
        if (tx.goalId !== goalId) return 0;
        return tx.type === 'withdraw' ? -cents(tx.amount) : cents(tx.amount);
    };
    const savingsCents = (tx) =>
        tx.type === 'transfer' ? 0 : tx.type === 'withdraw' ? -cents(tx.amount) : cents(tx.amount);
    const goalBalance = (transactions, goalId, asOf = ALL_TIME.to) =>
        money(transactions.reduce((sum, tx) => (tx.date <= asOf ? sum + goalEffect(tx, goalId) : sum), 0));
    const savingsTotal = (transactions, asOf = ALL_TIME.to) =>
        money(transactions.reduce((sum, tx) => (tx.date <= asOf ? sum + savingsCents(tx) : sum), 0));

    // The first day any goal would hold less than nothing, or null. Money arriving
    // on a day counts before money leaving on the same day.
    const overdraft = (transactions) => {
        const ids = new Set();
        transactions.forEach(tx => {
            ids.add(tx.goalId);
            if (tx.type === 'transfer') ids.add(tx.toGoalId);
        });
        for (const goalId of ids) {
            const days = new Map();
            transactions.forEach(tx => {
                const effect = goalEffect(tx, goalId);
                if (effect) days.set(tx.date, (days.get(tx.date) || 0) + effect);
            });
            let balance = 0;
            for (const date of [...days.keys()].sort()) {
                balance += days.get(date);
                if (balance < 0) return { goalId, date, short: money(-balance) };
            }
        }
        return null;
    };

    // ---- Loans as cash movements ----
    // Repaying what you owe is already recorded as an expense, so it is not listed here.
    const loanFlows = (loans) => {
        const flows = [];
        loans.forEach(loan => {
            const history = loan.paymentHistory || [];
            const paid = history.filter(h => h.type !== 'forgiven');
            let forgiven = total(history.filter(h => h.type === 'forgiven'), h => h.amount);
            if (!forgiven && loan.forgivenAsSadaqah) forgiven = cents(loan.amount) - total(paid, h => h.amount);
            // What changed hands when the loan was entered
            const principal = cents(loan.currentBalance) + total(paid, h => h.amount) + forgiven;
            const owed = loan.type === 'owed';
            flows.push({ date: loan.date, amount: money(owed ? principal : -principal), loan, kind: owed ? 'borrowed' : 'lent' });
            if (!owed) paid.forEach(h => flows.push({ date: h.date, amount: money(cents(h.amount)), loan, kind: 'repaid to you' }));
            // A split bill: your share is already an expense, so paying it back is only money moving
            else if (loan.shareRecorded) paid.forEach(h => flows.push({ date: h.date, amount: money(-cents(h.amount)), loan, kind: 'repaid by you' }));
        });
        return flows;
    };

    const openBalances = (loans) => {
        const open = loans.filter(l => l.status !== 'paid' && l.status !== 'forgiven');
        return {
            receivable: money(total(open.filter(l => l.type !== 'owed'), l => l.currentBalance)),
            payable: money(total(open.filter(l => l.type === 'owed'), l => l.currentBalance))
        };
    };

    // ---- The five headline figures ----
    const position = (data, today) => {
        const finance = data.finance || {};
        const upTo = list => list.filter(item => item.date <= today);
        const result = {
            income: money(total(upTo(data.incomes), i => i.amount)),
            expenses: money(total(upTo(data.expenses), e => e.amount)),
            savings: savingsTotal(data.savingsTransactions, today),
            ...openBalances(data.loans),
            available: null,
            net: null
        };
        const start = finance.openingDate;
        if (!start) return result;

        const counted = list => list.filter(item => item.date >= start && item.date <= today);
        let available = cents(finance.openingBalance)
            + total(counted(data.incomes), i => i.amount)
            - total(counted(data.expenses), e => e.amount);
        counted(data.savingsTransactions).forEach(tx => {
            if (tx.type === 'deposit') available -= cents(tx.amount);
            if (tx.type === 'withdraw') available += cents(tx.amount);
        });
        if (finance.countLoans !== false) available += total(counted(loanFlows(data.loans)), f => f.amount);

        result.available = money(available);
        result.net = money(available + cents(result.savings) + cents(result.receivable) - cents(result.payable));
        return result;
    };

    // ---- Totals for any period ----
    const periodTotals = (data, range) => {
        const within = list => list.filter(item => inRange(item.date, range));
        const tx = within(data.savingsTransactions);
        const deposited = total(tx.filter(t => t.type === 'deposit'), t => t.amount);
        const withdrawn = total(tx.filter(t => t.type === 'withdraw'), t => t.amount);
        const income = total(within(data.incomes), i => i.amount);
        const expenses = total(within(data.expenses), e => e.amount);
        return {
            income: money(income),
            expenses: money(expenses),
            deposited: money(deposited),
            withdrawn: money(withdrawn),
            saved: money(deposited - withdrawn), // net money moved into savings
            left: money(income - expenses - (deposited - withdrawn)),
            rate: income ? (deposited - withdrawn) / income * 100 : null
        };
    };

    const recordDates = data => [data.expenses, data.incomes, data.savingsTransactions, data.loans]
        .flatMap(list => list.map(item => item.date)).filter(Boolean);

    // Every month from the first record to today (or to the end of `range`)
    const monthly = (data, today, range = ALL_TIME) => {
        const dates = recordDates(data).filter(date => inRange(date, range));
        if (!dates.length) return [];
        const first = dates.reduce((a, b) => (a < b ? a : b)).slice(0, 7);
        const latest = dates.reduce((a, b) => (a > b ? a : b)).slice(0, 7);
        let last = today.slice(0, 7) < range.to.slice(0, 7) ? today.slice(0, 7) : range.to.slice(0, 7);
        if (latest > last) last = latest;

        const rows = new Map();
        const row = month => {
            if (!rows.has(month)) rows.set(month, { month, income: 0, expenses: 0, deposited: 0, withdrawn: 0 });
            return rows.get(month);
        };
        for (let month = first, i = 0; month <= last && i < 1200; month = shiftMonth(month, 1), i++) row(month);
        const add = (list, apply) => list.forEach(item => { if (inRange(item.date, range)) apply(row(item.date.slice(0, 7)), item); });
        add(data.incomes, (r, i) => { r.income += cents(i.amount); });
        add(data.expenses, (r, e) => { r.expenses += cents(e.amount); });
        add(data.savingsTransactions, (r, t) => {
            if (t.type === 'deposit') r.deposited += cents(t.amount);
            if (t.type === 'withdraw') r.withdrawn += cents(t.amount);
        });
        return [...rows.values()].sort((a, b) => a.month.localeCompare(b.month)).map(r => ({
            month: r.month,
            income: money(r.income),
            expenses: money(r.expenses),
            deposited: money(r.deposited),
            withdrawn: money(r.withdrawn),
            saved: money(r.deposited - r.withdrawn),
            rate: r.income ? (r.deposited - r.withdrawn) / r.income * 100 : null
        }));
    };

    const years = (data, startMonth, today) => {
        const found = new Set(recordDates(data).map(date => yearOf(date, startMonth)));
        found.add(yearOf(today, startMonth));
        return [...found].sort((a, b) => b - a);
    };

    // ---- Goals ----
    const goalProgress = (goal, transactions, today) => {
        const balance = goalBalance(transactions, goal.id);
        const target = Number(goal.target) || 0;
        const remaining = target ? money(Math.max(0, cents(target) - cents(balance))) : null;
        const percent = target ? Math.min(100, Math.max(0, balance / target * 100)) : null;

        // Average added a month over the last three finished months (fewer if the goal is new)
        const mine = transactions.filter(tx => goalEffect(tx, goal.id) && tx.type !== 'opening');
        const month = today.slice(0, 7);
        const first = mine.reduce((min, tx) => (tx.date.slice(0, 7) < min ? tx.date.slice(0, 7) : min), month);
        const span = Math.min(3, monthsBetween(first, month));
        const window = span
            ? mine.filter(tx => tx.date.slice(0, 7) >= shiftMonth(month, -span) && tx.date.slice(0, 7) < month)
            : mine.filter(tx => tx.date.slice(0, 7) === month);
        const pace = money(Math.round(window.reduce((sum, tx) => sum + goalEffect(tx, goal.id), 0) / (span || 1)));

        let monthsLeft = null, required = null;
        if (remaining && goal.targetDate) {
            monthsLeft = goal.targetDate < today ? 0 : monthsBetween(today, goal.targetDate) + 1;
            required = money(Math.ceil(cents(remaining) / Math.max(1, monthsLeft)));
        }
        const eta = remaining && pace > 0 ? shiftMonth(month, Math.ceil(remaining / pace)) : null;
        let track = 'none';
        if (target && !remaining) track = 'reached';
        else if (goal.targetDate) track = goal.targetDate < today ? 'late' : pace >= required ? 'ontrack' : 'behind';
        return { balance, target, remaining, percent, pace, monthsLeft, required, eta, track };
    };

    // ---- Regular contributions ----
    // The same goal and day always give the same ID, so two devices cannot add it twice
    const contributionId = (goalId, date) => {
        let hash = 2166136261;
        for (const char of `${goalId}|${date}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
        return 4e15 + (hash >>> 0);
    };
    // The same due payment gets the same ID on every device, so it is stored once.
    // Still a time near the due date, because lists order by ID.
    const dueId = (itemId, date) => {
        const [y, m, d] = date.split('-').map(Number);
        return Date.UTC(y, m - 1, d) + (contributionId(itemId, date) - 4e15) % 86400000;
    };

    // ---- One record changed both here and on another device ----
    // `base` is what both started from. Returns the joined record and the fields
    // that could not be joined (the other device's value is kept for those).
    const mergeRecord = (base, local, cloud) => {
        // The database may hand fields back in any order
        const ordered = value => Array.isArray(value) ? value.map(ordered)
            : value && typeof value === 'object'
                ? Object.fromEntries(Object.keys(value).sort().map(k => [k, ordered(value[k])])) : value;
        const same = (a, b) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
        const record = { ...cloud };
        const conflicts = [];
        const idOf = entry => String(entry?.id ?? entry?.date);
        new Set([...Object.keys(base), ...Object.keys(local)]).forEach(key => {
            if (same(local[key], base[key]) || same(local[key], cloud[key])) return;
            if (same(cloud[key], base[key])) {
                if (local[key] === undefined) delete record[key];
                else record[key] = local[key];
            } else if (key === 'paymentHistory' || key === 'progress') {
                const before = new Set((base[key] || []).map(idOf));
                const here = new Set((local[key] || []).map(idOf));
                const kept = (cloud[key] || []).filter(e => !before.has(idOf(e)) || here.has(idOf(e)));
                const have = new Set(kept.map(idOf));
                record[key] = [...kept, ...(local[key] || []).filter(e => !before.has(idOf(e)) && !have.has(idOf(e)))];
            } else if (key === 'lastAdded' || key === 'nextDueDate') {
                record[key] = local[key] > cloud[key] ? local[key] : cloud[key];
            } else if (!['currentBalance', 'status', 'completedDate', 'isOverdue', 'updatedAt'].includes(key)) {
                conflicts.push(key);
            }
        });
        // A loan's balance follows its payments, from both devices
        if (record.paymentHistory && typeof cloud.currentBalance === 'number') {
            const paid = list => total(list || [], p => p.amount);
            const added = paid(record.paymentHistory) - paid(cloud.paymentHistory);
            const edited = local.amount !== base.amount && record.amount === local.amount;
            const balance = edited && same(cloud.currentBalance, base.currentBalance)
                ? local.currentBalance : money(Math.max(0, cents(cloud.currentBalance) - added));
            record.currentBalance = balance;
            if (balance === 0 && record.status !== 'forgiven') record.status = 'paid';
            else if (balance > 0 && record.status === 'paid') record.status = balance < record.amount ? 'partial' : 'pending';
        }
        return { record, conflicts };
    };
    const nextContribution = (date, frequency, day) => {
        const [y, m, d] = date.split('-').map(Number);
        let next;
        if (frequency === 'weekly') next = new Date(y, m - 1, d + 7, 12);
        else {
            const step = frequency === 'yearly' ? 12 : 1;
            const last = new Date(y, m - 1 + step + 1, 0).getDate();
            next = new Date(y, m - 1 + step, Math.min(day || d, last), 12);
        }
        return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
    };

    // ---- Year reset: what would be removed and what keeps balances right ----
    // Past year: today's balances stay as they are. Current year: they return to
    // what they were when the year began. Open loans, goals and schedules stay.
    const planReset = (data, year, today) => {
        const finance = data.finance || {};
        const startMonth = finance.fyStartMonth || 1;
        const range = yearRange(year, startMonth);
        const current = year >= yearOf(today, startMonth);
        const gone = item => inRange(item.date, range);
        const settled = l => l.status === 'paid' || l.status === 'forgiven';
        const loanGone = l => gone(l) && settled(l) && (l.paymentHistory || []).every(h => inRange(h.date, range));

        const next = {
            ...data,
            expenses: data.expenses.filter(e => !gone(e)),
            incomes: data.incomes.filter(i => !gone(i)),
            savingsTransactions: data.savingsTransactions.filter(t => !gone(t)),
            loans: data.loans.filter(l => !loanGone(l)),
            challenges: data.challenges.filter(c => !inRange(c.startDate, range)),
            finance: { ...finance }
        };

        // Savings carried into the following year
        const carried = [];
        const carryDate = yearRange(year + 1, startMonth).from;
        const goals = new Set();
        data.savingsTransactions.forEach(t => { goals.add(t.goalId); if (t.type === 'transfer') goals.add(t.toGoalId); });
        goals.forEach(goalId => {
            const removed = data.savingsTransactions.filter(gone).reduce((sum, t) => sum + goalEffect(t, goalId), 0);
            // A current-year reset only carries what later entries cannot do without
            const short = overdraft([...next.savingsTransactions, ...carried]);
            const needed = current ? (short && short.goalId === goalId ? cents(short.short) : 0) : removed;
            if (!needed) return;
            carried.push({
                id: contributionId(goalId, `carry-${year}`),
                goalId,
                type: needed > 0 ? 'opening' : 'withdraw',
                amount: money(Math.abs(needed)),
                date: carryDate,
                note: `Balance carried over from ${yearLabel(year, startMonth)}`,
                timestamp: new Date().toISOString()
            });
        });
        next.savingsTransactions = [...next.savingsTransactions, ...carried];

        const before = position(data, today);
        let after = position(next, today);
        if (!current && before.available !== null && after.available !== before.available) {
            next.finance.openingBalance = money(cents(finance.openingBalance) + cents(before.available) - cents(after.available));
            after = position(next, today);
        }

        return {
            range,
            current,
            next,
            before,
            after,
            counts: {
                expenses: data.expenses.length - next.expenses.length,
                incomes: data.incomes.length - next.incomes.length,
                savingsTransactions: data.savingsTransactions.filter(gone).length,
                loans: data.loans.length - next.loans.length,
                challenges: data.challenges.length - next.challenges.length
            }
        };
    };

    // ---- Settings stored with the account ----
    const DEFAULTS = {
        openingDate: '', openingBalance: 0, fyStartMonth: 1, countLoans: true,
        savingsTargetMonthly: 0, yearTargets: {}, dateFormat: 'auto', startPage: 'dashboard', lastYearSeen: 0,
        persona: '', regularIncome: null, semester: null, setupDone: false, layout: {}
    };

    // What a semester usually costs a student
    const SEMESTER_COSTS = { fee: 'Semester fee', books: 'Books', transport: 'Transport', hostel: 'Hostel or rent', supplies: 'Supplies', other: 'Other' };

    // Where money comes from. The keys are stored in records, so they never change.
    const SOURCES = {
        pocket: ['Pocket money', '👛'], eidi: ['Eidi', '🌙'], scholarship: ['Scholarship', '🎓'], stipend: ['Stipend or internship', '🧑‍💻'],
        tutoring: ['Tutoring', '📖'], parttime: ['Part-time job', '⏱️'], freelance: ['Freelance', '💻'], salary: ['Salary', '💼'],
        business: ['Business', '🏪'], gift: ['Gift', '🎁'], investment: ['Investment', '📈'], other: ['Other', '💰']
    };
    const clean = raw => {
        const input = raw && typeof raw === 'object' ? raw : {};
        const amount = value => (Number.isFinite(Number(value)) && Number(value) > 0 ? money(cents(value)) : 0);
        const month = Math.trunc(Number(input.fyStartMonth));
        const targets = {};
        Object.entries(input.yearTargets || {}).forEach(([year, value]) => {
            const entry = {};
            ['savings', 'spending', 'income'].forEach(key => { if (amount(value?.[key])) entry[key] = amount(value[key]); });
            if (/^\d{4}$/.test(year) && Object.keys(entry).length) targets[year] = entry;
        });
        const regular = input.regularIncome;
        const plan = input.semester;
        const costs = {};
        Object.keys(SEMESTER_COSTS).forEach(key => { if (amount(plan?.costs?.[key])) costs[key] = amount(plan.costs[key]); });
        // Which cards each page shows, and in what order
        const layout = {};
        const keys = list => [...new Set(Array.isArray(list) ? list.filter(k => /^[a-z]{1,20}$/i.test(k)) : [])].slice(0, 20);
        ['dashboard', 'savings'].forEach(page => {
            const value = input.layout?.[page];
            const order = keys(value?.order), hidden = keys(value?.hidden);
            if (order.length || hidden.length) layout[page] = { order, hidden };
        });
        return {
            setupDone: input.setupDone === true,
            layout,
            semester: plan && /^\d{4}-\d{2}-\d{2}$/.test(plan.start) && Object.keys(costs).length ? {
                name: String(plan.name || 'Next semester').slice(0, 60),
                start: plan.start,
                costs,
                goalId: Number.isFinite(Number(plan.goalId)) && Number(plan.goalId) > 0 ? Number(plan.goalId) : null
            } : null,
            persona: ['student', 'working', 'business', 'other'].includes(input.persona) ? input.persona : '',
            regularIncome: regular && amount(regular.amount) && /^\d{4}-\d{2}-\d{2}$/.test(regular.nextDate) ? {
                amount: amount(regular.amount),
                source: Object.prototype.hasOwnProperty.call(SOURCES, regular.source) ? regular.source : 'other',
                frequency: regular.frequency === 'weekly' ? 'weekly' : 'monthly',
                day: Number(regular.day) >= 1 && Number(regular.day) <= 31 ? Number(regular.day) : Number(regular.nextDate.slice(8)),
                nextDate: regular.nextDate,
                auto: Boolean(regular.auto)
            } : null,
            openingDate: /^\d{4}-\d{2}-\d{2}$/.test(input.openingDate) ? input.openingDate : '',
            openingBalance: money(cents(input.openingBalance)),
            fyStartMonth: month >= 1 && month <= 12 ? month : 1,
            countLoans: input.countLoans !== false,
            savingsTargetMonthly: amount(input.savingsTargetMonthly),
            yearTargets: targets,
            dateFormat: ['dmy', 'mdy', 'ymd'].includes(input.dateFormat) ? input.dateFormat : 'auto',
            startPage: ['analytics', 'savings', 'history'].includes(input.startPage) ? input.startPage : 'dashboard',
            lastYearSeen: Math.trunc(Number(input.lastYearSeen)) || 0
        };
    };

    // ---- Will the money last? ----
    const dayNumber = date => Date.UTC(...date.split('-').map((part, i) => Number(part) - (i === 1 ? 1 : 0))) / 864e5;
    const daysBetween = (from, to) => Math.round(dayNumber(to) - dayNumber(from));
    // From the balance now until the next money arrives: what is already spoken
    // for, what is free each day, and how long the recent pace would last.
    // `bills` are the upcoming recurring amounts before `until`.
    const runway = (data, today, until, bills = 0) => {
        const { available } = position(data, today);
        if (available === null) return null;
        const days = Math.max(1, daysBetween(today, until));
        const dues = total((data.loans || []).filter(l => l.type === 'owed' && l.status !== 'paid' && l.status !== 'forgiven'
            && l.dueDate && l.dueDate < until), l => l.currentBalance);
        // Every planned contribution before then, so a weekly plan counts each week
        let planned = 0;
        (data.savingsGoals || []).filter(g => g.status === 'active' && g.recurring).forEach(({ recurring }) => {
            let due = recurring.nextDate;
            for (let i = 0; i < 100 && due < until; i++) {
                planned += cents(recurring.amount);
                due = nextContribution(due, recurring.frequency, recurring.day);
            }
        });
        const aside = cents(bills) + dues + planned;
        const free = cents(available) - aside;
        // The average day lately, leaving out bills counted above
        const since = daysBetween('1970-01-01', today) - 29;
        const recent = data.expenses.filter(e => !e.recurringId && !e.loanId && e.date <= today && daysBetween('1970-01-01', e.date) >= since);
        const first = data.expenses.reduce((min, e) => (e.date < min ? e.date : min), today);
        const span = Math.min(30, daysBetween(first, today) + 1);
        const pace = total(recent, e => e.amount) / span;
        const lasts = pace > 0 ? Math.max(0, Math.floor(free / pace)) : null;
        return {
            available, days, until,
            bills: money(cents(bills)), dues: money(dues), planned: money(planned),
            free: money(free),
            perDay: free > 0 ? Math.floor(free / days) / 100 : 0,
            pace: money(Math.round(pace)),
            lasts,
            enough: free >= 0 && (lasts === null || lasts >= days)
        };
    };

    // ---- What to set aside before a semester starts ----
    const semesterPlan = (plan, saved, today) => {
        const needed = total(Object.values(plan.costs), value => value);
        const left = Math.max(0, needed - cents(saved));
        const days = daysBetween(today, plan.start);
        return {
            total: money(needed), saved: money(cents(saved)), left: money(left), days,
            perWeek: days > 0 ? money(Math.ceil(left / Math.ceil(days / 7))) : null,
            perMonth: days > 0 ? money(Math.ceil(left / Math.max(1, Math.ceil(days / 30.44)))) : null
        };
    };

    // ---- What stands out between two dates. `today` is YYYY-MM-DD ----
    const highlights = (data, range, today) => {
        const spending = data.expenses.filter(e => inRange(e.date, range));
        const totals = periodTotals(data, range);

        const group = (key, label) => {
            const groups = new Map();
            spending.forEach(e => {
                const id = key(e);
                if (!id) return;
                const found = groups.get(id) || { name: label(e), count: 0, sum: 0 };
                found.count++;
                found.sum += cents(e.amount);
                groups.set(id, found);
            });
            return [...groups.values()].map(g => ({ name: g.name, count: g.count, total: money(g.sum) }));
        };
        const categories = group(e => e.category || 'other', e => e.category || 'other').sort((a, b) => b.total - a.total);
        const habit = group(e => String(e.description || '').trim().toLowerCase(), e => String(e.description).trim())
            .filter(g => g.count > 1).sort((a, b) => b.count - a.count || b.total - a.total)[0] || null;
        const biggest = spending.reduce((best, e) => (!best || cents(e.amount) > cents(best.amount) ? e : best), null);

        // Only days you could have recorded something: from your first record, up to today
        const first = recordDates(data).reduce((a, b) => (a && a < b ? a : b), '');
        const start = first > range.from ? first : range.from;
        const end = today < range.to ? today : range.to;
        const days = first && start <= end ? daysBetween(start, end) + 1 : 0;
        const spentOn = new Set(spending.map(e => e.date).filter(date => date >= start && date <= end));

        return {
            totals, count: spending.length,
            categories: categories.map(c => ({ ...c, share: totals.expenses ? Math.round(c.total / totals.expenses * 100) : 0 })),
            habit, days, noSpendDays: days - spentOn.size,
            biggest: biggest && { name: biggest.description, amount: biggest.amount, date: biggest.date },
            empty: !spending.length && !totals.income && !totals.deposited && !totals.withdrawn
        };
    };

    const monthEnd = month => `${month}-${pad(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate())}`;
    const percentChange = (now, before) => (before ? Math.round((now - before) / before * 100) : null);

    // ---- One month in a few figures. `month` is YYYY-MM ----
    const recap = (data, month, today) => {
        const found = highlights(data, { from: `${month}-01`, to: monthEnd(month) }, today);
        const before = shiftMonth(month, -1);
        const previous = money(total(data.expenses.filter(e => (e.date || '').slice(0, 7) === before), e => e.amount));
        return {
            month, current: month === today.slice(0, 7), previous,
            change: percentChange(found.totals.expenses, previous), ...found
        };
    };

    // ---- A whole year, which may start in any month ----
    const yearReview = (data, year, startMonth, today) => {
        const range = yearRange(year, startMonth);
        const found = highlights(data, range, today);
        const previous = periodTotals(data, yearRange(year - 1, startMonth)).expenses;
        const months = Array.from({ length: 12 }, (_, i) => {
            const month = shiftMonth(range.from.slice(0, 7), i);
            const { expenses, income, saved } = periodTotals(data, { from: `${month}-01`, to: monthEnd(month) });
            return { month, expenses, income, saved };
        });
        const biggestMonth = months.reduce((best, m) => (m.expenses > (best?.expenses || 0) ? m : best), null);
        return {
            year, current: inRange(today, range), previous, months, biggestMonth,
            change: percentChange(found.totals.expenses, previous), ...found
        };
    };

    // ---- Splitting a bill: whole paisa each, and the parts add up to the total ----
    const splitShares = (amount, others, youPaid) => {
        const all = cents(amount);
        const each = Math.floor(all / (others + 1));
        return { each: money(each), yours: money(youPaid ? all - each * others : each) };
    };

    const Finance = {
        DEFAULTS, SOURCES, SEMESTER_COSTS, clean, runway, semesterPlan, splitShares, daysBetween,
        cents, money, ALL_TIME, yearOf, yearRange, yearLabel, inRange, periodRange, shiftMonth, monthsBetween,
        goalEffect, goalBalance, savingsTotal, overdraft, loanFlows, openBalances, position, periodTotals,
        monthly, recap, yearReview, years, dueId, mergeRecord, goalProgress, contributionId, nextContribution, planReset
    };
    root.Finance = Finance;
    if (typeof module !== 'undefined') module.exports = Finance;
})(typeof window !== 'undefined' ? window : globalThis);
