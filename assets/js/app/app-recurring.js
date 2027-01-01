// app-recurring.js — Recurring payments: schedule, auto-add and page

const RECURRING_SCHEDULE = 2; // marks items whose dates were set by this schedule

const dayDate = text => new Date(text + 'T12:00:00');
const shiftDay = (text, days) => {
    const date = dayDate(text);
    date.setDate(date.getDate() + days);
    return localDate(date);
};

// First date on the item's schedule that is later than `after`
EnhancedExpenseTracker.prototype.nextOccurrence = function(item, after) {
    const start = dayDate(item.startDate);
    if (item.frequency === 'daily' || item.frequency === 'weekly') {
        const step = item.frequency === 'daily' ? 1 : 7;
        const passed = Math.round((dayDate(after) - start) / 86400000);
        return shiftDay(item.startDate, passed < 0 ? 0 : (Math.floor(passed / step) + 1) * step);
    }
    // Monthly and yearly: clamp to the last day of short months
    const step = item.frequency === 'yearly' ? 12 : 1;
    const wanted = (item.frequency === 'monthly' && Number(item.dayOfMonth)) || start.getDate();
    const gap = (dayDate(after).getFullYear() - start.getFullYear()) * 12 + dayDate(after).getMonth() - start.getMonth();
    for (let n = Math.max(0, Math.floor(gap / step) - 1); ; n++) {
        const month = new Date(start.getFullYear(), start.getMonth() + n * step, 1, 12);
        const last = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
        month.setDate(Math.min(wanted, last));
        const date = localDate(month);
        if (date > after && date >= item.startDate) return date;
    }
};

// Items saved by the old code: keep them from back-filling months of history
EnhancedExpenseTracker.prototype.upgradeRecurring = function() {
    let changed = false;
    const today = localDate();
    this.recurringExpenses.forEach(item => {
        if (item.schedule === RECURRING_SCHEDULE || !item.startDate) return;
        const stored = item.nextDueDate;
        // Manual items stay overdue so they can still be marked paid
        if (!stored || item.autoAdd || stored >= today) {
            // The old code could store a date off the schedule, often the 1st
            const yesterday = shiftDay(today, -1);
            let next = this.nextOccurrence(item, item.lastAdded > yesterday ? item.lastAdded : yesterday);
            if (item.lastAdded && stored > next) next = this.nextOccurrence(item, next); // already paid ahead
            item.nextDueDate = next;
        }
        item.schedule = RECURRING_SCHEDULE;
        changed = true;
    });
    return changed;
};

EnhancedExpenseTracker.prototype.recurringPayment = function(item, date, note) {
    return {
        id: Date.now() + Math.floor(Math.random() * 1e6),
        description: item.description,
        amount: Number(item.amount) || 0,
        category: this.getValidCategory(item.category),
        date: date,
        paymentMethod: this.getValidPaymentMethod(item.paymentMethod),
        notes: `Recurring ${item.frequency} payment (${note})`,
        timestamp: new Date().toISOString(),
        recurringId: item.id
    };
};

// Add every auto-add payment that has fallen due. Returns the new expenses.
EnhancedExpenseTracker.prototype.addDueRecurring = function() {
    const upgraded = this.upgradeRecurring();
    const today = localDate();
    const added = [];
    let advanced = false;
    this.recurringExpenses.forEach(item => {
        if (!item.autoAdd || item.status === 'paused' || !item.startDate) return;
        for (let i = 0; i < 400 && item.nextDueDate <= today; i++) {
            const due = item.nextDueDate;
            if (item.endDate && due > item.endDate) break;
            if (!this.expenses.some(e => e.recurringId === item.id && e.date === due)) {
                const payment = this.recurringPayment(item, due, 'auto-added');
                payment.id = Finance.dueId(item.id, due);
                this.expenses.unshift(payment);
                added.push(payment);
                item.lastAdded = due;
            }
            item.nextDueDate = this.nextOccurrence(item, due);
            advanced = true;
        }
    });
    if (upgraded || advanced) this.saveAllData();
    return added;
};

EnhancedExpenseTracker.prototype.announceRecurring = function(added) {
    if (!added.length) return;
    const label = added.length === 1 ? `Added "${added[0].description}"` : `Added ${added.length} recurring payments`;
    this.showUndo(label, () => {
        const ids = new Set(added.map(e => e.id));
        this.expenses = this.expenses.filter(e => !ids.has(e.id));
        this.saveAllData();
        this.renderAll();
        this.renderRecurringExpenses();
    });
};

