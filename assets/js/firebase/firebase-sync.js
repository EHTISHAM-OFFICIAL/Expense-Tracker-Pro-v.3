// firebase-sync.js - Firebase data synchronization for the tracker
//
// Layout (schemaVersion 2): users/{uid} holds settings only; every expense,
// recurring payment, loan and challenge is its own document in a subcollection,
// so no single document grows towards Firestore's 1 MiB limit.
import {
    db,
    doc,
    setDoc,
    getDocs,
    updateDoc,
    collection,
    writeBatch,
    deleteField
} from './firebase-config.js';

const RECORD_SETS = ['expenses', 'recurringExpenses', 'loans', 'challenges'];
const BATCH_SIZE = 400; // Firestore allows 500 writes per batch

// Same text for the same content, whatever order the fields come back in
const stable = value => Array.isArray(value)
    ? `[${value.map(stable).join(',')}]`
    : value && typeof value === 'object'
        ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`
        : JSON.stringify(value);

// Document ID -> record. Repeated or missing IDs get a suffix so nothing is merged away.
function keyed(list) {
    const map = new Map();
    (list || []).forEach(item => {
        const base = encodeURIComponent(String(item?.id ?? 'record')).replace(/^\.+$|^__/, 'record');
        let key = base;
        for (let n = 2; map.has(key); n++) key = `${base}~${n}`;
        map.set(key, JSON.parse(JSON.stringify(item)));
    });
    return map;
}

async function readRecords(uid) {
    const snapshots = await Promise.all(RECORD_SETS.map(name => getDocs(collection(db, 'users', uid, name))));
    const records = {}, known = {};
    RECORD_SETS.forEach((name, i) => {
        const rows = [];
        known[name] = new Map();
        snapshots[i].forEach(snapshot => {
            const data = snapshot.data();
            rows.push(data);
            known[name].set(snapshot.id, stable(data));
        });
        // IDs are creation times: expenses list newest first, the rest oldest first
        const direction = name === 'expenses' ? -1 : 1;
        records[name] = rows.sort((a, b) => direction * ((Number(a.id) || 0) - (Number(b.id) || 0)));
    });
    return { records, known };
}

// Writes only what differs from what the cloud is known to hold
async function pushRecords(tracker, uid) {
    const changes = [];
    RECORD_SETS.forEach(name => {
        const known = tracker.cloudKnown[name];
        const next = keyed(tracker[name]);
        next.forEach((record, key) => {
            const text = stable(record);
            if (known.get(key) !== text) changes.push({ name, key, record, text });
        });
        known.forEach((_, key) => {
            if (!next.has(key)) changes.push({ name, key, record: null });
        });
    });
    for (let start = 0; start < changes.length; start += BATCH_SIZE) {
        const group = changes.slice(start, start + BATCH_SIZE);
        const batch = writeBatch(db);
        group.forEach(({ name, key, record }) => {
            const ref = doc(db, 'users', uid, name, key);
            if (record) batch.set(ref, record);
            else batch.delete(ref);
        });
        await batch.commit();
        group.forEach(({ name, key, record, text }) => {
            if (record) tracker.cloudKnown[name].set(key, text);
            else tracker.cloudKnown[name].delete(key);
        });
    }
}

// Moves the old arrays into subcollections. The arrays are removed only after every
// record is written, and a copy stays in users/{uid}/backups.
async function moveToSubcollections(tracker, uid, userData) {
    const old = {};
    [...RECORD_SETS, 'merchantHistory'].forEach(name => { if (userData[name] !== undefined) old[name] = userData[name]; });
    await setDoc(doc(db, 'users', uid, 'backups', 'before-subcollections'), { ...old, savedAt: new Date().toISOString() });
    tracker.cloudKnown = (await readRecords(uid)).known; // left over from an interrupted move
    await pushRecords(tracker, uid);
    const cleared = {};
    [...RECORD_SETS, 'merchantHistory'].forEach(name => { cleared[name] = deleteField(); });
    await updateDoc(doc(db, 'users', uid), { ...cleared, schemaVersion: 2 });
}

async function writeToCloud(tracker, uid) {
    const settings = {
        budget: tracker.budget,
        currency: tracker.currency,
        theme: tracker.theme,
        heatmapSize: tracker.heatmapSize,
        lastUpdated: new Date().toISOString()
    };
    if (tracker.schemaVersion === 2) {
        await pushRecords(tracker, uid);
    } else {
        RECORD_SETS.forEach(name => { settings[name] = tracker[name]; });
        settings.merchantHistory = tracker.merchantHistory;
    }
    await updateDoc(doc(db, 'users', uid), settings);
}

EnhancedExpenseTracker.prototype.saveToFirebase = async function() {
    if (!window.authManager || !window.authManager.currentUser) {
        console.log('No user logged in, skipping Firebase save');
        return false;
    }
    // Never overwrite cloud data before it has been loaded
    if (!this.cloudReady) return false;

    const uid = window.authManager.currentUser.uid;
    // One save at a time, in order
    const run = (this.saveChain || Promise.resolve()).then(() => writeToCloud(this, uid));
    this.saveChain = run.catch(() => {});
    try {
        await run;
        this.showSaveIndicator();
        return true;
    } catch (error) {
        console.error('Error saving to Firebase:', error);
        this.showSaveIndicator(false);
        return false;
    }
};

// Resolves false if the account's data could not be read; nothing is saved then
EnhancedExpenseTracker.prototype.loadFromFirebase = async function(userData) {
    this.cloudReady = false;
    try {
        const uid = window.authManager.currentUser.uid;
        this.budget = userData.budget || 0;
        this.currency = userData.currency || 'PKR';
        this.theme = userData.theme || 'dark';
        this.heatmapSize = userData.heatmapSize || 'large';

        if (userData.schemaVersion === 2) {
            const { records, known } = await readRecords(uid);
            Object.assign(this, records);
            this.cloudKnown = known;
            this.schemaVersion = 2;
        } else {
            RECORD_SETS.forEach(name => { this[name] = userData[name] || []; });
            this.merchantHistory = userData.merchantHistory || {};
            try {
                await moveToSubcollections(this, uid, userData);
                this.schemaVersion = 2;
            } catch (error) {
                // Keep working the old way and try again next time
                console.warn('Could not move records to subcollections yet:', error);
                this.schemaVersion = 1;
            }
        }

        this.normalizeExpenses();
        this.buildMerchantHistory();
        this.saveLocal();
        this.cloudReady = true;
    } catch (error) {
        console.error('Error loading from Firebase:', error);
        return false;
    }

    // The data is in; a drawing problem must not count as a failed load
    try {
        const autoAdded = this.addDueRecurring();
        this.applyTheme(this.theme);
        this.updateBudgetDisplay();
        this.renderAll();
        this.renderAnalytics();
        this.renderChallenges();
        this.renderRecurringExpenses();
        this.renderLoans();
        this.announceRecurring(autoAdded);
    } catch (error) {
        console.error('Error showing the loaded data:', error);
    }
    return true;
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
