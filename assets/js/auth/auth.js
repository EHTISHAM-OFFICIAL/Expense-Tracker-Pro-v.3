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
          // Uncover the app only once the account's data is really in
          if (!profileLoaded) return this.showLoadError();
          document.documentElement.classList.remove("auth-pending", "auth-slow");
          window.dispatchEvent(new CustomEvent("userDataLoaded"));
        } else if (!this.isRedirecting) {
          this.isRedirecting = true;
          forgetSignIn();
          window.location.replace("login.html");
        }
      });
    } catch (error) {
      console.error("Failed to load Firebase:", error);
      this.authInitialized = true;
      this.showLoadError();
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

        if (!window.tracker?.loadFromFirebase) return false;
        return await window.tracker.loadFromFirebase(userData);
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

  // Shown over the covered app when the account's data cannot be loaded
  showLoadError() {
    if (document.getElementById("authError")) return;
    document.documentElement.classList.add("auth-pending", "auth-failed");
    const box = document.createElement("div");
    box.id = "authError";
    box.setAttribute("role", "alert");
    box.innerHTML = `<div><h2>Couldn’t load your data</h2>
      <p>Nothing has been changed. Check your internet connection and try again.</p>
      <button type="button" data-action="retry">Try again</button>
      <button type="button" data-action="logout">Log out</button></div>`;
    box.addEventListener("click", async (event) => {
      const action = event.target.dataset.action;
      if (action === "retry") window.location.reload();
      if (action === "logout") await this.logout();
    });
    document.body.appendChild(box);
  }

  async logout() {
    if (this.loggingOut) return { success: false };
    this.loggingOut = true;
    try {
      const tracker = window.tracker;
      // Nothing can be unsaved if the data never loaded
      while (tracker?.cloudReady) {
        clearTimeout(tracker.saveTimer);
        const saved = await Promise.race([
          tracker.saveToFirebase(),
          new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
        ]);
        if (saved) break;
        const choice = await this.askAboutUnsaved();
        if (choice === "cancel") return { success: false };
        if (choice === "discard") break;
      }

      const firebaseModule = await import("../firebase/firebase-config.js");
      this.isRedirecting = true;
      if (tracker) {
        clearTimeout(tracker.saveTimer);
        tracker.savePending = false;
        tracker.cloudReady = false;
      }
      forgetSignIn();
      await firebaseModule.signOut(firebaseModule.auth);
      this.currentUser = null;
      // No financial data stays on this device after logout
      ["expenses", "recurringExpenses", "loans", "challenges", "merchantHistory", "budget"]
        .forEach((key) => localStorage.removeItem(key));

      // Use replace to prevent going back to dashboard
      window.location.replace("login.html");
      return { success: true };
    } catch (error) {
      console.error("Logout error:", error);
      return { success: false, error: error.message };
    } finally {
      this.loggingOut = false;
    }
  }

  askAboutUnsaved() {
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.id = "unsavedModal";
      box.className = "modal active";
      box.innerHTML = `<div class="modal-content" role="alertdialog" aria-labelledby="unsavedTitle">
        <div class="modal-header"><h2 class="modal-title" id="unsavedTitle">Changes not saved to cloud</h2></div>
        <p>Your latest changes could not be uploaded. Logging out erases them from this device. Download a backup first if you want to keep them.</p>
        <div class="unsaved-actions">
          <button type="button" class="btn btn-primary" data-choice="retry">Try saving again</button>
          <button type="button" class="btn btn-secondary" data-choice="download">Download backup</button>
          <button type="button" class="btn btn-secondary unsaved-discard" data-choice="discard">Log out and erase</button>
          <button type="button" class="btn btn-secondary" data-choice="cancel">Stay signed in</button>
        </div></div>`;
      box.addEventListener("click", (event) => {
        const choice = event.target.closest("[data-choice]")?.dataset.choice;
        if (!choice) return;
        if (choice === "download") return window.tracker.exportData("json");
        box.remove();
        resolve(choice);
      });
      document.body.appendChild(box);
      box.querySelector("button").focus();
    });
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
