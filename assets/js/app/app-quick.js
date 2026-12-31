// app-quick.js — Add an expense in two taps: the + button, then a usual item,
// or an amount and then a category.
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

    // What you buy most in the last 90 days, at the price last paid
    EET.usualExpenses = function () {
        const today = localDate();
        const from = shiftDay(today, -90);
        const groups = new Map();
        this.expenses
            .filter(e => e.date >= from && e.date <= today && e.amount > 0 && String(e.description || '').trim())
            .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
            .forEach(e => {
                const description = String(e.description).trim();
                const category = this.getValidCategory(e.category);
                const key = `${description.toLowerCase()}|${category}`;
                const group = groups.get(key);
                if (group) group.count++;
                else groups.set(key, { description, category, amount: e.amount, paymentMethod: e.paymentMethod || 'cash', count: 1, last: e.date });
            });
        return [...groups.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, 6);
    };

    EET.recordQuickExpense = function ({ description, amount, category, paymentMethod }) {
        let id = Date.now();
        while (this.expenses.some(e => e.id === id)) id++;
        const expense = { id, description, amount, category, date: localDate(), paymentMethod, notes: '', timestamp: new Date().toISOString() };
        this.expenses.unshift(expense);
        this.saveAllData();
        this.renderAll();
        this.showUndo(`Added ${this.formatAmount(amount)} for ${description}`, () => {
            this.expenses = this.expenses.filter(e => e.id !== id);
            this.saveAllData();
            this.renderAll();
        });
    };

    EET.openQuickAdd = function () {
        if (!this.cloudReady) return;
        document.getElementById('quickModal')?.remove();
        const usual = this.usualExpenses();
        const payment = this.expenses[0]?.paymentMethod || 'cash';
        const modal = document.createElement('div');
        modal.className = 'modal active money-modal';
        modal.id = 'quickModal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title">Quick add</h2>
                    <button type="button" class="close-btn" data-close aria-label="Close"><i class="fas fa-times"></i></button>
                </div>
                ${usual.length ? `<h3 class="qa-label">Your usual, saved with one tap</h3>
                <div class="qa-usual">${usual.map((u, i) => `
                    <button type="button" data-usual="${i}"><span aria-hidden="true">${this.categories[u.category].icon}</span><b>${esc(u.description)}</b><small>${this.formatAmount(u.amount)}</small></button>`).join('')}
                </div>` : ''}
                <h3 class="qa-label">${usual.length ? 'Something else' : 'Type the amount, then tap a category'}</h3>
                <div class="qa-inputs">
                    <input class="form-input" id="qaAmount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Amount" aria-label="Amount">
                    <input class="form-input" id="qaWhat" type="text" maxlength="120" placeholder="Note (optional)" aria-label="Description, optional">
                </div>
                <p class="mf-error" role="alert" hidden>Type an amount first.</p>
                <div class="qa-cats">${Object.entries(this.categories).map(([key, c]) => `
                    <button type="button" data-cat="${key}"><span aria-hidden="true">${c.icon}</span>${c.name}</button>`).join('')}
                </div>
                <div class="qa-links">
                    <button type="button" class="qa-full" data-full>Set date, payment method or receipt</button>
                    <button type="button" class="qa-full" data-split>Split a bill with friends</button>
                </div>
            </div>`;
        let done = false; // one dialog records one expense
        const save = expense => {
            if (done) return;
            done = true;
            modal.remove();
            this.recordQuickExpense(expense);
        };
        modal.addEventListener('click', event => {
            if (event.target === modal || event.target.closest('[data-close]')) return modal.remove();
            const item = event.target.closest('[data-usual]');
            if (item) return save(usual[Number(item.dataset.usual)]);
            if (event.target.closest('[data-full]')) { modal.remove(); return this.openAddModal(); }
            if (event.target.closest('[data-split]')) { modal.remove(); return this.openSplitForm(); }
            const chip = event.target.closest('[data-cat]');
            if (!chip) return;
            const input = modal.querySelector('#qaAmount');
            const amount = Finance.money(Finance.cents(input.value));
            if (!(amount > 0) || amount > 1e12) {
                modal.querySelector('.mf-error').hidden = false;
                return input.focus();
            }
            const category = chip.dataset.cat;
            save({ amount, category, paymentMethod: payment, description: modal.querySelector('#qaWhat').value.trim() || this.categories[category].name });
        });
        document.body.appendChild(modal);
        if (!usual.length) setTimeout(() => modal.querySelector('#qaAmount').focus(), 80);
    };

    document.addEventListener('DOMContentLoaded', () => {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'quickFab';
        button.setAttribute('aria-label', 'Quick add an expense');
        button.title = 'Quick add';
        button.innerHTML = '<i class="fas fa-plus" aria-hidden="true"></i>';
        button.addEventListener('click', () => window.tracker?.openQuickAdd());
        document.body.appendChild(button);
        document.getElementById('quickAddBtn')?.addEventListener('click', () => window.tracker?.openQuickAdd());
    });
})();
