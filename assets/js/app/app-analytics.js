// app-analytics.js — Analytics, charts, forecasts, predictions, advice, recurring

EnhancedExpenseTracker.prototype.initMonthlyChart = function() {
    const ctx = document.getElementById('monthlyChart');
    if (!ctx) return;
    
    const chartCtx = ctx.getContext('2d');
    
    const labels = [];
    const data = [];
    
    for (let i = 5; i >= 0; i--) {
        const date = new Date();
        date.setMonth(date.getMonth() - i);
        labels.push(date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }));
        
        const month = date.getMonth();
        const year = date.getFullYear();
        
        const monthExpenses = this.expenses
            .filter(exp => {
                const expDate = new Date(exp.date);
                return expDate.getMonth() === month && 
                       expDate.getFullYear() === year;
            })
            .reduce((sum, exp) => sum + exp.amount, 0);
        
        data.push(monthExpenses);
    }
    
    const textColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim();
    const gridColor = getComputedStyle(document.body).getPropertyValue('--border-color').trim();
    const accentColor = getComputedStyle(document.body).getPropertyValue('--accent-1').trim();
    
    if (this.monthlyChart) {
        this.monthlyChart.destroy();
    }
    
    this.monthlyChart = new Chart(chartCtx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Monthly Spending',
                data: data,
                backgroundColor: accentColor,
                borderRadius: 8,
                borderSkipped: false,
                barThickness: 40
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: (context) => {
                            return `${this.currencies[this.currency].symbol}${context.parsed.y.toFixed(2)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        color: textColor,
                        callback: (value) => {
                            return `${this.currencies[this.currency].symbol}${value.toFixed(0)}`;
                        }
                    },
                    grid: {
                        color: gridColor
                    }
                },
                x: {
                    ticks: {
                        color: textColor
                    },
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
};

EnhancedExpenseTracker.prototype.initCategoryChart = function() {
    const ctx = document.getElementById('categoryChart');
    if (!ctx) return;
    
    const chartCtx = ctx.getContext('2d');
    
    const categoryTotals = {};
    this.expenses.forEach(exp => {
        categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
    });
    
    const labels = Object.keys(categoryTotals).map(cat => this.categories[cat].name);
    const data = Object.values(categoryTotals);
    const themePalette = ['--accent-1', '--accent-2', '--accent-3', '--accent-4', '--accent-5', '--accent-6', '--warning', '--error']
        .map(variable => getComputedStyle(document.body).getPropertyValue(variable).trim())
        .filter(Boolean);
    const colors = Object.keys(categoryTotals).map((cat, index) =>
        themePalette[index % themePalette.length] || this.categories[cat]?.color || '#64748b'
    );
    
    const textColor = getComputedStyle(document.body).getPropertyValue('--text-secondary').trim();
    const bgColor = getComputedStyle(document.body).getPropertyValue('--bg-primary').trim();
    
    if (this.categoryChart) {
        this.categoryChart.destroy();
    }
    
    this.categoryChart = new Chart(chartCtx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: colors,
                borderWidth: 2,
                borderColor: bgColor
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: textColor,
                        padding: 20,
                        usePointStyle: true,
                        pointStyle: 'circle'
                    }
                },
                tooltip: {
                    callbacks: {
                        label: (context) => {
                            const label = context.label || '';
                            const value = context.parsed || 0;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return `${label}: ${this.currencies[this.currency].symbol}${value.toFixed(2)} (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });
};

