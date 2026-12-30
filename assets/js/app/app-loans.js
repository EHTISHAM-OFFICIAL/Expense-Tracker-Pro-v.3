// app-loans.js — Enhanced Loan & Debt Tracker (Islamic-compliant Qard Hasan)

// Data migration function to fix existing loan statuses
EnhancedExpenseTracker.prototype.migrateLoanStatuses = function () {
  let needsSave = false;

  this.loans.forEach((loan) => {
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

    // Forgiven loans also have a zero balance, so check them first
    let status;
    if (loan.forgivenAsSadaqah === true || loan.status === "forgiven") {
      status = "forgiven";
      loan.completedDate = null;
    } else if (loan.currentBalance <= 0) {
      status = "paid";
      if (!loan.completedDate) loan.completedDate = today;
    } else {
      status = loan.currentBalance < loan.amount ? "partial" : "active";
    }
    if (status === "paid" || status === "forgiven") loan.isOverdue = false;
    if (loan.status !== status) {
      loan.status = status;
      needsSave = true;
    }

  });

  if (needsSave) {
    this.saveAllData();
  }
};

EnhancedExpenseTracker.prototype.openAddLoanModal = function (editId = null, type = "") {
  this.editingLoanId = editId;

  if (editId) {
    const loan = this.loans.find((l) => l.id === editId);
    if (!loan) return;

    document.getElementById("loanModalTitle").textContent = "Edit loan";
    document.getElementById("loanSubmitBtnText").textContent = "Save changes";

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
    document.getElementById("loanModalTitle").textContent = "New loan";
    document.getElementById("loanSubmitBtnText").textContent = "Add loan";
    document.getElementById("loanForm").reset();
    document.getElementById("loanType").value = type;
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
      document.getElementById("loanCurrentBalance").value ||
        document.getElementById("loanAmount").value,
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

  if (loanData.dueDate < loanData.date) {
    alert("The due date cannot be before the loan date.");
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
        // Keep the original completion date of an already paid loan
        ...(this.loans[index].completedDate && loanData.status === "paid"
          ? { completedDate: this.loans[index].completedDate }
          : {}),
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
};

EnhancedExpenseTracker.prototype.recordLoanPayment = function (loanId, amount) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  const paymentAmount = Math.round(parseFloat(amount) * 100) / 100;
  if (!(paymentAmount > 0)) {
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

  const before = JSON.stringify(loan);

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
  } else if (loan.currentBalance < loan.amount) {
    loan.status = "partial";
  } else {
    loan.status = "active";
  }

  // Update overdue status independently
  loan.isOverdue = dueDate < todayDate && loan.currentBalance > 0;

  // Add expense if money owed (you paid someone)
  if (loan.type === "owed" && !loan.shareRecorded) {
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
  this.showLoanUndo(
    loan.status === "paid"
      ? `${loan.personName}: fully paid`
      : `Recorded ${this.formatAmount(paymentAmount)}`,
    before,
  );
};

// Put a loan back as it was, removing the expense the action created
EnhancedExpenseTracker.prototype.showLoanUndo = function (message, snapshot) {
  const previous = JSON.parse(snapshot);
  const current = this.loans.find((l) => l.id === previous.id);
  const known = new Set((previous.paymentHistory || []).map((h) => h.id));
  const created = new Set(
    (current?.paymentHistory || [])
      .filter((h) => !known.has(h.id) && h.expenseId)
      .map((h) => h.expenseId),
  );
  this.showUndo(message, () => {
    const index = this.loans.findIndex((l) => l.id === previous.id);
    if (index === -1) return;
    this.loans[index] = previous;
    this.expenses = this.expenses.filter((e) => !created.has(e.id));
    this.saveAllData();
    this.renderLoans();
    this.renderAll();
  });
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
  if (loan.currentBalance > 0) loan.completedDate = null;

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
      `Are you sure you want to forgive this loan as Sadaqah?\n\nAmount: ${this.formatAmount(loan.currentBalance)}\nPerson: ${loan.personName}\n\nMay Allah accept your charity.`,
    )
  ) {
    return;
  }

  const before = JSON.stringify(loan);
  if (!loan.paymentHistory) loan.paymentHistory = [];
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

  this.showLoanUndo(
    `Forgave ${this.formatAmount(forgivenAmount)}. May Allah accept it.`,
    before,
  );
};

