// app-setup.js — A short first-time setup, and choosing which cards to see.
(function () {
    const EET = EnhancedExpenseTracker.prototype;
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const PEOPLE = [['student', '🎓', 'Student', 'Pocket money, Eidi, scholarship'], ['working', '💼', 'I have a job', 'Salary and side income'],
        ['business', '🏪', 'I run a business', 'Income that varies'], ['other', '✨', 'Something else', 'A bit of everything']];

    const dialog = (id, title, body) => {
        document.getElementById(id)?.remove();
        const modal = document.createElement('div');
        modal.className = 'modal active money-modal';
        modal.id = id;
        modal.innerHTML = `<div class="modal-content">
            <div class="modal-header"><h2 class="modal-title">${title}</h2>
                <button type="button" class="close-btn" data-close aria-label="Close"><i class="fas fa-times"></i></button></div>
            ${body}</div>`;
        document.body.appendChild(modal);
        return modal;
    };

    // ---- First-time setup ----
    EET.isNewAccount = function () {
        return !this.finance.setupDone && !this.lockedSets.size && !this.finance.openingDate && !this.budget
            && ![this.expenses, this.incomes, this.savingsTransactions, this.loans].some(list => list.length);
    };

    EET.openSetup = function () {
        if (!this.canRecordMoney()) return;
        const plan = this.finance.regularIncome;
        const hasBalance = Boolean(this.finance.openingDate);
        const tomorrow = shiftDay(localDate(), 1);
        let persona = this.finance.persona || 'student';
        let step = 0;
        const modal = dialog('setupModal', 'Welcome', `
            <p class="su-steps" aria-live="polite"></p>
            <section data-step="0">
                <h3>Which one sounds like you?</h3>
                <div class="su-who">${PEOPLE.map(([key, icon, name, note]) => `
                    <button type="button" data-who="${key}" aria-pressed="${key === persona}"><span aria-hidden="true">${icon}</span><b>${name}</b><small>${note}</small></button>`).join('')}</div>
            </section>
            <section data-step="1" hidden>
                <h3>Where do you stand today?</h3>
                ${hasBalance ? '<p class="su-note">Your starting balance is already set. Change it in Settings.</p>' : `
                <label class="form-label" for="suBalance">Money you have right now</label>
                <input class="form-input" id="suBalance" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Cash and bank together">`}
                <label class="form-label" for="suBudget">Most you want to spend in a month</label>
                <input class="form-input" id="suBudget" type="number" inputmode="decimal" min="0" step="0.01" value="${this.budget || ''}" placeholder="You can set this later">
            </section>
            <section data-step="2" hidden>
                <h3 id="suMoneyTitle"></h3>
                <label class="form-label" for="suAmount">Amount</label>
                <input class="form-input" id="suAmount" type="number" inputmode="decimal" min="0" step="0.01" value="${plan?.amount || ''}" placeholder="Leave empty to skip">
                <div class="su-two">
                    <div><label class="form-label" for="suEvery">How often</label>
                        <select class="form-select" id="suEvery"><option value="monthly">Every month</option><option value="weekly" ${plan?.frequency === 'weekly' ? 'selected' : ''}>Every week</option></select></div>
                    <div><label class="form-label" for="suNext">Next one on</label>
                        <input class="form-input" id="suNext" type="date" min="${tomorrow}" value="${plan?.nextDate > localDate() ? plan.nextDate : `${Finance.shiftMonth(localDate().slice(0, 7), 1)}-01`}"></div>
                </div>
                <label class="su-check"><input type="checkbox" id="suAuto" ${!plan || plan.auto ? 'checked' : ''}> Add it automatically on that day</label>
            </section>
            <p class="mf-error" role="alert" hidden></p>
            <div class="su-actions">
                <button type="button" class="btn btn-secondary" data-back></button>
                <button type="button" class="btn btn-primary" data-next></button>
            </div>`);
        const $ = selector => modal.querySelector(selector);
        const value = id => $(id)?.value.trim() || '';
        const error = $('.mf-error');
        const show = () => {
            modal.querySelectorAll('[data-step]').forEach(s => { s.hidden = Number(s.dataset.step) !== step; });
            $('.su-steps').textContent = `Step ${step + 1} of 3`;
            $('[data-back]').textContent = step ? 'Back' : 'Skip for now';
            $('[data-next]').textContent = step === 2 ? 'Finish' : 'Next';
            $('#suMoneyTitle').textContent = persona === 'student' ? 'Do you get pocket money on a schedule?' : 'Does money arrive on a schedule?';
            error.hidden = true;
        };
        const finish = () => {
            const amount = Number(value('#suAmount'));
            const next = value('#suNext');
            // Money arriving today is already part of today's balance
            if (amount > 0 && !(next > localDate())) { error.textContent = 'Choose a date after today.'; error.hidden = false; return; }
            const changes = { persona, setupDone: true };
            if (!hasBalance && value('#suBalance') !== '') Object.assign(changes, { openingDate: localDate(), openingBalance: Number(value('#suBalance')) });
            if (amount > 0) {
                const source = persona === 'student' ? 'pocket' : persona === 'business' ? 'business' : persona === 'working' ? 'salary' : 'other';
                changes.regularIncome = { amount, source: plan?.source || source, frequency: value('#suEvery'), day: Number(next.slice(8)), nextDate: next, auto: $('#suAuto').checked };
            }
            if (value('#suBudget') !== '') this.budget = Math.max(0, Finance.money(Finance.cents(value('#suBudget'))));
            this.finance = Finance.clean({ ...this.finance, ...changes });
            modal.remove();
            this.moneyChanged();
            this.updateBudgetDisplay();
            this.showNotice('All set. Tap + to add your first expense.');
        };
        modal.addEventListener('click', event => {
            const who = event.target.closest('[data-who]');
            if (who) {
                persona = who.dataset.who;
                modal.querySelectorAll('[data-who]').forEach(b => b.setAttribute('aria-pressed', String(b === who)));
            }
            const skipped = event.target.closest('[data-close]') || (step === 0 && event.target.closest('[data-back]'));
            if (skipped) { modal.remove(); return this.saveFinance({ setupDone: true }); }
            if (event.target.closest('[data-back]')) { step--; show(); }
            if (event.target.closest('[data-next]')) {
                if ([...modal.querySelectorAll(`[data-step="${step}"] input[type="number"]`)].some(i => i.value && !(Number(i.value) >= 0 && Number(i.value) <= 1e12))) {
                    error.textContent = 'Amounts cannot be negative.';
                    error.hidden = false;
                } else if (step < 2) { step++; show(); } else finish();
            }
        });
        show();
    };

    window.addEventListener('userDataLoaded', () => {
        const tracker = window.tracker;
        if (tracker?.cloudReady && tracker.isNewAccount()) tracker.openSetup();
    });

    // ---- Choosing and ordering cards ----
    const CARDS = {
        dashboard: {
            reminders: ['Reminders', page => page.querySelector('#reminders')],
            figures: ['Key figures', page => page.querySelector('.all-time')],
            money: ['Your money', page => page.querySelector('#moneyOverview')],
            runway: ['Will it last', page => page.querySelector('#runway')],
            chart: ['This month, day by day', page => page.querySelector('.mc-card')],
            stats: ['Today and this week', page => page.querySelector('#quickStats')],
            expenses: ['Expenses and insights', page => page.querySelector('.main-content')]
        },
        savings: {
            goals: ['Your goals', page => [...page.querySelectorAll('.sv-goals, .mn-empty, .sv-ideas')]],
            income: ['Money in, streak and badges', page => page.querySelector('.sv-row')],
            semester: ['Semester planner', page => page.querySelector('#semester')],
            ideas: ['What your records suggest', page => page.querySelector('.sv-insights')?.closest('section')],
            charts: ['Savings charts', page => page.querySelector('#svGrowth')?.closest('.mn-two')],
            compare: ['Comparisons', page => page.querySelector('.sv-best, .mn-table')?.closest('.mn-two')],
            history: ['Savings history', page => page.querySelector('#svLog')]
        }
    };
    const orderOf = (finance, name) => {
        const all = Object.keys(CARDS[name]);
        const saved = (finance.layout?.[name]?.order || []).filter(key => all.includes(key));
        return [...saved, ...all.filter(key => !saved.includes(key))];
    };

    EET.applyCards = function (name) {
        const page = document.getElementById(`${name}Page`);
        if (!page || !this.cloudReady) return;
        const layout = this.finance.layout?.[name];
        const blocks = Object.entries(CARDS[name]).map(([key, [, find]]) => [key, [find(page)].flat().filter(Boolean)]);
        blocks.forEach(([key, list]) => list.forEach(el => el.classList.toggle('card-off', Boolean(layout?.hidden.includes(key)))));

        let button = page.querySelector('.cards-btn');
        const first = blocks.find(([, list]) => list.length)?.[1][0];
        if (!first) return;
        const parent = first.parentElement;
        // Only move things once someone has chosen an order
        if (layout?.order.length || button?.dataset.moved) {
            const map = Object.fromEntries(blocks);
            orderOf(this.finance, name).forEach(key => (map[key] || []).forEach(el => parent.appendChild(el)));
        }
        if (!button) {
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'cards-btn';
            button.innerHTML = '<i class="fas fa-sliders" aria-hidden="true"></i> Choose and reorder cards';
            button.addEventListener('click', () => window.tracker.openCardsForm(name));
        }
        if (layout?.order.length) button.dataset.moved = '1';
        parent.appendChild(button);
    };

    EET.openCardsForm = function (name) {
        if (!this.canRecordMoney()) return;
        let order = orderOf(this.finance, name);
        const hidden = new Set(this.finance.layout?.[name]?.hidden || []);
        const modal = dialog('cardsModal', `${name === 'dashboard' ? 'Dashboard' : 'Savings'} cards`, `
            <p class="su-note">Untick a card to hide it. Use the arrows to move it. Nothing is deleted.</p>
            <ul class="cd-list"></ul>
            <div class="su-actions">
                <button type="button" class="btn btn-secondary" data-reset>Back to normal</button>
                <button type="button" class="btn btn-primary" data-save>Save</button>
            </div>`);
        const list = modal.querySelector('.cd-list');
        const draw = () => {
            list.innerHTML = order.map((key, i) => `<li>
                <label><input type="checkbox" data-key="${key}" ${hidden.has(key) ? '' : 'checked'}> ${esc(CARDS[name][key][0])}</label>
                <button type="button" data-move="-1" data-key="${key}" aria-label="Move ${esc(CARDS[name][key][0])} up" ${i ? '' : 'disabled'}><i class="fas fa-arrow-up"></i></button>
                <button type="button" data-move="1" data-key="${key}" aria-label="Move ${esc(CARDS[name][key][0])} down" ${i < order.length - 1 ? '' : 'disabled'}><i class="fas fa-arrow-down"></i></button></li>`).join('');
        };
        const save = value => {
            const layout = { ...this.finance.layout };
            if (value) layout[name] = value; else delete layout[name];
            this.finance = Finance.clean({ ...this.finance, layout });
            modal.remove();
            this.moneyChanged();
            if (name === 'savings') this.renderSavings();
            this.applyCards(name);
        };
        list.addEventListener('change', event => {
            const key = event.target.dataset.key;
            if (event.target.checked) hidden.delete(key); else hidden.add(key);
        });
        modal.addEventListener('click', event => {
            if (event.target === modal || event.target.closest('[data-close]')) return modal.remove();
            const move = event.target.closest('[data-move]');
            if (move) {
                const from = order.indexOf(move.dataset.key), to = from + Number(move.dataset.move);
                if (order[to]) [order[from], order[to]] = [order[to], order[from]];
                draw();
                list.querySelector(`[data-move="${move.dataset.move}"][data-key="${move.dataset.key}"]:not(:disabled)`)?.focus();
            }
            if (event.target.closest('[data-reset]')) {
                // The page is already in its own order after a reload
                const moved = this.finance.layout?.[name]?.order.length;
                save(null);
                if (moved) {
                    order = Object.keys(CARDS[name]);
                    const page = document.getElementById(`${name}Page`);
                    order.forEach(key => [CARDS[name][key][1](page)].flat().filter(Boolean).forEach(el => el.parentElement.appendChild(el)));
                    this.applyCards(name);
                }
            }
            if (event.target.closest('[data-save]')) {
                const usual = order.join() === Object.keys(CARDS[name]).join();
                save({ order: usual ? [] : order, hidden: [...hidden] });
            }
        });
        draw();
    };

    const after = (method, extra) => {
        const original = EET[method];
        EET[method] = function (...args) {
            const result = original.apply(this, args);
            extra.apply(this, args);
            return result;
        };
    };
    after('renderAll', function () { this.applyCards('dashboard'); });
    after('renderSavings', function () { this.applyCards('savings'); });
    after('switchPage', function (page) { if (page === 'dashboard') this.applyCards('dashboard'); });
})();
