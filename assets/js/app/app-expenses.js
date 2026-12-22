// app-expenses.js — Expense CRUD, filters, rendering, stats

EnhancedExpenseTracker.prototype.openModal = function() {
    const modal = document.getElementById('expenseModal');
    if (modal) modal.classList.add('active');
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
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];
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
    
    if (!expenseData.description || !expenseData.amount || !expenseData.category || 
        !expenseData.date || !expenseData.paymentMethod) {
        alert('Please fill in all required fields.');
        return;
    }
    
    const merchant = expenseData.description.toLowerCase().split(' ')[0];
    if (!this.merchantHistory[merchant]) {
        this.merchantHistory[merchant] = {
            frequency: 0,
            amounts: [],
            categories: {},
            paymentMethods: {},
            lastVisit: ''
        };
    }
    
    const history = this.merchantHistory[merchant];
    history.frequency++;
    history.amounts.push(expenseData.amount);
    history.categories[expenseData.category] = (history.categories[expenseData.category] || 0) + 1;
    history.paymentMethods[expenseData.paymentMethod] = (history.paymentMethods[expenseData.paymentMethod] || 0) + 1;
    history.lastVisit = expenseData.date;
    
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
    if (!confirm('Are you sure you want to delete this expense? This action cannot be undone.')) {
        return;
    }
    
    this.expenses = this.expenses.filter(exp => exp.id !== id);
    this.saveAllData();
    this.renderAll();
};

