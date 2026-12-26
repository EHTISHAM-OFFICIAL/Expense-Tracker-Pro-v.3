// app-a11y.js — Keyboard and screen-reader support for every dialog
(function () {
    const FOCUSABLE = 'button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
    const visible = root => [...root.querySelectorAll(FOCUSABLE)].filter(el => el.getClientRects().length);
    const openDialog = () => [...document.querySelectorAll('.modal.active')].pop();
    const returnTo = new WeakMap();
    let lastOutside = null;

    function describe(modal) {
        const box = modal.querySelector('.modal-content');
        if (box && !box.matches('[role="alertdialog"]')) {
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            const title = modal.querySelector('.modal-title');
            if (title) {
                title.id = title.id || `${modal.id || 'dialog'}Title`;
                modal.setAttribute('aria-labelledby', title.id);
            }
        }
        modal.querySelectorAll('.close-btn').forEach(button => button.setAttribute('aria-label', 'Close'));
    }

    document.addEventListener('focusin', event => {
        if (!event.target.closest('.modal')) lastOutside = event.target;
    });

    // Keep Tab inside the open dialog
    document.addEventListener('keydown', event => {
        const modal = openDialog();
        if (!modal) return;
        if (event.key === 'Escape' && modal.id === 'importConfirmModal') modal.remove();
        if (event.key !== 'Tab') return;
        const items = visible(modal);
        if (!items.length) return event.preventDefault();
        const first = items[0], last = items[items.length - 1];
        const inside = modal.contains(document.activeElement);
        if (event.shiftKey && (!inside || document.activeElement === first)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (!inside || document.activeElement === last)) { event.preventDefault(); first.focus(); }
    });

    document.addEventListener('DOMContentLoaded', () => {
        const watch = modal => {
            describe(modal);
            const changed = () => {
                if (modal.classList.contains('active')) {
                    if (returnTo.has(modal)) return;
                    returnTo.set(modal, lastOutside);
                    setTimeout(() => {
                        if (!modal.contains(document.activeElement)) visible(modal)[0]?.focus();
                    }, 150);
                } else if (returnTo.has(modal)) {
                    returnTo.get(modal)?.focus?.();
                    returnTo.delete(modal);
                }
            };
            new MutationObserver(changed).observe(modal, { attributes: true, attributeFilter: ['class'] });
            changed();
        };
        document.querySelectorAll('.modal').forEach(watch);
        // Dialogs created later (import, undo prompts)
        new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
            if (node.nodeType === 1 && node.classList.contains('modal')) watch(node);
        }))).observe(document.body, { childList: true });

        // Cards that act like buttons answer the keyboard too
        document.addEventListener('keydown', event => {
            if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[role="button"]:not(button)')) {
                event.preventDefault();
                event.target.click();
            }
        });
    });
})();
