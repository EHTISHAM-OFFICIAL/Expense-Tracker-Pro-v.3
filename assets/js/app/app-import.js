// app-import.js — Reading, checking and importing backup files.
// Rule: nothing is dropped without saying so.

const MAX_RECEIPT = 900000; // one Firestore document holds at most 1 MiB
const SAFE_IMAGE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'];
const CHALLENGE_TYPES = ['52week', 'noSpendWeekend', 'cookAtHome', 'coffeeDetox', 'subscriptionAudit', 'custom'];

// "1,234.50" -> 1234.5; anything unclear -> NaN
function parseMoney(value) {
    if (typeof value === 'number') return value;
    const text = String(value ?? '').trim().replace(/^[^\d.\-]+(?=[\d.])/, '');
    if (/^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(text)) return Number(text.replace(/,/g, ''));
    return /^-?(\d+(\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}

// YYYY-MM-DD, or null. Day/month order is only accepted when it cannot be mistaken.
function parseDate(value) {
    const text = String(value ?? '').trim();
    let year, month, day, match;
    if ((match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(T.*)?$/))) {
        [year, month, day] = [match[1], match[2], match[3]].map(Number);
    } else if ((match = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/))) {
        const [a, b] = [Number(match[1]), Number(match[2])];
        if (a <= 12 && b <= 12 && a !== b) return null;
        [day, month] = a > 12 || a === b ? [a, b] : [b, a];
        year = Number(match[3]);
    } else return null;
    const date = new Date(year, month - 1, day, 12);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? localDate(date) : null;
}

const text = value => (value === null || typeof value === 'object' || value === undefined ? '' : String(value));

// RFC 4180: quoted fields may hold commas, doubled quotes and line breaks
function csvRows(content) {
    const rows = [];
    let row = [], field = '', quoted = false, line = 1, start = 1;
    const source = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    for (let i = 0; i < source.length; i++) {
        const char = source[i];
        if (char === '\n') line++;
        if (quoted) {
            if (char !== '"') field += char;
            else if (source[i + 1] === '"') { field += '"'; i++; }
            else quoted = false;
        } else if (char === '"' && field === '') quoted = true;
        else if (char === ',') { row.push(field); field = ''; }
        else if (char === '\n') {
            row.push(field);
            rows.push({ values: row, line: start });
            row = []; field = ''; start = line;
        } else field += char;
    }
    if (quoted) throw new Error(`A quoted value starting on line ${start} is never closed. Nothing was imported.`);
    if (field !== '' || row.length) rows.push({ values: [...row, field], line: start });
    return rows.filter(r => r.values.some(v => v.trim() !== ''));
}

