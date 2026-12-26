// app-expenses.js — Expense CRUD, filters, rendering, stats

EnhancedExpenseTracker.prototype.openModal = function() {
    const modal = document.getElementById('expenseModal');
    if (modal) modal.classList.add('active');
    this.renderCategoryChips();
    if (!this.editingId) setTimeout(() => document.getElementById('amount')?.focus(), 100);
};

// Tap-to-pick category buttons that drive the (hidden) select
EnhancedExpenseTracker.prototype.renderCategoryChips = function() {
    const container = document.getElementById('categoryChips');
    const select = document.getElementById('category');
    if (!container || !select) return;
    container.innerHTML = Object.entries(this.categories).map(([key, category]) => `
        <button type="button" data-category="${key}" aria-pressed="${select.value === key}">
            <span aria-hidden="true">${category.icon}</span>${category.name}
        </button>`).join('');
    container.onclick = event => {
        const chip = event.target.closest('button');
        if (!chip) return;
        select.value = chip.dataset.category;
        this.syncCategoryChips();
    };
};

EnhancedExpenseTracker.prototype.syncCategoryChips = function() {
    const select = document.getElementById('category');
    document.querySelectorAll('#categoryChips button').forEach(chip =>
        chip.setAttribute('aria-pressed', String(chip.dataset.category === select.value)));
};

EnhancedExpenseTracker.prototype.closeModal = function() {
    const modal = document.getElementById('expenseModal');
    if (modal) modal.classList.remove('active');
    this.editingId = null;
    this.currentReceiptImage = null;
    this.currentOCRData = null;
    const form = document.getElementById('expenseForm');
    if (form) form.reset();
};

EnhancedExpenseTracker.prototype.openAddModal = function() {
    this.editingId = null;
    const modalTitle = document.getElementById('modalTitle');
    if (modalTitle) modalTitle.textContent = 'Add New Expense';
    const submitBtnText = document.getElementById('submitBtnText');
    if (submitBtnText) submitBtnText.textContent = 'Add Expense';
    const form = document.getElementById('expenseForm');
    if (form) form.reset();
    const dateInput = document.getElementById('date');
    if (dateInput) dateInput.value = localDate();
    // Start with the payment method used last time
    const payment = document.getElementById('paymentMethod');
    if (payment) payment.value = this.expenses[0]?.paymentMethod || 'cash';
    this.openModal();
};

EnhancedExpenseTracker.prototype.openEditModal = function(id) {
    const expense = this.expenses.find(exp => exp.id === id);
    if (!expense) return;
    
    this.editingId = id;
    const modalTitle = document.getElementById('modalTitle');
    if (modalTitle) modalTitle.textContent = 'Edit Expense';
    const submitBtnText = document.getElementById('submitBtnText');
    if (submitBtnText) submitBtnText.textContent = 'Update Expense';
    const editingIdInput = document.getElementById('editingExpenseId');
    if (editingIdInput) editingIdInput.value = id;
    const descriptionInput = document.getElementById('description');
    if (descriptionInput) descriptionInput.value = expense.description;
    const amountInput = document.getElementById('amount');
    if (amountInput) amountInput.value = expense.amount;
    const categorySelect = document.getElementById('category');
    if (categorySelect) categorySelect.value = expense.category;
    const dateInput = document.getElementById('date');
    if (dateInput) dateInput.value = expense.date;
    const paymentMethodSelect = document.getElementById('paymentMethod');
    if (paymentMethodSelect) paymentMethodSelect.value = expense.paymentMethod;
    const notesTextarea = document.getElementById('notes');
    if (notesTextarea) notesTextarea.value = expense.notes || '';
    this.openModal();
};

