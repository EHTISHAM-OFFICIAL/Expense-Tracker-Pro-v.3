// app-loans.js — Enhanced Loan & Debt Tracker (Islamic-compliant Qard Hasan)

// Data migration function to fix existing loan statuses
EnhancedExpenseTracker.prototype.migrateLoanStatuses = function () {
  let needsSave = false;

  this.loans.forEach((loan) => {
    const originalStatus = loan.status;
    const originalOverdueStatus = loan.isOverdue;
    const today = localDate();
    const dueDate = new Date(loan.dueDate);
    const todayDate = new Date(today);

    // Fix missing properties
    if (!loan.paymentHistory) {
      loan.paymentHistory = [];
      needsSave = true;
    }
    if (!loan.amount) loan.amount = loan.currentBalance;
    if (!loan.date) loan.date = today;
    if (loan.isOverdue === undefined) loan.isOverdue = false;

    // Check if loan is overdue (past due date with balance > 0)
    const isOverdue = dueDate < todayDate && loan.currentBalance > 0;
    if (loan.isOverdue !== isOverdue) {
      loan.isOverdue = isOverdue;
      needsSave = true;
    }

    // Determine payment status based on balance
    if (loan.currentBalance === 0 || loan.currentBalance <= 0) {
      if (loan.status !== "paid") {
        loan.status = "paid";
        if (!loan.completedDate) loan.completedDate = today;
        loan.isOverdue = false;
        needsSave = true;
      }
    } else if (loan.forgivenAsSadaqah === true || loan.status === "forgiven") {
      if (loan.status !== "forgiven") {
        loan.status = "forgiven";
        loan.isOverdue = false;
        needsSave = true;
      }
    } else if (loan.currentBalance < loan.amount) {
      // PARTIAL condition - ANY amount paid
      if (loan.status !== "partial") {
        loan.status = "partial";
        needsSave = true;
      }
    } else {
      if (loan.status !== "active") {
        loan.status = "active";
        needsSave = true;
      }
    }

    if (
      originalStatus !== loan.status ||
      originalOverdueStatus !== loan.isOverdue
    ) {
      console.log(
        `Loan ${loan.personName}: ${originalStatus} → ${loan.status}, Overdue: ${originalOverdueStatus} → ${loan.isOverdue} (Balance: ${loan.currentBalance}/${loan.amount})`,
      );
    }
  });

  if (needsSave) {
    this.saveAllData();
    console.log("Loan statuses migrated successfully!");
  }
};

EnhancedExpenseTracker.prototype.openAddLoanModal = function (editId = null) {
  this.editingLoanId = editId;

  if (editId) {
    const loan = this.loans.find((l) => l.id === editId);
    if (!loan) return;

    document.getElementById("loanModalTitle").textContent = "Edit Loan/Debt";
    document.getElementById("loanSubmitBtnText").textContent = "Update Loan";

    document.getElementById("loanType").value = loan.type;
    document.getElementById("loanPersonName").value = loan.personName;
    document.getElementById("loanAmount").value = loan.amount;
    document.getElementById("loanCurrentBalance").value = loan.currentBalance;
    document.getElementById("loanDate").value = loan.date;
    document.getElementById("loanDueDate").value = loan.dueDate;
    document.getElementById("loanPurpose").value = loan.purpose;
    document.getElementById("loanIntention").value = loan.intention;
    document.getElementById("loanWitnesses").value = loan.witnesses
      ? loan.witnesses.join(", ")
      : "";
    document.getElementById("loanNotes").value = loan.notes || "";
    document.getElementById("editingLoanId").value = editId;
  } else {
    document.getElementById("loanModalTitle").textContent = "Add Loan/Debt";
    document.getElementById("loanSubmitBtnText").textContent = "Add Loan";
    document.getElementById("loanForm").reset();
    document.getElementById("loanDate").value = localDate();
    document.getElementById("loanDueDate").value = this.getNextMonthDate();
    document.getElementById("editingLoanId").value = "";
  }

  document.getElementById("loanModal").classList.add("active");
};

EnhancedExpenseTracker.prototype.closeLoanModal = function () {
  document.getElementById("loanModal").classList.remove("active");
  this.editingLoanId = null;
};

