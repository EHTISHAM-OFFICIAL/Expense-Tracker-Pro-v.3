// On phones the long pages show one section at a time, picked from tabs.
// Larger screens show everything, as before.
(() => {
    const has = selector => el => el.matches(selector) || Boolean(el.querySelector(selector));
    const any = (...selectors) => el => selectors.some(s => has(s)(el));
    const PAGES = {
        savings: [
            ['goals', 'Goals', any('.sv-hero', '.sv-goals', '.mn-empty', '.sv-ideas', '#semester')],
            ['income', 'Income', any('.sv-row')],
            ['charts', 'Charts', any('.sv-insights', '#svGrowth', '.sv-best', '.mn-table')],
            ['log', 'History', any('#svLog')]
        ],
        analytics: [
            ['overview', 'Overview', any('#explore', '#analyticsPatternStats', '#monthlyChart', '.an-insights')],
            ['breakdown', 'Breakdown', any('#anPeriod', '.an-split', '#heatmapCalendar', '.heatmap-calendar')],
            ['advice', 'Advice', any('#adviceSection', '#monthlyPredictions', '#savingsPotential')]
        ],
        history: [
            ['summary', 'Summary', any('.hs-hero', '.mn-tiles', '.mn-two')],
            ['months', 'Months', any('#hsChart', '.hs-months')],
            ['records', 'Records', any('#hsList')]
        ]
    };
    // Headings and period pickers that stay above the tabs on every one
    const ALWAYS = 'header, .an-head, .ln-head, .hs-filters, .cards-btn, .sec-tabs';
    const chosen = {};

    function group(name) {
        const page = document.getElementById(`${name}Page`);
        if (!page) return;
        const tabs = PAGES[name];
        const present = new Set();
        const children = [...page.children].filter(el => !el.matches(ALWAYS));
        children.forEach(el => {
            const key = tabs.find(([, , match]) => match(el))?.[0];
            if (!key) return;
            el.dataset.sec = key;
            if (!el.classList.contains('card-off')) present.add(key);
        });
        const shown = tabs.filter(([key]) => present.has(key));
        let bar = page.querySelector(':scope > .sec-tabs');
        const first = children.find(el => el.dataset.sec);
        if (shown.length < 2 || !first) {
            bar?.remove();
            children.forEach(el => { if (el.classList.contains('sec-off')) el.classList.remove('sec-off'); });
            return;
        }
        const active = present.has(chosen[name]) ? chosen[name] : shown[0][0];
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'sec-tabs';
            bar.setAttribute('role', 'group');
            bar.setAttribute('aria-label', 'Sections of this page');
            bar.addEventListener('click', event => {
                const button = event.target.closest('button[data-tab]');
                if (!button) return;
                chosen[name] = button.dataset.tab;
                group(name);
                // Start the new section from its top, not from wherever the last one was
                if (bar.getBoundingClientRect().top <= 1) window.scrollTo({ top: bar.nextElementSibling.offsetTop - bar.offsetHeight - 8 });
            });
        }
        const keys = shown.map(([key]) => key).join();
        if (bar.dataset.keys !== keys) {
            bar.dataset.keys = keys;
            bar.innerHTML = shown.map(([key, label]) => `<button type="button" data-tab="${key}">${label}</button>`).join('');
        }
        bar.querySelectorAll('button').forEach(b => {
            const on = String(b.dataset.tab === active);
            if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
        });
        // The bar sits after the fixed top blocks, whatever order the cards are in
        const anchor = children.find(el => el.dataset.sec);
        if (bar.nextElementSibling !== anchor) page.insertBefore(bar, anchor);
        children.forEach(el => {
            const off = Boolean(el.dataset.sec) && el.dataset.sec !== active;
            if (el.classList.contains('sec-off') !== off) el.classList.toggle('sec-off', off);
        });
    }

    // Lets a jump to something in another section bring that section forward first
    EnhancedExpenseTracker.prototype.showSection = function (element) {
        // The page may have just been redrawn and not sorted into sections yet
        const page = element?.closest('.page');
        if (page && PAGES[page.id.replace(/Page$/, '')]) group(page.id.replace(/Page$/, ''));
        const block = element?.closest('[data-sec]');
        if (!block) return;
        const name = block.parentElement.id.replace(/Page$/, '');
        chosen[name] = block.dataset.sec;
        group(name);
    };

    document.addEventListener('DOMContentLoaded', () => {
        Object.keys(PAGES).forEach(name => {
            const page = document.getElementById(`${name}Page`);
            if (!page) return;
            let queued = false;
            const later = () => {
                if (queued) return;
                queued = true;
                queueMicrotask(() => { queued = false; group(name); });
            };
            // Pages redraw themselves, and cards can be hidden or moved
            new MutationObserver(later).observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
            later();
        });

        // All-time figures stay folded on phones and open elsewhere
        const figures = document.querySelector('.all-time');
        const phone = window.matchMedia('(max-width: 768px)');
        const fold = () => { if (figures) figures.open = !phone.matches; };
        phone.addEventListener('change', fold);
        fold();
    });
})();
