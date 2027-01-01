import {
    initializeAppCheck,
    ReCaptchaEnterpriseProvider
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js';

// Public reCAPTCHA Enterprise site key for the existing "Expense Tracker" key.
// This is intentionally the same key registered for this Firebase web app.
// A site key is public; never place the reCAPTCHA secret key in client-side code.
const SITE_KEY = '6Le2dFYuAAAAAIS6w3fJayC6PAoyA07RfqKw_4sI';

// Start App Check before the app makes its first Auth or Firestore request.
export function startAppCheck(app) {
    if (!SITE_KEY) {
        console.error('Firebase App Check was not started: the Enterprise site key is missing.');
        return;
    }

    try {
        initializeAppCheck(app, {
            provider: new ReCaptchaEnterpriseProvider(SITE_KEY),
            isTokenAutoRefreshEnabled: true
        });
    } catch (error) {
        // Keep App Check failures visible during diagnosis without breaking app startup.
        console.error('Firebase App Check initialization failed:', error);
    }
}