EnhancedExpenseTracker.prototype.saveExpense = function() {
    const expenseData = {
        description: document.getElementById('description').value.trim(),
        amount: parseFloat(document.getElementById('amount').value),
        category: document.getElementById('category').value,
        date: document.getElementById('date').value,
        paymentMethod: document.getElementById('paymentMethod').value,
        notes: document.getElementById('notes').value.trim(),
        timestamp: new Date().toISOString()
    };
    
    if (this.currentReceiptImage) {
        expenseData.receiptImage = this.currentReceiptImage;
        expenseData.ocrData = this.currentOCRData;
    }
    
    if (!expenseData.description || !(expenseData.amount > 0) || !expenseData.category || 
        !expenseData.date || !expenseData.paymentMethod) {
        alert('Please fill in all required fields.');
        return;
    }
    
    if (this.editingId) {
        const index = this.expenses.findIndex(exp => exp.id === this.editingId);
        if (index !== -1) {
            this.expenses[index] = { ...this.expenses[index], ...expenseData };
        }
    } else {
        const expense = {
            id: Date.now(),
            ...expenseData
        };
        this.expenses.unshift(expense);
    }
    
    this.saveAllData();
    this.renderAll();
    this.closeModal();
    
    this.currentReceiptImage = null;
    this.currentOCRData = null;
};

EnhancedExpenseTracker.prototype.deleteExpense = function(id) {
    const index = this.expenses.findIndex(exp => exp.id === id);
    if (index === -1) return;
    const [removed] = this.expenses.splice(index, 1);
    this.saveAllData();
    this.renderAll();
    this.showUndo(`Deleted "${removed.description}"`, () => {
        this.expenses.splice(index, 0, removed);
        this.saveAllData();
        this.renderAll();
    });
};

EnhancedExpenseTracker.prototype.showUndo = function(message, undo) {
    document.getElementById('undoToast')?.remove();
    const toast = document.createElement('div');
    toast.id = 'undoToast';
    toast.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = message;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Undo';
    button.onclick = () => { toast.remove(); undo(); };
    toast.append(text, button);
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 7000);
};

// Spending by category for the current month; click a row to filter the list
EnhancedExpenseTracker.prototype.renderCategoryBreakdown = function() {
    const container = document.getElementById('categoryBreakdown');
    if (!container) return;
    const month = localDate().slice(0, 7);
    const totals = {};
    this.expenses
        .filter(exp => String(exp.date).slice(0, 7) === month)
        .forEach(exp => totals[exp.category] = (totals[exp.category] || 0) + exp.amount);
    const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((sum, row) => sum + row[1], 0);
    if (!rows.length) {
        container.innerHTML = '<p class="card-note">Your categories will show here after your first expense this month.</p>';
        return;
    }
    container.innerHTML = rows.map(([key, amount]) => {
        const category = this.categories[key] || this.categories.other;
        return `
            <button type="button" class="cat-row" onclick="tracker.filterByCategory('${this.categories[key] ? key : 'other'}')"
                aria-pressed="${this.filters.category === key}">
                <span>${category.icon} ${category.name}</span>
                <span class="cat-amount">${this.formatAmount(amount)}<small>${Math.round(amount / total * 100)}%</small></span>
                <span class="cat-bar"><span style="width: ${amount / rows[0][1] * 100}%; background: ${category.color}"></span></span>
            </button>`;
    }).join('');
};

EnhancedExpenseTracker.prototype.filterByCategory = function(category) {
    const next = this.filters.category === category ? '' : category;
    // Show the same month the breakdown is based on
    this.filters.category = next;
    this.filters.quickFilter = next ? 'month' : 'all';
    const select = document.getElementById('categoryFilter');
    if (select) select.value = next;
    document.querySelectorAll('.quick-filter-btn').forEach(btn =>
        btn.classList.toggle('active', btn.dataset.filter === this.filters.quickFilter));
    this.applyFilters();
    this.renderCategoryBreakdown();
};

