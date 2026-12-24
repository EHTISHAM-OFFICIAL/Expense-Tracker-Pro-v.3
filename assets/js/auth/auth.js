// auth.js - Authentication management

class AuthManager {
  constructor() {
    this.currentUser = null;
    this.authInitialized = false;
    this.isRedirecting = false;
    this.auth = null;
    this.db = null;
    this.redirectPrevented = false;
  }

  async init() {
    // Prevent multiple initializations
    if (this.authInitialized) return;

    try {
      // Import Firebase modules
      const firebaseModule = await import("../firebase/firebase-config.js");
      this.auth = firebaseModule.auth;
      this.db = firebaseModule.db;
      this.doc = firebaseModule.doc;
      this.getDoc = firebaseModule.getDoc;
      this.updateDoc = firebaseModule.updateDoc;
      this.signOut = firebaseModule.signOut;

      // Set up auth state listener
      firebaseModule.onAuthStateChanged(this.auth, async (user) => {
        const previousUser = this.currentUser;
        this.currentUser = user;
        this.authInitialized = true;

        if (user) {
          const profileLoaded = await this.loadUserData();
          if (this.isRedirecting) return;
          // Account confirmed: uncover the app
          document.documentElement.classList.remove("auth-pending", "auth-slow");
          if (profileLoaded) window.dispatchEvent(new CustomEvent("userDataLoaded"));
        } else if (!this.isRedirecting) {
          this.isRedirecting = true;
          forgetSignIn();
          window.location.replace("login.html");
        }
      });
    } catch (error) {
      console.error("Failed to load Firebase:", error);
      this.authInitialized = true;
    }
  }

  async loadUserData() {
    if (!this.currentUser) return;

    try {
      const userDocRef = this.doc(this.db, "users", this.currentUser.uid);
      const userDoc = await this.getDoc(userDocRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();
        console.log("User data loaded successfully");

        if (window.tracker && window.tracker.loadFromFirebase) {
          await window.tracker.loadFromFirebase(userData);
        }
        return true;
      }

      console.warn("Authenticated account has no approved application profile.");
      this.isRedirecting = true;
      forgetSignIn();
      await this.signOut(this.auth);
      this.currentUser = null;
      sessionStorage.setItem("auth_notice", "This account is not approved for Expense Tracker Pro.");
      window.location.replace("login.html");
      return false;
    } catch (error) {
      console.error("Error loading user data:", error);
      return false;
    }
  }

  async logout() {
    try {
      console.log("Logging out...");

      // Save current data before logout
      let saved = false;
      if (window.tracker && window.tracker.saveToFirebase) {
        saved = await window.tracker.saveToFirebase();
      }

      // Import signOut dynamically
      const firebaseModule = await import("../firebase/firebase-config.js");
      this.isRedirecting = true;
      forgetSignIn();
      await firebaseModule.signOut(this.auth);
      this.currentUser = null;

      // Remove cached data only if the cloud copy is up to date
      if (saved) {
        window.tracker.savePending = false;
        ["expenses", "recurringExpenses", "loans", "challenges", "merchantHistory", "budget"]
          .forEach((key) => localStorage.removeItem(key));
      }

      // Use replace to prevent going back to dashboard
      window.location.replace("login.html");
      return { success: true };
    } catch (error) {
      console.error("Logout error:", error);
      return { success: false, error: error.message };
    }
  }
}

function forgetSignIn() {
  localStorage.removeItem("etp_keep");
  sessionStorage.removeItem("etp_tab");
}

// Create global auth manager
window.authManager = new AuthManager();

// Initialize auth when DOM is ready - ONLY ONCE
let authInitialized = false;
document.addEventListener("DOMContentLoaded", () => {
  if (!authInitialized) {
    authInitialized = true;
    console.log("Initializing AuthManager...");
    setTimeout(() => {
      if (window.authManager && !window.authManager.authInitialized) {
        window.authManager.init();
      }
    }, 100);
  }
});

// Logout button handler - only on index.html (not login.html)
if (!window.location.pathname.includes("login.html")) {
  document.addEventListener("DOMContentLoaded", () => {
    // Small delay to ensure DOM is ready
    setTimeout(() => {
      const logoutBtn = document.getElementById("logoutHeaderBtn");
      if (logoutBtn) {
        // Remove any existing listeners to prevent duplicates
        const newLogoutBtn = logoutBtn.cloneNode(true);
        logoutBtn.parentNode.replaceChild(newLogoutBtn, logoutBtn);

        newLogoutBtn.addEventListener("click", async (e) => {
          e.preventDefault();
          e.stopPropagation();
          console.log("Logout button clicked");
          await window.authManager.logout();
        });
      }
    }, 500);
  });
}
