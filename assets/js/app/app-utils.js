// app-utils.js — Theme, currency, formatting, page switching, data export

EnhancedExpenseTracker.prototype.exportData = function(format) {
    const exportData = {
        expenses: this.expenses,
        recurringExpenses: this.recurringExpenses,
        loans: this.loans,
        challenges: this.challenges,
        budget: this.budget,
        currency: this.currency,
        exportDate: new Date().toISOString(),
        totalExpenses: this.expenses.reduce((sum, exp) => sum + exp.amount, 0)
    };
    
    const filename = `expense_tracker_${new Date().toISOString().split('T')[0]}`;
    
    switch(format) {
        case 'json':
            this.downloadFile(JSON.stringify(exportData, null, 2), `${filename}.json`, 'application/json');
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

EnhancedExpenseTracker.prototype.convertToCSV = function(expenses) {
    const headers = ['Date', 'Description', 'Amount', 'Category', 'Payment Method', 'Notes'];
    const rows = expenses.map(exp => [
        exp.date,
        `"${exp.description.replace(/"/g, '""')}"`,
        exp.amount,
        exp.category,
        exp.paymentMethod,
        `"${(exp.notes || '').replace(/"/g, '""')}"`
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

EnhancedExpenseTracker.prototype.exportToExcel = function(filename) {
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
    URL.revokeObjectURL(url);
};

// Show visual feedback on refresh button click
EnhancedExpenseTracker.prototype.showRefreshFeedback = function(button) {
  if (!button) return;
  const originalIcon = button.innerHTML;
  button.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
  button.disabled = true;
  setTimeout(() => {
    button.innerHTML = originalIcon;
    button.disabled = false;
  }, 500);
};

// Refresh all data (main refresh button)
EnhancedExpenseTracker.prototype.refreshAllData = function() {
  console.log('Refreshing all data...');
  
  // Refresh dashboard data
  this.applyFilters();
  this.renderStats();
  this.updateBudgetDisplay();
  this.renderDashboardSidebar();
  this.generateAnomalyAlerts();
  this.calculateFinancialHealthScore();
  
  // Refresh charts
  if (this.monthlyChart) {
    this.monthlyChart.destroy();
    this.initMonthlyChart();
  }
  if (this.categoryChart) {
    this.categoryChart.destroy();
    this.initCategoryChart();
  }
  
  // Show feedback on main refresh button
  const refreshBtn = document.getElementById('refreshBtn');
  if (refreshBtn) {
    const originalIcon = refreshBtn.innerHTML;
    refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    setTimeout(() => {
      refreshBtn.innerHTML = originalIcon;
    }, 500);
  }
  
  console.log('Refresh complete');
};



// Add this method to app-utils.js - Import Data functionality

EnhancedExpenseTracker.prototype.importData = function(file) {
    const reader = new FileReader();
    
    reader.onload = (e) => {
        try {
            const content = e.target.result;
            let importData;
            
            // Try to parse as JSON
            try {
                importData = JSON.parse(content);
            } catch (jsonError) {
                // Try to parse as CSV
                importData = this.parseCSV(content);
            }
            
            if (!importData || (!importData.expenses && !Array.isArray(importData))) {
                alert('Invalid file format. Please upload a valid JSON or CSV export file.');
                return;
            }
            
            // Show confirmation dialog with import options
            this.showImportConfirmation(importData);
            
        } catch (error) {
            console.error('Import error:', error);
            alert('Error reading file. Please make sure it\'s a valid export file.');
        }
    };
    
    reader.onerror = () => {
        alert('Error reading file.');
    };
    
    reader.readAsText(file);
};

EnhancedExpenseTracker.prototype.parseCSV = function(csvContent) {
    const lines = csvContent.split('\n');
    const headers = lines[0].split(',');
    
    // Check if this looks like an expenses CSV
    if (!headers.includes('Date') || !headers.includes('Description') || !headers.includes('Amount')) {
        return null;
    }
    
    const expenses = [];
    
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        
        // Simple CSV parsing (handles quoted fields)
        const values = [];
        let inQuotes = false;
        let currentValue = '';
        
        for (let j = 0; j < lines[i].length; j++) {
            const char = lines[i][j];
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                values.push(currentValue.trim());
                currentValue = '';
            } else {
                currentValue += char;
            }
        }
        values.push(currentValue.trim());
        
        // Remove quotes from values
        const cleanValues = values.map(v => v.replace(/^"|"$/g, ''));
        
        const expense = {
            id: Date.now() + Math.random() * 10000,
            date: cleanValues[headers.indexOf('Date')] || new Date().toISOString().split('T')[0],
            description: cleanValues[headers.indexOf('Description')] || 'Imported expense',
            amount: parseFloat(cleanValues[headers.indexOf('Amount')]) || 0,
            category: this.getValidCategory(cleanValues[headers.indexOf('Category')]),
            paymentMethod: this.getValidPaymentMethod(cleanValues[headers.indexOf('Payment Method')]),
            notes: cleanValues[headers.indexOf('Notes')] || '',
            timestamp: new Date().toISOString(),
            imported: true
        };
        
        if (expense.amount > 0) {
            expenses.push(expense);
        }
    }
    
    return { expenses: expenses };
};

EnhancedExpenseTracker.prototype.getValidCategory = function(category) {
    const validCategories = ['food', 'transport', 'entertainment', 'utilities', 'shopping', 'health', 'education', 'other'];
    if (category && validCategories.includes(category.toLowerCase())) {
        return category.toLowerCase();
    }
    return 'other';
};

EnhancedExpenseTracker.prototype.getValidPaymentMethod = function(method) {
    const validMethods = ['cash', 'card', 'bank', 'other'];
    if (method && validMethods.includes(method.toLowerCase())) {
        return method.toLowerCase();
    }
    return 'other';
};

EnhancedExpenseTracker.prototype.showImportConfirmation = function(importData) {
    // Create modal dialog for import options
    const modalHtml = `
        <div id="importConfirmModal" class="modal active" style="z-index: 100001;">
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h2 class="modal-title">Import Data</h2>
                    <button class="close-btn" onclick="document.getElementById('importConfirmModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div style="margin-bottom: 20px;">
                    <p>Found <strong>${importData.expenses ? importData.expenses.length : 0}</strong> expenses to import.</p>
                    ${importData.budget ? `<p>Budget: ${this.formatAmount(importData.budget)}</p>` : ''}
                    ${importData.currency ? `<p>Currency: ${importData.currency}</p>` : ''}
                </div>
                <div style="margin-bottom: 20px;">
                    <label style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                        <input type="radio" name="importOption" value="merge" checked>
                        <span><strong>Merge</strong> - Add imported items to existing data (no duplicates)</span>
                    </label>
                    <label style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                        <input type="radio" name="importOption" value="replace">
                        <span><strong>Replace</strong> - Replace all existing data with imported data</span>
                    </label>
                    <label style="display: flex; align-items: center; gap: 10px;">
                        <input type="radio" name="importOption" value="skipDuplicates">
                        <span><strong>Skip Duplicates</strong> - Only add expenses that don't already exist</span>
                    </label>
                </div>
                <div style="display: flex; gap: 10px;">
                    <button class="btn btn-primary" onclick="tracker.processImport(${JSON.stringify(importData).replace(/"/g, '&quot;')})" style="flex: 1;">
                        <i class="fas fa-check"></i> Import
                    </button>
                    <button class="btn btn-secondary" onclick="document.getElementById('importConfirmModal').remove()" style="flex: 1;">
                        <i class="fas fa-times"></i> Cancel
                    </button>
                </div>
            </div>
        </div>
    `;
    
    // Remove existing modal if any
    const existingModal = document.getElementById('importConfirmModal');
    if (existingModal) existingModal.remove();
    
    // Add modal to body
    document.body.insertAdjacentHTML('beforeend', modalHtml);
};

EnhancedExpenseTracker.prototype.processImport = function(importData) {
    const selectedOption = document.querySelector('input[name="importOption"]:checked');
    const option = selectedOption ? selectedOption.value : 'merge';
    
    try {
        if (option === 'replace') {
            // Replace all data
            if (importData.expenses) {
                this.expenses = importData.expenses.map(exp => ({
                    ...exp,
                    id: Date.now() + Math.random() * 10000,
                    timestamp: new Date().toISOString()
                }));
            } else {
                this.expenses = importData;
            }
            
            if (importData.recurringExpenses) this.recurringExpenses = importData.recurringExpenses;
            if (importData.loans) this.loans = importData.loans;
            if (importData.challenges) this.challenges = importData.challenges;
            if (importData.budget !== undefined) this.budget = importData.budget;
            if (importData.currency) this.currency = importData.currency;
            
        } else if (option === 'merge') {
            // Merge - add only new items
            const existingIds = new Set(this.expenses.map(e => `${e.date}_${e.description}_${e.amount}`));
            
            const expensesToAdd = (importData.expenses || importData).filter(exp => {
                const key = `${exp.date}_${exp.description}_${exp.amount}`;
                return !existingIds.has(key);
            });
            
            const newExpenses = expensesToAdd.map(exp => ({
                ...exp,
                id: Date.now() + Math.random() * 10000,
                timestamp: new Date().toISOString(),
                imported: true
            }));
            
            this.expenses = [...newExpenses, ...this.expenses];
            
            // Merge other data types
            if (importData.recurringExpenses) {
                const existingRecurringIds = new Set(this.recurringExpenses.map(r => r.description));
                importData.recurringExpenses.forEach(rec => {
                    if (!existingRecurringIds.has(rec.description)) {
                        this.recurringExpenses.push({ ...rec, id: Date.now() + Math.random() * 10000 });
                    }
                });
            }
            
            if (importData.loans) {
                const existingLoanIds = new Set(this.loans.map(l => `${l.personName}_${l.amount}`));
                importData.loans.forEach(loan => {
                    const key = `${loan.personName}_${loan.amount}`;
                    if (!existingLoanIds.has(key)) {
                        this.loans.push({ ...loan, id: Date.now() + Math.random() * 10000 });
                    }
                });
            }
            
            if (importData.challenges) {
                const existingChallengeIds = new Set(this.challenges.map(c => c.name));
                importData.challenges.forEach(challenge => {
                    if (!existingChallengeIds.has(challenge.name)) {
                        this.challenges.push({ ...challenge, id: Date.now() + Math.random() * 10000 });
                    }
                });
            }
            
            if (importData.budget !== undefined && importData.budget > this.budget) {
                this.budget = importData.budget;
            }
            
        } else if (option === 'skipDuplicates') {
            // Skip duplicates - more aggressive duplicate detection
            const existingMap = new Map();
            this.expenses.forEach(e => {
                const key = `${e.date}_${e.description.toLowerCase()}_${e.amount}`;
                existingMap.set(key, true);
            });
            
            const expensesToAdd = (importData.expenses || importData).filter(exp => {
                const key = `${exp.date}_${exp.description.toLowerCase()}_${exp.amount}`;
                return !existingMap.has(key);
            });
            
            const newExpenses = expensesToAdd.map(exp => ({
                ...exp,
                id: Date.now() + Math.random() * 10000,
                timestamp: new Date().toISOString(),
                imported: true
            }));
            
            this.expenses = [...newExpenses, ...this.expenses];
        }
        
        // Save all data
        this.saveAllData();
        
        // Rebuild merchant history
        this.buildMerchantHistory();
        
        // Refresh UI
        this.renderAll();
        this.renderAnalytics();
        this.renderChallenges();
        this.renderRecurringExpenses();
        this.renderLoans();
        
        // Remove confirmation modal
        const modal = document.getElementById('importConfirmModal');
        if (modal) modal.remove();
        
        // Show success message
        const importedCount = (importData.expenses || importData).length;
        alert(`✅ Successfully imported ${importedCount} expenses!`);
        
    } catch (error) {
        console.error('Import processing error:', error);
        alert('Error processing import. Please check the file format.');
    }
};

// Update the exportData method to include all data types in JSON export
// Replace your existing exportData method with this enhanced version:

EnhancedExpenseTracker.prototype.exportData = function(format) {
    const exportData = {
        expenses: this.expenses,
        recurringExpenses: this.recurringExpenses,
        loans: this.loans,
        challenges: this.challenges,
        budget: this.budget,
        currency: this.currency,
        exportDate: new Date().toISOString(),
        totalExpenses: this.expenses.reduce((sum, exp) => sum + exp.amount, 0),
        version: '1.0'
    };
    
    const filename = `expense_tracker_${new Date().toISOString().split('T')[0]}`;
    
    switch(format) {
        case 'json':
            this.downloadFile(JSON.stringify(exportData, null, 2), `${filename}.json`, 'application/json');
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
            if (file.name.endsWith('.json') || file.name.endsWith('.csv')) {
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
                <p style="color: var(--text-muted); font-size: 12px; margin-top: 10px;">Expenses, Recurring, Loans, Challenges, Budget, Currency</p>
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