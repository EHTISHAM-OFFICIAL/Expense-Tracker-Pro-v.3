// app-core.js — Class declaration + constructor + data management

// YYYY-MM-DD in the user's own time zone (toISOString() would give the UTC date)
function localDate(date = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// A stored YYYY-MM-DD as local midnight (new Date('YYYY-MM-DD') means UTC midnight,
// which is the previous day west of Greenwich)
function expenseDay(text) {
    return new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00` : text);
}

// Newest first, and oldest first, for records with a YYYY-MM-DD date.
// Comparing the text avoids building two Date objects for every comparison.
const newestFirst = (a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0);
const oldestFirst = (a, b) => newestFirst(b, a);

// Making a formatter is slow, and lists format thousands of values
const formatters = new Map();
function cachedFormat(Kind, options) {
    const key = Kind.name + JSON.stringify(options);
    if (!formatters.has(key)) formatters.set(key, new Kind('en-US', options));
    return formatters.get(key);
}

class EnhancedExpenseTracker {
    constructor() {
        // Initialize properties
        this.expenses = [];
        this.filteredExpenses = [];
        this.recurringExpenses = [];
        this.loans = [];
        this.challenges = [];
        this.merchantHistory = {};
        this.incomes = [];
        this.savingsGoals = [];
        this.savingsTransactions = [];
        this.finance = Finance.clean();
        this.lockedSets = new Set(); // record types the deployed security rules do not allow yet
        this.currency = 'PKR';
        this.theme = 'dark';
        this.budget = 0;
        this.editingId = null;
        this.editingRecurringId = null;
        this.editingLoanId = null;
        this.editingChallengeId = null;
        this.cameraStream = null;
        this.heatmapSize = 'large';
        this.currentReceiptImage = null;
        this.currentOCRData = null;
        this.autoSaveInterval = null;
        
        // Data structures
        this.currencies = {
            PKR: { symbol: '₨', name: 'Pakistani Rupee' },
            USD: { symbol: '$', name: 'US Dollar' },
            EUR: { symbol: '€', name: 'Euro' },
            GBP: { symbol: '£', name: 'British Pound' },
            INR: { symbol: '₹', name: 'Indian Rupee' },
            AED: { symbol: 'د.إ', name: 'UAE Dirham' },
            SAR: { symbol: '﷼', name: 'Saudi Riyal' }
        };
        
        this.categories = {
            food: { icon: '🍔', color: '#F59E0B', name: 'Food' },
            transport: { icon: '🚗', color: '#3B82F6', name: 'Transport' },
            entertainment: { icon: '🎬', color: '#8B5CF6', name: 'Entertainment' },
            utilities: { icon: '💡', color: '#10B981', name: 'Utilities' },
            shopping: { icon: '🛍️', color: '#EC4899', name: 'Shopping' },
            health: { icon: '💊', color: '#EF4444', name: 'Health' },
            education: { icon: '📚', color: '#06B6D4', name: 'Education' },
            other: { icon: '📦', color: '#94A3B8', name: 'Other' }
        };
        
        this.paymentMethods = {
            cash: { icon: '💵', name: 'Cash' },
            card: { icon: '💳', name: 'Card' },
            bank: { icon: '🏦', name: 'Bank Transfer' },
            other: { icon: '📱', name: 'Other' }
        };
        
        // Charts
        this.monthlyChart = null;
        this.categoryChart = null;
        
        // Filters
        this.filters = {
            search: '',
            category: '',
            payment: '',
            dateFrom: '',
            dateTo: '',
            sort: 'newest',
            quickFilter: 'all'
        };
        
        // Initialize the app
        this.init();
    }
    
    init() {
        // Load all data from localStorage
        this.loadAllData();
        
        // Set up event listeners - COMMENT THIS OUT OR REMOVE IT
        // this.setupEventListeners();  // <-- REMOVE THIS LINE

        // Setup drag and drop import
        this.setupDragAndDropImport();
        
        // Set today's date as default
        const today = localDate();
        const dateInput = document.getElementById('date');
        if (dateInput) dateInput.value = today;
        const recurringStart = document.getElementById('recurringStartDate');
        if (recurringStart) recurringStart.value = today;
        const loanDate = document.getElementById('loanDate');
        if (loanDate) loanDate.value = today;
        const loanDueDate = document.getElementById('loanDueDate');
        if (loanDueDate) loanDueDate.value = this.getNextMonthDate();
        const challengeStart = document.getElementById('challengeStartDate');
        if (challengeStart) challengeStart.value = today;
        
        // Apply theme
        this.applyTheme(this.theme);
        
        // Check for due loans
        this.checkLoanReminders();
        
        // Initial render
        this.applyFilters();
        this.renderAll();
        
        // Build merchant history
        this.buildMerchantHistory();
        
        // Update budget display
        this.updateBudgetDisplay();

    }
    
    loadAllData() {
        try {
            const expensesData = localStorage.getItem('expenses');
            this.expenses = expensesData ? JSON.parse(expensesData) : [];
        } catch (error) {
            console.error('Error loading expenses:', error);
            this.expenses = [];
        }
        
        try {
            const recurringData = localStorage.getItem('recurringExpenses');
            this.recurringExpenses = recurringData ? JSON.parse(recurringData) : [];
        } catch (error) {
            console.error('Error loading recurring expenses:', error);
            this.recurringExpenses = [];
        }
        
        try {
            const loansData = localStorage.getItem('loans');
            this.loans = loansData ? JSON.parse(loansData) : [];
        } catch (error) {
            console.error('Error loading loans:', error);
            this.loans = [];
        }
        
        try {
            const challengesData = localStorage.getItem('challenges');
            this.challenges = challengesData ? JSON.parse(challengesData) : [];
        } catch (error) {
            console.error('Error loading challenges:', error);
            this.challenges = [];
        }
        
        try {
            const merchantData = localStorage.getItem('merchantHistory');
            this.merchantHistory = merchantData ? JSON.parse(merchantData) : {};
        } catch (error) {
            console.error('Error loading merchant history:', error);
            this.merchantHistory = {};
        }
        
        ['incomes', 'savingsGoals', 'savingsTransactions'].forEach(name => {
            try {
                this[name] = JSON.parse(localStorage.getItem(name)) || [];
            } catch (error) {
                console.error(`Error loading ${name}:`, error);
                this[name] = [];
            }
        });
        try {
            this.finance = Finance.clean(JSON.parse(localStorage.getItem('finance')));
        } catch (error) {
            this.finance = Finance.clean();
        }

        const budgetData = localStorage.getItem('budget');
        this.budget = budgetData ? parseFloat(budgetData) : 0;
        
        const currencyData = localStorage.getItem('currency');
        this.currency = currencyData || 'PKR';
        
        const themeData = localStorage.getItem('theme');
        this.theme = themeData || 'dark';
        
        const heatmapSizeData = localStorage.getItem('heatmapSize');
        const heatmapPreferenceMigrated = localStorage.getItem('heatmapSizePreferenceMigrated');
        if (!heatmapPreferenceMigrated) {
            this.heatmapSize = !heatmapSizeData || heatmapSizeData === 'small' ? 'large' : heatmapSizeData;
            localStorage.setItem('heatmapSizePreferenceMigrated', 'true');
        } else {
            this.heatmapSize = heatmapSizeData || 'large';
        }
    }
    
    saveAllData() {
        this.changeSeq = (this.changeSeq || 0) + 1;
        this.buildMerchantHistory();
        this.saveLocal();
        this.storeOutbox?.();
        // Push to the cloud shortly after each change
        if (this.scheduleCloudSave) this.scheduleCloudSave();
    }

    // A cache only: the cloud holds the data, so a full browser store must not stop anything
    saveLocal() {
        const cache = {
            expenses: JSON.stringify(this.expenses),
            recurringExpenses: JSON.stringify(this.recurringExpenses),
            loans: JSON.stringify(this.loans),
            challenges: JSON.stringify(this.challenges),
            merchantHistory: JSON.stringify(this.merchantHistory),
            incomes: JSON.stringify(this.incomes),
            savingsGoals: JSON.stringify(this.savingsGoals),
            savingsTransactions: JSON.stringify(this.savingsTransactions),
            finance: JSON.stringify(this.finance),
            budget: String(this.budget),
            currency: this.currency,
            theme: this.theme,
            heatmapSize: this.heatmapSize
        };
        Object.entries(cache).forEach(([key, value]) => {
            try {
                localStorage.setItem(key, value);
            } catch (error) {
                console.warn(`Browser storage is full; "${key}" is not cached on this device.`);
                try { localStorage.removeItem(key); } catch (ignored) { /* storage unavailable */ }
            }
        });
    }
    
    getNextMonthDate() {
        const date = new Date();
        const day = date.getDate();
        date.setDate(1);
        date.setMonth(date.getMonth() + 1);
        date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
        return localDate(date);
    }
    
    // Derived from the expenses every time, so edits and deletions are reflected
    buildMerchantHistory() {
        const merchants = Object.create(null); // "constructor" is a normal word here
        this.expenses.forEach(expense => {
            const merchant = String(expense.description || '').trim().toLowerCase().split(/\s+/)[0];
            if (!merchant) return;
            const history = merchants[merchant] || (merchants[merchant] = {
                frequency: 0, amounts: [], categories: {}, paymentMethods: {}, lastVisit: ''
            });
            history.frequency++;
            history.amounts.push(expense.amount);
            history.categories[expense.category] = (history.categories[expense.category] || 0) + 1;
            history.paymentMethods[expense.paymentMethod] = (history.paymentMethods[expense.paymentMethod] || 0) + 1;
            if (expense.date > history.lastVisit) history.lastVisit = expense.date;
        });
        this.merchantHistory = merchants;
    }
    
    applyTheme(theme) {
        document.body.className = `theme-${theme}`;
    }
    
    formatAmount(amount) {
        const symbol = this.currencies[this.currency].symbol;
        const digits = Number.isInteger(Math.round(amount * 100) / 100) ? 0 : 2;
        const sign = amount < -0.004 ? '−' : '';
        return `${sign}${symbol}${cachedFormat(Intl.NumberFormat, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(amount))}`;
    }
    
    changeCurrency(currency) {
        this.currency = currency;
        this.saveAllData();
        
        const currencySymbol = document.getElementById('currencySymbol');
        if (currencySymbol) currencySymbol.textContent = this.currencies[currency].symbol;
        const currencyBtn = document.getElementById('currencyBtn');
        if (currencyBtn) currencyBtn.innerHTML = `<span id="currencySymbol">${this.currencies[currency].symbol}</span> ${currency}`;
        
        this.renderAll();
    }
    
    changeTheme(theme) {
        this.theme = theme;
        this.saveAllData();
        document.body.className = `theme-${theme}`;
        
        if (this.monthlyChart) {
            this.monthlyChart.destroy();
            this.initMonthlyChart();
        }
        if (this.categoryChart) {
            this.categoryChart.destroy();
            this.initCategoryChart();
        }
    }
    
    escapeHtml(text) {
        return String(text ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    }
}