EnhancedExpenseTracker.prototype.saveLoan = function () {
  const today = localDate();
  const dueDate = new Date(document.getElementById("loanDueDate").value);
  const todayDate = new Date(today);

  const loanData = {
    type: document.getElementById("loanType").value,
    personName: document.getElementById("loanPersonName").value.trim(),
    amount: parseFloat(document.getElementById("loanAmount").value),
    currentBalance: parseFloat(
      document.getElementById("loanCurrentBalance").value,
    ),
    date: document.getElementById("loanDate").value,
    dueDate: document.getElementById("loanDueDate").value,
    purpose: document.getElementById("loanPurpose").value.trim(),
    intention: document.getElementById("loanIntention").value.trim(),
    witnesses: document.getElementById("loanWitnesses").value
      ? document
          .getElementById("loanWitnesses")
          .value.split(",")
          .map((w) => w.trim())
      : [],
    notes: document.getElementById("loanNotes").value.trim(),
    status: "active",
    isOverdue: false,
    paymentHistory: [],
    forgivenAsSadaqah: false,
    forgivenDate: null,
    completedDate: null,
  };

  if (
    !loanData.type ||
    !loanData.personName ||
    !loanData.amount ||
    Number.isNaN(loanData.currentBalance) ||
    !loanData.date ||
    !loanData.dueDate ||
    !loanData.purpose ||
    !loanData.intention
  ) {
    alert("Please fill in all required fields.");
    return;
  }

  if (loanData.currentBalance > loanData.amount) {
    alert("Current balance cannot be greater than original amount.");
    return;
  }

  // Set initial payment status based on balance
  if (loanData.currentBalance === 0) {
    loanData.status = "paid";
    loanData.completedDate = today;
  } else if (loanData.currentBalance < loanData.amount) {
    loanData.status = "partial";
  } else {
    loanData.status = "active";
  }

  // Check if overdue
  loanData.isOverdue = dueDate < todayDate && loanData.currentBalance > 0;

  if (this.editingLoanId) {
    const index = this.loans.findIndex((l) => l.id === this.editingLoanId);
    if (index !== -1) {
      const existingHistory = this.loans[index].paymentHistory;
      this.loans[index] = {
        ...this.loans[index],
        ...loanData,
        // Editing a forgiven loan must not erase the forgiveness
        ...(this.loans[index].forgivenAsSadaqah && loanData.currentBalance === 0
          ? { status: "forgiven", forgivenAsSadaqah: true, forgivenDate: this.loans[index].forgivenDate, completedDate: null }
          : {}),
        paymentHistory: existingHistory,
        id: this.editingLoanId,
      };
    }
  } else {
    const loan = {
      id: Date.now(),
      ...loanData,
    };
    this.loans.push(loan);
  }

  this.saveAllData();
  this.renderLoans();
  this.closeLoanModal();

  alert("Loan/Debt saved successfully!");
};

EnhancedExpenseTracker.prototype.recordLoanPayment = function (loanId, amount) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  const paymentAmount = parseFloat(amount);
  if (paymentAmount <= 0) {
    alert("Please enter a valid payment amount.");
    return;
  }

  if (paymentAmount > loan.currentBalance) {
    alert("Payment amount cannot exceed current balance.");
    return;
  }

  const today = localDate();
  const dueDate = new Date(loan.dueDate);
  const todayDate = new Date(today);

  // Save to history before modification for undo
  if (!loan.paymentHistory) loan.paymentHistory = [];

  loan.paymentHistory.push({
    id: Date.now(),
    date: today,
    amount: paymentAmount,
    type: "payment",
    notes: "",
  });

  // Round to 2 decimals so a fully paid loan reaches exactly zero
  loan.currentBalance = Math.round((loan.currentBalance - paymentAmount) * 100) / 100;

  // Update payment status based on new balance
  if (loan.currentBalance === 0) {
    loan.status = "paid";
    loan.completedDate = today;
    loan.isOverdue = false;
    alert(
      `🎉 Congratulations! The loan to/from ${loan.personName} has been fully paid!`,
    );
  } else if (loan.currentBalance < loan.amount) {
    loan.status = "partial";
  } else {
    loan.status = "active";
  }

  // Update overdue status independently
  loan.isOverdue = dueDate < todayDate && loan.currentBalance > 0;

  // Add expense if money owed (you paid someone)
  if (loan.type === "owed") {
    const expense = {
      id: Date.now(),
      description: `Loan payment to ${loan.personName}`,
      amount: paymentAmount,
      category: "other",
      date: today,
      paymentMethod: "bank",
      notes: `Loan payment for: ${loan.purpose}`,
      timestamp: new Date().toISOString(),
      loanId: loan.id,
    };
    this.expenses.unshift(expense);
    loan.paymentHistory[loan.paymentHistory.length - 1].expenseId = expense.id;
  }

  this.saveAllData();
  this.renderLoans();
  this.renderAll();

  alert(
    `Payment of ${this.formatAmount(paymentAmount)} recorded successfully! Status: ${loan.status.toUpperCase()}${loan.isOverdue ? " (OVERDUE)" : ""}`,
  );
};