EnhancedExpenseTracker.prototype.renderRecurringExpenses = function() {
    const container = document.getElementById('recurringExpensesList');
    if (!container) return;
    this.renderRecurringStats?.();
    const headline = document.getElementById('recurringHeadline');
    const money = amount => this.formatAmount(Math.round(amount * 100) / 100);
    const today = localDate();
    this.bindRecurringEvents(container);

    if (!this.recurringExpenses.length) {
        if (headline) headline.textContent = 'Add rent, bills and subscriptions once, and keep track of when they are due.';
        const ideas = [['Rent', 'other', 'fa-house'], ['Internet', 'utilities', 'fa-wifi'], ['Electricity', 'utilities', 'fa-bolt'],
                       ['Phone', 'utilities', 'fa-mobile-screen'], ['Netflix', 'entertainment', 'fa-film'], ['Gym', 'health', 'fa-dumbbell']];
        container.innerHTML = '<div class="rc-ideas">' + ideas.map(([name, category, icon]) =>
            `<button type="button" class="rc-idea" data-action="idea" data-name="${name}" data-category="${category}">
                <i class="fas ${icon}"></i>${name}</button>`).join('') + '</div>';
        return;
    }

    const items = this.recurringExpenses.map(item => {
        const next = item.nextDueDate || this.nextOccurrence(item, shiftDay(today, -1));
        const days = Math.round((dayDate(next) - dayDate(today)) / 86400000);
        const ended = Boolean(item.endDate) && next > item.endDate;
        return { item, next, days, ended };
    }).sort((a, b) => a.next.localeCompare(b.next));

    const perMonth = { daily: 365 / 12, weekly: 52 / 12, monthly: 1, yearly: 1 / 12 };
    const live = items.filter(row => !row.ended);
    const monthly = live.reduce((sum, row) => sum + (Number(row.item.amount) || 0) * (perMonth[row.item.frequency] || 1), 0);
    const limit = shiftDay(today, 30);
    let upcoming = 0;
    live.forEach(row => {
        let date = row.next;
        for (let i = 0; i < 400 && date <= limit; i++) {
            if (row.item.endDate && date > row.item.endDate) break;
            upcoming += Number(row.item.amount) || 0;
            date = this.nextOccurrence(row.item, date);
        }
    });
    if (headline) {
        headline.textContent = `About ${money(Math.round(monthly))} a month. ${money(upcoming)} to pay in the next 30 days.`;
    }

    const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
    const repeats = item => {
        const start = dayDate(item.startDate);
        if (item.frequency === 'monthly') return `Monthly on the ${ordinal(Number(item.dayOfMonth) || start.getDate())}`;
        if (item.frequency === 'weekly') return `Every ${start.toLocaleDateString('en-US', { weekday: 'long' })}`;
        if (item.frequency === 'yearly') return `Yearly on ${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
        return 'Every day';
    };

    const row = ({ item, next, days, ended }) => {
        const date = dayDate(next);
        const when = ended ? 'Ended' : days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} late`
            : days === 0 ? 'Due today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
        const state = ended ? 'ended' : days < 0 ? 'late' : days <= 3 ? 'soon' : 'later';
        const name = this.escapeHtml(item.description);
        const category = this.categories[this.getValidCategory(item.category)];
        const method = this.paymentMethods[this.getValidPaymentMethod(item.paymentMethod)];
        const tool = (action, icon, label) =>
            `<button type="button" class="rc-tool" data-action="${action}" data-id="${item.id}" title="${label}" aria-label="${label} ${name}"><i class="fas ${icon}"></i></button>`;
        return `<li class="rc-row is-${state}">
            <div class="rc-date" aria-hidden="true">${ended ? '<i class="fas fa-flag-checkered"></i>' :
                `<strong>${date.getDate()}</strong><span>${date.toLocaleDateString('en-US', { month: 'short' })}</span>`}</div>
            <div class="rc-main">
                <h3>${name}</h3>
                <p>${repeats(item)}, ${method.name}</p>
                <p>${category.name}${item.autoAdd ? '. Adds itself when due' : ''}</p>
            </div>
            <div class="rc-money"><strong>${money(item.amount)}</strong><span>${when}</span></div>
            <div class="rc-actions">
                ${ended ? '' : `<button type="button" class="rc-pay" data-action="pay" data-id="${item.id}">Mark paid</button>`}
                ${tool('edit', 'fa-pen', 'Edit')}${tool('delete', 'fa-trash', 'Delete')}
            </div>
        </li>`;
    };

    const section = (title, rows) => rows.length ? `<h2 class="rc-section">${title}</h2><ul class="rc-list">${rows.map(row).join('')}</ul>` : '';
    container.innerHTML =
        section('Due now', live.filter(r => r.days <= 0)) +
        section('Coming up', live.filter(r => r.days > 0)) +
        section('Ended', items.filter(r => r.ended));
};

EnhancedExpenseTracker.prototype.bindRecurringEvents = function(container) {
    container.onclick = event => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        const id = Number(button.dataset.id);
        const action = button.dataset.action;
        if (action === 'idea') this.openAddRecurringModal({ description: button.dataset.name, category: button.dataset.category });
        if (action === 'pay') this.addRecurringExpenseNow(id);
        if (action === 'edit') this.openEditRecurringModal(id);
        if (action === 'delete') this.deleteRecurringExpense(id);
    };
};

