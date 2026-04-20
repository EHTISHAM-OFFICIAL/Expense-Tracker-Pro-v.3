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
    Timestamp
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
const auth = getAuth(app);
const db = getFirestore(app);

// Secret registration code - Change this to your own secret code
const SECRET_REGISTRATION_CODE = "EHTI2024SECRET";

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
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendPasswordResetEmail,
    SECRET_REGISTRATION_CODE
};