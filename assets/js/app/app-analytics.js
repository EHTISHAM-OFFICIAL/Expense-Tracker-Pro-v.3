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
    const colors = Object.keys(categoryTotals).map(cat => this.categories[cat]?.color || '#64748b');
    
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
                    position: window.innerWidth < 600 ? 'bottom' : 'right',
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
    const avgTransaction = this.expenses.length > 0 ? Math.round(total / this.expenses.length) : 0;
    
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
                const lastSpendingDate = new Date(`${datesWithSpending[datesWithSpending.length - 1]}T00:00:00`);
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
    
    this.renderPatternStats();
    this.renderAnalyticsHeadline();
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
    
    // Average monthly spend per category over the last 90 days
    const since = new Date();
    since.setDate(since.getDate() - 90);
    const recent = this.expenses.filter(exp => exp.date >= localDate(since) && exp.date <= localDate());
    const oldest = recent.reduce((min, exp) => exp.date < min ? exp.date : min, localDate());
    const months = Math.max(1, (new Date() - new Date(`${oldest}T00:00:00`)) / (86400000 * 30.4));
    const categoryTotals = {};
    recent.forEach(exp => {
        categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount / months;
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
    
    const shown = savingsSuggestions.slice(0, 3);
    const monthlyPotential = shown.reduce((sum, item) => sum + item.amount, 0);
    
    let html = '';
    
    if (savingsSuggestions.length > 0) {
        shown.forEach(suggestion => {
            html += `
                <div class="savings-potential">
                    <div class="savings-icon" style="background: var(--gradient-1);">
                        <i class="${suggestion.icon}"></i>
                    </div>
                    <div class="savings-info">
                        <div class="savings-title">${suggestion.category} Savings</div>
                        <div class="savings-description">${suggestion.description}</div>
                    </div>
                    <div class="savings-amount">${this.formatAmount(Math.round(suggestion.amount))}/month</div>
                </div>
            `;
        });
        
        html += `
            <div class="savings-total">
                <span>Together, about</span>
                <strong>${this.formatAmount(Math.round(monthlyPotential * 12))} a year</strong>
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

// Figures shown on a challenge card
EnhancedExpenseTracker.prototype.challengeStatus = function(challenge) {
    const day = text => new Date(text + 'T12:00:00');
    const elapsed = Math.round((day(localDate()) - day(challenge.startDate)) / 86400000);
    const duration = Number(challenge.duration) || 1;
    const goal = Number(challenge.goal) || 0;
    const saved = Number(challenge.totalSaved) || 0;
    const done = challenge.completed || (goal > 0 && saved >= goal);
    const remaining = Math.max(0, goal - saved);
    const daysLeft = Math.max(0, duration - Math.max(0, elapsed));
    const expected = goal * Math.min(Math.max(elapsed, 0), duration) / duration;

    // Consecutive days with savings, counting back from today (or yesterday)
    const dates = new Set((challenge.progress || []).filter(p => p.amount > 0).map(p => p.date));
    const cursor = day(localDate());
    if (!dates.has(localDate(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (dates.has(localDate(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1); }

    const week = Array.from({ length: 7 }, (_, i) => {
        const date = day(localDate());
        date.setDate(date.getDate() - (6 - i));
        return { label: date.toLocaleDateString('en-US', { weekday: 'narrow' }),
                 name: date.toLocaleDateString('en-US', { weekday: 'long' }),
                 saved: dates.has(localDate(date)) };
    });

    const starts = day(challenge.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const state = done ? 'done' : elapsed < 0 ? 'upcoming' : daysLeft === 0 ? 'ended' : 'active';
    return { elapsed, duration, goal, saved, done, remaining, daysLeft, expected, streak, week, starts, state };
};

EnhancedExpenseTracker.prototype.renderChallenges = function() {
    const container = document.getElementById('savingsChallenges');
    if (!container) return;
    const headline = document.getElementById('challengesHeadline');
    const money = amount => this.formatAmount(Math.round(amount * 100) / 100);
    const icons = { '52week': 'fa-calendar-week', noSpendWeekend: 'fa-ban', cookAtHome: 'fa-utensils',
                    coffeeDetox: 'fa-mug-hot', subscriptionAudit: 'fa-file-invoice-dollar' };

    if (!this.challenges.length) {
        if (headline) headline.textContent = 'Pick a challenge to start saving. You can change the goal and length first.';
        container.innerHTML = '<div class="ch-templates">' + Object.keys(icons).concat('custom').map(type => {
            const preset = this.getChallengeDefaults(type);
            return `<button type="button" class="ch-template" data-action="template" data-type="${type}">
                <span class="ch-icon"><i class="fas ${icons[type] || 'fa-bullseye'}"></i></span>
                <strong>${type === 'custom' ? 'Your own challenge' : this.getChallengeName(type)}</strong>
                <span>${type === 'custom' ? 'Set the name, goal and length yourself.' : preset.description}</span>
                ${type === 'custom' ? '' : `<em>${money(preset.goal)} in ${preset.duration} days</em>`}
            </button>`;
        }).join('') + '</div>';
        this.bindChallengeEvents(container);
        return;
    }

    const items = this.challenges.map(challenge => ({ challenge, status: this.challengeStatus(challenge) }));
    const open = items.filter(item => item.status.state !== 'done');
    const done = items.filter(item => item.status.state === 'done');
    const total = items.reduce((sum, item) => sum + item.status.saved, 0);
    if (headline) {
        headline.textContent = `You have saved ${money(total)} through challenges. ${open.length} in progress, ${done.length} completed.`;
    }

    const card = ({ challenge, status }) => {
        const percent = status.goal ? Math.min(100, status.saved / status.goal * 100) : 0;
        const when = {
            done: 'Completed',
            upcoming: `Starts ${status.starts}`,
            ended: 'Time is up',
            active: `${status.daysLeft} ${status.daysLeft === 1 ? 'day' : 'days'} left`
        }[status.state];
        let note;
        if (status.state === 'done') note = 'Goal reached. Well done.';
        else if (status.state === 'ended') note = `Ended ${money(status.remaining)} short. Restart it to try again.`;
        else if (status.state === 'upcoming') note = `Save about ${money(Math.ceil(status.goal / status.duration))} a day once it starts.`;
        else {
            const behind = status.expected - status.saved;
            const daily = money(Math.ceil(status.remaining / status.daysLeft));
            note = behind >= 1 ? `${money(Math.ceil(behind))} behind. Save ${daily} a day to finish on time.`
                               : `On pace. Save ${daily} a day to finish on time.`;
        }
        const behindClass = status.state === 'active' && status.expected - status.saved >= 1 ? ' is-behind' : '';
        const name = this.escapeHtml(challenge.name);
        const tool = (action, icon, label) =>
            `<button type="button" class="ch-tool" data-action="${action}" data-id="${challenge.id}" title="${label}" aria-label="${label} ${name}"><i class="fas ${icon}"></i></button>`;

        return `<article class="ch-card is-${status.state}${behindClass}">
            <header class="ch-top">
                <span class="ch-icon"><i class="fas ${icons[challenge.type] || 'fa-bullseye'}"></i></span>
                <div class="ch-title"><h3>${name}</h3><p>${when}</p></div>
                <div class="ch-tools">${tool('edit', 'fa-pen', 'Edit')}${tool('reset', 'fa-rotate-left', 'Restart')}${tool('delete', 'fa-trash', 'Delete')}</div>
            </header>
            <div class="ch-amount"><strong>${money(status.saved)}</strong><span>of ${money(status.goal)}</span><b>${Math.floor(percent)}%</b></div>
            <div class="ch-bar">
                <i style="width:${percent}%"></i>
                ${status.state === 'active' && status.elapsed > 0 ? `<span class="ch-marker" style="left:${status.elapsed / status.duration * 100}%" title="Where you would be today at a steady pace"></span>` : ''}
            </div>
            <p class="ch-note">${note}</p>
            ${challenge.description ? `<p class="ch-desc">${this.escapeHtml(challenge.description)}</p>` : ''}
            ${status.state === 'active' ? `
            <div class="ch-week">
                <ul>${status.week.map(d => `<li class="${d.saved ? 'saved' : ''}" title="${d.name}: ${d.saved ? 'saved' : 'nothing added'}">${d.label}</li>`).join('')}</ul>
                <span>${status.streak ? `${status.streak} day streak` : 'Add savings to start a streak'}</span>
            </div>
            <form class="ch-add" data-id="${challenge.id}">
                <input type="number" step="0.01" min="0.01" inputmode="decimal" required placeholder="Amount saved" aria-label="Amount saved for ${name}">
                <button type="submit" class="btn btn-primary">Add savings</button>
            </form>` : ''}
        </article>`;
    };

    container.innerHTML =
        (open.length ? `<div class="ch-grid">${open.map(card).join('')}</div>` : '') +
        (done.length ? `<h2 class="ch-section">Completed</h2><div class="ch-grid">${done.map(card).join('')}</div>` : '');
    this.bindChallengeEvents(container);
};

// One delegated listener for everything inside the challenge list
EnhancedExpenseTracker.prototype.bindChallengeEvents = function(container) {
    container.onclick = event => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        const id = Number(button.dataset.id);
        const action = button.dataset.action;
        if (action === 'template') this.openAddChallengeModal(null, button.dataset.type);
        if (action === 'edit') this.openAddChallengeModal(id);
        if (action === 'reset') this.resetChallenge(id);
        if (action === 'delete') this.deleteChallenge(id);
    };
    container.onsubmit = event => {
        event.preventDefault();
        const form = event.target;
        this.updateChallengeProgress(Number(form.dataset.id), form.querySelector('input').value);
    };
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
                                        ${this.escapeHtml(expense.description)}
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
    if (startDate) startDate.value = localDate();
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
    const start = new Date(`${startDate}T00:00:00`);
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
    
    return localDate(nextDate);
};

EnhancedExpenseTracker.prototype.checkRecurringExpenses = function() {
    const today = localDate();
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
            date: localDate(),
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
        date: localDate(),
        paymentMethod: expense.paymentMethod,
        notes: `Recurring ${expense.frequency} payment (added manually)`,
        timestamp: new Date().toISOString(),
        recurringId: expense.id
    };
    
    this.expenses.unshift(newExpense);
    expense.lastAdded = newExpense.date;
    expense.nextDueDate = this.calculateNextDueDate(
        expense.frequency,
        localDate(),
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
    
//     const today = localDate();
    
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

// Interactive monthly comparison: click a bar to inspect that month's transactions.
EnhancedExpenseTracker.prototype.initMonthlyChart = function() {
    const canvas = document.getElementById('monthlyChart');
    if (!canvas) return;
    const labels = [], values = [], keys = [];
    for (let i = 5; i >= 0; i--) {
        const date = new Date();
        date.setDate(1);
        date.setMonth(date.getMonth() - i);
        const year = date.getFullYear(), month = date.getMonth();
        labels.push(date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }));
        keys.push(year + '-' + String(month + 1).padStart(2, '0'));
        values.push(this.expenses.filter(exp => {
            const d = new Date((exp.date || '') + 'T12:00:00');
            return d.getFullYear() === year && d.getMonth() === month;
        }).reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0));
    }
    const styles = getComputedStyle(document.body);
    const textColor = styles.getPropertyValue('--text-secondary').trim();
    const gridColor = styles.getPropertyValue('--border-color').trim();
    const accent = styles.getPropertyValue('--accent-1').trim();
    if (this.monthlyChart) this.monthlyChart.destroy();
    this.monthlyChart = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: { labels, datasets: [{
            label: 'Monthly Spending', data: values,
            backgroundColor: values.map((v, i) => i === values.length - 1 ? accent : accent + '99'),
            hoverBackgroundColor: accent, borderRadius: 8, borderSkipped: false, maxBarThickness: 38
        }] },
        options: {
            responsive: true, maintainAspectRatio: false,
            onClick: (event, elements) => {
                if (elements && elements.length) this.showMonthlyBreakdown(elements[0].index, labels, keys);
            },
            onHover: (event, elements) => {
                if (event.native && event.native.target) event.native.target.style.cursor = elements.length ? 'pointer' : 'default';
            },
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: {
                    title: items => items[0].label + ' · Click to explore',
                    label: item => this.currencies[this.currency].symbol + Number(item.parsed.y).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                } }
            },
            scales: {
                y: { beginAtZero: true, ticks: { color: textColor, maxTicksLimit: 6, callback: value => this.currencies[this.currency].symbol + new Intl.NumberFormat('en-US', { notation: 'compact' }).format(value) }, grid: { color: gridColor } },
                x: { ticks: { color: textColor, maxRotation: 0, callback: (value, i) => window.innerWidth < 600 ? labels[i].split(' ')[0] : labels[i] }, grid: { display: false } }
            }
        }
    });
};

EnhancedExpenseTracker.prototype.showMonthlyBreakdown = function(index, labels, keys) {
    const panel = document.getElementById('monthlyChartDetails');
    if (!panel) return;
    const key = keys[index];
    const items = this.expenses.filter(exp => (exp.date || '').slice(0, 7) === key)
        .sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
    const total = items.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
    const categories = {};
    items.forEach(exp => categories[exp.category] = (categories[exp.category] || 0) + (Number(exp.amount) || 0));
    const top = Object.entries(categories).sort((a, b) => b[1] - a[1])[0];
    let markup = '<div class="monthly-detail-heading"><div><span class="monthly-detail-eyebrow">MONTH BREAKDOWN</span><h3>' +
        labels[index] + '</h3></div><strong>' + this.formatAmount(total) + '</strong></div>';
    markup += '<div class="monthly-detail-meta">' + items.length + ' transactions' +
        (top ? ' · Top category: ' + this.escapeHtml(this.categories[top[0]]?.name || top[0]) + ' (' + this.formatAmount(top[1]) + ')' : '') + '</div>';
    if (!items.length) markup += '<p class="heatmap-detail-hint">No expenses recorded for this month.</p>';
    else markup += '<div class="monthly-detail-list">' + items.slice(0, 10).map(exp =>
        '<div class="monthly-detail-row"><div><strong>' + this.escapeHtml(exp.description || 'Expense') +
        '</strong><small>' + this.escapeHtml(exp.date || '') + ' · ' +
        this.escapeHtml(this.categories[exp.category]?.name || exp.category || 'Other') +
        '</small></div><strong>' + this.formatAmount(Number(exp.amount) || 0) + '</strong></div>'
    ).join('') + '</div>' + (items.length > 10 ? '<div class="monthly-detail-meta">Showing 10 of ' + items.length + ' transactions.</div>' : '');
    panel.innerHTML = markup;
};

EnhancedExpenseTracker.prototype.renderPatternStats = function() {
    const container = document.getElementById('analyticsPatternStats');
    if (!container) return;
    const items = this.expenses.filter(exp => exp.date && Number(exp.amount) >= 0);
    if (!items.length) {
        container.innerHTML = '<div class="pattern-stat-empty">Add expenses to unlock your spending pattern statistics.</div>';
        return;
    }
    const sum = list => list.reduce((total, exp) => total + (Number(exp.amount) || 0), 0);
    const now = new Date();
    const monthKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    const currentMonth = items.filter(exp => exp.date.slice(0, 7) === monthKey);
    const activeDates = new Set(currentMonth.map(exp => exp.date));
    const noSpendDays = Math.max(0, now.getDate() - activeDates.size);
    const dailyTotals = {};
    items.forEach(exp => dailyTotals[exp.date] = (dailyTotals[exp.date] || 0) + (Number(exp.amount) || 0));
    const biggestDay = Object.entries(dailyTotals).sort((a, b) => b[1] - a[1])[0];
    const weekendTotal = sum(items.filter(exp => {
        const day = new Date(exp.date + 'T12:00:00').getDay();
        return day === 0 || day === 6;
    }));
    const total = sum(items);
    const dateLabel = biggestDay ? new Date(biggestDay[0] + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
    const stats = [
        ['Average transaction', this.formatAmount(Math.round(total / items.length)), items.length + ' recorded transactions', 'fa-receipt'],
        ['Highest spending day', biggestDay ? this.formatAmount(biggestDay[1]) : this.formatAmount(0), dateLabel, 'fa-arrow-trend-up'],
        ['No-spend days this month', String(noSpendDays), activeDates.size + ' days with spending so far', 'fa-calendar-check'],
        ['Weekend spending', (total ? weekendTotal / total * 100 : 0).toFixed(1) + '%', this.formatAmount(weekendTotal) + ' total', 'fa-umbrella-beach'],
        ['Spending days', String(Object.keys(dailyTotals).length), 'Across all recorded dates', 'fa-calendar-day'],
        ['Transactions this month', String(currentMonth.length), this.formatAmount(sum(currentMonth)) + ' total', 'fa-chart-column']
    ];
    container.innerHTML = stats.map(stat => '<div class="pattern-stat-card"><div class="pattern-stat-icon"><i class="fas ' +
        stat[3] + '"></i></div><div class="pattern-stat-label">' + stat[0] + '</div><div class="pattern-stat-value">' +
        stat[1] + '</div><div class="pattern-stat-note">' + stat[2] + '</div></div>').join('');
};

// Evidence-based, deterministic insights generated from this account's own spending history.
EnhancedExpenseTracker.prototype.generateAdvice = function() {
    const container = document.getElementById('adviceSection');
    if (!container) return;
    if (!this.expenses.length) {
        container.innerHTML = '<div class="advice-card"><div class="advice-icon"><i class="fas fa-chart-line"></i></div><div class="advice-title">Your insights will appear here</div><div class="advice-content">Add expenses to reveal real spending habits, unusual purchases and category trends.</div><span class="advice-tag">Getting started</span></div>';
        return;
    }
    const now = new Date();
    const key = date => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
    const currentKey = key(now);
    const previousKey = key(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const current = this.expenses.filter(exp => (exp.date || '').slice(0, 7) === currentKey);
    // Same number of days as this month so far, so the comparison is fair
    const previous = this.expenses.filter(exp => (exp.date || '').slice(0, 7) === previousKey && Number(exp.date.slice(8, 10)) <= now.getDate());
    const sum = list => list.reduce((total, exp) => total + (Number(exp.amount) || 0), 0);
    const currentTotal = sum(current), previousTotal = sum(previous);
    const insights = [];
    const categoryNow = {}, categoryBefore = {};
    current.forEach(exp => categoryNow[exp.category] = (categoryNow[exp.category] || 0) + (Number(exp.amount) || 0));
    previous.forEach(exp => categoryBefore[exp.category] = (categoryBefore[exp.category] || 0) + (Number(exp.amount) || 0));
    const topCategory = Object.entries(categoryNow).sort((a, b) => b[1] - a[1])[0];
    if (topCategory) {
        const name = this.categories[topCategory[0]]?.name || topCategory[0];
        const before = categoryBefore[topCategory[0]];
        const delta = before > 0 ? ((topCategory[1] - before) / before * 100) : null;
        insights.push({ icon: 'fa-layer-group', title: name + ' leads this month',
            content: name + ' accounts for ' + (currentTotal ? (topCategory[1] / currentTotal * 100).toFixed(1) : 0) +
            '% of this month’s spending (' + this.formatAmount(topCategory[1]) + '). ' +
            (delta === null ? 'There is no previous-month category baseline yet.' : 'That is ' + Math.abs(delta).toFixed(1) + '% ' + (delta >= 0 ? 'higher' : 'lower') + ' than by this day last month.'),
            tag: 'Category pattern' });
    }
    if (previousTotal > 0 && currentTotal > 0) {
        const delta = (currentTotal - previousTotal) / previousTotal * 100;
        insights.push({ icon: delta >= 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down',
            title: delta >= 0 ? 'Monthly spending is rising' : 'Monthly spending is easing',
            content: 'Recorded spending is ' + this.formatAmount(currentTotal) + ' this month versus ' + this.formatAmount(previousTotal) +
            ' by this day last month (' + Math.abs(delta).toFixed(1) + '% ' + (delta >= 0 ? 'more' : 'less') + ').',
            tag: 'Month comparison' });
    }
    const dayTotals = {};
    this.expenses.forEach(exp => { if (exp.date) dayTotals[exp.date] = (dayTotals[exp.date] || 0) + (Number(exp.amount) || 0); });
    const days = Object.entries(dayTotals);
    const dailyAverage = days.length ? days.reduce((total, entry) => total + entry[1], 0) / days.length : 0;
    const biggestDay = days.sort((a, b) => b[1] - a[1])[0];
    if (biggestDay && dailyAverage > 0 && biggestDay[1] > dailyAverage * 1.8) {
        const date = new Date(biggestDay[0] + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        insights.push({ icon: 'fa-bolt', title: 'An unusually expensive day stands out',
            content: date + ' reached ' + this.formatAmount(biggestDay[1]) + ', about ' + (biggestDay[1] / dailyAverage).toFixed(1) +
            '× your average spending day (' + this.formatAmount(dailyAverage) + '). Inspect that date in the heatmap.',
            tag: 'Spending outlier' });
    }
    const weekend = sum(this.expenses.filter(exp => {
        const day = new Date((exp.date || '') + 'T12:00:00').getDay();
        return day === 0 || day === 6;
    }));
    const all = sum(this.expenses);
    if (all > 0) insights.push({ icon: 'fa-calendar-week',
        title: weekend / all >= .4 ? 'Weekends account for a large share' : 'Your spending leans toward weekdays',
        content: 'Weekend purchases total ' + this.formatAmount(weekend) + ' (' + (weekend / all * 100).toFixed(1) +
        '% of recorded spending). Weekday spending totals ' + this.formatAmount(all - weekend) + '.',
        tag: 'Weekly rhythm' });
    const avgTransaction = all / this.expenses.length;
    const small = this.expenses.filter(exp => Number(exp.amount) > 0 && Number(exp.amount) <= avgTransaction * .2);
    if (small.length >= 5) insights.push({ icon: 'fa-coins', title: 'Small purchases are adding up',
        content: small.length + ' smaller transactions total ' + this.formatAmount(sum(small)) + ' (' +
        (sum(small) / all * 100).toFixed(1) + '% of all spending). Review repeated low-value purchases for potential savings.',
        tag: 'Purchase habits' });
    if (this.budget > 0) {
        const projected = currentTotal / Math.max(1, now.getDate()) * new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        insights.push({ icon: 'fa-bullseye', title: 'Your projected month-end spending',
            content: 'You have used ' + (currentTotal / this.budget * 100).toFixed(1) + '% of your ' +
            this.formatAmount(this.budget) + ' budget. At the current pace, month-end spending may reach about ' + this.formatAmount(projected) + '.',
            tag: 'Budget signal' });
    }
    const selected = insights.slice(0, 4);
    if (!selected.length) selected.push({ icon: 'fa-chart-line', title: 'Keep building your spending history',
        content: 'More recorded months will make comparisons and personal spending baselines more useful.', tag: 'Personal baseline' });
    container.innerHTML = selected.map(item => '<article class="advice-card"><div class="advice-icon"><i class="fas ' +
        item.icon + '"></i></div><div class="advice-title">' + item.title + '</div><div class="advice-content">' +
        item.content + '</div><span class="advice-tag">' + item.tag + '</span></article>').join('');
};


// Deterministic forecast: use recent observed months rather than random multipliers.
EnhancedExpenseTracker.prototype.generatePredictions = function() {
    const container = document.getElementById('monthlyPredictions');
    if (!container) return;
    const totals = {};
    this.expenses.forEach(exp => {
        if (!exp.date) return;
        const date = new Date(exp.date + 'T12:00:00');
        if (Number.isNaN(date.getTime())) return;
        const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
        totals[key] = (totals[key] || 0) + (Number(exp.amount) || 0);
    });
    const now = new Date();
    const monthlyValues = [];
    for (let i = 5; i >= 1; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
        if (totals[key] !== undefined) monthlyValues.push(totals[key]);
    }
    if (monthlyValues.length < 2) {
        container.innerHTML = '<div class="prediction-card"><div class="prediction-date">Building your baseline</div><div class="prediction-amount">—</div><div class="prediction-confidence">Record at least two completed months for a useful forecast.</div></div>';
        return;
    }
    const recent = monthlyValues.slice(-3);
    const weights = recent.map((_, index) => index + 1);
    const weightedAverage = recent.reduce((sum, value, index) => sum + value * weights[index], 0) /
        weights.reduce((sum, value) => sum + value, 0);
    const first = recent[0], last = recent[recent.length - 1];
    const trend = first > 0 ? Math.max(-0.25, Math.min(0.25, (last - first) / first / Math.max(1, recent.length - 1))) : 0;
    const forecast = weightedAverage * (1 + trend * 0.35);
    let markup = '';
    for (let i = 1; i <= 3; i++) {
        const date = new Date(now.getFullYear(), now.getMonth() + i, 1);
        const monthName = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const amount = Math.max(0, forecast * (1 + trend * (i - 1) * 0.2));
        markup += '<div class="prediction-card"><div class="prediction-date">' + monthName +
            '</div><div class="prediction-amount">' + this.formatAmount(Math.round(amount)) +
            '</div></div>';
    }
    container.innerHTML = markup;
};

// One plain sentence comparing this month with the same days of last month
EnhancedExpenseTracker.prototype.renderAnalyticsHeadline = function() {
    const element = document.getElementById('analyticsHeadline');
    if (!element) return;
    const now = new Date();
    const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const sumUpTo = date => {
        const month = localDate(date).slice(0, 7);
        return this.expenses
            .filter(exp => exp.date.slice(0, 7) === month && Number(exp.date.slice(8, 10)) <= now.getDate())
            .reduce((sum, exp) => sum + exp.amount, 0);
    };
    const current = sumUpTo(now);
    const before = sumUpTo(previous);
    let text = `You have spent ${this.formatAmount(current)} so far this month`;
    if (before > 0) {
        const difference = current - before;
        text += Math.round(difference) === 0
            ? ', the same as by this day last month.'
            : `, ${this.formatAmount(Math.abs(Math.round(difference)))} ${difference > 0 ? 'more' : 'less'} than by this day last month.`;
    } else {
        text += '.';
    }
    element.textContent = text;
};