EnhancedExpenseTracker.prototype.showRecurringForm = function(values, editing) {
    const field = id => document.getElementById(id);
    if (!field('recurringForm')) return;
    field('recurringForm').reset();
    field('recurringModalTitle').textContent = editing ? 'Edit recurring payment' : 'New recurring payment';
    field('recurringSubmitBtnText').textContent = editing ? 'Save changes' : 'Add payment';
    field('editingRecurringId').value = editing ? values.id : '';
    field('recurringDescription').value = values.description || '';
    field('recurringAmount').value = values.amount || '';
    field('recurringCategory').value = values.category || '';
    field('recurringPaymentMethod').value = values.paymentMethod || 'cash';
    field('recurringFrequency').value = values.frequency || 'monthly';
    field('recurringStartDate').value = values.startDate || localDate();
    field('recurringEndDate').value = values.endDate || '';
    field('recurringDayOfMonth').value = values.dayOfMonth || '';
    field('recurringAutoAdd').checked = values.autoAdd !== false;

    const frequency = field('recurringFrequency');
    const showDay = () => field('recurringDayOfMonth').parentElement.style.display = frequency.value === 'monthly' ? 'flex' : 'none';
    frequency.onchange = showDay;
    showDay();
    field('recurringModal').classList.add('active');
};

EnhancedExpenseTracker.prototype.openAddRecurringModal = function(preset = {}) {
    this.editingRecurringId = null;
    this.showRecurringForm(preset, false);
};

EnhancedExpenseTracker.prototype.openEditRecurringModal = function(id) {
    const item = this.recurringExpenses.find(r => r.id === id);
    if (!item) return;
    this.editingRecurringId = id;
    this.showRecurringForm(item, true);
};

EnhancedExpenseTracker.prototype.closeRecurringModal = function() {
    document.getElementById('recurringModal')?.classList.remove('active');
    this.editingRecurringId = null;
};

EnhancedExpenseTracker.prototype.saveRecurringExpense = function() {
    const value = id => document.getElementById(id).value;
    const data = {
        description: value('recurringDescription').trim(),
        amount: parseFloat(value('recurringAmount')),
        category: value('recurringCategory'),
        paymentMethod: value('recurringPaymentMethod'),
        frequency: value('recurringFrequency'),
        startDate: value('recurringStartDate'),
        endDate: value('recurringEndDate') || null,
        dayOfMonth: value('recurringFrequency') === 'monthly' ? value('recurringDayOfMonth') || null : null,
        autoAdd: document.getElementById('recurringAutoAdd').checked
    };
    if (!data.description || !(data.amount > 0) || !data.category || !data.paymentMethod || !data.frequency || !data.startDate) {
        alert('Please fill in all required fields.');
        return;
    }

    const existing = this.recurringExpenses.find(r => r.id === this.editingRecurringId);
    const rescheduled = !existing || ['frequency', 'startDate', 'dayOfMonth']
        .some(key => String(existing[key] ?? '') !== String(data[key] ?? ''));
    const item = existing || { id: Date.now(), status: 'active', lastAdded: null };
    Object.assign(item, data);
    if (rescheduled) {
        // Count from today: past dates are not back-filled
        const yesterday = shiftDay(localDate(), -1);
        const after = item.lastAdded > yesterday ? item.lastAdded : yesterday;
        item.nextDueDate = this.nextOccurrence(item, after);
        item.schedule = RECURRING_SCHEDULE;
    }
    if (!existing) this.recurringExpenses.push(item);

    this.closeRecurringModal();
    const added = this.addDueRecurring();
    this.saveAllData();
    this.renderAll();
    this.renderRecurringExpenses();
    this.announceRecurring(added);
};

EnhancedExpenseTracker.prototype.addRecurringExpenseNow = function(id) {
    const item = this.recurringExpenses.find(r => r.id === id);
    if (!item) return;
    const before = JSON.stringify(item);
    const payment = this.recurringPayment(item, localDate(), 'added manually');
    this.expenses.unshift(payment);
    item.lastAdded = payment.date;
    item.nextDueDate = this.nextOccurrence(item, item.nextDueDate || payment.date);
    item.schedule = RECURRING_SCHEDULE;

    const refresh = () => { this.saveAllData(); this.renderAll(); this.renderRecurringExpenses(); };
    refresh();
    this.showUndo(`Paid "${item.description}"`, () => {
        this.expenses = this.expenses.filter(e => e.id !== payment.id);
        const index = this.recurringExpenses.findIndex(r => r.id === id);
        if (index !== -1) this.recurringExpenses[index] = JSON.parse(before);
        refresh();
    });
};

EnhancedExpenseTracker.prototype.deleteRecurringExpense = function(id) {
    const index = this.recurringExpenses.findIndex(r => r.id === id);
    if (index === -1) return;
    const [removed] = this.recurringExpenses.splice(index, 1);
    this.saveAllData();
    this.renderRecurringExpenses();
    this.showUndo(`Deleted "${removed.description}"`, () => {
        this.recurringExpenses.splice(index, 0, removed);
        this.saveAllData();
        this.renderRecurringExpenses();
    });
};
