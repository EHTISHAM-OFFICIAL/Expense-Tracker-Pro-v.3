import { initializeAppCheck, ReCaptchaV3Provider } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js';

// App Check: lets the database refuse requests that do not come from this site.
// This is the reCAPTCHA v3 *site* key, which is public. The secret key stays in the Firebase console.
const SITE_KEY = '6LcMAFYuAAAAAMFM0rr16mTdY3OMIO2tWyeZiIB9';

// Call before the app's first database or sign-in request
export function startAppCheck(app) {
    if (!SITE_KEY) return;
    try {
        initializeAppCheck(app, { provider: new ReCaptchaV3Provider(SITE_KEY), isTokenAutoRefreshEnabled: true });
    } catch (error) {
        console.warn('App Check could not start:', error);
    }
}
