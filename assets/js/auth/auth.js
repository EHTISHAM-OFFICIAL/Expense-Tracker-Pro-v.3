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

  // Safe to call from anywhere: there is only ever one auth listener
  init() {
    return (this.initPromise = this.initPromise || this.start());
  }

  async start() {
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

        // Another tab signed into a different account: start again from that one
        if (user && previousUser && user.uid !== previousUser.uid) {
          if (window.tracker) window.tracker.cloudReady = false;
          return window.location.reload();
        }

        if (user) {
          const profileLoaded = await this.loadUserData();
          if (this.isRedirecting) return;
          // Uncover the app only once the account's data is really in
          if (!profileLoaded) return this.showLoadError();
          document.documentElement.classList.remove("auth-pending", "auth-slow");
          window.dispatchEvent(new CustomEvent("userDataLoaded"));
        } else if (!this.isRedirecting) {
          this.isRedirecting = true;
          await forgetSignIn();
          window.location.replace("login.html");
        }
      });
    } catch (error) {
      console.error("Failed to load Firebase:", error);
      this.authInitialized = true;
      this.showLoadError();
    }
  }

  // Without internet, show this device's copy of the signed-in account, if it keeps one
  async openOffline() {
    return Boolean(await window.tracker?.loadOffline?.(this.currentUser.uid));
  }

  async loadUserData() {
    if (!this.currentUser) return;
    if (navigator.onLine === false && await this.openOffline()) return true;

    try {
      const userDocRef = this.doc(this.db, "users", this.currentUser.uid);
      const userDoc = await this.getDoc(userDocRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();
        console.log("User data loaded successfully");

        if (!window.tracker?.loadFromFirebase) return false;
        if (await window.tracker.loadFromFirebase(userData)) return true;
        return window.tracker.lostConnection?.(window.tracker.loadError) ? this.openOffline() : false;
      }

      console.warn("Authenticated account has no approved application profile.");
      this.isRedirecting = true;
      await forgetSignIn();
      await this.signOut(this.auth);
      this.currentUser = null;
      sessionStorage.setItem("auth_notice", "This account is not approved for Expense Tracker Pro.");
      window.location.replace("login.html");
      return false;
    } catch (error) {
      console.error("Error loading user data:", error);
      return window.tracker?.lostConnection?.(error) ? this.openOffline() : false;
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
    const tracker = window.tracker;
    let dialog = null;
    try {
      // Nothing can be unsaved if the data never loaded
      if (tracker?.cloudReady) {
        dialog = this.logoutDialog();
        for (;;) {
          dialog.busy();
          clearTimeout(tracker.saveTimer);
          // Opened offline with nothing waiting: there is nothing to upload
          if (tracker.offlineMode && !tracker.hasUnsynced()) break;
          const saved = await tracker.saveToFirebase();
          if (saved) {
            // Something changed while we were uploading: upload that too
            if ((tracker.changeSeq || 0) === tracker.savedSeq) break;
            continue;
          }
          const choice = await dialog.ask();
          if (choice === "cancel") return { success: false };
          if (choice === "discard") {
            tracker.discardOutbox();
            break;
          }
          // The connection is back: reopen, which uploads what is waiting
          if (tracker.offlineMode && navigator.onLine) {
            window.location.reload();
            return { success: false };
          }
        }
        dialog.busy("Logging out…");
      }

      const firebaseModule = await import("../firebase/firebase-config.js");
      this.isRedirecting = true;
      await firebaseModule.signOut(firebaseModule.auth);
      if (tracker) {
        clearTimeout(tracker.saveTimer);
        clearTimeout(tracker.retryTimer);
        tracker.savePending = false;
        tracker.cloudReady = false;
      }
      await forgetSignIn();
      this.currentUser = null;
      forgetCachedData();

      // Use replace to prevent going back to dashboard
      window.location.replace("login.html");
      return { success: true };
    } catch (error) {
      console.error("Logout error:", error);
      this.isRedirecting = false;
      if (tracker?.discarding) {
        tracker.discarding = false;
        tracker.storeOutbox();
      }
      dialog?.close();
      dialog = null;
      alert("Could not log out. Check your connection and try again. Nothing was erased.");
      return { success: false, error: error.message };
    } finally {
      // Stays up while the page is leaving, so nothing can be edited after the upload
      if (!this.isRedirecting) {
        dialog?.close();
        this.loggingOut = false;
      }
    }
  }

  // Sign-out from the lock screen: nothing on screen to choose from, so unsent
  // changes stay stored on this device for the next sign-in of this account
  async signOutKeepingChanges() {
    const tracker = window.tracker;
    try {
      if (tracker?.cloudReady) {
        clearTimeout(tracker.saveTimer);
        const saved = tracker.hasUnsynced() ? await tracker.saveToFirebase() : true;
        tracker.storeOutbox();
        if (!saved && tracker.outboxFailed) return false;
      }
      const firebaseModule = await import("../firebase/firebase-config.js");
      this.isRedirecting = true;
      await firebaseModule.signOut(firebaseModule.auth);
      if (tracker) {
        clearTimeout(tracker.retryTimer);
        tracker.savePending = false;
        tracker.cloudReady = false;
      }
      await forgetSignIn();
      this.currentUser = null;
      forgetCachedData();
      window.location.replace("login.html");
      return true;
    } catch (error) {
      console.error("Sign-out error:", error);
      this.isRedirecting = false;
      return false;
    }
  }

  // One dialog for the whole logout: progress first, choices only if the upload fails
  logoutDialog() {
    const returnTo = document.activeElement;
    const box = document.createElement("div");
    box.id = "unsavedModal";
    box.className = "modal active";
    box.innerHTML = `<div class="modal-content" role="alertdialog" aria-modal="true" aria-labelledby="unsavedTitle" aria-describedby="unsavedText" tabindex="-1">
      <div class="modal-header"><h2 class="modal-title" id="unsavedTitle"></h2></div>
      <p id="unsavedText" aria-live="polite"></p>
      <div class="unsaved-actions">
        <button type="button" class="btn btn-primary" data-choice="retry">Try saving again</button>
        <button type="button" class="btn btn-secondary" data-choice="download">Download backup</button>
        <button type="button" class="btn btn-secondary unsaved-discard" data-choice="discard">Log out and erase</button>
        <button type="button" class="btn btn-secondary" data-choice="cancel">Stay signed in</button>
      </div></div>`;
    const title = box.querySelector("#unsavedTitle");
    const text = box.querySelector("#unsavedText");
    const actions = box.querySelector(".unsaved-actions");
    let answer = null;
    let backedUp = false;
    const choose = (choice) => {
      if (!answer) return;
      const resolve = answer;
      answer = null;
      resolve(choice);
    };
    box.addEventListener("click", (event) => {
      const choice = event.target.closest("[data-choice]")?.dataset.choice;
      if (!choice) return;
      if (choice !== "download") return choose(choice);
      try {
        window.tracker.exportData("json");
        backedUp = true;
        title.textContent = "Backup downloaded";
        text.textContent = "Check your downloads folder for the .json file. You can import it again later. Then choose what to do.";
        event.target.closest("button").textContent = "Download again";
      } catch (error) {
        console.error("Backup failed:", error);
        text.textContent = "The backup could not be created. Stay signed in so nothing is lost.";
      }
    });
    box.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        choose("cancel");
      }
    });
    document.body.appendChild(box);

    const close = () => {
      box.remove();
      returnTo?.focus?.();
    };
    return {
      close,
      busy(message = "Saving your latest changes…") {
        title.textContent = message;
        text.textContent = "Please keep this page open.";
        actions.hidden = true;
        box.firstElementChild.focus();
      },
      ask() {
        title.textContent = "Changes not saved to cloud";
        text.textContent = "Your latest changes could not be uploaded. Logging out erases them from this device. Download a backup first if you want to keep them."
          + (backedUp ? " (You downloaded a backup already.)" : "");
        actions.hidden = false;
        actions.querySelector("button").focus();
        return new Promise((resolve) => {
          answer = (choice) => {
            if (choice === "cancel") close();
            resolve(choice);
          };
        });
      },
    };
  }
}

// No financial data stays on this device after signing out
function forgetCachedData() {
  ["expenses", "recurringExpenses", "loans", "challenges", "incomes", "savingsGoals", "savingsTransactions", "finance", "merchantHistory", "budget"]
    .forEach((key) => localStorage.removeItem(key));
}

// Also removes the copy kept for offline use. Never waits long: leaving matters more.
function forgetSignIn() {
  localStorage.removeItem("etp_keep");
  sessionStorage.removeItem("etp_tab");
  return new Promise((resolve) => {
    try {
      const request = indexedDB.deleteDatabase("etp-offline");
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
      setTimeout(resolve, 1000);
    } catch (error) {
      resolve();
    }
  });
}

// Create global auth manager
window.authManager = new AuthManager();

// The login page handles its own sign-in; app-modals.js also calls this (same listener)
if (!window.location.pathname.includes("login.html")) {
  document.addEventListener("DOMContentLoaded", () => window.authManager.init());
}