EnhancedExpenseTracker.prototype.dayLabel = function(date) {
    const days = Math.round((new Date(`${localDate()}T00:00:00`) - new Date(`${date}T00:00:00`)) / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    const value = new Date(`${date}T00:00:00`);
    if (Number.isNaN(value.getTime())) return 'No date';
    const options = { weekday: 'short', month: 'short', day: 'numeric' };
    if (value.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
    return value.toLocaleDateString('en-US', options);
};

EnhancedExpenseTracker.prototype.applyFilters = function() {
    let filtered = [...this.expenses];
    
    if (this.filters.quickFilter !== 'all') {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        
        filtered = filtered.filter(exp => {
            const expDate = expenseDay(exp.date);
            
            switch(this.filters.quickFilter) {
                case 'today':
                    return expDate >= today;
                case 'week':
                    const weekAgo = new Date(today);
                    weekAgo.setDate(weekAgo.getDate() - 7);
                    return expDate >= weekAgo;
                case 'month':
                    return expDate.getMonth() === now.getMonth() && 
                           expDate.getFullYear() === now.getFullYear();
                case 'year':
                    return expDate.getFullYear() === now.getFullYear();
                default:
                    return true;
            }
        });
    }
    
    if (this.filters.dateFrom) {
        filtered = filtered.filter(exp => exp.date >= this.filters.dateFrom);
    }
    if (this.filters.dateTo) {
        filtered = filtered.filter(exp => exp.date <= this.filters.dateTo);
    }
    
    if (this.filters.category) {
        filtered = filtered.filter(exp => exp.category === this.filters.category);
    }
    
    if (this.filters.payment) {
        filtered = filtered.filter(exp => exp.paymentMethod === this.filters.payment);
    }
    
    if (this.filters.search) {
        filtered = filtered.filter(exp => 
            exp.description.toLowerCase().includes(this.filters.search) ||
            (exp.notes && exp.notes.toLowerCase().includes(this.filters.search))
        );
    }
    
    switch(this.filters.sort) {
        case 'newest':
            filtered.sort((a, b) => expenseDay(b.date) - expenseDay(a.date));
            break;
        case 'oldest':
            filtered.sort((a, b) => expenseDay(a.date) - expenseDay(b.date));
            break;
        case 'highest':
            filtered.sort((a, b) => b.amount - a.amount);
            break;
        case 'lowest':
            filtered.sort((a, b) => a.amount - b.amount);
            break;
    }
    
    this.filteredExpenses = filtered;
    this.renderExpenses();
};

EnhancedExpenseTracker.prototype.clearFilters = function() {
    this.filters = {
        search: '',
        category: '',
        payment: '',
        dateFrom: '',
        dateTo: '',
        sort: 'newest',
        quickFilter: 'all'
    };
    
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
    const categoryFilter = document.getElementById('categoryFilter');
    if (categoryFilter) categoryFilter.value = '';
    const paymentFilter = document.getElementById('paymentFilter');
    if (paymentFilter) paymentFilter.value = '';
    const dateFrom = document.getElementById('dateFrom');
    if (dateFrom) dateFrom.value = '';
    const dateTo = document.getElementById('dateTo');
    if (dateTo) dateTo.value = '';
    const sortOrder = document.getElementById('sortOrder');
    if (sortOrder) sortOrder.value = 'newest';
    
    document.querySelectorAll('.quick-filter-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.filter === 'all') {
            btn.classList.add('active');
        }
    });
    
    this.applyFilters();
};

EnhancedExpenseTracker.prototype.renderAll = function() {
    this.applyFilters();
    this.renderStats();
    this.updateBudgetDisplay();
    this.renderDashboardSidebar();
    this.renderCategoryBreakdown();
    const expenseCountBadge = document.getElementById('expenseCountBadge');
    if (expenseCountBadge) expenseCountBadge.textContent = this.expenses.length;
    
    this.generateAnomalyAlerts();
    this.calculateFinancialHealthScore();
};