EnhancedExpenseTracker.prototype.applyFilters = function() {
    console.log('Applying filters...', this.filters);
    
    let filtered = [...this.expenses];
    
    // Apply quick filter (today, week, month, year, all)
    if (this.filters.quickFilter && this.filters.quickFilter !== 'all') {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        
        filtered = filtered.filter(exp => {
            const expDate = new Date(exp.date);
            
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
    
    // Apply date range filter
    if (this.filters.dateFrom) {
        filtered = filtered.filter(exp => exp.date >= this.filters.dateFrom);
    }
    if (this.filters.dateTo) {
        filtered = filtered.filter(exp => exp.date <= this.filters.dateTo);
    }
    
    // Apply category filter
    if (this.filters.category) {
        filtered = filtered.filter(exp => exp.category === this.filters.category);
    }
    
    // Apply payment method filter
    if (this.filters.payment) {
        filtered = filtered.filter(exp => exp.paymentMethod === this.filters.payment);
    }
    
    // Apply search filter
    if (this.filters.search) {
        const searchLower = this.filters.search.toLowerCase();
        filtered = filtered.filter(exp => 
            exp.description.toLowerCase().includes(searchLower) ||
            (exp.notes && exp.notes.toLowerCase().includes(searchLower))
        );
    }
    
    // Apply sorting
    switch(this.filters.sort) {
        case 'newest':
            filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
            break;
        case 'oldest':
            filtered.sort((a, b) => new Date(a.date) - new Date(b.date));
            break;
        case 'highest':
            filtered.sort((a, b) => b.amount - a.amount);
            break;
        case 'lowest':
            filtered.sort((a, b) => a.amount - b.amount);
            break;
        default:
            filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
    }
    
    this.filteredExpenses = filtered;
    console.log('Filtered expenses count:', this.filteredExpenses.length);
    this.renderExpenses();
};

EnhancedExpenseTracker.prototype.clearFilters = function() {
    console.log('Clearing all filters...');
    
    this.filters = {
        search: '',
        category: '',
        payment: '',
        dateFrom: '',
        dateTo: '',
        sort: 'newest',
        quickFilter: 'all'
    };
    
    // Reset UI elements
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
    
    // Reset quick filter buttons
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
    const expenseCountBadge = document.getElementById('expenseCountBadge');
    if (expenseCountBadge) expenseCountBadge.textContent = this.expenses.length;
    
    this.generateAnomalyAlerts();
    this.calculateFinancialHealthScore();
};

EnhancedExpenseTracker.prototype.renderDashboardSidebar = function() {
    const recentExpenses = [...this.expenses]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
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
            const formattedDate = new Date(expense.date).toLocaleDateString('en-US', {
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
            .filter(exp => new Date(exp.date) >= startOfWeek)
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
                <div class="quick-stat-value">₨0.00</div>
            </div>
            <div class="quick-stat">
                <div class="quick-stat-label">This Week</div>
                <div class="quick-stat-value">₨0.00</div>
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
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">
                    <i class="fas fa-receipt"></i>
                </div>
                <p>No expenses found matching your filters</p>
                <p style="font-size: 14px; margin-top: 10px;">Try adjusting your search criteria or add a new expense</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = this.filteredExpenses.map(expense => {
        const category = this.categories[expense.category];
        const payment = this.paymentMethods[expense.paymentMethod];
        const formattedDate = new Date(expense.date).toLocaleDateString('en-US', { 
            month: 'short', 
            day: 'numeric', 
            year: 'numeric' 
        });
        
        const hasReceipt = expense.receiptImage;
        
        return `
            <div class="expense-item slide-up">
                <div class="expense-icon" style="background: ${category.color}20; color: ${category.color};">
                    ${category.icon}
                </div>
                <div class="expense-details">
                    <div class="expense-description">${this.escapeHtml(expense.description)}</div>
                    <div class="expense-meta">
                        <div class="expense-date">
                            <i class="far fa-calendar"></i> ${formattedDate}
                        </div>
                        <div class="expense-payment">
                            <i class="far fa-credit-card"></i> ${payment.icon} ${payment.name}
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
                    <button class="icon-btn edit" onclick="tracker.openEditModal(${expense.id})" title="Edit expense">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="icon-btn delete" onclick="tracker.deleteExpense(${expense.id})" title="Delete expense">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
};

EnhancedExpenseTracker.prototype.viewReceipt = function(expenseId) {
    const expense = this.expenses.find(exp => exp.id === expenseId);
    if (!expense || !expense.receiptImage) {
        alert('No receipt available for this expense.');
        return;
    }
    
    const receiptWindow = window.open();
    receiptWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Receipt - ${expense.description}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; text-align: center; }
                img { max-width: 100%; height: auto; border: 1px solid #ddd; border-radius: 8px; }
                .info { margin-top: 20px; text-align: left; max-width: 500px; margin: 20px auto; }
                .info-item { margin-bottom: 10px; }
            </style>
        </head>
        <body>
            <h2>Receipt: ${this.escapeHtml(expense.description)}</h2>
            <img src="${expense.receiptImage}" alt="Receipt">
            <div class="info">
                <div class="info-item"><strong>Date:</strong> ${expense.date}</div>
                <div class="info-item"><strong>Amount:</strong> ${this.formatAmount(expense.amount)}</div>
                <div class="info-item"><strong>Category:</strong> ${this.categories[expense.category].name}</div>
                ${expense.ocrData ? `
                    <div class="info-item"><strong>OCR Confidence:</strong> ${expense.ocrData.confidence}%</div>
                    ${expense.ocrData.merchant ? `<div class="info-item"><strong>Merchant:</strong> ${expense.ocrData.merchant}</div>` : ''}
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
            const expDate = new Date(exp.date);
            return expDate.getMonth() === currentMonth && 
                   expDate.getFullYear() === currentYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    
    const lastMonthExpenses = this.expenses
        .filter(exp => {
            const expDate = new Date(exp.date);
            return expDate.getMonth() === lastMonth && 
                   expDate.getFullYear() === lastMonthYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const monthChange = lastMonthExpenses > 0 ? 
        ((monthExpenses - lastMonthExpenses) / lastMonthExpenses * 100).toFixed(1) : 0;
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentExpenses = this.expenses.filter(exp => {
        const expDate = new Date(exp.date);
        return expDate >= thirtyDaysAgo;
    });
    
    const dailyAverage = recentExpenses.length > 0 ? 
        recentExpenses.reduce((sum, exp) => sum + exp.amount, 0) / 30 : 0;
    
    let lastTransaction = 'No expenses yet';
    if (this.expenses.length > 0) {
        const sorted = [...this.expenses].sort((a, b) => new Date(b.date) - new Date(a.date));
        const lastDate = new Date(sorted[0].date);
        const today = new Date();
        const diffTime = Math.abs(today - lastDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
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
    
    const balanceChange = document.getElementById('balanceChange');
    if (balanceChange) {
        if (monthChange > 0) {
            balanceChange.className = 'stat-change negative';
            balanceChange.innerHTML = `<i class="fas fa-arrow-up"></i> ${monthChange}% vs last month`;
        } else if (monthChange < 0) {
            balanceChange.className = 'stat-change positive';
            balanceChange.innerHTML = `<i class="fas fa-arrow-down"></i> ${Math.abs(monthChange)}% vs last month`;
        } else {
            balanceChange.className = 'stat-change';
            balanceChange.innerHTML = `<i class="fas fa-minus"></i> No change vs last month`;
        }
    }
    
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