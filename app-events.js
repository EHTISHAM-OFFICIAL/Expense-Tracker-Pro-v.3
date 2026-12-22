// app-events.js — Event listeners, mobile menu, tooltip fix

EnhancedExpenseTracker.prototype.setupEventListeners = function () {
  // Prevent duplicate event listeners
  if (this._eventListenersSetup) return;
  this._eventListenersSetup = true;

  // Navigation tabs
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", (e) => {
      const page = e.currentTarget.dataset.page;
      this.switchPage(page);
    });
  });

  // Theme selector
  const themeBtn = document.getElementById("themeBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const dropdown = document.getElementById("themeDropdown");
      if (dropdown) dropdown.classList.toggle("active");
    });
  }

  document
    .querySelectorAll("#themeDropdown .dropdown-option")
    .forEach((option) => {
      option.addEventListener("click", (e) => {
        const theme = e.currentTarget.dataset.theme;
        this.changeTheme(theme);
        const dropdown = document.getElementById("themeDropdown");
        if (dropdown) dropdown.classList.remove("active");
      });
    });

  // Currency selector
  const currencyBtn = document.getElementById("currencyBtn");
  if (currencyBtn) {
    currencyBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const dropdown = document.getElementById("currencyDropdown");
      if (dropdown) dropdown.classList.toggle("active");
    });
  }

  document
    .querySelectorAll("#currencyDropdown .dropdown-option")
    .forEach((option) => {
      option.addEventListener("click", (e) => {
        const currency = e.currentTarget.dataset.currency;
        this.changeCurrency(currency);
        const dropdown = document.getElementById("currencyDropdown");
        if (dropdown) dropdown.classList.remove("active");
      });
    });

  // Export menu
  const exportBtn = document.getElementById("exportBtn");
  if (exportBtn) {
    exportBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const dropdown = document.getElementById("exportDropdown");
      if (dropdown) dropdown.classList.toggle("active");
    });
  }

  document
    .querySelectorAll("#exportDropdown .dropdown-option")
    .forEach((option) => {
      option.addEventListener("click", (e) => {
        const format = e.currentTarget.dataset.export;
        this.exportData(format);
        const dropdown = document.getElementById("exportDropdown");
        if (dropdown) dropdown.classList.remove("active");
      });
    });

  // Import button
  const importBtn = document.getElementById("importBtn");
  const importFileInput = document.getElementById("importFileInput");

  if (importBtn && importFileInput) {
    const newImportBtn = importBtn.cloneNode(true);
    importBtn.parentNode.replaceChild(newImportBtn, importBtn);

    const newImportFileInput = importFileInput.cloneNode(true);
    importFileInput.parentNode.replaceChild(
      newImportFileInput,
      importFileInput,
    );

    newImportBtn.addEventListener("click", () => {
      newImportFileInput.click();
    });

    newImportFileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) {
        this.importData(e.target.files[0]);
        newImportFileInput.value = "";
      }
    });
  }

  // Logout button in header
  const logoutHeaderBtn = document.getElementById("logoutHeaderBtn");
  if (logoutHeaderBtn) {
    logoutHeaderBtn.addEventListener("click", async () => {
      if (window.authManager) {
        await window.authManager.logout();
      }
    });
  }

  // Close dropdowns when clicking outside
  document.addEventListener("click", () => {
    document.querySelectorAll(".dropdown-menu").forEach((menu) => {
      menu.classList.remove("active");
    });
    const predictiveDropdown = document.getElementById("predictiveDropdown");
    if (predictiveDropdown) predictiveDropdown.style.display = "none";
  });

  // Add expense button
  const addExpenseBtn = document.getElementById("addExpenseBtn");
  if (addExpenseBtn) {
    addExpenseBtn.addEventListener("click", () => {
      this.openAddModal();
    });
  }

  // Set budget button
  const setBudgetBtn = document.getElementById("setBudgetBtn");
  if (setBudgetBtn) {
    setBudgetBtn.addEventListener("click", () => {
      const budgetInput = document.getElementById("budgetInput");
      this.setBudget(parseFloat(budgetInput.value) || 0);
      if (budgetInput) budgetInput.value = "";
    });
  }

  const budgetInput = document.getElementById("budgetInput");
  if (budgetInput) {
    budgetInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this.setBudget(parseFloat(e.target.value) || 0);
        e.target.value = "";
      }
    });
  }

  // ===== FILTER EVENT LISTENERS =====
  // Use a small delay to ensure DOM is fully ready
  setTimeout(() => {
    // Search input
    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        this.filters.search = e.target.value.toLowerCase();
        this.applyFilters();
      });
    } else {
      console.warn("searchInput element not found");
    }

    // Category filter
    const categoryFilter = document.getElementById("categoryFilter");
    if (categoryFilter) {
      categoryFilter.addEventListener("change", (e) => {
        this.filters.category = e.target.value;
        this.applyFilters();
      });
    } else {
      console.warn("categoryFilter element not found");
    }

    // Payment filter
    const paymentFilter = document.getElementById("paymentFilter");
    if (paymentFilter) {
      paymentFilter.addEventListener("change", (e) => {
        this.filters.payment = e.target.value;
        this.applyFilters();
      });
    } else {
      console.warn("paymentFilter element not found");
    }

    // Date from
    const dateFrom = document.getElementById("dateFrom");
    if (dateFrom) {
      dateFrom.addEventListener("change", (e) => {
        this.filters.dateFrom = e.target.value;
        this.applyFilters();
      });
    }

    // Date to
    const dateTo = document.getElementById("dateTo");
    if (dateTo) {
      dateTo.addEventListener("change", (e) => {
        this.filters.dateTo = e.target.value;
        this.applyFilters();
      });
    }

    // Sort order
    const sortOrder = document.getElementById("sortOrder");
    if (sortOrder) {
      sortOrder.addEventListener("change", (e) => {
        this.filters.sort = e.target.value;
        this.applyFilters();
      });
    }

    // Apply filters button
    const applyFiltersBtn = document.getElementById("applyFiltersBtn");
    if (applyFiltersBtn) {
      applyFiltersBtn.addEventListener("click", () => {
        this.applyFilters();
      });
    }

    // Clear filters button
    const clearFiltersBtn = document.getElementById("clearFilters");
    if (clearFiltersBtn) {
      clearFiltersBtn.addEventListener("click", () => {
        this.clearFilters();
      });
    }

    // Quick filters
    document.querySelectorAll(".quick-filter-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        document.querySelectorAll(".quick-filter-btn").forEach((b) => {
          b.classList.remove("active");
        });
        e.currentTarget.classList.add("active");

        const filter = e.currentTarget.dataset.filter;
        this.filters.quickFilter = filter;
        this.applyFilters();
      });
    });
  }, 100); // 100ms delay to ensure DOM is ready

  // Refresh buttons - Using internal methods
  const refreshBtn = document.getElementById("refreshBtn");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      this.refreshAllData();
    });
  }

  const refreshExpensesBtn = document.getElementById("refreshExpensesBtn");
  if (refreshExpensesBtn) {
    refreshExpensesBtn.addEventListener("click", () => {
      this.applyFilters();
      // Visual feedback
      this.showRefreshFeedback(refreshExpensesBtn);
    });
  }

  const refreshAnalyticsBtn = document.getElementById("refreshAnalyticsBtn");
  if (refreshAnalyticsBtn) {
    refreshAnalyticsBtn.addEventListener("click", () => {
      this.renderAnalytics();
      this.showRefreshFeedback(refreshAnalyticsBtn);
    });
  }

  const refreshChallengesBtn = document.getElementById("refreshChallengesBtn");
  if (refreshChallengesBtn) {
    refreshChallengesBtn.addEventListener("click", () => {
      this.renderChallenges();
      this.showRefreshFeedback(refreshChallengesBtn);
    });
  }

  const refreshRecurringBtn = document.getElementById("refreshRecurringBtn");
  if (refreshRecurringBtn) {
    refreshRecurringBtn.addEventListener("click", () => {
      this.renderRecurringExpenses();
      this.showRefreshFeedback(refreshRecurringBtn);
    });
  }

  const refreshLoansBtn = document.getElementById("refreshLoansBtn");
  if (refreshLoansBtn) {
    refreshLoansBtn.addEventListener("click", () => {
      this.renderLoans();
      this.showRefreshFeedback(refreshLoansBtn);
    });
  }
  // Modals close buttons
  const closeModalBtn = document.getElementById("closeModalBtn");
  if (closeModalBtn) {
    closeModalBtn.addEventListener("click", () => {
      this.closeModal();
    });
  }

  const expenseModal = document.getElementById("expenseModal");
  if (expenseModal) {
    expenseModal.addEventListener("click", (e) => {
      if (e.target.id === "expenseModal") this.closeModal();
    });
  }

  const closeScannerBtn = document.getElementById("closeScannerBtn");
  if (closeScannerBtn) {
    closeScannerBtn.addEventListener("click", () => {
      this.closeReceiptScanner();
    });
  }

  const receiptScannerModal = document.getElementById("receiptScannerModal");
  if (receiptScannerModal) {
    receiptScannerModal.addEventListener("click", (e) => {
      if (e.target.id === "receiptScannerModal") this.closeReceiptScanner();
    });
  }

  const closeRecurringModalBtn = document.getElementById(
    "closeRecurringModalBtn",
  );
  if (closeRecurringModalBtn) {
    closeRecurringModalBtn.addEventListener("click", () => {
      this.closeRecurringModal();
    });
  }

  const recurringModal = document.getElementById("recurringModal");
  if (recurringModal) {
    recurringModal.addEventListener("click", (e) => {
      if (e.target.id === "recurringModal") this.closeRecurringModal();
    });
  }

  const closeLoanModalBtn = document.getElementById("closeLoanModalBtn");
  if (closeLoanModalBtn) {
    closeLoanModalBtn.addEventListener("click", () => {
      this.closeLoanModal();
    });
  }

  const loanModal = document.getElementById("loanModal");
  if (loanModal) {
    loanModal.addEventListener("click", (e) => {
      if (e.target.id === "loanModal") this.closeLoanModal();
    });
  }

  const closeChallengeModalBtn = document.getElementById(
    "closeChallengeModalBtn",
  );
  if (closeChallengeModalBtn) {
    closeChallengeModalBtn.addEventListener("click", () => {
      this.closeChallengeModal();
    });
  }

  const challengeModal = document.getElementById("challengeModal");
  if (challengeModal) {
    challengeModal.addEventListener("click", (e) => {
      if (e.target.id === "challengeModal") this.closeChallengeModal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      this.closeModal();
      this.closeReceiptScanner();
      this.closeRecurringModal();
      this.closeLoanModal();
      this.closeChallengeModal();
    }
  });

  // Form submissions
  const expenseForm = document.getElementById("expenseForm");
  if (expenseForm) {
    expenseForm.addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveExpense();
    });
  }

  const recurringForm = document.getElementById("recurringForm");
  if (recurringForm) {
    recurringForm.addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveRecurringExpense();
    });
  }

  const loanForm = document.getElementById("loanForm");
  if (loanForm) {
    loanForm.addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveLoan();
    });
  }

  const challengeForm = document.getElementById("challengeForm");
  if (challengeForm) {
    challengeForm.addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveChallenge();
    });
  }

  // Receipt Scanner
  const scanReceiptBtn = document.getElementById("scanReceiptBtn");
  if (scanReceiptBtn) {
    scanReceiptBtn.addEventListener("click", () => {
      this.openReceiptScanner();
    });
  }

  const receiptUpload = document.getElementById("receiptUpload");
  if (receiptUpload) {
    receiptUpload.addEventListener("change", (e) => {
      this.handleReceiptUpload(e);
    });
  }

  const captureBtn = document.getElementById("captureBtn");
  if (captureBtn) {
    captureBtn.addEventListener("click", () => {
      this.captureReceipt();
    });
  }

  const processReceiptBtn = document.getElementById("processReceiptBtn");
  if (processReceiptBtn) {
    processReceiptBtn.addEventListener("click", () => {
      this.processReceiptOCR();
    });
  }

  const useExtractedDataBtn = document.getElementById("useExtractedDataBtn");
  if (useExtractedDataBtn) {
    useExtractedDataBtn.addEventListener("click", () => {
      this.useExtractedData();
    });
  }

  // Recurring Expenses
  const addRecurringBtn = document.getElementById("addRecurringBtn");
  if (addRecurringBtn) {
    addRecurringBtn.addEventListener("click", () => {
      this.openAddRecurringModal();
    });
  }

  // Savings Challenges
  const createChallengeBtn = document.getElementById("createChallengeBtn");
  if (createChallengeBtn) {
    createChallengeBtn.addEventListener("click", () => {
      this.openAddChallengeModal();
    });
  }

  const randomChallengeBtn = document.getElementById("randomChallengeBtn");
  if (randomChallengeBtn) {
    randomChallengeBtn.addEventListener("click", () => {
      this.createRandomChallenge();
    });
  }

  // Loans
  const addLoanBtn = document.getElementById("addLoanBtn");
  if (addLoanBtn) {
    addLoanBtn.addEventListener("click", () => {
      this.openAddLoanModal();
    });
  }

  // Predictive Text
  const descriptionInput = document.getElementById("description");
  if (descriptionInput) {
    descriptionInput.addEventListener("input", (e) => {
      this.showPredictiveSuggestions(e.target.value);
    });

    descriptionInput.addEventListener("focus", (e) => {
      if (e.target.value.length > 0) {
        this.showPredictiveSuggestions(e.target.value);
      }
    });
  }

  // Heatmap size controls
  document.addEventListener("click", (e) => {
    if (e.target.classList && e.target.classList.contains("heatmap-size-btn")) {
      const size = e.target.dataset.size;
      this.changeHeatmapSize(size);
    }
  });

  // Mobile menu
  this.setupMobileMenu();

  // Tooltip fix
  this.setupTooltipFix();
};

