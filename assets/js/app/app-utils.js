// app-utils.js — Theme, currency, formatting, page switching, data export

// Spreadsheets run text that starts like a formula; a leading apostrophe stops that
const FORMULA_START = /^[=+\-@\t\r]/;
const csvText = value => {
    const text = String(value ?? '');
    return `"${(FORMULA_START.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

EnhancedExpenseTracker.prototype.convertToCSV = function(expenses) {
    const headers = ['Date', 'Description', 'Amount', 'Category', 'Payment Method', 'Notes'];
    const rows = expenses.map(exp => [
        exp.date,
        csvText(exp.description),
        exp.amount,
        exp.category,
        exp.paymentMethod,
        csvText(exp.notes)
    ]);
    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
};

EnhancedExpenseTracker.prototype.convertToText = function(expenses) {
    let text = `EXPENSE TRACKER PRO - EXPORT REPORT\n`;
    text += `Generated: ${new Date().toLocaleString()}\n`;
    text += `Currency: ${this.currency}\n`;
    text += `Total Expenses: ${this.formatAmount(expenses.reduce((sum, exp) => sum + exp.amount, 0))}\n`;
    text += `Number of Expenses: ${expenses.length}\n`;
    text += `\n${'='.repeat(80)}\n\n`;
    
    expenses.forEach((exp, index) => {
        text += `EXPENSE #${index + 1}\n`;
        text += `Date: ${exp.date}\n`;
        text += `Description: ${exp.description}\n`;
        text += `Amount: ${this.formatAmount(exp.amount)}\n`;
        text += `Category: ${exp.category}\n`;
        text += `Payment Method: ${exp.paymentMethod}\n`;
        if (exp.notes) text += `Notes: ${exp.notes}\n`;
        text += `\n${'-'.repeat(80)}\n\n`;
    });
    
    return text;
};

// The spreadsheet library is large, so it is fetched only when first needed
let excelLibrary = null;
const loadExcelLibrary = () => excelLibrary || (excelLibrary = new Promise((resolve, reject) => {
    if (window.XLSX) return resolve();
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    script.integrity = 'sha512-r22gChDnGvBylk90+2e/ycr3RVrDi8DIOkIGNhJlKfuyQM4tIRAI062MaV8sfjQKYVGjOBaZBOA87z+IhZE9DA==';
    script.crossOrigin = 'anonymous';
    script.referrerPolicy = 'no-referrer';
    script.onload = () => (window.XLSX ? resolve() : reject(new Error('library did not load')));
    script.onerror = () => reject(new Error('library did not load'));
    document.head.appendChild(script);
}).catch(error => { excelLibrary = null; throw error; }));

EnhancedExpenseTracker.prototype.exportToExcel = async function(filename) {
    try {
        await loadExcelLibrary();
    } catch (error) {
        this.showNotice('Excel export needs internet the first time. Connect and try again.');
        return;
    }
    const wsData = [
        ['Date', 'Description', 'Amount', 'Category', 'Payment Method', 'Notes'],
        ...this.expenses.map(exp => [
            exp.date,
            exp.description,
            exp.amount,
            exp.category,
            exp.paymentMethod,
            exp.notes || ''
        ])
    ];
    
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Expenses');
    XLSX.writeFile(wb, `${filename}.xlsx`);
};

EnhancedExpenseTracker.prototype.downloadFile = function(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Some browsers start the download a moment later
    setTimeout(() => URL.revokeObjectURL(url), 30000);
};

EnhancedExpenseTracker.prototype.refreshData = function() {
    const refreshBtn = document.getElementById('refreshBtn');
    if (!refreshBtn) return;
    
    const originalIcon = refreshBtn.innerHTML;
    refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    refreshBtn.classList.add('loading');
    
    setTimeout(() => {
        this.renderAll();
        refreshBtn.innerHTML = originalIcon;
        refreshBtn.classList.remove('loading');
        
        refreshBtn.style.background = 'var(--success)';
        refreshBtn.style.color = 'white';
        setTimeout(() => {
            refreshBtn.style.background = '';
            refreshBtn.style.color = '';
        }, 1000);
    }, 500);
};

// What a JSON backup holds, as text
EnhancedExpenseTracker.prototype.backupText = function() {
    return JSON.stringify({
        expenses: this.expenses,
        recurringExpenses: this.recurringExpenses,
        loans: this.loans,
        challenges: this.challenges,
        incomes: this.incomes,
        savingsGoals: this.savingsGoals,
        savingsTransactions: this.savingsTransactions,
        finance: this.finance,
        budget: this.budget,
        currency: this.currency,
        exportDate: new Date().toISOString(),
        totalExpenses: this.expenses.reduce((sum, exp) => sum + exp.amount, 0),
        version: '3.0'
    }, null, 2);
};

EnhancedExpenseTracker.prototype.exportData = function(format) {
    const filename = `expense_tracker_${localDate()}`;
    
    switch(format) {
        case 'json':
            this.downloadFile(this.backupText(), `${filename}.json`, 'application/json');
            break;
        case 'csv':
            const csv = this.convertToCSV(this.expenses);
            this.downloadFile(csv, `${filename}.csv`, 'text/csv');
            break;
        case 'excel':
            this.exportToExcel(filename);
            break;
        case 'text':
            const txt = this.convertToText(this.expenses);
            this.downloadFile(txt, `${filename}.txt`, 'text/plain');
            break;
    }
};

EnhancedExpenseTracker.prototype.setupDragAndDropImport = function() {
    // Target the entire document body for better drag detection
    const dropTarget = document.body;
    
    // Prevent default drag behaviors on the whole page
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropTarget.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
        });
    });
    
    // Highlight drop zone when dragging over
    dropTarget.addEventListener('dragenter', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.showDragOverlay();
    });
    
    dropTarget.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
    });
    
    dropTarget.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        // Check if we're leaving to a child element
        const rect = dropTarget.getBoundingClientRect();
        const x = e.clientX;
        const y = e.clientY;
        
        if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
            this.hideDragOverlay();
        }
    });
    
    dropTarget.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.hideDragOverlay();
        
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            const file = files[0];
            if (/\.(json|csv)$/i.test(file.name)) {
                this.importData(file);
            } else {
                alert('Please drop a JSON or CSV file. Supported formats: .json, .csv');
            }
        }
    });
};

EnhancedExpenseTracker.prototype.showDragOverlay = function() {
    // Remove existing overlay if present
    const existingOverlay = document.getElementById('dragOverlay');
    if (existingOverlay) {
        return;
    }
    
    // Create overlay
    const overlay = document.createElement('div');
    overlay.id = 'dragOverlay';
    overlay.innerHTML = `
        <div style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.85); backdrop-filter: blur(10px); z-index: 1000000; display: flex; align-items: center; justify-content: center;">
            <div style="background: var(--glass-bg); backdrop-filter: blur(20px); border: 3px dashed var(--accent-1); border-radius: 30px; padding: 50px; text-align: center; animation: pulse 1.5s infinite;">
                <i class="fas fa-cloud-upload-alt" style="font-size: 80px; color: var(--accent-1); margin-bottom: 20px;"></i>
                <h3 style="color: var(--text-primary); margin-bottom: 10px;">Drop your file here</h3>
                <p style="color: var(--text-secondary);">Import JSON or CSV file</p>
                <p style="color: var(--text-muted); font-size: 12px; margin-top: 10px;">Expenses, Income, Savings, Loans, Recurring, Challenges</p>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
};

EnhancedExpenseTracker.prototype.hideDragOverlay = function() {
    const overlay = document.getElementById('dragOverlay');
    if (overlay) {
        overlay.remove();
    }
};