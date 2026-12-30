// app-offline.js — What the app does differently while opened without internet
(function () {
    const EET = EnhancedExpenseTracker.prototype;

    // Automatic entries wait for the cloud's data, or two devices could add the same one twice
    const addDueRecurring = EET.addDueRecurring;
    EET.addDueRecurring = function () {
        return this.offlineMode ? [] : addDueRecurring.call(this);
    };
    const checkNewYear = EET.checkNewYear;
    EET.checkNewYear = function () {
        if (!this.offlineMode) checkNewYear.call(this);
    };

    EET.showOfflineBanner = function () {
        let banner = document.getElementById('offlineBanner');
        if (!this.offlineMode) return banner?.remove();
        if (!banner) {
            const first = document.getElementById('dashboardPage');
            if (!first) return;
            banner = document.createElement('div');
            banner.id = 'offlineBanner';
            banner.setAttribute('role', 'status');
            banner.addEventListener('click', event => {
                if (event.target.closest('button')) window.location.reload();
            });
            first.before(banner);
        }
        const when = new Date(this.offlineSince).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
        banner.innerHTML = this.backOnline
            ? `<i class="fas fa-wifi" aria-hidden="true"></i><p><b>You are back online</b><small>Sync when you have finished what you are typing.</small></p>
               <button type="button" class="btn btn-primary">Sync now</button>`
            : `<i class="fas fa-plug" aria-hidden="true"></i><p><b>You are offline</b><small>Showing your records as of ${when}. Changes are saved on this device and sync when you are back.</small></p>`;
    };

    const renderAll = EET.renderAll;
    EET.renderAll = function () {
        renderAll.call(this);
        this.showOfflineBanner();
    };

    document.addEventListener('change', event => {
        if (!event.target.matches('[data-offline-copy]')) return;
        const on = event.target.checked;
        window.tracker.setOfflineCopy(on).then(() => window.tracker.showNotice(on
            ? 'This device can now open your records without internet.'
            : 'The offline copy was removed from this device.'));
    });
})();