EnhancedExpenseTracker.prototype.renderAnalytics = function() {
    const total = this.expenses.reduce((sum, exp) => sum + exp.amount, 0);
    const avgTransaction = this.expenses.length > 0 ? total / this.expenses.length : 0;
    
    if (this.expenses.length > 0) {
        const amounts = this.expenses.map(exp => exp.amount);
        const highestExpense = document.getElementById('highestExpense');
        if (highestExpense) highestExpense.textContent = this.formatAmount(Math.max(...amounts));
        const lowestExpense = document.getElementById('lowestExpense');
        if (lowestExpense) lowestExpense.textContent = this.formatAmount(Math.min(...amounts));
    } else {
        const highestExpense = document.getElementById('highestExpense');
        if (highestExpense) highestExpense.textContent = this.formatAmount(0);
        const lowestExpense = document.getElementById('lowestExpense');
        if (lowestExpense) lowestExpense.textContent = this.formatAmount(0);
    }
    
    const avgTransactionEl = document.getElementById('avgTransaction');
    if (avgTransactionEl) avgTransactionEl.textContent = this.formatAmount(avgTransaction);
    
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
    
    const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;
    
    const lastMonthExpenses = this.expenses
        .filter(exp => {
            const expDate = new Date(exp.date);
            return expDate.getMonth() === lastMonth && 
                   expDate.getFullYear() === lastMonthYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const monthChange = lastMonthExpenses > 0 ? 
        ((monthExpenses - lastMonthExpenses) / lastMonthExpenses * 100).toFixed(1) : 0;
    
    const analyticsMonthTotal = document.getElementById('analyticsMonthTotal');
    if (analyticsMonthTotal) analyticsMonthTotal.textContent = this.formatAmount(monthExpenses);
    const analyticsLastMonthTotal = document.getElementById('analyticsLastMonthTotal');
    if (analyticsLastMonthTotal) analyticsLastMonthTotal.textContent = this.formatAmount(lastMonthExpenses);
    const monthOverMonth = document.getElementById('monthOverMonth');
    if (monthOverMonth) monthOverMonth.textContent = `${monthChange >= 0 ? '+' : ''}${monthChange}%`;
    
    const categoryTotals = {};
    this.expenses.forEach(exp => {
        categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
    });
    
    const sortedCategories = Object.entries(categoryTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);
    
    const topCategoriesContainer = document.getElementById('topCategories');
    if (topCategoriesContainer) {
        if (sortedCategories.length === 0) {
            topCategoriesContainer.innerHTML = `
                <div class="insight-item">
                    <div class="insight-label">No spending data</div>
                    <div class="insight-value">Add expenses first</div>
                </div>
            `;
        } else {
            topCategoriesContainer.innerHTML = sortedCategories.map(([cat, amount]) => {
                const category = this.categories[cat];
                const percentage = total > 0 ? (amount / total * 100).toFixed(1) : 0;
                
                return `
                    <div class="insight-item">
                        <div class="insight-label">
                            ${category.icon} ${category.name}
                            <div class="info-tooltip">
                                <div class="info-icon">?</div>
                                <div class="tooltip-content">
                                    This category makes up ${percentage}% of your total spending
                                </div>
                            </div>
                        </div>
                        <div class="insight-value" style="color: ${category.color}">
                            ${this.formatAmount(amount)}
                        </div>
                    </div>
                `;
            }).join('');
        }
    }
    
    const paymentCounts = {};
    const paymentTotals = {};
    this.expenses.forEach(exp => {
        paymentCounts[exp.paymentMethod] = (paymentCounts[exp.paymentMethod] || 0) + 1;
        paymentTotals[exp.paymentMethod] = (paymentTotals[exp.paymentMethod] || 0) + exp.amount;
    });
    
    const paymentStatsContainer = document.getElementById('paymentMethodStats');
    const paymentEntries = Object.entries(paymentCounts);
    
    if (paymentStatsContainer) {
        if (paymentEntries.length === 0) {
            paymentStatsContainer.innerHTML = `
                <div class="insight-item">
                    <div class="insight-label">No payment data</div>
                    <div class="insight-value">Add expenses first</div>
                </div>
            `;
        } else {
            paymentStatsContainer.innerHTML = paymentEntries.map(([method, count]) => {
                const payment = this.paymentMethods[method];
                const totalAmount = paymentTotals[method] || 0;
                const avgAmount = count > 0 ? totalAmount / count : 0;
                
                return `
                    <div class="insight-item">
                        <div class="insight-label">
                            ${payment.icon} ${payment.name}
                            <div class="info-tooltip">
                                <div class="info-icon">?</div>
                                <div class="tooltip-content">
                                    Average: ${this.formatAmount(avgAmount)} per transaction
                                </div>
                            </div>
                        </div>
                        <div class="insight-value">${count} transactions</div>
                    </div>
                `;
            }).join('');
        }
    }
    
    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayTotals = Array(7).fill(0);
    const dayCounts = Array(7).fill(0);
    
    this.expenses.forEach(exp => {
        const day = new Date(exp.date).getDay();
        dayTotals[day] += exp.amount;
        dayCounts[day] += 1;
    });
    
    const weeklyPatternsContainer = document.getElementById('weeklyPatterns');
    
    if (weeklyPatternsContainer) {
        if (this.expenses.length === 0) {
            weeklyPatternsContainer.innerHTML = `
                <div class="insight-item">
                    <div class="insight-label">No weekly pattern data</div>
                    <div class="insight-value">Add expenses first</div>
                </div>
            `;
        } else {
            const maxDayIndex = dayTotals.reduce((iMax, x, i, arr) => x > arr[iMax] ? i : iMax, 0);
            const mostExpensiveDay = daysOfWeek[maxDayIndex];
            
            const maxCountIndex = dayCounts.reduce((iMax, x, i, arr) => x > arr[iMax] ? i : iMax, 0);
            const mostActiveDay = daysOfWeek[maxCountIndex];
            
            const today = new Date();
            const datesWithSpending = [...new Set(this.expenses.map(exp => exp.date))].sort();
            let daysWithoutSpending = 0;
            
            if (datesWithSpending.length > 0) {
                const lastSpendingDate = new Date(datesWithSpending[datesWithSpending.length - 1]);
                const diffTime = today - lastSpendingDate;
                daysWithoutSpending = Math.floor(diffTime / (1000 * 60 * 60 * 24));
            }
            
            const mostExpensiveDayEl = document.getElementById('mostExpensiveDay');
            if (mostExpensiveDayEl) mostExpensiveDayEl.textContent = mostExpensiveDay;
            const mostActiveDayEl = document.getElementById('mostActiveDay');
            if (mostActiveDayEl) mostActiveDayEl.textContent = mostActiveDay;
            const daysWithoutSpendingEl = document.getElementById('daysWithoutSpending');
            if (daysWithoutSpendingEl) daysWithoutSpendingEl.textContent = daysWithoutSpending;
            
            const maxAmount = Math.max(...dayTotals);
            weeklyPatternsContainer.innerHTML = daysOfWeek.map((day, index) => {
                const amount = dayTotals[index];
                const count = dayCounts[index];
                const percentage = maxAmount > 0 ? (amount / maxAmount * 100) : 0;
                
                return `
                    <div class="insight-item">
                        <div class="insight-label">
                            ${day}
                            <div class="info-tooltip">
                                <div class="info-icon">?</div>
                                <div class="tooltip-content">
                                    ${count} transaction(s) • ${this.formatAmount(amount)} total
                                </div>
                            </div>
                        </div>
                        <div style="flex: 1; margin-left: 15px;">
                            <div style="height: 8px; background: var(--bg-tertiary); border-radius: 4px; overflow: hidden; margin: 5px 0;">
                                <div style="height: 100%; width: ${percentage}%; background: var(--gradient-1); border-radius: 4px;"></div>
                            </div>
                        </div>
                        <div class="insight-value" style="min-width: 80px; text-align: right;">
                            ${this.formatAmount(amount)}
                        </div>
                    </div>
                `;
            }).join('');
        }
    }
    
    this.generateSpendingHeatmap();
    this.generateForecasts();
    this.generatePredictions();
    this.generateAdvice();
    this.generateSavingsPotential();
    
    this.initMonthlyChart();
    this.initCategoryChart();
};

EnhancedExpenseTracker.prototype.generateForecasts = function() {
    if (this.expenses.length === 0) {
        const nextMonthForecast = document.getElementById('nextMonthForecast');
        if (nextMonthForecast) nextMonthForecast.textContent = this.formatAmount(0);
        const dailyForecast = document.getElementById('dailyForecast');
        if (dailyForecast) dailyForecast.textContent = this.formatAmount(0);
        const yearEndProjection = document.getElementById('yearEndProjection');
        if (yearEndProjection) yearEndProjection.textContent = this.formatAmount(0);
        
        const nextMonthTrend = document.getElementById('nextMonthTrend');
        if (nextMonthTrend) {
            nextMonthTrend.className = 'forecast-trend';
            nextMonthTrend.innerHTML = `<i class="fas fa-arrow-right"></i> Insufficient data`;
        }
        
        const dailyTrend = document.getElementById('dailyTrend');
        if (dailyTrend) {
            dailyTrend.className = 'forecast-trend';
            dailyTrend.innerHTML = `<i class="fas fa-arrow-right"></i> Add more expenses`;
        }
        
        const yearEndTrend = document.getElementById('yearEndTrend');
        if (yearEndTrend) {
            yearEndTrend.className = 'forecast-trend';
            yearEndTrend.innerHTML = `<i class="fas fa-arrow-right"></i> Need more data`;
        }
        
        return;
    }
    
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    let threeMonthTotal = 0;
    let threeMonthCount = 0;
    
    for (let i = 1; i <= 3; i++) {
        const targetMonth = currentMonth - i;
        const targetYear = targetMonth < 0 ? currentYear - 1 : currentYear;
        const actualMonth = targetMonth < 0 ? targetMonth + 12 : targetMonth;
        
        const monthTotal = this.expenses
            .filter(exp => {
                const expDate = new Date(exp.date);
                return expDate.getMonth() === actualMonth && 
                       expDate.getFullYear() === targetYear;
            })
            .reduce((sum, exp) => sum + exp.amount, 0);
        
        threeMonthTotal += monthTotal;
        if (monthTotal > 0) threeMonthCount++;
    }
    
    const threeMonthAvg = threeMonthCount > 0 ? threeMonthTotal / threeMonthCount : 0;
    const nextMonthForecast = threeMonthAvg || 0;
    
    const currentMonthTotal = this.expenses
        .filter(exp => {
            const expDate = new Date(exp.date);
            return expDate.getMonth() === currentMonth && 
                   expDate.getFullYear() === currentYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const ytdMonths = currentMonth + 1;
    const ytdTotal = this.expenses
        .filter(exp => {
            const expDate = new Date(exp.date);
            return expDate.getFullYear() === currentYear;
        })
        .reduce((sum, exp) => sum + exp.amount, 0);
    
    const dailyAvg = ytdMonths > 0 ? (ytdTotal / ytdMonths) / 30.5 : 0;
    const dailyForecast = dailyAvg;
    
    const monthsRemaining = 12 - ytdMonths;
    const yearEndProjection = ytdTotal + (nextMonthForecast * monthsRemaining);
    
    const nextMonthForecastEl = document.getElementById('nextMonthForecast');
    if (nextMonthForecastEl) nextMonthForecastEl.textContent = this.formatAmount(nextMonthForecast);
    const dailyForecastEl = document.getElementById('dailyForecast');
    if (dailyForecastEl) dailyForecastEl.textContent = this.formatAmount(dailyForecast);
    const yearEndProjectionEl = document.getElementById('yearEndProjection');
    if (yearEndProjectionEl) yearEndProjectionEl.textContent = this.formatAmount(yearEndProjection);
    
    const nextMonthTrend = document.getElementById('nextMonthTrend');
    if (nextMonthTrend) {
        if (nextMonthForecast > currentMonthTotal * 1.1) {
            nextMonthTrend.className = 'forecast-trend trend-up';
            nextMonthTrend.innerHTML = `<i class="fas fa-arrow-up"></i> Expected 10%+ increase`;
        } else if (nextMonthForecast < currentMonthTotal * 0.9) {
            nextMonthTrend.className = 'forecast-trend trend-down';
            nextMonthTrend.innerHTML = `<i class="fas fa-arrow-down"></i> Expected 10%+ decrease`;
        } else {
            nextMonthTrend.className = 'forecast-trend';
            nextMonthTrend.innerHTML = `<i class="fas fa-arrow-right"></i> Similar to current month`;
        }
    }
    
    const dailyTrend = document.getElementById('dailyTrend');
    if (dailyTrend) {
        const avgTransaction = this.expenses.length > 0 ? 
            this.expenses.reduce((sum, exp) => sum + exp.amount, 0) / this.expenses.length : 0;
        
        if (dailyForecast > avgTransaction) {
            dailyTrend.className = 'forecast-trend trend-up';
            dailyTrend.innerHTML = `<i class="fas fa-arrow-up"></i> Above average daily`;
        } else {
            dailyTrend.className = 'forecast-trend trend-down';
            dailyTrend.innerHTML = `<i class="fas fa-arrow-down"></i> Below average daily`;
        }
    }
};

EnhancedExpenseTracker.prototype.generatePredictions = function() {
    const container = document.getElementById('monthlyPredictions');
    if (!container) return;
    
    if (this.expenses.length < 5) {
        container.innerHTML = `
            <div class="prediction-card">
                <div class="prediction-date">Need more data</div>
                <div class="prediction-amount">-</div>
                <div class="prediction-confidence">Add 5+ expenses</div>
            </div>
        `;
        return;
    }
    
    const now = new Date();
    const predictions = [];
    
    const monthlyData = {};
    this.expenses.forEach(exp => {
        const date = new Date(exp.date);
        const monthYear = `${date.getFullYear()}-${date.getMonth()}`;
        monthlyData[monthYear] = (monthlyData[monthYear] || 0) + exp.amount;
    });
    
    const monthlyValues = Object.values(monthlyData);
    const avgMonthly = monthlyValues.reduce((a, b) => a + b, 0) / monthlyValues.length;
    
    for (let i = 1; i <= 3; i++) {
        const futureDate = new Date(now.getFullYear(), now.getMonth() + i, 1);
        const monthName = futureDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
        
        let prediction = avgMonthly;
        const variation = 0.1;
        const randomFactor = 1 + (Math.random() * variation * 2 - variation);
        prediction *= randomFactor;
        
        predictions.push({
            month: monthName,
            amount: Math.max(prediction, 0),
            confidence: Math.min(85 - (i * 10), 85)
        });
    }
    
    container.innerHTML = predictions.map(pred => `
        <div class="prediction-card">
            <div class="prediction-date">${pred.month}</div>
            <div class="prediction-amount">${this.formatAmount(pred.amount)}</div>
            <div class="prediction-confidence">${pred.confidence}% confidence</div>
        </div>
    `).join('');
};

EnhancedExpenseTracker.prototype.generateAdvice = function() {
    const container = document.getElementById('adviceSection');
    if (!container) return;
    
    if (this.expenses.length === 0) {
        container.innerHTML = `
            <div class="advice-card">
                <div class="advice-icon">
                    <i class="fas fa-plus-circle"></i>
                </div>
                <div class="advice-title">Start Tracking Your Expenses</div>
                <div class="advice-content">
                    Track your daily spending to get personalized insights and recommendations. Add your first expense to begin your financial journey.
                </div>
            </div>
        `;
        return;
    }
    
    const adviceList = [];
    
    const categoryTotals = {};
    this.expenses.forEach(exp => {
        categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
    });
    
    const total = Object.values(categoryTotals).reduce((a, b) => a + b, 0);
    
    const foodPercent = (categoryTotals.food || 0) / total * 100;
    if (foodPercent > 30) {
        adviceList.push({
            icon: 'fas fa-utensils',
            title: 'High Food Spending',
            content: `Food expenses make up ${foodPercent.toFixed(1)}% of your total spending (recommended: 25%). Consider meal planning and reducing dining out.`,
            tag: 'Savings'
        });
    }
    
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
    
    if (this.budget > 0 && monthExpenses > this.budget) {
        const overBudgetPercent = ((monthExpenses - this.budget) / this.budget * 100).toFixed(1);
        adviceList.push({
            icon: 'fas fa-exclamation-triangle',
            title: 'Budget Exceeded',
            content: `You've exceeded your monthly budget by ${overBudgetPercent}%. Review your recent expenses and adjust spending.`,
            tag: 'Budget'
        });
    }
    
    const smallExpenses = this.expenses.filter(exp => exp.amount < 50).length;
    const smallPercent = (smallExpenses / this.expenses.length) * 100;
    
    if (smallPercent > 60 && this.expenses.length > 10) {
        adviceList.push({
            icon: 'fas fa-coins',
            title: 'Many Small Purchases',
            content: `${smallPercent.toFixed(1)}% of your expenses are under ${this.currencies[this.currency].symbol}50. These small purchases can add up quickly.`,
            tag: 'Spending'
        });
    }
    
    const weekendExpenses = this.expenses.filter(exp => {
        const day = new Date(exp.date).getDay();
        return day === 0 || day === 6;
    }).reduce((sum, exp) => sum + exp.amount, 0);
    
    const weekendPercent = (weekendExpenses / total) * 100;
    
    if (weekendPercent > 40) {
        adviceList.push({
            icon: 'fas fa-glass-cheers',
            title: 'Weekend Spending',
            content: `You spend ${weekendPercent.toFixed(1)}% of your budget on weekends. Consider more budget-friendly weekend activities.`,
            tag: 'Lifestyle'
        });
    }
    
    if (adviceList.length === 0) {
        adviceList.push(
            {
                icon: 'fas fa-chart-line',
                title: 'Good Spending Habits',
                content: 'Your spending patterns look balanced. Keep tracking to maintain healthy financial habits.',
                tag: 'Positive'
            },
            {
                icon: 'fas fa-bullseye',
                title: 'Set Savings Goals',
                content: 'Consider setting specific savings goals for major purchases or investments.',
                tag: 'Planning'
            },
            {
                icon: 'fas fa-sync-alt',
                title: 'Review Monthly',
                content: 'Regularly review your spending patterns to identify areas for improvement.',
                tag: 'Maintenance'
            }
        );
    }
    
    const generalAdvice = [
        {
            icon: 'fas fa-shield-alt',
            title: 'Emergency Fund',
            content: 'Build an emergency fund covering 3-6 months of essential expenses for financial security.',
            tag: 'Security'
        },
        {
            icon: 'fas fa-credit-card',
            title: 'Payment Methods',
            content: 'Using digital payment methods can help with tracking and provide additional security features.',
            tag: 'Convenience'
        },
        {
            icon: 'fas fa-mobile-alt',
            title: 'Regular Tracking',
            content: 'Enter expenses immediately for the most accurate financial picture and better habit formation.',
            tag: 'Habit'
        },
        {
            icon: 'fas fa-tags',
            title: 'Category Review',
            content: 'Review your spending categories quarterly to ensure they still match your priorities.',
            tag: 'Review'
        }
    ];
    
    while (adviceList.length < 3) {
        const randomAdvice = generalAdvice[Math.floor(Math.random() * generalAdvice.length)];
        if (!adviceList.some(a => a.title === randomAdvice.title)) {
            adviceList.push(randomAdvice);
        }
    }
    
    container.innerHTML = adviceList.slice(0, 3).map(advice => `
        <div class="advice-card">
            <div class="advice-icon">
                <i class="${advice.icon}"></i>
            </div>
            <div class="advice-title">${advice.title}</div>
            <div class="advice-content">${advice.content}</div>
            <span class="advice-tag">${advice.tag}</span>
        </div>
    `).join('');
};

EnhancedExpenseTracker.prototype.generateSavingsPotential = function() {
    const container = document.getElementById('savingsPotential');
    if (!container) return;
    
    if (this.expenses.length < 5) {
        container.innerHTML = `
            <div class="savings-potential">
                <div class="savings-icon">
                    <i class="fas fa-piggy-bank"></i>
                </div>
                <div class="savings-info">
                    <div class="savings-title">Start tracking to see savings potential</div>
                    <div class="savings-description">Add more expenses to get personalized savings recommendations</div>
                </div>
                <div class="savings-amount">${this.formatAmount(0)}</div>
            </div>
        `;
        return;
    }
    
    const categoryTotals = {};
    this.expenses.forEach(exp => {
        categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
    });
    
    let savingsSuggestions = [];
    
    if (categoryTotals.food && categoryTotals.food > 1000) {
        const foodSavings = categoryTotals.food * 0.1;
        savingsSuggestions.push({
            category: 'Food',
            amount: foodSavings,
            description: 'Reduce dining out by 2 times per month',
            icon: 'fas fa-utensils'
        });
    }
    
    if (categoryTotals.entertainment && categoryTotals.entertainment > 500) {
        const entertainmentSavings = categoryTotals.entertainment * 0.15;
        savingsSuggestions.push({
            category: 'Entertainment',
            amount: entertainmentSavings,
            description: 'Choose one free activity per month',
            icon: 'fas fa-film'
        });
    }
    
    if (categoryTotals.shopping && categoryTotals.shopping > 500) {
        const shoppingSavings = categoryTotals.shopping * 0.2;
        savingsSuggestions.push({
            category: 'Shopping',
            amount: shoppingSavings,
            description: 'Implement 24-hour rule for non-essential purchases',
            icon: 'fas fa-shopping-bag'
        });
    }
    
    if (categoryTotals.transport && categoryTotals.transport > 500) {
        const transportSavings = categoryTotals.transport * 0.1;
        savingsSuggestions.push({
            category: 'Transport',
            amount: transportSavings,
            description: 'Carpool or use public transport once a week',
            icon: 'fas fa-car'
        });
    }
    
    savingsSuggestions.sort((a, b) => b.amount - a.amount);
    
    const totalPotential = savingsSuggestions.reduce((sum, s) => sum + s.amount, 0);
    const monthlyPotential = totalPotential / 12;
    
    let html = '';
    
    if (savingsSuggestions.length > 0) {
        savingsSuggestions.slice(0, 2).forEach(suggestion => {
            html += `
                <div class="savings-potential">
                    <div class="savings-icon" style="background: var(--gradient-1);">
                        <i class="${suggestion.icon}"></i>
                    </div>
                    <div class="savings-info">
                        <div class="savings-title">${suggestion.category} Savings</div>
                        <div class="savings-description">${suggestion.description}</div>
                    </div>
                    <div class="savings-amount">${this.formatAmount(suggestion.amount)}/year</div>
                </div>
            `;
        });
        
        html += `
            <div class="savings-potential" style="background: var(--gradient-3); color: white; margin-top: 20px;">
                <div class="savings-icon" style="background: white; color: var(--accent-3);">
                    <i class="fas fa-piggy-bank"></i>
                </div>
                <div class="savings-info">
                    <div class="savings-title" style="color: white;">Total Annual Savings Potential</div>
                    <div class="savings-description" style="color: rgba(255,255,255,0.9);">Implement these suggestions to save</div>
                </div>
                <div class="savings-amount" style="color: white; font-size: 24px;">${this.formatAmount(monthlyPotential)}/month</div>
            </div>
        `;
    } else {
        html = `
            <div class="savings-potential">
                <div class="savings-icon">
                    <i class="fas fa-piggy-bank"></i>
                </div>
                <div class="savings-info">
                    <div class="savings-title">Great Spending Habits</div>
                    <div class="savings-description">Your current spending patterns are efficient</div>
                </div>
                <div class="savings-amount">${this.formatAmount(0)}</div>
            </div>
        `;
    }
    
    container.innerHTML = html;
};

EnhancedExpenseTracker.prototype.renderChallenges = function() {
    const container = document.getElementById('savingsChallenges');
    if (!container) return;
    
    if (this.challenges.length === 0) {
        container.innerHTML = `
            <div class="card" style="grid-column: 1 / -1; text-align: center; padding: 60px;">
                <div style="font-size: 48px; color: var(--text-secondary); margin-bottom: 20px;">
                    <i class="fas fa-trophy"></i>
                </div>
                <h3 style="margin-bottom: 10px; color: var(--text-primary);">No Challenges Yet</h3>
                <p style="color: var(--text-secondary); margin-bottom: 30px;">
                    Start a savings challenge to reach your financial goals faster!
                </p>
                <button class="btn btn-primary" onclick="tracker.openAddChallengeModal()">
                    <i class="fas fa-plus-circle"></i> Create Your First Challenge
                </button>
                <button class="btn btn-secondary" onclick="tracker.createRandomChallenge()" style="margin-left: 10px;">
                    <i class="fas fa-random"></i> Random Challenge
                </button>
            </div>
        `;
        return;
    }
    
    container.innerHTML = this.challenges.map(challenge => {
        const progress = challenge.totalSaved / challenge.goal * 100;
        const daysSinceStart = Math.floor((new Date() - new Date(challenge.startDate)) / (1000 * 60 * 60 * 24));
        const daysLeft = Math.max(0, challenge.duration - daysSinceStart);
        const dailyGoal = (challenge.goal - challenge.totalSaved) / daysLeft;
        
        let challengeIcon = 'fas fa-bullseye';
        if (challenge.type === '52week') challengeIcon = 'fas fa-calendar-week';
        if (challenge.type === 'noSpendWeekend') challengeIcon = 'fas fa-ban';
        if (challenge.type === 'cookAtHome') challengeIcon = 'fas fa-utensils';
        if (challenge.type === 'coffeeDetox') challengeIcon = 'fas fa-coffee';
        if (challenge.type === 'subscriptionAudit') challengeIcon = 'fas fa-file-invoice-dollar';
        
        return `
            <div class="challenge-card">
                <div class="challenge-header">
                    <div class="challenge-title">
                        <i class="${challengeIcon}"></i>
                        ${challenge.name}
                    </div>
                    <div class="challenge-badge" style="background: ${challenge.completed ? 'var(--success)' : 'var(--gradient-1)'};">
                        ${challenge.completed ? 'Completed' : `${daysLeft} days left`}
                    </div>
                </div>
                
                <div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 14px;">
                        <span style="color: var(--text-secondary);">Progress:</span>
                        <span style="font-weight: 600;">
                            ${this.formatAmount(challenge.totalSaved)} / ${this.formatAmount(challenge.goal)}
                        </span>
                    </div>
                    <div class="challenge-progress">
                        <div class="challenge-progress-bar" style="width: ${Math.min(progress, 100)}%;"></div>
                    </div>
                    <div style="display: flex; justify-content: space-between; font-size: 12px; margin-top: 5px; color: var(--text-secondary);">
                        <span>${progress.toFixed(1)}% complete</span>
                        <span>${challenge.streak} day streak</span>
                    </div>
                </div>
                
                <div style="margin-top: 15px; font-size: 13px; color: var(--text-secondary); line-height: 1.5;">
                    ${challenge.description}
                </div>
                
                <div style="margin-top: 15px; font-size: 12px; color: var(--text-muted);">
                    <i class="fas fa-calendar"></i> Started: ${new Date(challenge.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    <br>
                    ${challenge.completed ? 
                        `<i class="fas fa-check-circle" style="color: var(--success);"></i> Completed!` :
                        `<i class="fas fa-bullseye"></i> Daily goal: ${this.formatAmount(dailyGoal)}`
                    }
                </div>
                
                <div style="display: flex; gap: 10px; margin-top: 20px;">
                    ${!challenge.completed ? `
                        <button class="btn btn-secondary" onclick="tracker.updateChallengeProgressPrompt(${challenge.id})" style="flex: 1; padding: 10px;">
                            <i class="fas fa-plus-circle"></i> Add Progress
                        </button>
                    ` : ''}
                    
                    <div class="challenge-action-buttons">
                        <button class="challenge-delete-btn" onclick="tracker.deleteChallenge(${challenge.id})">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                        <button class="challenge-reset-btn" onclick="tracker.resetChallenge(${challenge.id})">
                            <i class="fas fa-redo"></i> Reset
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
};

EnhancedExpenseTracker.prototype.updateChallengeProgressPrompt = function(challengeId) {
    const amount = prompt('How much did you save today?', '0.00');
    if (amount && !isNaN(parseFloat(amount))) {
        this.updateChallengeProgress(challengeId, parseFloat(amount));
    }
};

EnhancedExpenseTracker.prototype.renderRecurringExpenses = function() {
    const container = document.getElementById('recurringExpensesList');
    if (!container) return;
    
    if (this.recurringExpenses.length === 0) {
        container.innerHTML = `
            <div class="card" style="text-align: center; padding: 60px;">
                <div style="font-size: 48px; color: var(--text-secondary); margin-bottom: 20px;">
                    <i class="fas fa-sync-alt"></i>
                </div>
                <h3 style="margin-bottom: 10px; color: var(--text-primary);">No Recurring Expenses</h3>
                <p style="color: var(--text-secondary); margin-bottom: 30px;">
                    Track your monthly bills, subscriptions, and other recurring expenses.
                </p>
                <button class="btn btn-primary" onclick="tracker.openAddRecurringModal()">
                    <i class="fas fa-plus-circle"></i> Add Recurring Expense
                </button>
            </div>
        `;
        return;
    }
    
    const now = new Date();
    
    container.innerHTML = `
        <div class="card mb-4 card-glow">
            <div class="section-header">
                <h2 class="section-title">
                    <i class="fas fa-sync-alt"></i> Active Recurring Expenses
                    <span class="badge">${this.recurringExpenses.length}</span>
                </h2>
                <button class="btn btn-secondary" onclick="tracker.checkAndAddDueExpenses()">
                    <i class="fas fa-calendar-check"></i> Check Due Payments
                </button>
            </div>
            ${this.recurringExpenses.map(expense => {
                const nextDate = new Date(expense.nextDueDate || expense.startDate);
                const daysUntilDue = Math.floor((nextDate - now) / (1000 * 60 * 60 * 24));
                
                let statusClass = 'status-pending';
                let statusText = 'Upcoming';
                
                if (daysUntilDue < 0) {
                    statusClass = 'status-overdue';
                    statusText = 'Overdue';
                } else if (daysUntilDue === 0) {
                    statusClass = 'status-warning';
                    statusText = 'Due Today';
                } else if (daysUntilDue <= 7) {
                    statusClass = 'status-pending';
                    statusText = 'Due Soon';
                }
                
                const paymentsMade = this.expenses.filter(exp => 
                    exp.recurringId === expense.id
                ).length;
                
                const totalExpected = Math.floor((new Date() - new Date(expense.startDate)) / 
                    (1000 * 60 * 60 * 24 * (expense.frequency === 'daily' ? 1 : 
                                             expense.frequency === 'weekly' ? 7 : 
                                             expense.frequency === 'monthly' ? 30 : 365)));
                
                const progressPercent = totalExpected > 0 ? (paymentsMade / totalExpected * 100) : 0;
                
                return `
                    <div class="recurring-item">
                        <div style="flex: 1;">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                                <div>
                                    <div style="font-weight: 600; font-size: 16px; margin-bottom: 5px;">
                                        ${expense.description}
                                    </div>
                                    <div style="font-size: 14px; color: var(--text-secondary);">
                                        ${this.categories[expense.category].icon} ${this.categories[expense.category].name} • 
                                        ${this.paymentMethods[expense.paymentMethod].icon} ${this.paymentMethods[expense.paymentMethod].name}
                                    </div>
                                </div>
                                <div style="text-align: right;">
                                    <div style="font-family: 'Poppins', sans-serif; font-size: 20px; font-weight: 700; color: var(--accent-1);">
                                        ${this.formatAmount(expense.amount)}
                                    </div>
                                    <span class="recurring-status ${statusClass}">
                                        ${statusText}
                                    </span>
                                </div>
                            </div>
                            
                            <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 10px;">
                                <i class="fas fa-calendar"></i> Next due: ${nextDate.toLocaleDateString('en-US', { 
                                    month: 'short', 
                                    day: 'numeric', 
                                    year: 'numeric' 
                                })} (${daysUntilDue >= 0 ? `in ${daysUntilDue} days` : `${Math.abs(daysUntilDue)} days ago`})
                                <br>
                                <i class="fas fa-redo"></i> ${expense.frequency.charAt(0).toUpperCase() + expense.frequency.slice(1)} • 
                                ${expense.autoAdd ? '<i class="fas fa-check-circle" style="color: var(--success);"></i> Auto-add' : '<i class="fas fa-times-circle" style="color: var(--text-secondary);"></i> Manual'}
                            </div>
                            
                            <div class="recurring-progress">
                                <div class="recurring-progress-bar" style="width: ${progressPercent}%;"></div>
                            </div>
                            <div style="display: flex; justify-content: space-between; font-size: 12px; margin-top: 5px; color: var(--text-secondary);">
                                <span>${paymentsMade} payments made</span>
                                <span>${progressPercent.toFixed(0)}% complete</span>
                            </div>
                        </div>
                        
                        <div style="display: flex; gap: 10px; margin-left: 20px;">
                            <button class="icon-btn" onclick="tracker.addRecurringExpenseNow(${expense.id})" title="Add payment now">
                                <i class="fas fa-check"></i>
                            </button>
                            <button class="icon-btn" onclick="tracker.openEditRecurringModal(${expense.id})" title="Edit">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="icon-btn" onclick="tracker.deleteRecurringExpense(${expense.id})" title="Delete">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
};

EnhancedExpenseTracker.prototype.openAddRecurringModal = function() {
    this.editingRecurringId = null;
    const modalTitle = document.getElementById('recurringModalTitle');
    if (modalTitle) modalTitle.textContent = 'Add Recurring Expense';
    const submitBtnText = document.getElementById('recurringSubmitBtnText');
    if (submitBtnText) submitBtnText.textContent = 'Add Recurring Expense';
    const form = document.getElementById('recurringForm');
    if (form) form.reset();
    const startDate = document.getElementById('recurringStartDate');
    if (startDate) startDate.value = new Date().toISOString().split('T')[0];
    const endDate = document.getElementById('recurringEndDate');
    if (endDate) endDate.value = '';
    const autoAdd = document.getElementById('recurringAutoAdd');
    if (autoAdd) autoAdd.checked = true;
    const reminder = document.getElementById('recurringReminder');
    if (reminder) reminder.checked = false;
    
    const frequencySelect = document.getElementById('recurringFrequency');
    const dayLabel = document.getElementById('recurringDayLabel');
    
    const updateDayField = () => {
        if (frequencySelect && dayLabel) {
            if (frequencySelect.value === 'monthly') {
                dayLabel.parentElement.style.display = 'flex';
            } else {
                dayLabel.parentElement.style.display = 'none';
            }
        }
    };
    
    if (frequencySelect) frequencySelect.addEventListener('change', updateDayField);
    updateDayField();
    
    const modal = document.getElementById('recurringModal');
    if (modal) modal.classList.add('active');
};

EnhancedExpenseTracker.prototype.openEditRecurringModal = function(id) {
    const expense = this.recurringExpenses.find(exp => exp.id === id);
    if (!expense) return;
    
    this.editingRecurringId = id;
    const modalTitle = document.getElementById('recurringModalTitle');
    if (modalTitle) modalTitle.textContent = 'Edit Recurring Expense';
    const submitBtnText = document.getElementById('recurringSubmitBtnText');
    if (submitBtnText) submitBtnText.textContent = 'Update Expense';
    
    const recurringDescription = document.getElementById('recurringDescription');
    if (recurringDescription) recurringDescription.value = expense.description;
    const recurringAmount = document.getElementById('recurringAmount');
    if (recurringAmount) recurringAmount.value = expense.amount;
    const recurringCategory = document.getElementById('recurringCategory');
    if (recurringCategory) recurringCategory.value = expense.category;
    const recurringPaymentMethod = document.getElementById('recurringPaymentMethod');
    if (recurringPaymentMethod) recurringPaymentMethod.value = expense.paymentMethod;
    const recurringFrequency = document.getElementById('recurringFrequency');
    if (recurringFrequency) recurringFrequency.value = expense.frequency;
    const recurringStartDate = document.getElementById('recurringStartDate');
    if (recurringStartDate) recurringStartDate.value = expense.startDate;
    const recurringEndDate = document.getElementById('recurringEndDate');
    if (recurringEndDate) recurringEndDate.value = expense.endDate || '';
    const recurringDayOfMonth = document.getElementById('recurringDayOfMonth');
    if (recurringDayOfMonth) recurringDayOfMonth.value = expense.dayOfMonth || '';
    const recurringAutoAdd = document.getElementById('recurringAutoAdd');
    if (recurringAutoAdd) recurringAutoAdd.checked = expense.autoAdd !== false;
    const recurringReminder = document.getElementById('recurringReminder');
    if (recurringReminder) recurringReminder.checked = expense.reminder || false;
    
    const editingRecurringId = document.getElementById('editingRecurringId');
    if (editingRecurringId) editingRecurringId.value = id;
    
    const frequencySelect = document.getElementById('recurringFrequency');
    const dayLabel = document.getElementById('recurringDayLabel');
    
    const updateDayField = () => {
        if (frequencySelect && dayLabel) {
            if (frequencySelect.value === 'monthly') {
                dayLabel.parentElement.style.display = 'flex';
            } else {
                dayLabel.parentElement.style.display = 'none';
            }
        }
    };
    
    if (frequencySelect) frequencySelect.addEventListener('change', updateDayField);
    updateDayField();
    
    const modal = document.getElementById('recurringModal');
    if (modal) modal.classList.add('active');
};

EnhancedExpenseTracker.prototype.closeRecurringModal = function() {
    const modal = document.getElementById('recurringModal');
    if (modal) modal.classList.remove('active');
    this.editingRecurringId = null;
};

EnhancedExpenseTracker.prototype.saveRecurringExpense = function() {
    const expenseData = {
        description: document.getElementById('recurringDescription').value.trim(),
        amount: parseFloat(document.getElementById('recurringAmount').value),
        category: document.getElementById('recurringCategory').value,
        paymentMethod: document.getElementById('recurringPaymentMethod').value,
        frequency: document.getElementById('recurringFrequency').value,
        startDate: document.getElementById('recurringStartDate').value,
        endDate: document.getElementById('recurringEndDate').value || null,
        dayOfMonth: document.getElementById('recurringDayOfMonth').value || null,
        autoAdd: document.getElementById('recurringAutoAdd').checked,
        reminder: document.getElementById('recurringReminder').checked,
        status: 'active',
        lastAdded: null,
        nextDueDate: this.calculateNextDueDate(
            document.getElementById('recurringFrequency').value,
            document.getElementById('recurringStartDate').value,
            document.getElementById('recurringDayOfMonth').value || 1
        )
    };
    
    if (!expenseData.description || !expenseData.amount || !expenseData.category || 
        !expenseData.paymentMethod || !expenseData.frequency || !expenseData.startDate) {
        alert('Please fill in all required fields.');
        return;
    }
    
    if (this.editingRecurringId) {
        const index = this.recurringExpenses.findIndex(exp => exp.id === this.editingRecurringId);
        if (index !== -1) {
            this.recurringExpenses[index] = { 
                ...this.recurringExpenses[index], 
                ...expenseData,
                id: this.editingRecurringId
            };
        }
    } else {
        const expense = {
            id: Date.now(),
            ...expenseData
        };
        this.recurringExpenses.push(expense);
    }
    
    this.saveAllData();
    this.renderRecurringExpenses();
    this.closeRecurringModal();
};

EnhancedExpenseTracker.prototype.calculateNextDueDate = function(frequency, startDate, dayOfMonth = 1) {
    const start = new Date(startDate);
    const now = new Date();
    let nextDate;
    
    switch(frequency) {
        case 'daily':
            nextDate = new Date(now);
            nextDate.setDate(nextDate.getDate() + 1);
            break;
        case 'weekly':
            nextDate = new Date(start);
            while (nextDate <= now) {
                nextDate.setDate(nextDate.getDate() + 7);
            }
            break;
        case 'monthly':
            nextDate = new Date(start);
            if (dayOfMonth) {
                nextDate.setDate(dayOfMonth);
                if (nextDate <= now) {
                    nextDate.setMonth(nextDate.getMonth() + 1);
                }
            } else {
                while (nextDate <= now) {
                    nextDate.setMonth(nextDate.getMonth() + 1);
                }
            }
            break;
        case 'yearly':
            nextDate = new Date(start);
            while (nextDate <= now) {
                nextDate.setFullYear(nextDate.getFullYear() + 1);
            }
            break;
        default:
            nextDate = new Date(start);
    }
    
    return nextDate.toISOString().split('T')[0];
};

EnhancedExpenseTracker.prototype.checkRecurringExpenses = function() {
    const today = new Date().toISOString().split('T')[0];
    const dueExpenses = this.recurringExpenses.filter(expense => {
        if (!expense.autoAdd || expense.status !== 'active') return false;
        if (expense.endDate && today > expense.endDate) return false;
        
        const nextDue = expense.nextDueDate || this.calculateNextDueDate(
            expense.frequency,
            expense.startDate,
            expense.dayOfMonth
        );
        
        return nextDue <= today;
    });
    
    return dueExpenses;
};

EnhancedExpenseTracker.prototype.checkAndAddDueExpenses = function() {
    const dueExpenses = this.checkRecurringExpenses();
    
    if (dueExpenses.length === 0) {
        alert('No recurring expenses are due at this time.');
        return;
    }
    
    let addedCount = 0;
    
    dueExpenses.forEach(expense => {
        const newExpense = {
            id: Date.now() + Math.random(),
            description: expense.description,
            amount: expense.amount,
            category: expense.category,
            date: new Date().toISOString().split('T')[0],
            paymentMethod: expense.paymentMethod,
            notes: `Recurring ${expense.frequency} payment (auto-added)`,
            timestamp: new Date().toISOString(),
            recurringId: expense.id
        };
        
        this.expenses.unshift(newExpense);
        
        expense.lastAdded = newExpense.date;
        expense.nextDueDate = this.calculateNextDueDate(
            expense.frequency,
            expense.nextDueDate || expense.startDate,
            expense.dayOfMonth
        );
        
        addedCount++;
    });
    
    this.saveAllData();
    this.renderAll();
    
    alert(`Added ${addedCount} recurring expense${addedCount !== 1 ? 's' : ''} to your expenses.`);
};

EnhancedExpenseTracker.prototype.addRecurringExpenseNow = function(id) {
    const expense = this.recurringExpenses.find(exp => exp.id === id);
    if (!expense) return;
    
    const newExpense = {
        id: Date.now(),
        description: expense.description,
        amount: expense.amount,
        category: expense.category,
        date: new Date().toISOString().split('T')[0],
        paymentMethod: expense.paymentMethod,
        notes: `Recurring ${expense.frequency} payment (added manually)`,
        timestamp: new Date().toISOString(),
        recurringId: expense.id
    };
    
    this.expenses.unshift(newExpense);
    expense.lastAdded = newExpense.date;
    expense.nextDueDate = this.calculateNextDueDate(
        expense.frequency,
        new Date().toISOString().split('T')[0],
        expense.dayOfMonth
    );
    
    this.saveAllData();
    this.renderAll();
    
    alert(`Added "${expense.description}" to expenses.`);
};

EnhancedExpenseTracker.prototype.deleteRecurringExpense = function(id) {
    if (!confirm('Are you sure you want to delete this recurring expense? This will not delete any existing expense records.')) {
        return;
    }
    
    this.recurringExpenses = this.recurringExpenses.filter(exp => exp.id !== id);
    this.saveAllData();
    this.renderRecurringExpenses();
};

// EnhancedExpenseTracker.prototype.renderLoans = function() {
//     const totalOwed = this.loans
//         .filter(loan => loan.type === 'owed')
//         .reduce((sum, loan) => sum + loan.currentBalance, 0);
        
//     const totalLent = this.loans
//         .filter(loan => loan.type === 'lent')
//         .reduce((sum, loan) => sum + loan.currentBalance, 0);
        
//     const overdueLoans = this.loans.filter(loan => {
//         if (loan.status === 'paid' || loan.status === 'forgiven') return false;
//         const dueDate = new Date(loan.dueDate);
//         const today = new Date();
//         return dueDate < today;
//     }).length;
    
//     const activeLoans = this.loans.filter(loan => 
//         loan.status !== 'paid' && loan.status !== 'forgiven'
//     ).length;
    
//     const summaryContainer = document.getElementById('loanSummary');
//     if (summaryContainer) {
//         summaryContainer.innerHTML = `
//             <div class="summary-card">
//                 <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">Total You Owe</div>
//                 <div class="loan-amount negative" style="font-size: 24px; margin-bottom: 5px;">
//                     ${this.formatAmount(totalOwed)}
//                 </div>
//                 <div style="font-size: 11px; color: var(--text-muted);">Active: ${this.loans.filter(l => l.type === 'owed' && l.status !== 'paid').length}</div>
//             </div>
            
//             <div class="summary-card">
//                 <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">Total Lent</div>
//                 <div class="loan-amount positive" style="font-size: 24px; margin-bottom: 5px;">
//                     ${this.formatAmount(totalLent)}
//                 </div>
//                 <div style="font-size: 11px; color: var(--text-muted);">Active: ${this.loans.filter(l => l.type === 'lent' && l.status !== 'paid').length}</div>
//             </div>
            
//             <div class="summary-card">
//                 <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">Overdue</div>
//                 <div style="font-family: 'Poppins', sans-serif; font-size: 24px; font-weight: 700; color: var(--error); margin-bottom: 5px;">
//                     ${overdueLoans}
//                 </div>
//                 <div style="font-size: 11px; color: var(--text-muted);">Loan(s) past due date</div>
//             </div>
            
//             <div class="summary-card">
//                 <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">Active Loans</div>
//                 <div style="font-family: 'Poppins', sans-serif; font-size: 24px; font-weight: 700; color: var(--accent-1); margin-bottom: 5px;">
//                     ${activeLoans}
//                 </div>
//                 <div style="font-size: 11px; color: var(--text-muted);">Total active loans</div>
//             </div>
//         `;
//     }
    
//     const loansContainer = document.getElementById('loansList');
//     if (!loansContainer) return;
    
//     if (this.loans.length === 0) {
//         loansContainer.innerHTML = `
//             <div class="card" style="grid-column: 1 / -1; text-align: center; padding: 60px;">
//                 <div style="font-size: 48px; color: var(--text-secondary); margin-bottom: 20px;">
//                     <i class="fas fa-hand-holding-usd"></i>
//                 </div>
//                 <h3 style="margin-bottom: 10px; color: var(--text-primary);">No Loans Tracked</h3>
//                 <p style="color: var(--text-secondary); margin-bottom: 30px;">
//                     Track money you owe or money lent to others with Islamic principles.
//                 </p>
//                 <button class="btn btn-primary" onclick="tracker.openAddLoanModal()">
//                     <i class="fas fa-plus-circle"></i> Add First Loan
//                 </button>
//             </div>
//         `;
//         return;
//     }
    
//     const today = new Date().toISOString().split('T')[0];
    
//     loansContainer.innerHTML = this.loans.map(loan => {
//         const dueDate = new Date(loan.dueDate);
//         const todayDate = new Date(today);
//         const diffTime = dueDate - todayDate;
//         const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
//         let status = 'pending';
//         let statusColor = 'var(--warning)';
        
//         if (loan.status === 'paid') {
//             status = 'paid';
//             statusColor = 'var(--success)';
//         } else if (loan.status === 'forgiven') {
//             status = 'forgiven';
//             statusColor = 'var(--accent-3)';
//         } else if (loan.status === 'partial') {
//             status = 'partial';
//             statusColor = 'var(--warning)';
//         } else if (diffDays < 0) {
//             status = 'overdue';
//             statusColor = 'var(--error)';
//         } else if (diffDays <= 7) {
//             status = 'due-soon';
//             statusColor = 'var(--warning)';
//         }
        
//         const progress = ((loan.amount - loan.currentBalance) / loan.amount * 100);
        
//         return `
//             <div class="loan-card">
//                 <div class="loan-header">
//                     <div>
//                         <div style="font-weight: 600; font-size: 18px; margin-bottom: 5px;">
//                             ${loan.personName}
//                             <span style="font-size: 12px; padding: 2px 8px; border-radius: 10px; background: ${loan.type === 'lent' ? 'var(--accent-3)' : 'var(--accent-1)'}; color: white; margin-left: 8px;">
//                                 ${loan.type === 'lent' ? 'You Lent' : 'You Owe'}
//                             </span>
//                         </div>
//                         <div style="font-size: 14px; color: var(--text-secondary);">
//                             ${loan.purpose}
//                         </div>
//                     </div>
//                     <div style="text-align: right;">
//                         <div class="loan-amount ${loan.type === 'lent' ? 'positive' : 'negative'}" style="font-size: 24px;">
//                             ${this.formatAmount(loan.currentBalance)}
//                         </div>
//                         <div style="font-size: 12px; color: ${statusColor};">
//                             ${status.charAt(0).toUpperCase() + status.slice(1)}
//                         </div>
//                     </div>
//                 </div>
                
//                 <div>
//                     <div style="display: flex; justify-content: space-between; font-size: 13px; color: var(--text-secondary); margin-bottom: 10px;">
//                         <div>
//                             <i class="fas fa-calendar"></i> Due: ${dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
//                         </div>
//                         <div>
//                             ${diffDays > 0 ? `Due in ${diffDays} days` : 
//                               diffDays < 0 ? `${Math.abs(diffDays)} days overdue` : 
//                               'Due today'}
//                         </div>
//                     </div>
                    
//                     <div class="loan-progress">
//                         <div class="loan-progress-bar" style="width: ${progress}%;"></div>
//                     </div>
                    
//                     <div style="display: flex; justify-content: space-between; font-size: 12px; margin-top: 5px; color: var(--text-secondary);">
//                         <span>Paid: ${this.formatAmount(loan.amount - loan.currentBalance)}</span>
//                         <span>${progress.toFixed(0)}% complete</span>
//                     </div>
//                 </div>
                
//                 <div style="margin-top: 15px; font-size: 13px; color: var(--text-muted); line-height: 1.5;">
//                     <div><strong>Intention:</strong> ${loan.intention.substring(0, 100)}${loan.intention.length > 100 ? '...' : ''}</div>
//                     ${loan.witnesses && loan.witnesses.length > 0 ? 
//                         `<div><strong>Witnesses:</strong> ${loan.witnesses.join(', ')}</div>` : ''}
//                 </div>
                
//                 <div class="loan-actions">
//                     ${loan.status !== 'paid' && loan.status !== 'forgiven' ? `
//                         <button class="btn btn-secondary" onclick="tracker.recordLoanPaymentPrompt(${loan.id})" style="flex: 1;">
//                             <i class="fas fa-money-bill-wave"></i> Record Payment
//                         </button>
//                     ` : ''}
                    
//                     ${loan.type === 'lent' && loan.status !== 'forgiven' && loan.status !== 'paid' ? `
//                         <button class="btn btn-secondary" onclick="tracker.forgiveLoanAsSadaqah(${loan.id})" style="flex: 1;">
//                             <i class="fas fa-heart"></i> Forgive
//                         </button>
//                     ` : ''}
                    
//                     <button class="icon-btn" onclick="tracker.sendLoanReminder(${loan.id})" title="Send reminder">
//                         <i class="fas fa-bell"></i>
//                     </button>
//                     <button class="icon-btn" onclick="tracker.openEditLoanModal(${loan.id})" title="Edit">
//                         <i class="fas fa-edit"></i>
//                     </button>
//                     <button class="icon-btn" onclick="tracker.deleteLoan(${loan.id})" title="Delete">
//                         <i class="fas fa-trash"></i>
//                     </button>
//                 </div>
//             </div>
//         `;
//     }).join('');
// };

// EnhancedExpenseTracker.prototype.openEditLoanModal = function(id) {
//     this.openAddLoanModal(id);
// };

// EnhancedExpenseTracker.prototype.recordLoanPaymentPrompt = function(loanId) {
//     const loan = this.loans.find(l => l.id === loanId);
//     if (!loan) return;
    
//     const amount = prompt(`Record payment for ${loan.personName} (Current balance: ${this.formatAmount(loan.currentBalance)})`, loan.currentBalance.toString());
    
//     if (amount && !isNaN(parseFloat(amount))) {
//         this.recordLoanPayment(loanId, parseFloat(amount));
//     }
// };

// EnhancedExpenseTracker.prototype.deleteLoan = function(id) {
//     if (!confirm('Are you sure you want to delete this loan record? This action cannot be undone.')) {
//         return;
//     }
    
//     this.loans = this.loans.filter(loan => loan.id !== id);
//     this.saveAllData();
//     this.renderLoans();
// };