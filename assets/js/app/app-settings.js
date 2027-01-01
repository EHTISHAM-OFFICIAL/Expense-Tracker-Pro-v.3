// app-settings.js — Preferences, money setup, backup and resets
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const THEMES = [['dark', 'Dark'], ['light', 'Light'], ['nord', 'Nord'], ['ocean', 'Ocean'], ['sunset', 'Sunset']];

    EET.saveFinance = function (changes) {
        this.finance = Finance.clean({ ...this.finance, ...changes });
        this.moneyChanged();
    };

    // ---- Resets ----
    // Nothing is removed until this device and the cloud agree and a backup is downloaded
    EET.prepareReset = async function () {
        if (!this.cloudReady || navigator.onLine === false) return 'Connect to the internet first. Nothing was changed.';
        if (!await this.saveToFirebase()) return 'Your latest changes could not be uploaded, so nothing was reset. Try again when the connection is back.';
        // The backup and the reset must cover what other devices saved too
        if (this.schemaVersion === 2 && !await this.refreshFromCloud()) return 'Your account could not be checked, so nothing was reset. Try again.';
        try {
            this.exportData('json');
        } catch (error) {
            console.error(error);
            return 'The backup could not be downloaded, so nothing was reset.';
        }
        return '';
    };

    EET.finishReset = async function (message) {
        this.saveAllData();
        this.changeCurrency(this.currency);
        this.renderAnalytics();
        this.renderChallenges();
        this.renderRecurringExpenses();
        this.renderLoans();
        const uploaded = await this.saveToFirebase();
        this.showNotice(uploaded ? message : `${message} It will upload when the connection is back.`);
        return uploaded;
    };

    EET.openYearReset = function (year) {
        const plan = Finance.planReset(this.money(), year, localDate());
        const name = this.yearName(year);
        const { counts, before, after } = plan;
        const removed = [
            [counts.expenses, 'expenses'], [counts.incomes, 'income records'], [counts.savingsTransactions, 'savings entries'],
            [counts.loans, 'settled loans'], [counts.challenges, 'challenges']
        ].filter(([count]) => count).map(([count, label]) => `<li><b>${count}</b> ${label}</li>`);
        if (!removed.length) return this.showNotice(`${name} has no records to remove.`);
        const change = (label, a, b) => a === null ? '' : `<tr><th scope="row">${label}</th><td>${this.formatAmount(a)}</td><td>${this.formatAmount(b)}</td></tr>`;
        const word = `RESET ${year}`;
        this.openForm({
            title: `Reset ${name}`,
            intro: `
                <p>This permanently removes, from this account on every device, the records dated in <strong>${name}</strong>
                (${this.formatDate(plan.range.from)} to ${this.formatDate(plan.range.to)}):</p>
                <ul>${removed.join('')}</ul>
                <table class="mn-table"><thead><tr><th></th><th scope="col">Now</th><th scope="col">After</th></tr></thead><tbody>
                    ${change('Available balance', before.available, after.available)}
                    ${change('Total savings', before.savings, after.savings)}
                </tbody></table>
                <p>Other years, goals, open loans, recurring payments, budget and settings are kept.
                ${plan.current ? '<strong>Your balances go back to what they were when this year began.</strong>' : 'Today’s balances stay the same: what that year left in savings is carried forward.'}
                A backup file is downloaded first.</p>`,
            fields: [{ name: 'word', label: `Type ${word} to confirm`, required: true, wide: true }],
            submit: `Reset ${name}`,
            danger: true,
            onSubmit: async data => {
                if (data.word.toUpperCase() !== word) return `Type ${word} exactly.`;
                const problem = await this.prepareReset();
                if (problem) return problem;
                // Planned again, so anything added meanwhile is treated by the same rules
                const final = Finance.planReset(this.money(), year, localDate()).next;
                ['expenses', 'incomes', 'savingsTransactions', 'loans', 'challenges', 'finance'].forEach(key => { this[key] = final[key]; });
                await this.finishReset(`${name} was reset.`);
            }
        });
    };

    EET.openResetAll = function () {
        const phrase = 'DELETE EVERYTHING';
        this.openForm({
            title: 'Reset all financial data',
            intro: `
                <p>This permanently removes <strong>all</strong> expenses, income, savings goals and history, loans, recurring payments, challenges,
                your budget, targets and starting balance, from this account on every device. Saved cloud copies made when your account was upgraded are removed too.</p>
                <p>Your account, sign-in, theme, currency and preferences are kept. A backup file is downloaded first; keep it if you might want the data again.</p>`,
            fields: [{ name: 'word', label: `Type ${phrase} to confirm`, required: true, wide: true }],
            submit: 'Delete everything',
            danger: true,
            onSubmit: async data => {
                if (data.word.toUpperCase() !== phrase) return `Type ${phrase} exactly.`;
                const problem = await this.prepareReset();
                if (problem) return problem;
                ['expenses', 'recurringExpenses', 'loans', 'challenges', 'incomes', 'savingsGoals', 'savingsTransactions'].forEach(key => { this[key] = []; });
                this.budget = 0;
                const { dateFormat, startPage, countLoans, fyStartMonth, lastYearSeen, persona, setupDone, layout } = this.finance;
                this.finance = Finance.clean({ dateFormat, startPage, countLoans, fyStartMonth, lastYearSeen, persona, setupDone, layout });
                if (await this.finishReset('All financial data was removed.')) await this.deleteCloudBackups?.();
            }
        });
    };

    const bind = root => {
        if (root.dataset.bound) return;
        root.dataset.bound = '1';
        root.addEventListener('change', event => {
            const tracker = window.tracker;
            const { setting } = event.target.dataset;
            const value = event.target.value;
            if (event.target.id === 'stRestore') {
                const file = event.target.files[0];
                if (file) tracker.importData(file);
                event.target.value = '';
                return;
            }
            if (event.target.id === 'stTargetYear') { tracker.targetYear = Number(value); return tracker.renderSettings(); }
            if (!setting) return;
            if (setting === 'currency') tracker.changeCurrency(value);
            else if (setting === 'theme') tracker.changeTheme(value);
            else if (setting === 'fyStartMonth') {
                // Yearly targets belong to the year's start, so they stay with their number
                tracker.saveFinance({ fyStartMonth: Number(value), lastYearSeen: Finance.yearOf(localDate(), Number(value)) });
            } else if (setting === 'countLoans') tracker.saveFinance({ countLoans: event.target.checked });
            else tracker.saveFinance({ [setting]: value });
            tracker.renderSettings();
            tracker.showNotice('Setting saved.');
        });
        root.addEventListener('submit', event => {
            event.preventDefault();
            const tracker = window.tracker;
            const form = event.target;
            const read = name => {
                const raw = form.elements[name].value.trim();
                const n = raw === '' ? 0 : Number(raw);
                return Number.isFinite(n) && n >= 0 && n <= 1e12 ? Finance.money(Finance.cents(n)) : null;
            };
            const values = [...form.elements].filter(e => e.name).map(e => [e.name, read(e.name)]);
            if (values.some(([, v]) => v === null)) return tracker.showNotice('Enter amounts of 0 or more.');
            const data = Object.fromEntries(values);
            if (form.id === 'stMonthly') {
                tracker.budget = data.budget;
                tracker.saveFinance({ savingsTargetMonthly: data.savingsTargetMonthly });
                tracker.updateBudgetDisplay();
            } else {
                const year = tracker.targetYear || tracker.currentYear();
                tracker.saveFinance({ yearTargets: { ...tracker.finance.yearTargets, [year]: data } });
            }
            tracker.renderSettings();
            tracker.showNotice('Saved.');
        });
        root.addEventListener('click', event => {
            const act = event.target.closest('[data-act]')?.dataset.act;
            if (!act) return;
            const tracker = window.tracker;
            if (act === 'balance') tracker.openBalanceForm();
            if (act === 'backup') { tracker.exportData('json'); tracker.showNotice('Backup downloaded.'); }
            if (act === 'backup-locked') tracker.openProtectedBackup();
            if (act === 'restore') document.getElementById('stRestore').click();
            if (act === 'reset-current') tracker.openYearReset(tracker.currentYear());
            if (act === 'reset-year') tracker.openYearReset(Number(document.getElementById('stResetYear').value));
            if (act === 'reset-all') tracker.openResetAll();
            if (act === 'logout') window.authManager?.logout();
            if (act === 'setup') tracker.openSetup();
            if (act?.startsWith('cards-')) tracker.openCardsForm(act.slice(6));
            if (act === 'install' && window.installPrompt) {
                window.installPrompt.prompt();
                window.installPrompt = null;
                tracker.renderSettings();
            }
        });
    };

    EET.renderSettings = function () {
        const root = document.getElementById('settingsPage');
        if (!root) return;
        bind(root);
        const f = this.finance;
        const esc = text => this.escapeHtml(text);
        const current = this.currentYear();
        const years = Finance.years(this.money(), f.fyStartMonth, localDate());
        const target = this.targetYear || current;
        const targets = f.yearTargets[target] || {};
        const select = (setting, label, options, value) => `<label class="st-row"><span>${label}</span><select class="form-select" data-setting="${setting}">
            ${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
        const amountField = (name, label, value) => `<label class="st-row"><span>${label}</span><input class="form-input" type="number" name="${name}" min="0" step="0.01" inputmode="decimal" value="${value || ''}" placeholder="Not set"></label>`;

        root.innerHTML = `
            <header class="ln-head"><div><h1>Settings</h1><p>Changes are saved to your account and follow you to other devices.</p></div></header>
            <div class="st-grid">
                <section class="card st-general">
                    <div class="card-header"><h2 class="card-title">General</h2></div>
                    ${select('currency', 'Currency', Object.entries(this.currencies).map(([k, c]) => [k, `${k}, ${c.name}`]), this.currency)}
                    <p class="st-note">Changing currency changes the symbol only; amounts are not converted.</p>
                    ${select('theme', 'Theme', THEMES, this.theme)}
                    ${select('persona', 'I am a', [['', 'Not chosen'], ['student', 'Student'], ['working', 'Working professional'], ['business', 'Business owner'], ['other', 'Something else']], f.persona)}
                    ${select('dateFormat', 'Date format', [['auto', 'Mar 5, 2027'], ['dmy', '05/03/2027'], ['mdy', '03/05/2027'], ['ymd', '2027-03-05']], f.dateFormat)}
                    ${select('startPage', 'Open the app on', [['dashboard', 'Dashboard'], ['analytics', 'Analytics'], ['savings', 'Savings'], ['history', 'History']], f.startPage)}
                    <div class="st-row"><span>Dashboard and Savings cards</span><span class="st-inline">
                        <button type="button" class="btn btn-secondary" data-act="cards-dashboard">Dashboard</button>
                        <button type="button" class="btn btn-secondary" data-act="cards-savings">Savings</button></span></div>
                    <label class="st-row"><span>Open without internet<small>${this.offlineCopyAllowed?.() || localStorage.getItem('etp_keep') === '1'
                        ? 'Keeps a copy of your records on this device until you log out.'
                        : 'Tick “Keep me signed in” when you log in to use this.'}</small></span>
                        <input type="checkbox" data-offline-copy ${this.offlineCopyAllowed?.() ? 'checked' : ''} ${localStorage.getItem('etp_keep') === '1' ? '' : 'disabled'}></label>
                    ${this.languageRow?.() || ''}
                    ${this.lockRow?.() || ''}
                    <div class="st-row"><span>First-time setup</span><button type="button" class="btn btn-secondary" data-act="setup">Run again</button></div>
                </section>
                <section class="card st-balance">
                    <div class="card-header"><h2 class="card-title">Balance and financial year</h2></div>
                    <div class="st-row"><span>Starting balance<small>${f.openingDate ? `${this.formatAmount(f.openingBalance)} on ${this.formatDate(f.openingDate)}` : 'Not set yet'}</small></span>
                        <button type="button" class="btn btn-secondary" data-act="balance">${f.openingDate ? 'Change' : 'Set'}</button></div>
                    <label class="st-row"><span>Count loans in available balance</span><input type="checkbox" data-setting="countLoans" ${f.countLoans ? 'checked' : ''}></label>
                    ${select('fyStartMonth', 'Financial year starts in', MONTHS.map((m, i) => [i + 1, m]), f.fyStartMonth)}
                    <p class="st-note">This year is ${this.yearName(current)}. Changing the start month only regroups your records; nothing is moved or removed.</p>
                </section>
                <section class="card st-monthly">
                    <div class="card-header"><h2 class="card-title">Monthly</h2></div>
                    <form id="stMonthly" novalidate>
                        ${amountField('budget', 'Spending budget', this.budget)}
                        ${amountField('savingsTargetMonthly', 'Savings target', f.savingsTargetMonthly)}
                        <button type="submit" class="btn btn-primary">Save monthly figures</button>
                    </form>
                    <p class="st-note">Both carry over to every new month and year until you change them.</p>
                </section>
                <section class="card st-yearly">
                    <div class="card-header"><h2 class="card-title">Yearly targets</h2></div>
                    <label class="st-row"><span>Year</span><select class="form-select" id="stTargetYear">
                        ${[...new Set([current + 1, ...years])].sort((a, b) => b - a).map(y => `<option value="${y}" ${y === target ? 'selected' : ''}>${this.yearName(y)}</option>`).join('')}</select></label>
                    <form id="stYearly" novalidate>
                        ${amountField('savings', 'Save at least', targets.savings)}
                        ${amountField('spending', 'Spend at most', targets.spending)}
                        ${amountField('income', 'Earn at least', targets.income)}
                        <button type="submit" class="btn btn-primary">Save targets for ${this.yearName(target)}</button>
                    </form>
                    <p class="st-note">Each year has its own targets. A new year starts with none.</p>
                </section>
                <section class="card st-backup">
                    <div class="card-header"><h2 class="card-title">Backup and restore</h2></div>
                    <p class="st-note">A backup holds expenses, income, savings, loans, recurring payments, challenges and money settings. Restoring lets you merge it with what you have or replace it.</p>
                    <div class="st-buttons">
                        <button type="button" class="btn btn-primary" data-act="backup"><i class="fas fa-download" aria-hidden="true"></i> Download backup</button>
                        <button type="button" class="btn btn-secondary" data-act="backup-locked"><i class="fas fa-lock" aria-hidden="true"></i> Download with password</button>
                        <button type="button" class="btn btn-secondary" data-act="restore"><i class="fas fa-upload" aria-hidden="true"></i> Restore from file</button>
                        <input type="file" id="stRestore" accept=".json,.csv" hidden aria-label="Backup file">
                    </div>
                </section>
                <section class="card st-account">
                    <div class="card-header"><h2 class="card-title">Account</h2></div>
                    <div class="st-row"><span>${esc(window.authManager?.currentUser?.email || 'Signed in')}</span><button type="button" class="btn btn-secondary" data-act="logout">Log out</button></div>
                    <p class="st-note st-recaptcha" translate="no">This site is protected by reCAPTCHA and the Google <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacy Policy</a> and <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Terms of Service</a> apply.</p>
                    ${window.matchMedia('(display-mode: standalone)').matches ? '' : `
                    <div class="st-row"><span>Install on this device</span>${window.installPrompt ? '<button type="button" class="btn btn-primary" data-act="install">Install app</button>' : ''}</div>
                    <p class="st-note">On Android, open the browser menu and choose Install app or Add to Home screen. On iPhone, open this site in Safari, tap Share, then Add to Home Screen.</p>`}
                </section>
                <section class="card st-danger st-reset">
                    <div class="card-header"><h2 class="card-title">Reset data</h2></div>
                    <p class="st-note">You do not need to reset for a new year. These remove records for good, after downloading a backup.</p>
                    <div class="st-row"><span>This year (${this.yearName(current)})</span><button type="button" class="btn btn-secondary" data-act="reset-current">Reset this year</button></div>
                    <div class="st-row"><span>A chosen year</span><span class="st-inline">
                        <select class="form-select" id="stResetYear" aria-label="Year to reset">${years.map(y => `<option value="${y}">${this.yearName(y)}</option>`).join('')}</select>
                        <button type="button" class="btn btn-secondary" data-act="reset-year">Reset</button></span></div>
                    <div class="st-row"><span>All financial data</span><button type="button" class="btn btn-danger" data-act="reset-all">Reset everything</button></div>
                </section>
            </div>`;
    };
})();