EnhancedExpenseTracker.prototype.setupMobileMenu = function () {
  const mobileToggle = document.getElementById("mobileMenuToggle");
  const navTabs = document.querySelector(".nav-tabs");

  if (mobileToggle && navTabs) {
    mobileToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      navTabs.classList.toggle("active");
    });

    document.addEventListener("click", (e) => {
      if (!navTabs.contains(e.target) && !mobileToggle.contains(e.target)) {
        navTabs.classList.remove("active");
      }
    });

    document.querySelectorAll(".nav-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        navTabs.classList.remove("active");
      });
    });
  }
};

EnhancedExpenseTracker.prototype.setupTooltipFix = function () {
  document.querySelectorAll(".info-tooltip").forEach((tooltip) => {
    const icon = tooltip.querySelector(".info-icon");
    const content = tooltip.querySelector(".tooltip-content");

    if (icon && content) {
      icon.addEventListener("mouseenter", () => {
        const rect = content.getBoundingClientRect();
        const viewportHeight = window.innerHeight;

        if (rect.top < 20) {
          content.classList.add("top-adjust");
        } else {
          content.classList.remove("top-adjust");
        }
      });
    }
  });
};

EnhancedExpenseTracker.prototype.switchPage = function (page) {
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.classList.remove("active");
    if (tab.dataset.page === page) {
      tab.classList.add("active");
    }
  });

  document.querySelectorAll(".page").forEach((p) => {
    p.classList.remove("active");
  });

  const pageElement = document.getElementById(`${page}Page`);
  if (pageElement) pageElement.classList.add("active");

  switch (page) {
    case "analytics":
      this.renderAnalytics();
      break;
    case "challenges":
      this.renderChallenges();
      break;
    case "recurring":
      this.renderRecurringExpenses();
      break;
    case "loans":
      this.renderLoans();
      break;
  }
};