EnhancedExpenseTracker.prototype.renderDashboardSidebar = function() {
    const recentExpenses = [...this.expenses]
        .sort((a, b) => expenseDay(b.date) - expenseDay(a.date))
        .slice(0, 12);
    
    const recentContainer = document.getElementById('recentExpenses');
    if (!recentContainer) return;
    
    if (recentExpenses.length === 0) {
        recentContainer.innerHTML = `
            <div class="empty-state" style="padding: 30px;">
                <i class="fas fa-receipt" style="font-size: 40px;"></i>
                <p>No recent expenses</p>
            </div>
        `;
    } else {
        recentContainer.innerHTML = recentExpenses.map(expense => {
            const category = this.categories[expense.category] || this.categories.other;
            const formattedDate = expenseDay(expense.date).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric'
            });

            return `
                <div class="recent-item" onclick="tracker.openEditModal(${expense.id})" role="button" tabindex="0" aria-label="Edit ${this.escapeHtml(expense.description)} expense">
                    <div class="recent-item-main">
                        <span class="recent-category-icon" aria-hidden="true">${category.icon}</span>
                        <div class="recent-copy">
                            <div class="recent-description">${this.escapeHtml(expense.description)}</div>
                            <div class="recent-meta">${category.name} <span aria-hidden="true">·</span> ${formattedDate}</div>
                        </div>
                    </div>
                    <div class="recent-amount" style="color: ${category.color}">
                        ${this.formatAmount(expense.amount)}
                    </div>
                </div>
            `;
        }).join('');
    }
    
    const quickStats = document.getElementById('quickStats');
    if (!quickStats) return;
    
    if (this.expenses.length > 0) {
        const categoryCounts = {};
        this.expenses.forEach(exp => {
            categoryCounts[exp.category] = (categoryCounts[exp.category] || 0) + 1;
        });
        
        const mostUsedCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0];
        
        const paymentCounts = {};
        this.expenses.forEach(exp => {
            paymentCounts[exp.paymentMethod] = (paymentCounts[exp.paymentMethod] || 0) + 1;
        });
        
        const mostUsedPayment = Object.entries(paymentCounts).sort((a, b) => b[1] - a[1])[0];
        
        const total = this.expenses.reduce((sum, exp) => sum + exp.amount, 0);
        const avgPerExpense = total / this.expenses.length;
        
        const now = new Date();
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        startOfWeek.setHours(0, 0, 0, 0);
        
        const thisWeekTotal = this.expenses
            .filter(exp => expenseDay(exp.date) >= startOfWeek)
            .reduce((sum, exp) => sum + exp.amount, 0);
        
        quickStats.innerHTML = `
            <div class="quick-stat">
                <div class="quick-stat-label">Avg per Expense</div>
                <div class="quick-stat-value">${this.formatAmount(avgPerExpense)}</div>
            </div>
            <div class="quick-stat">
                <div class="quick-stat-label">This Week</div>
                <div class="quick-stat-value">${this.formatAmount(thisWeekTotal)}</div>
            </div>
            <div class="quick-stat">
                <div class="quick-stat-label">Top Category</div>
                <div class="quick-stat-value">${mostUsedCategory ? this.categories[mostUsedCategory[0]].name.substring(0, 10) : '-'}</div>
            </div>
            <div class="quick-stat">
                <div class="quick-stat-label">Top Payment</div>
                <div class="quick-stat-value">${mostUsedPayment ? this.paymentMethods[mostUsedPayment[0]].name.substring(0, 10) : '-'}</div>
            </div>
        `;
    } else {
        quickStats.innerHTML = `
            <div class="quick-stat">
                <div class="quick-stat-label">Avg per Expense</div>
                <div class="quick-stat-value">${this.formatAmount(0)}</div>
            </div>
            <div class="quick-stat">
                <div class="quick-stat-label">This Week</div>
                <div class="quick-stat-value">${this.formatAmount(0)}</div>
            </div>
            <div class="quick-stat">
                <div class="quick-stat-label">Top Category</div>
                <div class="quick-stat-value">-</div>
            </div>
            <div class="quick-stat">
                <div class="quick-stat-label">Top Payment</div>
                <div class="quick-stat-value">-</div>
            </div>
        `;
    }
};