EnhancedExpenseTracker.prototype.markLoanAsPaid = function (loanId) {
  const loan = this.loans.find((l) => l.id === loanId);
  if (!loan) return;

  if (loan.currentBalance === 0) {
    alert("This loan already has a zero balance.");
    return;
  }

  const before = JSON.stringify(loan);
  if (!loan.paymentHistory) loan.paymentHistory = [];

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

  if (loan.type === "owed" && !loan.shareRecorded) {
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

  this.showLoanUndo(`${loan.personName}: fully paid`, before);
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

const loanDay = (text) => new Date(text + "T12:00:00");
const formatLoanDate = (text) => {
  const date = loanDay(text);
  return isNaN(date)
    ? "no date"
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

EnhancedExpenseTracker.prototype.renderLoans = function () {
  this.migrateLoanStatuses();

  const container = document.getElementById("loansList");
  if (!container) return;
  const headline = document.getElementById("loansHeadline");
  const money = (amount) => this.formatAmount(Math.round(amount * 100) / 100);
  this.bindLoanEvents(container);

  if (!this.loans.length) {
    if (headline) headline.textContent = "Keep a clear record of what you lend and what you borrow.";
    container.innerHTML = `<div class="ln-start">
        <button type="button" data-action="new" data-type="lent"><i class="fas fa-arrow-up-right-from-square"></i>
          <strong>I lent money</strong><span>Qard Hasan. Track what comes back to you.</span></button>
        <button type="button" data-action="new" data-type="owed"><i class="fas fa-arrow-down"></i>
          <strong>I borrowed money</strong><span>Track what you still have to repay.</span></button>
      </div>`;
    return;
  }

  const settled = (loan) => loan.status === "paid" || loan.status === "forgiven";
  const sum = (list) => list.reduce((total, loan) => total + (Number(loan.currentBalance) || 0), 0);
  const byDue = (a, b) => String(a.dueDate).localeCompare(String(b.dueDate));
  const owed = this.loans.filter((l) => !settled(l) && l.type === "owed").sort(byDue);
  const lent = this.loans.filter((l) => !settled(l) && l.type !== "owed").sort(byDue);
  const done = this.loans.filter(settled);
  const forgiven = done.reduce((total, loan) => {
    if (loan.status !== "forgiven") return total;
    const entry = (loan.paymentHistory || []).filter((h) => h.type === "forgiven").pop();
    return total + (Number(entry ? entry.amount : loan.amount) || 0);
  }, 0);
  const overdue = [...owed, ...lent].filter((l) => l.isOverdue).length;

  if (headline) {
    headline.textContent = overdue
      ? `${overdue} ${overdue === 1 ? "loan is" : "loans are"} past the due date.`
      : "Nothing is past its due date.";
  }

  const total = (label, list, kind) => `<div class="ln-total ln-${kind}">
      <span>${label}</span><strong>${money(sum(list))}</strong>
      <em>${list.length ? `${list.length} open, ${list[0].isOverdue ? "overdue since" : "next due"} ${formatLoanDate(list[0].dueDate)}` : "Nothing open"}</em>
    </div>`;
  const section = (title, list, note = "") =>
    list.length ? `<h2 class="ln-section">${title}${note ? `<span>${note}</span>` : ""}</h2>
      <div class="ln-grid">${list.map((loan) => this.loanCard(loan)).join("")}</div>` : "";

  container.innerHTML =
    `<div class="ln-totals">${total("You owe", owed, "owed")}${total("Owed to you", lent, "lent")}</div>` +
    `<div id="loanStats"></div>` +
    section("You owe", owed) +
    section("Owed to you", lent) +
    section("Settled", done, forgiven ? `${money(forgiven)} forgiven as Sadaqah` : "");
  this.renderLoanStats?.();
};

EnhancedExpenseTracker.prototype.loanCard = function (loan) {
  const money = (amount) => this.formatAmount(Math.round(amount * 100) / 100);
  const amount = Number(loan.amount) || 0;
  const balance = Number(loan.currentBalance) || 0;
  const open = loan.status !== "paid" && loan.status !== "forgiven";
  const percent = amount ? Math.min(100, Math.max(0, ((amount - balance) / amount) * 100)) : 0;
  const days = Math.round((loanDay(loan.dueDate) - loanDay(localDate())) / 86400000);
  const plural = (n) => `${n} ${n === 1 ? "day" : "days"}`;

  let due, tone = "";
  if (loan.status === "forgiven") due = `Forgiven ${formatLoanDate(loan.forgivenDate)}`;
  else if (loan.status === "paid") due = `Paid ${formatLoanDate(loan.completedDate)}`;
  else if (days < 0) { due = `${plural(-days)} overdue`; tone = "is-late"; }
  else if (days === 0) { due = "Due today"; tone = "is-soon"; }
  else { due = `Due in ${plural(days)}`; if (days <= 7) tone = "is-soon"; }
  if (isNaN(days) && open) due = "No due date";

  const name = this.escapeHtml(loan.personName);
  const button = (action, icon, label, cls = "ln-link") =>
    `<button type="button" class="${cls}" data-action="${action}" data-id="${loan.id}"><i class="fas ${icon}"></i> ${label}</button>`;
  const labels = { forgiven: "Forgiven", mark_paid: "Paid in full", payment: "Payment" };
  const history = [...(loan.paymentHistory || [])].reverse();
  const line = (label, value) => (value ? `<p><b>${label}</b> ${this.escapeHtml(value)}</p>` : "");

  return `<article class="ln-card ln-${loan.type === "owed" ? "owed" : "lent"} ${tone} ${open ? "" : "is-settled"}">
    <header class="ln-top">
      <span class="ln-avatar" aria-hidden="true">${this.escapeHtml(Array.from(String(loan.personName || "?").trim())[0] || "?")}</span>
      <div class="ln-who"><h3>${name}</h3><p>${this.escapeHtml(loan.purpose)}</p></div>
      <span class="ln-due">${due}</span>
    </header>
    <div class="ln-amount">
      <strong>${money(open ? balance : amount)}</strong>
      <span>${open ? `left of ${money(amount)}` : loan.type === "owed" ? "borrowed" : "lent"}</span>
    </div>
    ${open ? `<div class="ln-bar" title="${Math.floor(percent)}% paid back"><i style="width:${percent}%"></i></div>
    <form class="ln-pay" data-id="${loan.id}">
      <input type="number" step="0.01" min="0.01" max="${balance}" inputmode="decimal" required placeholder="Amount paid" aria-label="Amount paid on ${name}'s loan">
      <button type="submit" class="btn btn-primary">Record payment</button>
    </form>
    <div class="ln-actions">
      ${button("paid", "fa-check-double", "Paid in full")}
      ${loan.type === "lent" ? button("remind", "fa-bell", "Copy reminder") + button("forgive", "fa-heart", "Forgive as Sadaqah") : ""}
    </div>` : ""}
    <details class="ln-details" data-id="${loan.id}" ${this.openLoanId === loan.id ? "open" : ""}>
      <summary>Details and history</summary>
      ${line("Given on", formatLoanDate(loan.date))}
      ${line("Due", formatLoanDate(loan.dueDate))}
      ${line("Intention", loan.intention)}
      ${line("Witnesses", (loan.witnesses || []).join(", "))}
      ${line("Notes", loan.notes)}
      ${history.length ? `<ul>${history.map((h) =>
        `<li><span>${formatLoanDate(h.date)}</span><span>${labels[h.type] || "Payment"}</span><b>${money(h.amount)}</b></li>`).join("")}</ul>` : ""}
      <div class="ln-actions">
        ${history.length ? button("undo", "fa-rotate-left", "Undo last entry") : ""}
        ${button("edit", "fa-pen", "Edit")}
        ${button("delete", "fa-trash", "Delete", "ln-link ln-danger")}
      </div>
    </details>
  </article>`;
};

// One delegated listener for everything inside the loan list
EnhancedExpenseTracker.prototype.bindLoanEvents = function (container) {
  container.onclick = (event) => {
    const summary = event.target.closest("summary");
    if (summary) {
      // Remember which card is expanded so it survives a re-render
      const details = summary.parentElement;
      this.openLoanId = details.open ? null : Number(details.dataset.id);
      return;
    }
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const id = Number(button.dataset.id);
    const action = button.dataset.action;
    if (action === "new") this.openAddLoanModal(null, button.dataset.type);
    if (action === "paid") this.markLoanAsPaid(id);
    if (action === "remind") this.sendLoanReminder(id);
    if (action === "forgive") this.forgiveLoanAsSadaqah(id);
    if (action === "undo") this.undoLastAction(id);
    if (action === "edit") this.openEditLoanModal(id);
    if (action === "delete") this.deleteLoan(id);
  };
  container.onsubmit = (event) => {
    event.preventDefault();
    const form = event.target;
    this.recordLoanPayment(Number(form.dataset.id), form.querySelector("input").value);
  };
};

EnhancedExpenseTracker.prototype.openEditLoanModal = function (id) {
  this.openAddLoanModal(id);
};

EnhancedExpenseTracker.prototype.deleteLoan = function (id) {
  const index = this.loans.findIndex((l) => l.id === id);
  if (index === -1) return;
  const [removed] = this.loans.splice(index, 1);
  this.saveAllData();
  this.renderLoans();
  this.showUndo(`Deleted loan: ${removed.personName}`, () => {
    this.loans.splice(index, 0, removed);
    this.saveAllData();
    this.renderLoans();
  });
};