EnhancedExpenseTracker.prototype.parseCSV = function(content) {
    const rows = csvRows(content);
    if (!rows.length) return null;
    const headers = rows[0].values.map(h => h.trim().toLowerCase());
    const column = name => headers.indexOf(name);
    if (['date', 'description', 'amount'].some(name => column(name) === -1)) return null;

    return {
        expenses: rows.slice(1).map(({ values, line }) => {
            const get = name => (values[column(name)] ?? '').trim();
            const unguard = value => value.replace(/^'(?=[=+\-@\t\r])/, '');
            return {
                line,
                date: get('date'),
                description: unguard(get('description')),
                amount: get('amount'),
                category: get('category'),
                paymentMethod: get('payment method'),
                notes: unguard(get('notes')),
                imported: true
            };
        })
    };
};

// Checks every record. Returns clean data plus a list of what could not be taken.
EnhancedExpenseTracker.prototype.checkImport = function(raw) {
    const source = Array.isArray(raw) ? { expenses: raw } : raw;
    const problems = [];
    let skipped = 0;
    const list = (name, label, build) => {
        if (source[name] === undefined) return undefined;
        if (!Array.isArray(source[name])) {
            problems.push(`${label}: not a list, left unchanged`);
            return undefined;
        }
        const clean = [];
        source[name].forEach((item, i) => {
            const where = item?.line ? `line ${item.line}` : `${label.toLowerCase()} #${i + 1}`;
            const result = item && typeof item === 'object' ? build(item, where) : 'not a record';
            if (typeof result === 'string') {
                skipped++;
                problems.push(`Skipped ${where}: ${result}`);
            } else clean.push(result);
        });
        return clean;
    };

    const data = {
        expenses: list('expenses', 'Expense', (item, where) => {
            const amount = parseMoney(item.amount);
            const date = parseDate(item.date);
            if (!(amount > 0 && Number.isFinite(amount))) return `amount "${text(item.amount)}" is not a number above 0`;
            if (!date) return `date "${text(item.date)}" is unclear (use YYYY-MM-DD)`;
            const expense = {
                id: item.id,
                description: text(item.description).trim() || 'Imported expense',
                amount,
                category: this.getValidCategory(text(item.category)),
                date,
                paymentMethod: this.getValidPaymentMethod(text(item.paymentMethod)),
                notes: text(item.notes),
                timestamp: text(item.timestamp) || new Date().toISOString()
            };
            ['recurringId', 'loanId'].forEach(key => { if (Number.isFinite(item[key])) expense[key] = item[key]; });
            if (item.imported) expense.imported = true;
            if (item.receiptImage) {
                if (SAFE_IMAGE.test(item.receiptImage) && item.receiptImage.length <= MAX_RECEIPT) {
                    expense.receiptImage = item.receiptImage;
                    const ocr = item.ocrData;
                    if (ocr && typeof ocr === 'object') {
                        expense.ocrData = { merchant: text(ocr.merchant), amount: Number(ocr.amount) || 0, date: text(ocr.date), confidence: Number(ocr.confidence) || 0 };
                    }
                } else problems.push(`${where}: receipt picture is too large or not an image, expense kept without it`);
            }
            return expense;
        }),
        recurringExpenses: list('recurringExpenses', 'Recurring payment', item => {
            const amount = parseMoney(item.amount);
            const startDate = parseDate(item.startDate);
            if (!(amount > 0)) return 'amount is not a number above 0';
            if (!startDate) return 'start date is missing or invalid';
            if (!FREQUENCIES.includes(item.frequency)) return 'unknown frequency';
            const day = Number(item.dayOfMonth);
            return {
                id: item.id,
                description: text(item.description).trim() || 'Recurring payment',
                amount,
                category: this.getValidCategory(text(item.category)),
                paymentMethod: this.getValidPaymentMethod(text(item.paymentMethod)),
                frequency: item.frequency,
                startDate,
                endDate: parseDate(item.endDate),
                dayOfMonth: day >= 1 && day <= 31 ? String(day) : null,
                autoAdd: Boolean(item.autoAdd),
                status: item.status === 'paused' ? 'paused' : 'active',
                lastAdded: parseDate(item.lastAdded),
                ...(parseDate(item.nextDueDate) && item.schedule
                    ? { nextDueDate: parseDate(item.nextDueDate), schedule: item.schedule } : {})
            };
        }),
        loans: list('loans', 'Loan', item => {
            const amount = parseMoney(item.amount ?? item.currentBalance);
            const balance = item.currentBalance === undefined ? amount : parseMoney(item.currentBalance);
            if (!(amount > 0)) return 'amount is not a number above 0';
            if (!(balance >= 0)) return 'unpaid balance is not a number';
            const history = Array.isArray(item.paymentHistory) ? item.paymentHistory : [];
            return {
                id: item.id,
                type: item.type === 'owed' ? 'owed' : 'lent',
                personName: text(item.personName).trim() || 'Unnamed',
                amount,
                currentBalance: balance,
                date: parseDate(item.date) || localDate(),
                dueDate: parseDate(item.dueDate) || '',
                purpose: text(item.purpose),
                intention: text(item.intention),
                witnesses: Array.isArray(item.witnesses) ? item.witnesses.map(text) : [],
                notes: text(item.notes),
                status: ['paid', 'partial', 'forgiven'].includes(item.status) ? item.status : 'active',
                isOverdue: Boolean(item.isOverdue),
                forgivenAsSadaqah: Boolean(item.forgivenAsSadaqah),
                forgivenDate: parseDate(item.forgivenDate),
                completedDate: parseDate(item.completedDate),
                paymentHistory: history.filter(h => h && parseMoney(h.amount) >= 0).map(h => ({
                    id: Number(h.id) || Date.now(),
                    date: parseDate(h.date) || localDate(),
                    amount: parseMoney(h.amount),
                    type: ['forgiven', 'mark_paid'].includes(h.type) ? h.type : 'payment',
                    notes: text(h.notes),
                    ...(Number.isFinite(h.expenseId) ? { expenseId: h.expenseId } : {})
                }))
            };
        }),
        challenges: list('challenges', 'Challenge', item => {
            const goal = parseMoney(item.goal);
            const duration = parseInt(item.duration, 10);
            if (!(goal > 0) || !(duration > 0)) return 'goal or length is missing';
            const progress = (Array.isArray(item.progress) ? item.progress : [])
                .filter(p => p && parseDate(p.date) && parseMoney(p.amount) >= 0)
                .map(p => ({ date: parseDate(p.date), amount: parseMoney(p.amount), saved: Boolean(p.saved) }));
            const totalSaved = Math.max(0, Number(item.totalSaved) || 0);
            return {
                id: item.id,
                type: CHALLENGE_TYPES.includes(item.type) ? item.type : 'custom',
                name: text(item.name).trim() || 'Challenge',
                goal,
                duration,
                startDate: parseDate(item.startDate) || localDate(),
                description: text(item.description),
                progress,
                totalSaved,
                streak: Number(item.streak) || 0,
                completed: Boolean(item.completed)
            };
        })
    };

    if (source.budget !== undefined) {
        const budget = parseMoney(source.budget);
        if (budget >= 0 && Number.isFinite(budget)) data.budget = budget;
        else problems.push('Budget is not a number, left unchanged');
    }
    if (source.currency !== undefined) {
        if (Object.prototype.hasOwnProperty.call(this.currencies, source.currency)) data.currency = source.currency;
        else problems.push(`Currency "${text(source.currency)}" is not supported, left unchanged`);
    }
    return { data, problems, skipped };
};

// Repairs stored records without throwing anything away
EnhancedExpenseTracker.prototype.normalizeData = function() {
    const ids = new Set();
    const fix = (item, n) => {
        const record = { ...item };
        // Buttons address records by numeric ID
        let id = Number(record.id);
        if (!Number.isFinite(id) || record.id === '' || record.id === null) {
            id = Date.now() + n;
            while (ids.has(id)) id++;
        }
        record.id = id;
        ids.add(id);
        return record;
    };
    const records = list => (Array.isArray(list) ? list : []).filter(item => item && typeof item === 'object').map(fix);

    this.expenses = records(this.expenses).map(expense => {
        const amount = parseMoney(expense.amount);
        const fixed = {
            ...expense,
            description: String(expense.description ?? ''),
            amount: Number.isFinite(amount) ? amount : 0,
            category: this.getValidCategory(text(expense.category)),
            paymentMethod: this.getValidPaymentMethod(text(expense.paymentMethod))
        };
        // Keep whatever could not be understood, so it can still be recovered
        if (!Number.isFinite(amount) && expense.amount !== undefined) fixed.originalAmount = expense.amount;
        if (expense.receiptImage && !SAFE_IMAGE.test(expense.receiptImage)) delete fixed.receiptImage;
        return fixed;
    });
    this.recurringExpenses = records(this.recurringExpenses).map(item => {
        // A garbled start date would make the schedule loop forever
        if (item.startDate && !parseDate(item.startDate)) return { ...item, originalStartDate: item.startDate, startDate: '', autoAdd: false };
        return item;
    });
    this.loans = records(this.loans);
    this.challenges = records(this.challenges);
};

EnhancedExpenseTracker.prototype.getValidCategory = function(category) {
    const key = String(category || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(this.categories, key) ? key : 'other';
};

EnhancedExpenseTracker.prototype.getValidPaymentMethod = function(method) {
    const key = String(method || '').trim().toLowerCase().replace(/^bank transfer$/, 'bank');
    return Object.prototype.hasOwnProperty.call(this.paymentMethods, key) ? key : 'other';
};

EnhancedExpenseTracker.prototype.importData = function(file) {
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const content = String(reader.result).replace(/^\uFEFF/, '');
            const looksLikeJson = /^\s*[[{]/.test(content);
            const raw = looksLikeJson ? JSON.parse(content) : this.parseCSV(content);
            if (!raw || (!Array.isArray(raw) && !Array.isArray(raw.expenses))) {
                alert('Invalid file format. Please upload a JSON or CSV export file.');
                return;
            }
            this.showImportConfirmation(this.checkImport(raw));
        } catch (error) {
            console.error('Import error:', error);
            alert(error instanceof SyntaxError ? 'This JSON file is damaged or incomplete. Nothing was imported.' : error.message);
        }
    };
    reader.onerror = () => alert('Error reading file.');
    reader.readAsText(file);
};

EnhancedExpenseTracker.prototype.showImportConfirmation = function(checked) {
    document.getElementById('importConfirmModal')?.remove();
    const { data, problems, skipped } = checked;
    const option = (value, title, detail, isChecked) => `
        <label style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
            <input type="radio" name="importOption" value="${value}" ${isChecked ? 'checked' : ''}>
            <span><strong>${title}</strong> - ${detail}</span>
        </label>`;
    const modal = document.createElement('div');
    modal.id = 'importConfirmModal';
    modal.className = 'modal active';
    modal.style.zIndex = '100001';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 500px;">
            <div class="modal-header">
                <h2 class="modal-title">Import Data</h2>
                <button type="button" class="close-btn" data-close aria-label="Close"><i class="fas fa-times"></i></button>
            </div>
            <div style="margin-bottom: 20px;">
                <p>Found <strong>${data.expenses?.length || 0}</strong> expenses to import.</p>
                ${data.budget ? `<p>Budget: ${this.formatAmount(data.budget)}</p>` : ''}
                ${data.currency ? `<p>Currency: ${this.escapeHtml(data.currency)}</p>` : ''}
            </div>
            ${problems.length ? `<div role="alert" style="margin-bottom: 20px;">
                <p><strong>${skipped ? `${skipped} ${skipped === 1 ? 'row' : 'rows'} cannot be imported` : 'Please check'}</strong></p>
                <ul style="max-height: 130px; overflow: auto; padding-left: 18px; font-size: 13px;">
                    ${problems.slice(0, 50).map(p => `<li>${this.escapeHtml(p)}</li>`).join('')}
                    ${problems.length > 50 ? `<li>…and ${problems.length - 50} more</li>` : ''}
                </ul></div>` : ''}
            <div style="margin-bottom: 20px;">
                ${option('merge', 'Merge', 'Add imported items to existing data (no duplicates)', true)}
                ${option('replace', 'Replace', 'Replace all existing data with imported data')}
                ${option('skipDuplicates', 'Skip Duplicates', "Only add expenses that don't already exist")}
            </div>
            <div style="display: flex; gap: 10px;">
                <button type="button" class="btn btn-primary" data-import style="flex: 1;"><i class="fas fa-check"></i> Import</button>
                <button type="button" class="btn btn-secondary" data-close style="flex: 1;"><i class="fas fa-times"></i> Cancel</button>
            </div>
        </div>`;
    modal.addEventListener('click', event => {
        if (event.target.closest('[data-close]')) modal.remove();
        else if (event.target.closest('[data-import]')) this.processImport(checked);
    });
    document.body.appendChild(modal);
};

EnhancedExpenseTracker.prototype.processImport = function({ data, skipped }) {
    const option = document.querySelector('input[name="importOption"]:checked')?.value || 'merge';
    const replace = option === 'replace';
    const missing = skipped ? ` ${skipped} unreadable ${skipped === 1 ? 'row' : 'rows'} will NOT be included.` : '';
    if (replace && !confirm(`Replace your current data with this file?${missing} A backup of the current data is downloaded first.`)) return;

    const before = {
        expenses: this.expenses, recurringExpenses: this.recurringExpenses, loans: this.loans,
        challenges: this.challenges, budget: this.budget, currency: this.currency
    };
    try {
        if (replace) this.exportData('json');

        // Keep IDs where free, so recurring and loan links survive
        const lists = ['recurringExpenses', 'loans', 'expenses', 'challenges'];
        const idMaps = {};
        const added = {};
        let duplicates = 0;
        let next = Date.now();
        lists.forEach(name => {
            if (!data[name] || (option === 'skipDuplicates' && name !== 'expenses')) return;
            const loose = option === 'skipDuplicates';
            const key = item => ({
                expenses: () => `${item.date}_${loose ? item.description.toLowerCase() : item.description}_${item.amount}`,
                recurringExpenses: () => `${item.description}_${item.amount}_${item.frequency}`,
                loans: () => `${item.type}_${item.personName}_${item.amount}_${item.date}`,
                challenges: () => `${item.name}_${item.startDate}`
            }[name]());
            const current = replace ? [] : this[name];
            const used = new Set(current.map(item => item.id));
            const existing = new Map();
            current.forEach(item => existing.set(key(item), [...(existing.get(key(item)) || []), item.id]));
            idMaps[name] = new Map();
            added[name] = [];
            data[name].forEach(item => {
                // Each existing record absorbs one matching row, so real repeats are kept
                const match = existing.get(key(item));
                if (match?.length) {
                    idMaps[name].set(item.id, match.shift());
                    duplicates++;
                    return;
                }
                let id = item.id;
                if (!Number.isFinite(id) || used.has(id)) {
                    while (used.has(next)) next++;
                    id = next++;
                }
                used.add(id);
                if (item.id !== undefined) idMaps[name].set(item.id, id);
                added[name].push({ ...item, id });
            });
        });

        const linked = (map, id) => (map?.has(id) ? map.get(id) : id);
        (added.expenses || []).forEach(expense => {
            if (expense.recurringId !== undefined) expense.recurringId = linked(idMaps.recurringExpenses, expense.recurringId);
            if (expense.loanId !== undefined) expense.loanId = linked(idMaps.loans, expense.loanId);
            if (!replace) expense.imported = true;
        });
        (added.loans || []).forEach(loan => loan.paymentHistory.forEach(entry => {
            if (entry.expenseId !== undefined) entry.expenseId = linked(idMaps.expenses, entry.expenseId);
        }));

        Object.entries(added).forEach(([name, items]) => {
            this[name] = replace ? items : name === 'expenses' ? [...items, ...this[name]] : [...this[name], ...items];
        });
        if (data.budget !== undefined && (replace || (option === 'merge' && data.budget > this.budget))) this.budget = data.budget;
        if (data.currency && replace) this.currency = data.currency;

        this.normalizeData();
        this.saveAllData();
        document.getElementById('importConfirmModal')?.remove();

        const count = added.expenses?.length || 0;
        const notes = [
            duplicates ? `${duplicates} already existed and were not added again` : '',
            skipped ? `${skipped} could not be read (your file is unchanged, so you can fix them and import again)` : ''
        ].filter(Boolean).join('. ');
        alert(`✅ Imported ${count} ${count === 1 ? 'expense' : 'expenses'}.${notes ? ` ${notes}.` : ''}`);
    } catch (error) {
        console.error('Import processing error:', error);
        Object.assign(this, before);
        alert('The import failed. Your data was not changed.');
        return;
    }

    try {
        this.changeCurrency(this.currency);
        this.renderAnalytics();
        this.renderChallenges();
        this.renderRecurringExpenses();
        this.renderLoans();
    } catch (error) {
        console.error('Error showing imported data:', error);
    }
};
