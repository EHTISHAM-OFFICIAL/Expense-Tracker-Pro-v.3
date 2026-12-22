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
      this.setDoc = firebaseModule.setDoc;

      // Set up auth state listener
      firebaseModule.onAuthStateChanged(this.auth, async (user) => {
        const previousUser = this.currentUser;
        this.currentUser = user;
        this.authInitialized = true;

        if (user) {
          console.log("User logged in:", user.email);

          // Clear any redirect flags
          sessionStorage.removeItem("redirectPrevent");
          sessionStorage.removeItem("auth_redirect_attempt");
          this.isRedirecting = false;

          // Only load data and redirect if we're on login page
          if (
            window.location.pathname.includes("login.html") ||
            window.location.pathname === "/" ||
            window.location.pathname.endsWith("/")
          ) {
            console.log("On login page, redirecting to dashboard...");
            // Small delay to ensure everything is loaded
            setTimeout(() => {
              if (!this.isRedirecting) {
                this.isRedirecting = true;
                window.location.replace("index.html");
              }
            }, 500);
          } else if (!window.location.pathname.includes("login.html")) {
            // Load user data for dashboard
            await this.loadUserData();

            // Dispatch event that user data is loaded
            const event = new CustomEvent("userDataLoaded");
            window.dispatchEvent(event);
          }
        } else {
          console.log("User logged out");

          // Only redirect to login if we're not already on login page
          const isOnLoginPage = window.location.pathname.includes("login.html");
          const hasRedirected =
            sessionStorage.getItem("redirectPrevent") === "true";

          if (!isOnLoginPage && !hasRedirected && !this.isRedirecting) {
            console.log("Redirecting to login page...");
            sessionStorage.setItem("redirectPrevent", "true");
            this.isRedirecting = true;

            setTimeout(() => {
              window.location.replace("login.html");
            }, 100);
          }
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
      } else {
        console.log("First time user, creating initial data...");
        await this.createInitialUserData();
      }
    } catch (error) {
      console.error("Error loading user data:", error);
    }
  }

  async createInitialUserData() {
    if (!this.currentUser) return;

    const initialData = {
      email: this.currentUser.email,
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
      expenses: [],
      recurringExpenses: [],
      loans: [],
      challenges: [],
      merchantHistory: {},
      budget: 0,
      currency: "PKR",
      theme: "dark",
      heatmapSize: "small",
    };

    try {
      const userDocRef = this.doc(this.db, "users", this.currentUser.uid);
      await this.setDoc(userDocRef, initialData);
      console.log("Initial user data created");

      if (window.tracker && window.tracker.loadFromFirebase) {
        await window.tracker.loadFromFirebase(initialData);
      }
    } catch (error) {
      console.error("Error creating initial user data:", error);
    }
  }

  async logout() {
    try {
      console.log("Logging out...");

      // Save current data before logout
      if (window.tracker && window.tracker.saveToFirebase) {
        await window.tracker.saveToFirebase();
      }

      // Import signOut dynamically
      const firebaseModule = await import("../firebase/firebase-config.js");
      await firebaseModule.signOut(this.auth);
      this.currentUser = null;

      // Clear all session storage flags
      sessionStorage.removeItem("redirectPrevent");
      sessionStorage.removeItem("auth_redirect_attempt");

      // Use replace to prevent going back to dashboard
      this.isRedirecting = true;
      window.location.replace("login.html");
      return { success: true };
    } catch (error) {
      console.error("Logout error:", error);
      return { success: false, error: error.message };
    }
  }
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

// Clear redirect flags on page load
window.addEventListener("load", () => {
  // Clear redirect flags after successful page load
  setTimeout(() => {
    if (window.authManager && window.authManager.currentUser) {
      sessionStorage.removeItem("redirectPrevent");
      sessionStorage.removeItem("auth_redirect_attempt");
    }
  }, 1000);
});
