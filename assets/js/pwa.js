// pwa.js — Makes the site installable. Only app files are cached (see sw.js),
// never account data.
(function () {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js').catch(error => console.warn('Offline support is off:', error));
        });
    }
    // Chrome and Edge offer this; keep it for the button in Settings
    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        window.installPrompt = event;
        window.tracker?.cloudReady && window.tracker.renderSettings?.();
    });
    window.addEventListener('appinstalled', () => { window.installPrompt = null; });
})();
