// firebase-sync.js - Firebase data synchronization for the tracker
import { 
    db, 
    doc, 
    setDoc, 
    getDoc, 
    updateDoc,
    collection,
    query,
    where,
    orderBy,
    Timestamp
} from './firebase-config.js';

// Add these methods to the EnhancedExpenseTracker class
// Add this code to app-core.js or create as separate methods

EnhancedExpenseTracker.prototype.saveToFirebase = async function() {
    if (!window.authManager || !window.authManager.currentUser) {
        console.log('No user logged in, skipping Firebase save');
        return false;
    }
    // Never overwrite cloud data before it has been loaded
    if (!this.cloudReady) return false;
    
    try {
        const userId = window.authManager.currentUser.uid;
        const userDocRef = doc(db, 'users', userId);
        
        const dataToSave = {
            expenses: this.expenses,
            recurringExpenses: this.recurringExpenses,
            loans: this.loans,
            challenges: this.challenges,
            merchantHistory: this.merchantHistory,
            budget: this.budget,
            currency: this.currency,
            theme: this.theme,
            heatmapSize: this.heatmapSize,
            lastUpdated: new Date().toISOString()
        };
        
        await updateDoc(userDocRef, dataToSave);
        console.log('Data saved to Firebase successfully');
        
        // Show save indicator
        this.showSaveIndicator();
        
        return true;
    } catch (error) {
        console.error('Error saving to Firebase:', error);
        this.showSaveIndicator(false);
        return false;
    }
};

EnhancedExpenseTracker.prototype.loadFromFirebase = async function(userData) {
    try {
        // Load all data from Firebase user data
        this.expenses = userData.expenses || [];
        this.recurringExpenses = userData.recurringExpenses || [];
        this.loans = userData.loans || [];
        this.challenges = userData.challenges || [];
        this.merchantHistory = userData.merchantHistory || {};
        this.budget = userData.budget || 0;
        this.currency = userData.currency || 'PKR';
        this.theme = userData.theme || 'dark';
        this.heatmapSize = userData.heatmapSize || 'large';
        
        this.normalizeExpenses();
        this.buildMerchantHistory();
        this.saveLocal();
        this.cloudReady = true;
        const autoAdded = this.addDueRecurring();
        
        // Apply settings
        this.applyTheme(this.theme);
        this.updateBudgetDisplay();
        
        // Refresh UI
        this.renderAll();
        this.renderAnalytics();
        this.renderChallenges();
        this.renderRecurringExpenses();
        this.renderLoans();
        this.announceRecurring(autoAdded);
        
        console.log('Data loaded from Firebase successfully');
        return true;
    } catch (error) {
        console.error('Error loading from Firebase:', error);
        return false;
    }
};

EnhancedExpenseTracker.prototype.showSaveIndicator = function(success = true) {
    // Create or get save indicator
    let indicator = document.getElementById('saveIndicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.id = 'saveIndicator';
        indicator.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            padding: 10px 20px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 500;
            z-index: 10000;
            transition: all 0.3s ease;
            opacity: 0;
        `;
        document.body.appendChild(indicator);
    }
    
    indicator.style.opacity = '1';
    indicator.style.backgroundColor = success ? 'var(--success)' : 'var(--error)';
    indicator.style.color = 'white';
    indicator.innerHTML = success ? 
        '<i class="fas fa-cloud-upload-alt"></i> Saved to cloud' : 
        '<i class="fas fa-exclamation-triangle"></i> Save failed';
    
    setTimeout(() => {
        indicator.style.opacity = '0';
    }, 2000);
};

// Save shortly after a change (bursts of changes are grouped into one write)
EnhancedExpenseTracker.prototype.scheduleCloudSave = function() {
    if (!this.cloudReady) return;
    clearTimeout(this.saveTimer);
    this.savePending = true;
    this.saveTimer = setTimeout(async () => {
        this.saveTimer = null;
        const saved = await this.saveToFirebase();
        if (!this.saveTimer) this.savePending = !saved;
    }, 500);
};

// Warn if the page is closed before the latest change reaches the cloud
window.addEventListener('beforeunload', (event) => {
    if (window.tracker && window.tracker.savePending) {
        window.tracker.saveToFirebase();
        event.preventDefault();
        event.returnValue = '';
    }
});
