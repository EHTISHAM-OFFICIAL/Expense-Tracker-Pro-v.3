// sw.js — Lets the installed app open quickly and without a connection.
// It stores app files and public libraries only. Account data and sign-in
// requests go straight to Firebase and are never stored here.
const CACHE = 'etp-v12';
const SHELL = [
    './',
    'index.html',
    'login.html',
    'manifest.webmanifest',
    'favicon.ico',
    'assets/icons/icon-192.png',
    'assets/icons/icon-512.png',
    'assets/icons/apple-touch-icon.png',
    'assets/js/pwa.js',
    'assets/js/firebase/offline-store.js',
    'assets/css/analytics.css',
    'assets/css/challenges.css',
    'assets/css/dashboard.css',
    'assets/css/details.css',
    'assets/css/insights.css',
    'assets/css/loans.css',
    'assets/css/mobile.css',
    'assets/css/money.css',
    'assets/css/recurring.css',
    'assets/css/scanner.css',
    'assets/css/styles.css',
    'assets/css/theme.css',
    'assets/js/app/app-tabs.js', 'assets/js/app/app-a11y.js',
    'assets/js/app/app-analytics.js',
    'assets/js/app/app-core.js',
    'assets/js/app/app-details.js',
    'assets/js/app/app-events.js',
    'assets/js/app/app-expenses.js',
    'assets/js/app/app-features.js',
    'assets/js/app/app-finance.js',
    'assets/js/app/app-history.js',
    'assets/js/app/app-import.js',
    'assets/js/app/app-insights.js',
    'assets/js/app/app-loans.js',
    'assets/js/app/app-modals.js',
    'assets/js/app/app-money.js',
    'assets/js/app/app-planner.js',
    'assets/js/app/app-quick.js',
    'assets/js/app/app-lang.js',
    'assets/js/app/app-lock.js',
    'assets/js/app/lang-ur.js',
    'assets/js/app/app-offline.js',
    'assets/js/app/app-recap.js',
    'assets/js/app/app-explore.js',
    'assets/js/app/app-interactions.js',
    'assets/css/interactions.css',
    'assets/js/app/app-backup.js',
    'assets/js/app/app-recurring.js',
    'assets/js/app/app-reminders.js',
    'assets/js/app/app-savings.js',
    'assets/js/app/app-receipt.js',
    'assets/js/app/app-scanner.js',
    'assets/js/app/app-setup.js',
    'assets/js/app/app-settings.js',
    'assets/js/app/app-utils.js',
    'assets/js/auth/auth.js',
    'assets/js/firebase/firebase-config.js',
    'assets/js/firebase/firebase-sync.js',
    'assets/js/firebase/app-check.js',
];
const LIBRARIES = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
// An address with an exact version never changes, so the stored copy can be used
const FIXED = /\/firebasejs\/\d+\.\d+\.\d+\/|@\d+\.\d+\.\d+\/|\/ajax\/libs\/[^/]+\/\d+\.\d+\.\d+\/|\/\/fonts\.gstatic\.com\//;

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(caches.keys()
        .then(names => Promise.all(names.filter(name => name !== CACHE).map(name => caches.delete(name))))
        .then(() => self.clients.claim()));
});

async function fromNetwork(request, target, options) {
    const response = await fetch(target, options);
    if (response.ok && !response.redirected) {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone()).catch(() => {}); // storage may be full
    }
    return response;
}

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    const own = url.origin === self.location.origin;
    if (own ? url.pathname.startsWith('/__/') : !LIBRARIES.includes(url.hostname)) return;

    // Libraries are fetched with CORS so that an error page is never stored as a script
    const target = own ? request : request.url;
    const options = own ? undefined : { mode: 'cors', credentials: 'omit' };

    if (!own && FIXED.test(request.url)) {
        event.respondWith(caches.match(request).then(stored => stored || fromNetwork(request, target, options)));
        return;
    }
    // Everything else: newest first, so a new release shows up straight away
    event.respondWith(fromNetwork(request, target, options).catch(async error => {
        const stored = await caches.match(request, { ignoreSearch: own });
        if (stored) return stored;
        if (request.mode === 'navigate') return caches.match('login.html');
        throw error;
    }));
});
