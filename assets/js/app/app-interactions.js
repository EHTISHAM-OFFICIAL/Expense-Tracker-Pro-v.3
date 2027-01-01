/* App-wide interaction layer.
 * Adds meaningful drill-downs to existing summaries without replacing their
 * CRUD handlers, financial calculations, or Firebase data flow.
 */
(function () {
    'use strict';

    const SELECTOR = '.qs-tile, .cmp-list > li, .freq-list > li, .hs-cat, .ln-total, .share-list > li';
    const tracker = () => window.tracker;

    function categoryKey(label, app) {
        const value = String(label || '').toLocaleLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, ' ').trim();
        if (!value) return '';
        const categories = app && app.categories ? app.categories : {};
        return Object.keys(categories).find(key => {
            const name = String(categories[key] && categories[key].name || key).toLocaleLowerCase();
            return value === name || value.includes(name);
        }) || '';
    }

    function enhance(root) {
        if (!root || !root.querySelectorAll) return;
        const items = root.matches && root.matches(SELECTOR) ? [root, ...root.querySelectorAll(SELECTOR)] : [...root.querySelectorAll(SELECTOR)];
        items.forEach(item => {
            if (item.dataset.interactionReady === '1') return;
            item.dataset.interactionReady = '1';
            item.classList.add('interaction-surface');
            item.tabIndex = 0;
            item.setAttribute('role', 'button');
            if (!item.hasAttribute('aria-label')) {
                const label = item.innerText.replace(/\\s+/g, ' ').trim();
                if (label) item.setAttribute('aria-label', label + '. Activate to explore related details.');
            }
        });
    }

    function setQuickFilter(app, quick, category, search) {
        if (!app) return;
        app.switchPage && app.switchPage('dashboard');
        app.filters = Object.assign({}, app.filters || {}, {
            quickFilter: quick || 'all',
            category: category || '',
            payment: '',
            search: String(search || '').trim().toLowerCase(),
            dateFrom: '',
            dateTo: ''
        });
        const fields = {
            searchInput: app.filters.search,
            categoryFilter: app.filters.category,
            paymentFilter: '',
            dateFrom: '',
            dateTo: ''
        };
        Object.keys(fields).forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = fields[id];
        });
        document.querySelectorAll('.quick-filter-btn').forEach(button => {
            button.classList.toggle('active', button.dataset.filter === app.filters.quickFilter);
        });
        app.applyFilters && app.applyFilters();
        app.renderCategoryBreakdown && app.renderCategoryBreakdown();
        const list = document.getElementById('expensesList');
        if (list) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function handleSurface(item) {
        const app = tracker();
        if (!app) return;
        if (item.matches('.qs-tile')) {
            const label = (item.querySelector('.qs-label')?.textContent || '').trim().toLowerCase();
            if (label === 'today') return setQuickFilter(app, 'today');
            if (label === 'last 7 days') return setQuickFilter(app, 'week');
            if (label === 'biggest this month') {
                const note = item.querySelector('.qs-note')?.textContent || '';
                return setQuickFilter(app, 'month', '', note);
            }
            if (label === 'no-spend days') {
                app.switchPage && app.switchPage('analytics');
                document.getElementById('spendingHeatmap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }

        if (item.matches('.cmp-list > li')) {
            const key = categoryKey(item.querySelector('.cmp-name')?.textContent, app);
            if (key) {
                app.filterByCategory ? app.filterByCategory(key) : setQuickFilter(app, 'month', key);
                app.switchPage && app.switchPage('dashboard');
            }
            return;
        }

        if (item.matches('.freq-list > li')) {
            const name = item.querySelector('.freq-name')?.childNodes[0]?.textContent?.trim()
                || item.querySelector('.freq-name')?.textContent?.trim() || '';
            if (name) setQuickFilter(app, 'all', '', name);
            return;
        }

        if (item.matches('.hs-cat')) {
            const key = categoryKey(item.querySelector('p span')?.textContent || item.textContent, app);
            if (!key) return;
            app.history = Object.assign({}, app.history || {}, {
                kind: 'expense', category: key, shown: 50, search: ''
            });
            app.renderHistoryList && app.renderHistoryList();
            document.getElementById('hsList')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }

        if (item.matches('.ln-total')) {
            const section = item.classList.contains('ln-owed') ? 'You owe' : 'Owed to you';
            const heading = [...document.querySelectorAll('#loansList .ln-section')]
                .find(node => node.textContent.trim().startsWith(section));
            heading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            if (heading) {
                heading.classList.add('interaction-highlight');
                setTimeout(() => heading.classList.remove('interaction-highlight'), 1100);
            }
            return;
        }

        if (item.matches('.share-list > li')) {
            const key = categoryKey(item.querySelector('span')?.textContent || item.textContent, app);
            if (!key) return;
            const rows = [...document.querySelectorAll('#recurringExpensesList .rc-row')];
            const matching = rows.filter(row => {
                const record = (app.recurringExpenses || []).find(entry =>
                    String(entry.description || '') === String(row.querySelector('.rc-main h3')?.textContent || ''));
                return record && app.getValidCategory(record.category) === key;
            });
            rows.forEach(row => row.classList.toggle('interaction-muted', matching.length > 0 && !matching.includes(row)));
            matching.forEach(row => row.classList.add('interaction-highlight'));
            document.getElementById('recurringExpensesList')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(() => {
                rows.forEach(row => row.classList.remove('interaction-muted', 'interaction-highlight'));
            }, 1800);
        }
    }

    function bind() {
        enhance(document);
        document.addEventListener('click', event => {
            const item = event.target.closest(SELECTOR);
            if (!item || event.target.closest('button, a, input, select, textarea, summary')) return;
            handleSurface(item);
        });
        document.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const item = event.target.closest(SELECTOR);
            if (!item || event.target !== item) return;
            event.preventDefault();
            handleSurface(item);
        });

        const observer = new MutationObserver(records => {
            records.forEach(record => record.addedNodes.forEach(node => {
                if (node.nodeType === 1) enhance(node);
            }));
        });
        if (document.body) observer.observe(document.body, { childList: true, subtree: true });
    }

    // Category doughnut segments are genuine drill-down controls, not just decoration.
    const AppClass = typeof EnhancedExpenseTracker !== 'undefined' ? EnhancedExpenseTracker : null;
    const proto = AppClass && AppClass.prototype;
    if (proto && typeof proto.initCategoryChart === 'function') {
        const original = proto.initCategoryChart;
        proto.initCategoryChart = function () {
            const result = original.apply(this, arguments);
            const chart = this.categoryChart;
            if (!chart) return result;
            chart.options.onClick = (event, elements) => {
                if (!elements || !elements.length) return;
                const label = chart.data.labels[elements[0].index];
                const key = Object.keys(this.categories || {}).find(k => this.categories[k].name === label);
                if (key) setQuickFilter(this, 'all', key);
            };
            chart.options.onHover = (event, elements) => {
                const target = event && event.native && event.native.target;
                if (target) target.style.cursor = elements && elements.length ? 'pointer' : 'default';
            };
            chart.update('none');
            return result;
        };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
    else bind();
})();
