// firebase-config.js - Firebase configuration and initialization
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getAuth, 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
    getFirestore, 
    collection, 
    doc, 
    setDoc, 
    getDoc, 
    getDocs, 
    updateDoc, 
    deleteDoc,
    query,
    where,
    orderBy,
    Timestamp,
    writeBatch,
    deleteField,
    limit,
    startAfter,
    documentId
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Your Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyAOPAONmIthpr09X77PsxWC5WPG0cXwzQs",
    authDomain: "expensetracker-ehti.firebaseapp.com",
    projectId: "expensetracker-ehti",
    storageBucket: "expensetracker-ehti.firebasestorage.app",
    messagingSenderId: "931355048281",
    appId: "1:931355048281:web:6795b2ce5a85dc86607448"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// App Check: lets the database refuse requests that do not come from this site.
// This is the reCAPTCHA v3 *site* key, which is public. The secret key stays in the Firebase console.
const APP_CHECK_SITE_KEY = '6LcMAFYuAAAAAMFM0rr16mTdY3OMIO2tWyeZiIB9';
if (APP_CHECK_SITE_KEY) {
    try {
        const { initializeAppCheck, ReCaptchaV3Provider } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js');
        initializeAppCheck(app, { provider: new ReCaptchaV3Provider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
    } catch (error) {
        console.warn('App Check could not start:', error);
    }
}
const auth = getAuth(app);
const db = getFirestore(app);

// Export Firebase services
export { 
    app, 
    auth, 
    db, 
    collection, 
    doc, 
    setDoc, 
    getDoc, 
    getDocs, 
    updateDoc, 
    deleteDoc,
    query,
    where,
    orderBy,
    Timestamp,
    writeBatch,
    deleteField,
    limit,
    startAfter,
    documentId,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendPasswordResetEmail
};