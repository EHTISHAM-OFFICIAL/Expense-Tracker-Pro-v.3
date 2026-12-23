// app-features.js — Budget, heatmap, health score, challenges, alerts, predictive text

EnhancedExpenseTracker.prototype.changeHeatmapSize = function(size) {
    const allowedSizes = ['small', 'medium', 'large'];
    if (!allowedSizes.includes(size)) return;

    this.heatmapSize = size;
    this.saveAllData();

    document.querySelectorAll('.heatmap-size-btn').forEach(btn => {
        const isActive = btn.dataset.size === size;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
    });

    this.generateSpendingHeatmap();
};

EnhancedExpenseTracker.prototype.createRandomChallenge = function() {
    const challengeTypes = [
        '52week', 'noSpendWeekend', 'cookAtHome', 'coffeeDetox', 'subscriptionAudit'
    ];
    
    const randomType = challengeTypes[Math.floor(Math.random() * challengeTypes.length)];
    const defaults = this.getChallengeDefaults(randomType);
    
    const challenge = {
        id: Date.now(),
        type: randomType,
        name: this.getChallengeName(randomType),
        goal: defaults.goal,
        duration: defaults.duration,
        startDate: localDate(),
        description: defaults.description,
        progress: [],
        totalSaved: 0,
        streak: 0,
        completed: false
    };
    
    this.challenges.push(challenge);
    this.saveAllData();
    this.renderChallenges();
    
    alert(`Random challenge "${challenge.name}" created!`);
};

EnhancedExpenseTracker.prototype.setBudget = function(amount) {
    if (amount < 0) {
        alert('Budget cannot be negative.');
        return;
    }
    
    this.budget = amount;
    this.saveAllData();
    this.updateBudgetDisplay();
    
    alert(`Budget set to ${this.formatAmount(amount)}`);
};