EnhancedExpenseTracker.prototype.undoLastAction = function (loanId) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  if (!loan.paymentHistory || loan.paymentHistory.length === 0) {
    alert("No actions to undo.");
    return;
  }

  const lastAction = loan.paymentHistory[loan.paymentHistory.length - 1];

  if (
    !confirm(
      `Undo the last ${lastAction.type === "forgiven" ? "forgiveness" : lastAction.type === "mark_paid" ? "mark as paid" : "payment"} of ${this.formatAmount(lastAction.amount)} from ${new Date(lastAction.date).toLocaleDateString()}?`,
    )
  ) {
    return;
  }

  const today = localDate();
  const dueDate = new Date(loan.dueDate);
  const todayDate = new Date(today);

  // Reverse the action
  if (lastAction.type === "payment") {
    loan.currentBalance = Math.round((loan.currentBalance + lastAction.amount) * 100) / 100;
  } else if (lastAction.type === "forgiven") {
    loan.currentBalance = lastAction.amount;
    loan.forgivenAsSadaqah = false;
    loan.forgivenDate = null;
  } else if (lastAction.type === "mark_paid") {
    loan.currentBalance = lastAction.amount;
    loan.completedDate = null;
  }

  if (lastAction.expenseId) {
    this.expenses = this.expenses.filter((e) => e.id !== lastAction.expenseId);
  }

  // Remove last action from history
  loan.paymentHistory.pop();

  // Update status based on new balance
  if (loan.currentBalance === 0) {
    loan.status = "paid";
  } else if (loan.currentBalance < loan.amount) {
    loan.status = "partial";
  } else {
    loan.status = "active";
  }

  // Update overdue status
  loan.isOverdue = dueDate < todayDate && loan.currentBalance > 0;

  this.saveAllData();
  this.renderLoans();
  this.renderAll();

  alert(
    `✅ Undo successful! Current balance: ${this.formatAmount(loan.currentBalance)}`,
  );
};

EnhancedExpenseTracker.prototype.forgiveLoanAsSadaqah = function (loanId) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  if (loan.type !== "lent") {
    alert(
      "You can only forgive loans that you have given to others (Money Lent).",
    );
    return;
  }

  if (loan.status === "forgiven") {
    alert("This loan has already been forgiven.");
    return;
  }

  if (
    !confirm(
      `Are you sure you want to forgive this loan as Sadaqah? This cannot be undone.\n\nAmount: ${this.formatAmount(loan.currentBalance)}\nPerson: ${loan.personName}\n\nMay Allah accept your charity.`,
    )
  ) {
    return;
  }

  const today = localDate();
  const forgivenAmount = loan.currentBalance;

  loan.status = "forgiven";
  loan.forgivenAsSadaqah = true;
  loan.forgivenDate = today;
  loan.currentBalance = 0;
  loan.isOverdue = false;
  loan.paymentHistory.push({
    id: Date.now(),
    date: today,
    amount: forgivenAmount,
    type: "forgiven",
    notes: "Forgiven as Sadaqah",
  });

  this.saveAllData();
  this.renderLoans();

  alert(
    `✨ Loan of ${this.formatAmount(forgivenAmount)} forgiven as Sadaqah on ${new Date(today).toLocaleDateString()}! May Allah accept your charity and reward you abundantly. ✨`,
  );
};