EnhancedExpenseTracker.prototype.renderExpenses = function() {
    const container = document.getElementById('expensesList');
    const resultsInfo = document.getElementById('resultsInfo');
    
    if (!container || !resultsInfo) return;
    
    const totalAmount = this.filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    resultsInfo.innerHTML = `
        <span>Showing ${this.filteredExpenses.length} expense${this.filteredExpenses.length !== 1 ? 's' : ''}</span>
        <span>Total: ${this.formatAmount(totalAmount)}</span>
    `;
    
    if (this.filteredExpenses.length === 0) {
        const isNew = this.expenses.length === 0;
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon"><i class="fas fa-receipt"></i></div>
                <p>${isNew ? 'No expenses yet' : 'No expenses match your search or filters'}</p>
                <button type="button" class="btn btn-primary" onclick="${isNew ? 'tracker.openAddModal()' : 'tracker.clearFilters()'}">
                    ${isNew ? 'Add your first expense' : 'Show all expenses'}
                </button>
            </div>
        `;
        return;
    }

    // Draw long lists a page at a time; changing a filter starts again from the top
    const signature = JSON.stringify(this.filters);
    if (signature !== this.listSignature) {
        this.listSignature = signature;
        this.listLimit = 100;
    }
    const shown = this.filteredExpenses.slice(0, this.listLimit);
    const dayTotals = new Map();
    this.filteredExpenses.forEach(exp => dayTotals.set(exp.date, (dayTotals.get(exp.date) || 0) + exp.amount));

    const byDate = this.filters.sort === 'newest' || this.filters.sort === 'oldest';
    let lastDate = null;
    const heading = expense => {
        if (!byDate || expense.date === lastDate) return '';
        lastDate = expense.date;
        return `<h3 class="day-heading"><span>${this.dayLabel(expense.date)}</span><span>${this.formatAmount(dayTotals.get(expense.date))}</span></h3>`;
    };
    
    container.innerHTML = shown.map(expense => {
        const category = this.categories[expense.category];
        const payment = this.paymentMethods[expense.paymentMethod];
        const formattedDate = expenseDay(expense.date).toLocaleDateString('en-US', { 
            month: 'short', 
            day: 'numeric', 
            year: 'numeric' 
        });
        
        const hasReceipt = expense.receiptImage;
        
        return `${heading(expense)}
            <div class="expense-item">
                <div class="expense-icon" style="background: ${category.color}20; color: ${category.color};">
                    ${category.icon}
                </div>
                <div class="expense-details">
                    <div class="expense-description">${this.escapeHtml(expense.description)}</div>
                    <div class="expense-meta">
                        ${byDate ? '' : `<div class="expense-date">${formattedDate}</div>`}
                        <div class="expense-category">${category.name}</div>
                        <div class="expense-payment">
                            ${payment.name}
                        </div>
                        ${hasReceipt ? `
                            <div class="expense-receipt" style="color: var(--accent-1);">
                                <i class="fas fa-receipt"></i> Has receipt
                            </div>
                        ` : ''}
                        ${expense.notes ? `
                            <div class="expense-notes">
                                <i class="far fa-sticky-note"></i> ${this.escapeHtml(expense.notes.substring(0, 50))}${expense.notes.length > 50 ? '...' : ''}
                            </div>
                        ` : ''}
                    </div>
                </div>
                <div class="expense-amount" style="color: ${category.color}">
                    ${this.formatAmount(expense.amount)}
                </div>
                <div class="expense-actions">
                    ${hasReceipt ? `
                        <button class="icon-btn view-receipt" onclick="tracker.viewReceipt(${expense.id})" title="View receipt">
                            <i class="fas fa-receipt"></i>
                        </button>
                    ` : ''}
                    <button class="icon-btn edit" onclick="tracker.openEditModal(${expense.id})" title="Edit expense" aria-label="Edit expense">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="icon-btn delete" onclick="tracker.deleteExpense(${expense.id})" title="Delete expense" aria-label="Delete expense">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');

    const hidden = this.filteredExpenses.length - shown.length;
    if (hidden > 0) {
        container.insertAdjacentHTML('beforeend',
            `<button type="button" class="btn btn-secondary" data-show-more style="width:100%;justify-content:center">Show ${Math.min(hidden, 100)} more (${hidden} not shown)</button>`);
        container.querySelector('[data-show-more]').onclick = () => {
            this.listLimit += 100;
            this.renderExpenses();
        };
    }
};

EnhancedExpenseTracker.prototype.viewReceipt = function(expenseId) {
    const expense = this.expenses.find(exp => exp.id === expenseId);
    if (!expense || !expense.receiptImage) {
        alert('No receipt available for this expense.');
        return;
    }
    
    const receiptWindow = window.open();
    if (!receiptWindow) {
        alert('Your browser blocked the receipt window. Allow pop-ups for this site and try again.');
        return;
    }
    receiptWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Receipt - ${this.escapeHtml(expense.description)}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; text-align: center; }
                img { max-width: 100%; height: auto; border: 1px solid #ddd; border-radius: 8px; }
                .info { margin-top: 20px; text-align: left; max-width: 500px; margin: 20px auto; }
                .info-item { margin-bottom: 10px; }
            </style>
        </head>
        <body>
            <h2>Receipt: ${this.escapeHtml(expense.description)}</h2>
            <img src="${this.escapeHtml(expense.receiptImage)}" alt="Receipt">
            <div class="info">
                <div class="info-item"><strong>Date:</strong> ${this.escapeHtml(expense.date)}</div>
                <div class="info-item"><strong>Amount:</strong> ${this.formatAmount(expense.amount)}</div>
                <div class="info-item"><strong>Category:</strong> ${this.categories[expense.category].name}</div>
                ${expense.ocrData ? `
                    <div class="info-item"><strong>OCR Confidence:</strong> ${this.escapeHtml(expense.ocrData.confidence)}%</div>
                    ${expense.ocrData.merchant ? `<div class="info-item"><strong>Merchant:</strong> ${this.escapeHtml(expense.ocrData.merchant)}</div>` : ''}
                ` : ''}
            </div>
        </body>
        </html>
    `);
};

EnhancedExpenseTracker.prototype.renderStats = function() {
    const total = this.expenses.reduce((sum, exp) => sum + exp.amount, 0);
    
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    const monthExpenses = this.expenses
        .filter(exp => {
            const expDate = expenseDay(exp.date);
            return expDate.getMonth() === currentMonth && 
                   expDate.getFullYear() === currentYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    
    const lastMonthExpenses = this.expenses
        .filter(exp => {
            const expDate = expenseDay(exp.date);
            return expDate.getMonth() === lastMonth && 
                   expDate.getFullYear() === lastMonthYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const monthChange = lastMonthExpenses > 0 ? 
        ((monthExpenses - lastMonthExpenses) / lastMonthExpenses * 100).toFixed(1) : 0;
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentExpenses = this.expenses.filter(exp => {
        const expDate = expenseDay(exp.date);
        return expDate >= thirtyDaysAgo;
    });
    
    const dailyAverage = recentExpenses.length > 0 ? 
        recentExpenses.reduce((sum, exp) => sum + exp.amount, 0) / 30 : 0;
    
    let lastTransaction = 'No expenses yet';
    if (this.expenses.length > 0) {
        const sorted = [...this.expenses].sort((a, b) => expenseDay(b.date) - expenseDay(a.date));
        const lastDate = expenseDay(sorted[0].date);
        const today = new Date();
        // Compare calendar days, not clock times
        const diffDays = Math.round((new Date(`${localDate(today)}T00:00:00`) - new Date(`${sorted[0].date}T00:00:00`)) / (1000 * 60 * 60 * 24));
        
        if (diffDays === 0) lastTransaction = 'Today';
        else if (diffDays === 1) lastTransaction = 'Yesterday';
        else lastTransaction = `${diffDays} days ago`;
    }
    
    const totalBalance = document.getElementById('totalBalance');
    if (totalBalance) totalBalance.textContent = this.formatAmount(total);
    const monthExpensesEl = document.getElementById('monthExpenses');
    if (monthExpensesEl) monthExpensesEl.textContent = this.formatAmount(monthExpenses);
    const avgPerDay = document.getElementById('avgPerDay');
    if (avgPerDay) avgPerDay.textContent = this.formatAmount(dailyAverage);
    const transactionCount = document.getElementById('transactionCount');
    if (transactionCount) transactionCount.textContent = this.expenses.length;
    const lastTransactionEl = document.getElementById('lastTransaction');
    if (lastTransactionEl) lastTransactionEl.textContent = lastTransaction;
    
    const monthChangeEl = document.getElementById('monthChange');
    if (monthChangeEl) {
        if (monthChange > 0) {
            monthChangeEl.className = 'stat-change negative';
            monthChangeEl.innerHTML = `<i class="fas fa-arrow-up"></i> ${monthChange}% vs last month`;
        } else if (monthChange < 0) {
            monthChangeEl.className = 'stat-change positive';
            monthChangeEl.innerHTML = `<i class="fas fa-arrow-down"></i> ${Math.abs(monthChange)}% vs last month`;
        } else {
            monthChangeEl.className = 'stat-change';
            monthChangeEl.innerHTML = `<i class="fas fa-minus"></i> No change vs last month`;
        }
    }
};