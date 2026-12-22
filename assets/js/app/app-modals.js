// app-modals.js — Modal controls, initialization

EnhancedExpenseTracker.prototype.closeLoanModal = function () {
  const modal = document.getElementById("loanModal");
  if (modal) modal.classList.remove("active");
  this.editingLoanId = null;
};

EnhancedExpenseTracker.prototype.closeChallengeModal = function () {
  const modal = document.getElementById("challengeModal");
  if (modal) modal.classList.remove("active");
  this.editingChallengeId = null;
};

// Initialize the application
let tracker = null;
let isInitialized = false;

// Check if we're on index.html (not login.html)
if (!window.location.pathname.includes("login.html")) {
  document.addEventListener("DOMContentLoaded", () => {
    if (isInitialized) return;
    isInitialized = true;

    console.log("Initializing tracker...");

    // Create tracker instance
    tracker = new EnhancedExpenseTracker();
    window.tracker = tracker;

    // Set up event listeners AFTER tracker is created
    if (tracker.setupEventListeners) {
      tracker.setupEventListeners();
    }

    // Initialize auth manager if available
    if (window.authManager) {
      console.log("Auth manager found, initializing...");
      window.authManager.init();
    } else {
      console.log("Auth manager not found yet, waiting...");
      const waitForAuth = setInterval(() => {
        if (window.authManager) {
          clearInterval(waitForAuth);
          window.authManager.init();
        }
      }, 100);
    }
  });
}

// Make tracker available globally
window.tracker = tracker;

// Initialize camera when scanner modal opens
if (!window.location.pathname.includes("login.html")) {
  document.addEventListener("DOMContentLoaded", () => {
    const scanReceiptBtn = document.getElementById("scanReceiptBtn");
    if (scanReceiptBtn) {
      scanReceiptBtn.addEventListener("click", () => {
        if (tracker) tracker.startCamera();
      });
    }
  });
}