EnhancedExpenseTracker.prototype.markLoanAsPaid = function (loanId) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  if (loan.currentBalance === 0) {
    alert("This loan already has a zero balance.");
    return;
  }

  if (
    !confirm(
      `Mark this loan as fully paid?\n\nRemaining amount: ${this.formatAmount(loan.currentBalance)}\nPerson: ${loan.personName}`,
    )
  ) {
    return;
  }

  const today = localDate();
  const paymentAmount = loan.currentBalance;

  loan.paymentHistory.push({
    id: Date.now(),
    date: today,
    amount: paymentAmount,
    type: "mark_paid",
    notes: "Marked as fully paid",
  });

  loan.currentBalance = 0;
  loan.status = "paid";
  loan.completedDate = today;
  loan.isOverdue = false;

  if (loan.type === "owed") {
    const expense = {
      id: Date.now(),
      description: `Final loan payment to ${loan.personName}`,
      amount: paymentAmount,
      category: "other",
      date: today,
      paymentMethod: "bank",
      notes: `Final payment for loan: ${loan.purpose}`,
      timestamp: new Date().toISOString(),
      loanId: loan.id,
    };
    this.expenses.unshift(expense);
    loan.paymentHistory[loan.paymentHistory.length - 1].expenseId = expense.id;
  }

  this.saveAllData();
  this.renderLoans();
  this.renderAll();

  alert(
    `✅ Loan marked as fully paid! Total paid: ${this.formatAmount(loan.amount)}`,
  );
};

EnhancedExpenseTracker.prototype.sendLoanReminder = function (loanId) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  const dueDate = new Date(loan.dueDate);
  const today = new Date();
  const daysOverdue = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));

  let reminderMessage = "";

  if (loan.type === "lent") {
    reminderMessage = `As-salamu alaykum ${loan.personName},

This is a friendly reminder regarding the loan of ${this.formatAmount(loan.currentBalance)} that was due on ${loan.dueDate}.

Purpose: ${loan.purpose}

${daysOverdue > 0 ? `This amount is ${daysOverdue} days overdue.` : `Please let me know when you can make the payment.`}

If you need more time or wish to arrange a payment plan, please don't hesitate to reach out.

May Allah make it easy for both of us.

JazakAllah Khair`;
  } else {
    reminderMessage = `Reminder: You have an outstanding loan of ${this.formatAmount(loan.currentBalance)} to ${loan.personName}.

Due Date: ${loan.dueDate}
Purpose: ${loan.purpose}

${daysOverdue > 0 ? `This payment is ${daysOverdue} days overdue.` : `Please make the payment by the due date.`}

JazakAllah Khair`;
  }

  navigator.clipboard
    .writeText(reminderMessage)
    .then(() => {
      alert(
        "Reminder message copied to clipboard!\n\nYou can now paste it to send via WhatsApp, Email, or SMS.\n\nMessage:\n\n" +
          reminderMessage,
      );
    })
    .catch(() => {
      alert("Reminder message:\n\n" + reminderMessage);
    });
};

EnhancedExpenseTracker.prototype.checkLoanReminders = function () {
  const today = localDate();
  const todayDate = new Date(today);

  // Update overdue status for all active/partial loans past due date
  this.loans.forEach((loan) => {
    if (
      loan.status !== "paid" &&
      loan.status !== "forgiven" &&
      loan.currentBalance > 0
    ) {
      const dueDate = new Date(loan.dueDate);
      loan.isOverdue = dueDate < todayDate;
    }
  });

  const dueLoans = this.loans.filter((loan) => {
    if (loan.status === "paid" || loan.status === "forgiven") return false;
    const dueDate = new Date(loan.dueDate);
    const diffTime = dueDate - todayDate;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= 7 && diffDays >= 0;
  });

  if (dueLoans.length > 0) {
    console.log(`${dueLoans.length} loan(s) due soon`);
  }
};

EnhancedExpenseTracker.prototype.filterLoansByStatus = function (status) {
  this.currentLoanFilter = status;
  this.renderLoans();
};

EnhancedExpenseTracker.prototype.getLoanStatusColor = function (
  status,
  isOverdue,
) {
  if (isOverdue) return "#F43F5E"; // Red for overdue
  const colors = {
    active: "#3B82F6",
    paid: "#10B981",
    forgiven: "#06B6D4",
    partial: "#F59E0B",
  };
  return colors[status] || "#94A3B8";
};