EnhancedExpenseTracker.prototype.updateBudgetDisplay = function() {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    const monthExpenses = this.expenses
        .filter(exp => {
            const expDate = new Date(exp.date);
            return expDate.getMonth() === currentMonth && 
                   expDate.getFullYear() === currentYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const remaining = this.budget - monthExpenses;
    const percentage = this.budget > 0 ? (monthExpenses / this.budget * 100) : 0;
    
    const today = new Date();
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const daysLeft = lastDay.getDate() - today.getDate();
    
    const dailyBudget = remaining > 0 ? remaining / Math.max(daysLeft, 1) : 0;
    
    const budgetDisplay = document.getElementById('budgetDisplay');
    if (budgetDisplay) {
        if (this.budget > 0) {
            budgetDisplay.textContent = `Budget: ${this.formatAmount(this.budget)}`;
        } else {
            budgetDisplay.textContent = 'No budget set';
        }
    }
    
    const budgetSpent = document.getElementById('budgetSpent');
    if (budgetSpent) budgetSpent.textContent = `Spent: ${this.formatAmount(monthExpenses)}`;
    const budgetPercent = document.getElementById('budgetPercent');
    if (budgetPercent) budgetPercent.textContent = `${Math.min(percentage, 100).toFixed(1)}%`;
    const budgetRemaining = document.getElementById('budgetRemaining');
    if (budgetRemaining) budgetRemaining.textContent = this.budget > 0 ? this.formatAmount(Math.abs(remaining)) : '—';
    const remainingLabel = document.getElementById('budgetRemainingLabel');
    if (remainingLabel) remainingLabel.textContent = this.budget > 0 && remaining < 0 ? 'Over budget by' : 'Left to spend';
    // Marker showing how far through the month we are
    const pace = document.getElementById('pace');
    if (pace) {
        pace.style.setProperty('--today', `${today.getDate() / lastDay.getDate() * 100}%`);
        pace.classList.toggle('has-budget', this.budget > 0);
    }
    const daysLeftEl = document.getElementById('daysLeft');
    if (daysLeftEl) daysLeftEl.textContent = daysLeft;
    const dailyBudgetEl = document.getElementById('dailyBudget');
    if (dailyBudgetEl) dailyBudgetEl.textContent = this.budget > 0 ? this.formatAmount(Math.floor(dailyBudget)) : '—';
    
    const progressBar = document.getElementById('budgetProgress');
    if (progressBar) {
        progressBar.style.width = `${Math.min(percentage, 100)}%`;
        progressBar.className = 'progress-fill';
        if (percentage >= 90) {
            progressBar.classList.add('danger');
        } else if (percentage >= 75) {
            progressBar.classList.add('warning');
        }
    }
};

EnhancedExpenseTracker.prototype.generateSpendingHeatmap = function() {
    const container = document.getElementById('spendingHeatmap');
    const controls = document.getElementById('heatmapControls');
    if (!container) return;

    if (controls) controls.style.display = 'flex';

    const currentYear = new Date().getFullYear();
    const yearData = {};

    for (let month = 0; month < 12; month++) {
        const daysInMonth = new Date(currentYear, month + 1, 0).getDate();
        for (let day = 1; day <= daysInMonth; day++) {
            const dateKey = `${currentYear}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            yearData[dateKey] = { amount: 0, count: 0 };
        }

    }

    this.expenses.forEach(expense => {
        if (!expense.date) return;
        const expenseDate = new Date(`${expense.date}T12:00:00`);
        if (expenseDate.getFullYear() === currentYear) {
            const dateKey = expense.date;
            if (!yearData[dateKey]) yearData[dateKey] = { amount: 0, count: 0 };
            yearData[dateKey].amount += Number(expense.amount) || 0;
            yearData[dateKey].count++;
        }
    });

    const maxAmount = Math.max(0, ...Object.values(yearData).map(day => day.amount));
    const levels = {};

    Object.keys(yearData).forEach(date => {
        const amount = yearData[date].amount;
        let level = 0;
        if (amount > 0 && maxAmount > 0) {
            const percentile = amount / maxAmount;
            if (percentile < 0.25) level = 1;
            else if (percentile < 0.5) level = 2;
            else if (percentile < 0.75) level = 3;
            else if (percentile < 0.9) level = 4;
            else if (percentile < 0.95) level = 5;
            else if (percentile < 1) level = 6;
            else level = 7;
        }
        levels[date] = level;
    });

    const allowedSizes = ['small', 'medium', 'large'];
    if (!allowedSizes.includes(this.heatmapSize)) this.heatmapSize = 'small';
    const sizeClass = this.heatmapSize;

    document.querySelectorAll('.heatmap-size-btn').forEach(btn => {
        const isActive = btn.dataset.size === sizeClass;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
    });

    let html = `<div class="heatmap-calendar ${sizeClass}" role="group" aria-label="Daily spending heatmap for ${currentYear}">`;

    for (let month = 0; month < 12; month++) {
        const monthName = new Date(currentYear, month, 1).toLocaleDateString('en-US', { month: 'long' });
        const daysInMonth = new Date(currentYear, month + 1, 0).getDate();
        const firstDay = new Date(currentYear, month, 1).getDay();

        html += `
            <section class="heatmap-month-block" aria-label="${monthName}">
                <div class="heatmap-month">${monthName}</div>
                <div class="heatmap-days-grid">
        `;

        for (let i = 0; i < firstDay; i++) {
            html += '<span class="heatmap-day heatmap-day-empty" aria-hidden="true"></span>';
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const dateKey = `${currentYear}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const level = levels[dateKey] || 0;
            const data = yearData[dateKey] || { amount: 0, count: 0 };
            const tooltip = data.amount > 0
                ? `${this.formatAmount(data.amount)} • ${data.count} expense${data.count !== 1 ? 's' : ''}`
                : 'No spending';

            html += `
                <button type="button" class="heatmap-day" data-amount="${level}"
                    title="${dateKey}: ${tooltip}" aria-label="${dateKey}: ${tooltip}"
                    onclick="tracker.showDayExpenses('${dateKey}')"></button>
            `;
        }

        html += '</div></section>';
    }

    html += `
        </div>
        <div class="heatmap-legend" aria-label="Spending intensity legend">
            <span>Less</span>
            <div class="heatmap-legend-swatches">
                ${[0,1,2,3,4,5,6,7].map(level =>
                    `<span class="heatmap-legend-swatch" data-amount="${level}"></span>`
                ).join('')}
            </div>
            <span>More</span>
        </div>
    `;

    container.innerHTML = html;
};

EnhancedExpenseTracker.prototype.showDayExpenses = function(date) {
    const dayExpenses = this.expenses.filter(exp => exp.date === date);
    
    if (dayExpenses.length === 0) {
        alert(`No expenses on ${date}`);
        return;
    }
    
    let message = `Expenses on ${date}:\n\n`;
    let total = 0;
    
    dayExpenses.forEach((exp, index) => {
        message += `${index + 1}. ${exp.description}: ${this.formatAmount(exp.amount)}\n`;
        total += exp.amount;
    });
    
    message += `\nTotal: ${this.formatAmount(total)}`;
    alert(message);
};

EnhancedExpenseTracker.prototype.calculateFinancialHealthScore = function() {
    let score = 0;
    let breakdown = [];
    
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    const monthExpenses = this.expenses
        .filter(exp => {
            const expDate = new Date(exp.date);
            return expDate.getMonth() === currentMonth && 
                   expDate.getFullYear() === currentYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    let budgetScore = 0;
    if (this.budget > 0) {
        const percentage = (monthExpenses / this.budget) * 100;
        if (percentage <= 100) budgetScore = 25;
        else if (percentage <= 110) budgetScore = 15;
        else if (percentage <= 125) budgetScore = 5;
        else budgetScore = 0;
    } else {
        budgetScore = 0;
    }
    
    score += budgetScore;
    breakdown.push({
        name: 'Budget Adherence',
        score: budgetScore,
        max: 25,
        description: this.budget > 0 ? 
            `${((monthExpenses / this.budget) * 100).toFixed(1)}% of budget used` :
            'No budget set'
    });
    
    const savingsScore = 15;
    score += savingsScore;
    breakdown.push({
        name: 'Savings Rate',
        score: savingsScore,
        max: 25,
        description: 'Track income to get accurate score'
    });
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentExpenses = this.expenses.filter(exp => {
        const expDate = new Date(exp.date);
        return expDate >= thirtyDaysAgo;
    });
    
    let consistencyScore = 10;
    if (recentExpenses.length >= 10) {
        const dailyTotals = {};
        recentExpenses.forEach(exp => {
            dailyTotals[exp.date] = (dailyTotals[exp.date] || 0) + exp.amount;
        });
        
        const amounts = Object.values(dailyTotals);
        const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
        const variance = amounts.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / amounts.length;
        
        if (variance < avg * 0.5) consistencyScore = 20;
        else if (variance < avg) consistencyScore = 15;
        else consistencyScore = 5;
    }
    
    score += consistencyScore;
    breakdown.push({
        name: 'Spending Consistency',
        score: consistencyScore,
        max: 20,
        description: recentExpenses.length >= 10 ? 'Good consistency' : 'Need more data'
    });
    
    const totalDebt = this.loans
        .filter(loan => loan.type === 'owed')
        .reduce((sum, loan) => sum + loan.currentBalance, 0);
    
    let debtScore = totalDebt === 0 ? 15 : 10;
    score += debtScore;
    breakdown.push({
        name: 'Debt Management',
        score: debtScore,
        max: 15,
        description: totalDebt === 0 ? 'No debt' : `${this.formatAmount(totalDebt)} in debt`
    });
    
    const avgMonthlyExpense = this.expenses.length > 0 ? 
        this.expenses.reduce((sum, exp) => sum + exp.amount, 0) / 
        (this.expenses.length / 30 * 30) : 0;
    
    const emergencyFundGoal = avgMonthlyExpense * 3;
    let emergencyScore = emergencyFundGoal > 0 ? 10 : 5;
    score += emergencyScore;
    breakdown.push({
        name: 'Emergency Fund',
        score: emergencyScore,
        max: 15,
        description: `Goal: ${this.formatAmount(emergencyFundGoal)} (3 months expenses)`
    });
    
    const healthScore = document.getElementById('healthScore');
    if (healthScore) healthScore.textContent = this.expenses.length ? score : '—';
    
    const percentage = this.expenses.length ? score : 0;
    const circle = document.getElementById('healthScoreCircle');
    if (circle) circle.style.background = `conic-gradient(var(--accent-1) 0% ${percentage}%, var(--bg-tertiary) ${percentage}% 100%)`;
    
    const breakdownContainer = document.getElementById('healthScoreBreakdown');
    if (breakdownContainer) {
        breakdownContainer.innerHTML = breakdown.map(item => `
            <div class="breakdown-item" style="--pct: ${item.score / item.max * 100}%">
                <div>
                    <div style="font-weight: 600; font-size: 14px;">${item.name}</div>
                    <div style="font-size: 12px; color: var(--text-secondary);">${item.description}</div>
                </div>
                <div style="text-align: right;">
                    <div style="font-weight: 700; font-size: 16px;">${item.score}/${item.max}</div>
                    <div style="font-size: 12px; color: var(--text-secondary);">
                        ${Math.round((item.score / item.max) * 100)}%
                    </div>
                </div>
            </div>
        `).join('');
    }
    
    return { score, breakdown };
};

EnhancedExpenseTracker.prototype.openAddChallengeModal = function(editId = null) {
    this.editingChallengeId = editId;
    
    if (editId) {
        const challenge = this.challenges.find(c => c.id === editId);
        if (!challenge) return;
        
        const modalTitle = document.getElementById('challengeModalTitle');
        if (modalTitle) modalTitle.textContent = 'Edit Challenge';
        const submitBtnText = document.getElementById('challengeSubmitBtnText');
        if (submitBtnText) submitBtnText.textContent = 'Update Challenge';
        
        const challengeType = document.getElementById('challengeType');
        if (challengeType) challengeType.value = challenge.type;
        const challengeGoal = document.getElementById('challengeGoal');
        if (challengeGoal) challengeGoal.value = challenge.goal;
        const challengeDuration = document.getElementById('challengeDuration');
        if (challengeDuration) challengeDuration.value = challenge.duration;
        const challengeStartDate = document.getElementById('challengeStartDate');
        if (challengeStartDate) challengeStartDate.value = challenge.startDate;
        const challengeDescription = document.getElementById('challengeDescription');
        if (challengeDescription) challengeDescription.value = challenge.description || '';
        
        if (challenge.type === 'custom') {
            const customNameGroup = document.getElementById('customChallengeNameGroup');
            if (customNameGroup) customNameGroup.style.display = 'block';
            const customChallengeName = document.getElementById('customChallengeName');
            if (customChallengeName) customChallengeName.value = challenge.name;
        }
        
        const editingChallengeId = document.getElementById('editingChallengeId');
        if (editingChallengeId) editingChallengeId.value = editId;
    } else {
        const modalTitle = document.getElementById('challengeModalTitle');
        if (modalTitle) modalTitle.textContent = 'Create Savings Challenge';
        const submitBtnText = document.getElementById('challengeSubmitBtnText');
        if (submitBtnText) submitBtnText.textContent = 'Create Challenge';
        const form = document.getElementById('challengeForm');
        if (form) form.reset();
        const startDate = document.getElementById('challengeStartDate');
        if (startDate) startDate.value = localDate();
        const customNameGroup = document.getElementById('customChallengeNameGroup');
        if (customNameGroup) customNameGroup.style.display = 'none';
    }
    
    const challengeType = document.getElementById('challengeType');
    if (challengeType) {
        challengeType.addEventListener('change', (e) => {
            const customNameGroup = document.getElementById('customChallengeNameGroup');
            if (customNameGroup) {
                customNameGroup.style.display = e.target.value === 'custom' ? 'block' : 'none';
            }
        });
    }
    
    const modal = document.getElementById('challengeModal');
    if (modal) modal.classList.add('active');
};

EnhancedExpenseTracker.prototype.closeChallengeModal = function() {
    const modal = document.getElementById('challengeModal');
    if (modal) modal.classList.remove('active');
    this.editingChallengeId = null;
};

EnhancedExpenseTracker.prototype.saveChallenge = function() {
    const type = document.getElementById('challengeType').value;
    const name = type === 'custom' ? 
        document.getElementById('customChallengeName').value.trim() :
        this.getChallengeName(type);
        
    const challengeData = {
        type: type,
        name: name,
        goal: parseFloat(document.getElementById('challengeGoal').value),
        duration: parseInt(document.getElementById('challengeDuration').value),
        startDate: document.getElementById('challengeStartDate').value,
        description: document.getElementById('challengeDescription').value.trim(),
        progress: [],
        totalSaved: 0,
        streak: 0,
        completed: false
    };
    
    if (type !== 'custom') {
        const defaults = this.getChallengeDefaults(type);
        challengeData.goal = defaults.goal;
        challengeData.duration = defaults.duration;
        challengeData.description = defaults.description;
    }
    
    if (!challengeData.name || !challengeData.goal || !challengeData.duration || !challengeData.startDate) {
        alert('Please fill in all required fields.');
        return;
    }
    
    if (this.editingChallengeId) {
        const index = this.challenges.findIndex(c => c.id === this.editingChallengeId);
        if (index !== -1) {
            const existingProgress = this.challenges[index].progress;
            this.challenges[index] = { 
                ...this.challenges[index], 
                ...challengeData,
                progress: existingProgress,
                id: this.editingChallengeId
            };
        }
    } else {
        const challenge = {
            id: Date.now(),
            ...challengeData
        };
        this.challenges.push(challenge);
    }
    
    this.saveAllData();
    this.renderChallenges();
    this.closeChallengeModal();
};

EnhancedExpenseTracker.prototype.getChallengeName = function(type) {
    const names = {
        '52week': '52-Week Money Challenge',
        'noSpendWeekend': 'No-Spend Weekend Challenge',
        'cookAtHome': 'Cook-at-Home Challenge',
        'coffeeDetox': 'Coffee Shop Detox',
        'subscriptionAudit': 'Subscription Audit'
    };
    return names[type] || 'Custom Challenge';
};

EnhancedExpenseTracker.prototype.getChallengeDefaults = function(type) {
    const defaults = {
        '52week': {
            goal: 1378,
            duration: 52,
            description: 'Save increasing amounts each week for a year'
        },
        'noSpendWeekend': {
            goal: 200,
            duration: 30,
            description: 'No non-essential spending on weekends'
        },
        'cookAtHome': {
            goal: 300,
            duration: 30,
            description: 'Cook all meals at home for a month'
        },
        'coffeeDetox': {
            goal: 70,
            duration: 14,
            description: 'Make coffee at home instead of buying'
        },
        'subscriptionAudit': {
            goal: 100,
            duration: 7,
            description: 'Review and cancel unused subscriptions'
        }
    };
    return defaults[type] || { goal: 100, duration: 30, description: '' };
};

EnhancedExpenseTracker.prototype.updateChallengeProgress = function(challengeId, amount) {
    const challenge = this.challenges.find(c => c.id === challengeId);
    if (!challenge) return;
    
    const paymentAmount = parseFloat(amount);
    if (paymentAmount <= 0) {
        alert('Please enter a valid amount.');
        return;
    }
    
    const today = localDate();
    
    const todayProgress = challenge.progress.find(p => p.date === today);
    if (todayProgress) {
        todayProgress.amount += paymentAmount;
    } else {
        challenge.progress.push({
            date: today,
            amount: paymentAmount,
            saved: true
        });
        challenge.streak++;
    }
    
    challenge.totalSaved += paymentAmount;
    
    if (challenge.totalSaved >= challenge.goal && !challenge.completed) {
        challenge.completed = true;
        alert(`🎉 Congratulations! You completed the "${challenge.name}" challenge!`);
    }
    
    this.saveAllData();
    this.renderChallenges();
};

EnhancedExpenseTracker.prototype.deleteChallenge = function(challengeId) {
    const challenge = this.challenges.find(c => c.id === challengeId);
    if (!challenge) return;
    
    if (!confirm(`Are you sure you want to delete the challenge "${challenge.name}"? This action cannot be undone.`)) {
        return;
    }
    
    this.challenges = this.challenges.filter(c => c.id !== challengeId);
    this.saveAllData();
    this.renderChallenges();
    
    alert('Challenge deleted successfully!');
};

EnhancedExpenseTracker.prototype.resetChallenge = function(challengeId) {
    const challenge = this.challenges.find(c => c.id === challengeId);
    if (!challenge) return;
    
    if (!confirm(`Are you sure you want to reset the challenge "${challenge.name}"? All progress will be lost.`)) {
        return;
    }
    
    challenge.progress = [];
    challenge.totalSaved = 0;
    challenge.streak = 0;
    challenge.completed = false;
    
    this.saveAllData();
    this.renderChallenges();
    
    alert('Challenge reset successfully!');
};

EnhancedExpenseTracker.prototype.generateAnomalyAlerts = function() {
    const alerts = [];
    const container = document.getElementById('anomalyAlerts');
    if (!container) return;
    
    if (this.expenses.length < 5) {
        container.innerHTML = `
            <div class="alert-item">
                <div class="alert-icon alert-info">
                    <i class="fas fa-info-circle"></i>
                </div>
                <div>
                    <div style="font-weight: 600; margin-bottom: 5px;">No alerts yet</div>
                    <div style="color: var(--text-secondary); font-size: 13px;">
                        Add more expenses to get anomaly detection alerts
                    </div>
                </div>
            </div>
        `;
        return;
    }
    
    const now = new Date();
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recent7DayExpenses = this.expenses.filter(exp => {
        const expDate = new Date(exp.date);
        return expDate >= sevenDaysAgo;
    });
    
    const recent30DayExpenses = this.expenses.filter(exp => {
        const expDate = new Date(exp.date);
        return expDate >= thirtyDaysAgo;
    });
    
    const avg7Day = recent7DayExpenses.length > 0 ? 
        recent7DayExpenses.reduce((sum, exp) => sum + exp.amount, 0) / 7 : 0;
        
    const avg30Day = recent30DayExpenses.length > 0 ? 
        recent30DayExpenses.reduce((sum, exp) => sum + exp.amount, 0) / 30 : 0;
    
    const today = localDate(now);
    const todayExpenses = this.expenses.filter(exp => exp.date === today);
    const todayTotal = todayExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    
    if (todayTotal > avg7Day * 2) {
        alerts.push({
            type: 'warning',
            icon: 'fas fa-chart-line',
            title: 'Unusual Spending Today',
            message: `You spent ${this.formatAmount(todayTotal)} today, which is more than double your 7-day average of ${this.formatAmount(avg7Day)}.`
        });
    }
    
    const recentExpenses = this.expenses.slice(0, 10);
    for (let i = 0; i < recentExpenses.length; i++) {
        for (let j = i + 1; j < recentExpenses.length; j++) {
            const exp1 = recentExpenses[i];
            const exp2 = recentExpenses[j];
            
            const timeDiff = Math.abs(new Date(exp1.timestamp) - new Date(exp2.timestamp));
            const hoursDiff = timeDiff / (1000 * 60 * 60);
            
            if (exp1.description === exp2.description && 
                Math.abs(exp1.amount - exp2.amount) < 5 && 
                hoursDiff < 24) {
                
                alerts.push({
                    type: 'warning',
                    icon: 'fas fa-copy',
                    title: 'Possible Duplicate Expense',
                    message: `"${exp1.description}" for ${this.formatAmount(exp1.amount)} was recorded twice within 24 hours.`
                });
                break;
            }
        }
    }
    
    if (this.budget > 0) {
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        
        const monthExpenses = this.expenses
            .filter(exp => {
                const expDate = new Date(exp.date);
                return expDate.getMonth() === currentMonth && 
                       expDate.getFullYear() === currentYear;
            })
            .reduce((sum, exp) => sum + exp.amount, 0);
        
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        const daysLeft = daysInMonth - now.getDate();
        const dailyPace = monthExpenses / now.getDate();
        const projectedTotal = monthExpenses + (dailyPace * daysLeft);
        
        if (projectedTotal > this.budget * 1.1) {
            alerts.push({
                type: 'error',
                icon: 'fas fa-exclamation-triangle',
                title: 'Budget Overrun Predicted',
                message: `At current pace, you'll exceed your budget by ${this.formatAmount(projectedTotal - this.budget)} this month.`
            });
        }
    }
    
    const sortedDates = [...new Set(this.expenses.map(exp => exp.date))].sort().reverse();
    let noSpendDays = 0;
    let checkDate = new Date(now);
    
    while (true) {
        const dateStr = localDate(checkDate);
        if (sortedDates.includes(dateStr)) break;
        noSpendDays++;
        checkDate.setDate(checkDate.getDate() - 1);
        if (noSpendDays > 30) break;
    }
    
    if (noSpendDays >= 3) {
        alerts.push({
            type: 'success',
            icon: 'fas fa-fire',
            title: 'No-Spend Streak!',
            message: `🔥 You've gone ${noSpendDays} days without spending!`
        });
    }
    
    if (alerts.length === 0) {
        container.innerHTML = `
            <div class="alert-item">
                <div class="alert-icon alert-success">
                    <i class="fas fa-check-circle"></i>
                </div>
                <div>
                    <div style="font-weight: 600; margin-bottom: 5px;">All good!</div>
                    <div style="color: var(--text-secondary); font-size: 13px;">
                        No unusual activity detected
                    </div>
                </div>
            </div>
        `;
    } else {
        container.innerHTML = alerts.map(alert => `
            <div class="alert-item">
                <div class="alert-icon alert-${alert.type}">
                    <i class="${alert.icon}"></i>
                </div>
                <div>
                    <div style="font-weight: 600; margin-bottom: 5px;">${alert.title}</div>
                    <div style="color: var(--text-secondary); font-size: 13px;">
                        ${alert.message}
                    </div>
                </div>
            </div>
        `).join('');
    }
};

EnhancedExpenseTracker.prototype.showPredictiveSuggestions = function(input) {
    const dropdown = document.getElementById('predictiveDropdown');
    
    if (input.length < 2) {
        if (dropdown) dropdown.style.display = 'none';
        return;
    }
    
    const suggestions = [];
    const inputLower = input.toLowerCase();
    
    Object.entries(this.merchantHistory).forEach(([merchant, data]) => {
        if (merchant.includes(inputLower)) {
            const avgAmount = data.amounts.length > 0 ? 
                data.amounts.reduce((a, b) => a + b, 0) / data.amounts.length : 0;
                
            const mostCommonCategory = Object.entries(data.categories)
                .sort((a, b) => b[1] - a[1])[0];
                
            const mostCommonPayment = Object.entries(data.paymentMethods)
                .sort((a, b) => b[1] - a[1])[0];
            
            suggestions.push({
                type: 'merchant',
                merchant: merchant,
                description: merchant.charAt(0).toUpperCase() + merchant.slice(1),
                amount: avgAmount,
                category: mostCommonCategory ? mostCommonCategory[0] : 'other',
                paymentMethod: mostCommonPayment ? mostCommonPayment[0] : 'cash',
                frequency: data.frequency,
                lastVisit: data.lastVisit
            });
        }
    });
    
    const recentExpenses = [...this.expenses]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 10);
    
    recentExpenses.forEach(expense => {
        if (expense.description.toLowerCase().includes(inputLower)) {
            suggestions.push({
                type: 'recent',
                description: expense.description,
                amount: expense.amount,
                category: expense.category,
                paymentMethod: expense.paymentMethod,
                date: expense.date
            });
        }
    });
    
    suggestions.sort((a, b) => {
        if (a.type === 'merchant' && b.type === 'merchant') {
            return b.frequency - a.frequency;
        }
        return a.type === 'merchant' ? -1 : 1;
    });
    
    if (suggestions.length === 0 || !dropdown) {
        if (dropdown) dropdown.style.display = 'none';
        return;
    }
    
    dropdown.innerHTML = suggestions.slice(0, 5).map(suggestion => `
        <div class="predictive-item" onclick="tracker.applySuggestion(${this.escapeHtml(JSON.stringify(suggestion))})">
            <div style="display: flex; align-items: center; gap: 10px; width: 100%;">
                <div style="font-size: 18px;">
                    ${suggestion.type === 'merchant' ? '⭐' : '🕒'}
                </div>
                <div style="flex: 1;">
                    <div style="font-weight: 600; font-size: 14px;">${this.escapeHtml(suggestion.description)}</div>
                    <div style="font-size: 12px; color: var(--text-secondary);">
                        ${this.categories[suggestion.category]?.name || 'Other'} • 
                        ${this.paymentMethods[suggestion.paymentMethod]?.name || 'Other'} • 
                        ${this.formatAmount(suggestion.amount)}
                    </div>
                </div>
            </div>
        </div>
    `).join('');
    
    dropdown.style.display = 'block';
};

EnhancedExpenseTracker.prototype.applySuggestion = function(suggestion) {
    const descriptionInput = document.getElementById('description');
    if (descriptionInput) descriptionInput.value = suggestion.description;
    const amountInput = document.getElementById('amount');
    if (amountInput) amountInput.value = suggestion.amount.toFixed(2);
    const categorySelect = document.getElementById('category');
    if (categorySelect) categorySelect.value = suggestion.category;
    this.syncCategoryChips();
    const paymentMethodSelect = document.getElementById('paymentMethod');
    if (paymentMethodSelect) paymentMethodSelect.value = suggestion.paymentMethod;
    
    const dropdown = document.getElementById('predictiveDropdown');
    if (dropdown) dropdown.style.display = 'none';
};

// Analytics refresh: readable full-year calendar with actual dates and daily drill-down.
EnhancedExpenseTracker.prototype.generateSpendingHeatmap = function() {
    const container = document.getElementById('spendingHeatmap');
    const controls = document.getElementById('heatmapControls');
    if (!container) return;
    if (controls) controls.style.display = 'flex';
    const year = new Date().getFullYear();
    const data = {};
    for (let month = 0; month < 12; month++) {
        const count = new Date(year, month + 1, 0).getDate();
        for (let day = 1; day <= count; day++) {
            const key = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
            data[key] = { amount: 0, count: 0 };
        }
    }
    this.expenses.forEach(exp => {
        if (!exp.date) return;
        const date = new Date(exp.date + 'T12:00:00');
        if (date.getFullYear() !== year) return;
        if (!data[exp.date]) data[exp.date] = { amount: 0, count: 0 };
        data[exp.date].amount += Number(exp.amount) || 0;
        data[exp.date].count++;
    });
    const max = Math.max(0, ...Object.values(data).map(item => item.amount));
    const level = amount => {
        if (!amount || !max) return 0;
        const ratio = amount / max;
        return ratio <= .15 ? 1 : ratio <= .3 ? 2 : ratio <= .5 ? 3 : ratio <= .75 ? 4 : 5;
    };
    const sizes = ['small', 'medium', 'large'];
    if (!sizes.includes(this.heatmapSize)) this.heatmapSize = 'large';
    document.querySelectorAll('.heatmap-size-btn').forEach(btn => {
        const active = btn.dataset.size === this.heatmapSize;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
    });
    const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    let markup = '<div class="heatmap-summary"><span>Daily spending across <strong>' + year + '</strong></span><span>' +
        Object.values(data).filter(item => item.amount > 0).length + ' spending days</span></div>';
    markup += '<div class="heatmap-calendar ' + this.heatmapSize + '">';
    for (let month = 0; month < 12; month++) {
        const monthName = new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long' });
        const days = new Date(year, month + 1, 0).getDate();
        const offset = (new Date(year, month, 1).getDay() + 6) % 7;
        markup += '<section class="heatmap-month-block"><h3 class="heatmap-month">' + monthName + '</h3>';
        markup += '<div class="heatmap-weekdays">' + weekdays.map(day => '<span>' + day + '</span>').join('') + '</div><div class="heatmap-days-grid">';
        for (let i = 0; i < offset; i++) markup += '<span class="heatmap-day heatmap-day-empty" aria-hidden="true"></span>';
        for (let day = 1; day <= days; day++) {
            const key = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
            const item = data[key] || { amount: 0, count: 0 };
            const dateLabel = new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
            const detail = item.amount > 0 ? this.formatAmount(item.amount) + ' · ' + item.count + ' transaction(s)' : 'No spending';
            const tooltip = dateLabel + ' · ' + detail;
            markup += '<button type="button" class="heatmap-day" data-amount="' + level(item.amount) +
                '" title="' + tooltip + '" aria-label="' + tooltip + '" onclick="window.tracker && window.tracker.showDayExpenses(\'' +
                key + '\')">' + day + '</button>';
        }
        markup += '</div></section>';
    }
    markup += '</div><div class="heatmap-legend"><span>Less</span><div class="heatmap-legend-swatches">';
    for (let i = 0; i <= 5; i++) markup += '<span class="heatmap-legend-swatch" data-amount="' + i + '"></span>';
    markup += '</div><span>More</span></div><div class="heatmap-day-details" id="heatmapDayDetails"><span class="heatmap-detail-hint">Select any date to inspect its transactions.</span></div>';
    container.innerHTML = markup;

    // On narrow screens months scroll sideways: start at the current one, once laid out
    requestAnimationFrame(() => {
        const calendar = container.querySelector('.heatmap-calendar');
        const month = calendar?.children[new Date().getMonth()];
        if (month) calendar.scrollTo({ left: month.offsetLeft - calendar.offsetLeft, behavior: 'instant' });
    });
};

EnhancedExpenseTracker.prototype.showDayExpenses = function(date) {
    const panel = document.getElementById('heatmapDayDetails');
    if (!panel) return;
    const items = this.expenses.filter(exp => exp.date === date);
    const total = items.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
    const label = new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });
    if (!items.length) {
        panel.innerHTML = '<div class="heatmap-detail-header"><strong>' + label + '</strong><span class="heatmap-detail-total">No spending recorded</span></div>';
        return;
    }
    panel.innerHTML = '<div class="heatmap-detail-header"><strong>' + label + '</strong><span class="heatmap-detail-total">' +
        this.formatAmount(total) + ' · ' + items.length + ' transaction(s)</span></div><div class="heatmap-detail-list">' +
        items.map(exp => '<div class="heatmap-detail-row"><span>' + this.escapeHtml(exp.description || 'Expense') +
            '</span><strong>' + this.formatAmount(Number(exp.amount) || 0) + '</strong></div>').join('') + '</div>';
};