EnhancedExpenseTracker.prototype.getLoanStatusIcon = function (
  status,
  isOverdue,
) {
  if (isOverdue) return "fa-exclamation-triangle";
  const icons = {
    active: "fa-clock",
    paid: "fa-check-circle",
    forgiven: "fa-heart",
    partial: "fa-chart-line",
  };
  return icons[status] || "fa-circle";
};

// Helper function to format date
function formatLoanDate(dateString) {
  if (!dateString) return "N/A";
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch (e) {
    return dateString;
  }
}

// MAIN RENDER LOANS METHOD
EnhancedExpenseTracker.prototype.renderLoans = function () {
  // Migrate old loan statuses first
  this.migrateLoanStatuses();

  console.log("=== ALL LOANS ===");
  this.loans.forEach((l) => {
    console.log(
      `- ${l.personName}: status=${l.status}, overdue=${l.isOverdue}, balance=${l.currentBalance}/${l.amount}`,
    );
  });

  // Initialize current filter if not set
  if (this.currentLoanFilter === undefined) {
    this.currentLoanFilter = null;
  }

  // Filter loans by status if filter is active
  let filteredLoans = this.loans;
  if (this.currentLoanFilter && this.currentLoanFilter !== "all") {
    filteredLoans = this.loans.filter((loan) => {
      if (this.currentLoanFilter === "active") {
        return (
          loan.status === "active" &&
          !loan.isOverdue &&
          (loan.currentBalance || 0) > 0
        );
      } else if (this.currentLoanFilter === "partial") {
        return (
          loan.status === "partial" &&
          !loan.isOverdue &&
          (loan.currentBalance || 0) > 0
        );
      } else if (this.currentLoanFilter === "overdue") {
        return loan.isOverdue === true && (loan.currentBalance || 0) > 0;
      } else if (this.currentLoanFilter === "paid") {
        return loan.status === "paid";
      } else if (this.currentLoanFilter === "forgiven") {
        return loan.status === "forgiven";
      }
      return false;
    });
    console.log(
      `Filtered to ${filteredLoans.length} loans with status: ${this.currentLoanFilter}`,
    );
  }

  // Calculate summary statistics
  const totalOwed = this.loans
    .filter(
      (loan) =>
        loan.type === "owed" &&
        loan.status !== "paid" &&
        loan.status !== "forgiven",
    )
    .reduce((sum, loan) => sum + (loan.currentBalance || 0), 0);

  const totalLent = this.loans
    .filter(
      (loan) =>
        loan.type === "lent" &&
        loan.status !== "paid" &&
        loan.status !== "forgiven",
    )
    .reduce((sum, loan) => sum + (loan.currentBalance || 0), 0);

  const totalPaidOwed = this.loans
    .filter((loan) => loan.type === "owed")
    .reduce(
      (sum, loan) => sum + ((loan.amount || 0) - (loan.currentBalance || 0)),
      0,
    );

  const totalForgiven = this.loans
    .filter((loan) => loan.forgivenAsSadaqah)
    .reduce((sum, loan) => sum + (loan.amount || 0), 0);

  // Calculate counts correctly - OVERDUE IS SEPARATE
  const activeCount = this.loans.filter(
    (loan) =>
      loan.status === "active" &&
      !loan.isOverdue &&
      (loan.currentBalance || 0) > 0,
  ).length;
  const partialCount = this.loans.filter(
    (loan) =>
      loan.status === "partial" &&
      !loan.isOverdue &&
      (loan.currentBalance || 0) > 0,
  ).length;
  const overdueCount = this.loans.filter((loan) => {
    return loan.isOverdue === true && (loan.currentBalance || 0) > 0;
  }).length;
  const paidCount = this.loans.filter((loan) => loan.status === "paid").length;
  const forgivenCount = this.loans.filter(
    (loan) => loan.status === "forgiven",
  ).length;

  console.log(
    `Counts - Active: ${activeCount}, Partial: ${partialCount}, Overdue: ${overdueCount}, Paid: ${paidCount}, Forgiven: ${forgivenCount}`,
  );

  // Render summary cards
  const summaryContainer = document.getElementById("loanSummary");
  if (summaryContainer) {
    summaryContainer.innerHTML = `
            <div class="summary-card">
                <div><i class="fas fa-arrow-down"></i> You Owe</div>
                <div class="amount negative">${this.formatAmount(totalOwed)}</div>
                <small>Active loans you owe</small>
            </div>
            <div class="summary-card">
                <div><i class="fas fa-arrow-up"></i> Lent to Others</div>
                <div class="amount positive">${this.formatAmount(totalLent)}</div>
                <small>Active loans you gave</small>
            </div>
            <div class="summary-card">
                <div><i class="fas fa-check-circle"></i> Total Paid</div>
                <div class="amount positive">${this.formatAmount(totalPaidOwed)}</div>
                <small>Total amount paid back</small>
            </div>
            <div class="summary-card">
                <div><i class="fas fa-heart"></i> Forgiven as Sadaqah</div>
                <div class="amount positive">${this.formatAmount(totalForgiven)}</div>
                <small>Charity given through loan forgiveness</small>
            </div>
            <div class="summary-card">
                <div><i class="fas fa-exclamation-triangle"></i> Overdue</div>
                <div class="amount" style="color: var(--error); font-size: 28px;">${overdueCount}</div>
                <small>Loans past due date</small>
            </div>
            <div class="summary-card">
                <div><i class="fas fa-chart-line"></i> Active</div>
                <div class="amount" style="color: var(--accent-1); font-size: 28px;">${activeCount + partialCount}</div>
                <small>Active loans (${activeCount} active, ${partialCount} partial)</small>
            </div>
        `;
  }

  // Render filter tabs
  const filterContainer = document.getElementById("loanFilterTabs");
  if (filterContainer) {
    filterContainer.innerHTML = `
            <div class="loan-filter-tabs">
                <button class="loan-filter-tab ${!this.currentLoanFilter || this.currentLoanFilter === "all" ? "active" : ""}" data-status="all">📋 All (${this.loans.length})</button>
                <button class="loan-filter-tab ${this.currentLoanFilter === "active" ? "active" : ""}" data-status="active">🟢 Active (${activeCount})</button>
                <button class="loan-filter-tab ${this.currentLoanFilter === "partial" ? "active" : ""}" data-status="partial">🟡 Partial (${partialCount})</button>
                <button class="loan-filter-tab ${this.currentLoanFilter === "overdue" ? "active" : ""}" data-status="overdue">🔴 Overdue (${overdueCount})</button>
                <button class="loan-filter-tab ${this.currentLoanFilter === "paid" ? "active" : ""}" data-status="paid">✅ Paid (${paidCount})</button>
                <button class="loan-filter-tab ${this.currentLoanFilter === "forgiven" ? "active" : ""}" data-status="forgiven">💖 Forgiven (${forgivenCount})</button>
            </div>
        `;

    // Add event listeners to filter tabs
    document.querySelectorAll(".loan-filter-tab").forEach((tab) => {
      tab.removeEventListener("click", this._loanFilterHandler);
      this._loanFilterHandler = (e) => {
        const status = e.currentTarget.dataset.status;
        this.filterLoansByStatus(status === "all" ? null : status);
      };
      tab.addEventListener("click", this._loanFilterHandler);
    });
  }

  // Render loans list
  const loansContainer = document.getElementById("loansList");
  if (!loansContainer) return;

  if (filteredLoans.length === 0) {
    loansContainer.innerHTML = `
            <div class="card" style="grid-column: 1 / -1; text-align: center; padding: 50px;">
                <div style="font-size: 48px; color: var(--text-secondary); margin-bottom: 15px;">
                    <i class="fas fa-hand-holding-usd"></i>
                </div>
                <h3 style="margin-bottom: 10px; color: var(--text-primary);">No Loans Found</h3>
                <p style="color: var(--text-secondary); margin-bottom: 25px;">
                    ${this.currentLoanFilter ? `No ${this.currentLoanFilter} loans to display.` : "Start tracking your loans and debts."}
                </p>
                <button class="btn btn-primary" onclick="tracker.openAddLoanModal()">
                    <i class="fas fa-plus-circle"></i> Add Your First Loan
                </button>
            </div>
        `;
    return;
  }

  const today = localDate();

  loansContainer.innerHTML = filteredLoans
    .map((loan) => {
      const dueDate = new Date(loan.dueDate);
      const todayDate = new Date(today);
      const diffTime = dueDate - todayDate;
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      const progress =
        ((loan.amount - loan.currentBalance) / loan.amount) * 100;

      // Show overdue badge even if loan is partial/active
      const displayStatus = loan.isOverdue ? "overdue" : loan.status;
      const statusIcon = this.getLoanStatusIcon(loan.status, loan.isOverdue);
      const statusColor = this.getLoanStatusColor(loan.status, loan.isOverdue);

      let statusText = "";
      if (loan.isOverdue) {
        statusText = "Overdue";
      } else if (loan.status === "partial") {
        statusText = "Partially Paid";
      } else if (loan.status === "active") {
        statusText = "Active";
      } else if (loan.status === "paid") {
        statusText = "Paid";
      } else if (loan.status === "forgiven") {
        statusText = "Forgiven";
      }

      return `
            <div class="loan-card">
                <div class="loan-header">
                    <div>
                        <div style="font-weight: 600; font-size: 17px; margin-bottom: 5px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            ${this.escapeHtml(loan.personName)}
                            <span class="loan-status-badge" style="background: ${statusColor}; color: white; padding: 4px 10px; border-radius: 20px; font-size: 11px;">
                                <i class="fas ${statusIcon}"></i> ${statusText}
                            </span>
                        </div>
                        <div style="font-size: 13px; color: var(--text-secondary);">
                            <i class="fas fa-tag"></i> ${this.escapeHtml(loan.purpose)}
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <div class="loan-amount ${loan.type === "lent" ? "positive" : "negative"}">
                            ${this.formatAmount(loan.currentBalance)}
                        </div>
                        <div style="font-size: 11px; color: var(--text-muted);">
                            of ${this.formatAmount(loan.amount)}
                        </div>
                    </div>
                </div>
                
                <div>
                    <div style="display: flex; justify-content: space-between; font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">
                        <div>
                            <i class="fas fa-calendar"></i> Due: ${formatLoanDate(loan.dueDate)}
                        </div>
                        <div>
                            ${
                              loan.isOverdue
                                ? `<i class="fas fa-exclamation-circle" style="color: var(--error);"></i> ${Math.abs(diffDays)} days overdue`
                                : diffDays > 0
                                  ? `<i class="fas fa-hourglass-half"></i> Due in ${diffDays} days`
                                  : diffDays === 0
                                    ? '<i class="fas fa-clock"></i> Due today'
                                    : ""
                            }
                        </div>
                    </div>
                    
                    <div class="loan-progress">
                        <div class="loan-progress-bar" style="width: ${Math.min(progress, 100)}%;"></div>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; font-size: 11px; margin-top: 5px; color: var(--text-secondary);">
                        <span>Paid: ${this.formatAmount(loan.amount - loan.currentBalance)}</span>
                        <span>${progress.toFixed(0)}% complete</span>
                    </div>
                </div>
                
                ${
                  loan.paymentHistory && loan.paymentHistory.length > 0
                    ? `
                    <div class="payment-history">
                        <div class="payment-history-title">
                            <i class="fas fa-history"></i> Payment History (${loan.paymentHistory.length})
                        </div>
                        <div class="payment-history-list">
                            ${loan.paymentHistory
                              .slice(-3)
                              .reverse()
                              .map(
                                (payment) => `
                                <div class="payment-item">
                                    <span class="payment-date">${formatLoanDate(payment.date)}</span>
                                    <span class="payment-amount">${this.formatAmount(payment.amount)}</span>
                                    <span class="payment-type">${payment.type === "forgiven" ? "Forgiven" : payment.type === "mark_paid" ? "Marked Paid" : "Payment"}</span>
                                </div>
                            `,
                              )
                              .join("")}
                            ${loan.paymentHistory.length > 3 ? `<div style="text-align: center; margin-top: 5px;"><small>+${loan.paymentHistory.length - 3} more payments</small></div>` : ""}
                        </div>
                    </div>
                `
                    : ""
                }
                
                <div style="margin-top: 10px; font-size: 12px; color: var(--text-muted); line-height: 1.4;">
                    <div><strong>Intention:</strong> ${this.escapeHtml(loan.intention.substring(0, 80))}${loan.intention.length > 80 ? "..." : ""}</div>
                    ${
                      loan.witnesses && loan.witnesses.length > 0
                        ? `<div><strong>Witnesses:</strong> ${this.escapeHtml(loan.witnesses.join(", "))}</div>`
                        : ""
                    }
                    ${loan.forgivenAsSadaqah ? `<div><strong><i class="fas fa-heart" style="color: var(--success);"></i> Forgiven as Sadaqah on ${formatLoanDate(loan.forgivenDate)}</strong></div>` : ""}
                    ${loan.completedDate && loan.status === "paid" ? `<div><strong><i class="fas fa-check-circle" style="color: var(--success);"></i> Completed on ${formatLoanDate(loan.completedDate)}</strong></div>` : ""}
                </div>
                
                <div class="loan-actions">
                    ${
                      loan.status !== "paid" &&
                      loan.status !== "forgiven" &&
                      loan.currentBalance > 0
                        ? `
                        <button class="btn btn-secondary btn-sm" onclick="tracker.recordLoanPaymentPrompt(${loan.id})">
                            <i class="fas fa-money-bill-wave"></i> Record Payment
                        </button>
                        <button class="btn btn-success btn-sm" onclick="tracker.markLoanAsPaid(${loan.id})">
                            <i class="fas fa-check-double"></i> Mark Paid
                        </button>
                    `
                        : ""
                    }
                    
                    ${
                      loan.type === "lent" &&
                      loan.status !== "forgiven" &&
                      loan.status !== "paid" &&
                      loan.currentBalance > 0
                        ? `
                        <button class="btn btn-warning btn-sm" onclick="tracker.forgiveLoanAsSadaqah(${loan.id})">
                            <i class="fas fa-heart"></i> Forgive as Sadaqah
                        </button>
                    `
                        : ""
                    }
                    
                    ${
                      loan.paymentHistory && loan.paymentHistory.length > 0
                        ? `
                        <button class="btn btn-secondary btn-sm" onclick="tracker.undoLastAction(${loan.id})" title="Undo last action">
                            <i class="fas fa-undo-alt"></i> Undo
                        </button>
                    `
                        : ""
                    }
                    
                    <button class="icon-btn" onclick="tracker.sendLoanReminder(${loan.id})" title="Send reminder">
                        <i class="fas fa-bell"></i>
                    </button>
                    <button class="icon-btn" onclick="tracker.openEditLoanModal(${loan.id})" title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="icon-btn" onclick="tracker.deleteLoan(${loan.id})" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    })
    .join("");
};

EnhancedExpenseTracker.prototype.openEditLoanModal = function (id) {
  this.openAddLoanModal(id);
};

EnhancedExpenseTracker.prototype.recordLoanPaymentPrompt = function (loanId) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  const amount = prompt(
    `Record payment for ${loan.personName}\nCurrent balance: ${this.formatAmount(loan.currentBalance)}\nOriginal amount: ${this.formatAmount(loan.amount)}\n${loan.isOverdue ? "⚠️ This loan is OVERDUE!" : ""}\n\nEnter payment amount:`,
    Math.min(loan.currentBalance, loan.currentBalance).toString(),
  );

  if (amount && !isNaN(parseFloat(amount))) {
    this.recordLoanPayment(loanId, parseFloat(amount));
  }
};

EnhancedExpenseTracker.prototype.deleteLoan = function (id) {
  const loan = this.loans.find((l) => l.id === id);
  if (!loan) return;

  if (
    !confirm(
      `Are you sure you want to delete this loan record?\n\nPerson: ${loan.personName}\nAmount: ${this.formatAmount(loan.amount)}\nStatus: ${loan.status}${loan.isOverdue ? " (OVERDUE)" : ""}\n\nThis action cannot be undone.`,
    )
  ) {
    return;
  }

  this.loans = this.loans.filter((loan) => loan.id !== id);
  this.saveAllData();
  this.renderLoans();
  alert("Loan deleted successfully!");
};

// Refresh loans method
EnhancedExpenseTracker.prototype.refreshLoans = function () {
  this.migrateLoanStatuses();
  this.renderLoans();
  alert("Loans page refreshed!");
};
