// firebase-sync.js - Firebase data synchronization for the tracker
//
// Layout (schemaVersion 2): users/{uid} holds settings only; every expense,
// recurring payment, loan, challenge, income, savings goal and savings entry is
// its own document in a subcollection, so no single document grows towards
// Firestore's 1 MiB limit.
import {
    db,
    doc,
    setDoc,
    getDoc,
    getDocs,
    updateDoc,
    query,
    orderBy,
    limit,
    startAfter,
    documentId,
    collection,
    writeBatch,
    deleteField
} from './firebase-config.js';
import { readCopy, writeCopy, removeCopies } from './offline-store.js';

// Goals come before their entries, so a half-finished save cannot orphan an entry
const RECORD_SETS = ['expenses', 'recurringExpenses', 'loans', 'challenges', 'incomes', 'savingsGoals', 'savingsTransactions'];
// Added later: they need the newer firestore.rules to be deployed
const OPTIONAL_SETS = ['incomes', 'savingsGoals', 'savingsTransactions'];
const BATCH_SIZE = 400; // Firestore allows 500 writes per batch
const BATCH_BYTES = 4_000_000; // and 10 MiB per request; receipts are large
const PAGE_SIZE = 500;
const SAVE_TIMEOUT = 8000; // offline writes never answer, so stop waiting
const OUTBOX = 'etp_outbox_';
// Tells apart the unsent changes of two open tabs
const TAB = Math.random().toString(36).slice(2);
// Only these are safe to keep twice; a second loan or recurring payment would count twice
const PLAIN_SETS = ['expenses', 'incomes', 'savingsTransactions'];
const STALE_AFTER = 2 * 60 * 1000;
const OFFLINE_OFF = 'etp_offline_off'; // the owner's choice for this device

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

// Reads one subcollection a page at a time, so no single request grows with the account
async function readAll(uid, name) {
    const rows = [];
    let last = null;
    for (;;) {
        const parts = [orderBy(documentId()), limit(PAGE_SIZE)];
        if (last) parts.push(startAfter(last));
        const page = await getDocs(query(collection(db, 'users', uid, name), ...parts));
        // An offline "read" can come back empty from the cache; that is not the account
        if (page.metadata?.fromCache) throw new Error('offline: records not confirmed by the server');
        rows.push(...page.docs);
        if (page.docs.length < PAGE_SIZE) return rows;
        last = page.docs[page.docs.length - 1];
    }
}

// IDs are creation times: expenses list newest first, the rest oldest first
const inOrder = (name, rows) => rows.sort((a, b) => (name === 'expenses' ? -1 : 1) * ((Number(a.id) || 0) - (Number(b.id) || 0)));

async function readRecords(uid) {
    const locked = new Set();
    const all = await Promise.all(RECORD_SETS.map(name => readAll(uid, name).catch(error => {
        // Old rules must not stop the rest of the account from loading
        if (!OPTIONAL_SETS.includes(name) || error.code !== 'permission-denied') throw error;
        locked.add(name);
        return [];
    })));
    const records = {}, known = {};
    RECORD_SETS.forEach((name, i) => {
        known[name] = new Map();
        records[name] = inOrder(name, all[i].map(snapshot => {
            const data = snapshot.data();
            known[name].set(snapshot.id, stable(data));
            return data;
        }));
    });
    return { records, known, locked };
}

// What differs from the cloud. Sets come before deletes, so a half-finished
// save can leave extra records behind but never fewer.
function pendingChanges(tracker) {
    const sets = [], deletes = [];
    RECORD_SETS.forEach(name => {
        if (tracker.lockedSets.has(name)) return;
        const known = tracker.cloudKnown[name];
        const next = keyed(tracker[name]);
        next.forEach((record, key) => {
            const text = stable(record);
            if (known.get(key) !== text) sets.push({ name, key, record, text });
        });
        known.forEach((_, key) => {
            if (!next.has(key)) deletes.push({ name, key, record: null });
        });
    });
    return [...sets, ...deletes];
}

// Writes only what differs from what the cloud is known to hold
async function pushRecords(tracker, uid) {
    const groups = [];
    let group = [], bytes = 0;
    pendingChanges(tracker).forEach(change => {
        const size = change.text ? change.text.length : 100;
        if (group.length && (group.length >= BATCH_SIZE || bytes + size > BATCH_BYTES)) {
            groups.push(group);
            group = [];
            bytes = 0;
        }
        group.push(change);
        bytes += size;
    });
    if (group.length) groups.push(group);

    for (const changes of groups) {
        const batch = writeBatch(db);
        changes.forEach(({ name, key, record }) => {
            const ref = doc(db, 'users', uid, name, key);
            if (record) batch.set(ref, record);
            else batch.delete(ref);
        });
        await batch.commit();
        changes.forEach(({ name, key, record, text }) => {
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
    // A retry must not overwrite the first copy
    const first = doc(db, 'users', uid, 'backups', 'before-subcollections');
    const target = (await getDoc(first)).exists()
        ? doc(db, 'users', uid, 'backups', 'before-subcollections-retry') : first;
    await setDoc(target, { ...old, savedAt: new Date().toISOString() });
    const current = await readRecords(uid); // left over from an interrupted move
    tracker.cloudKnown = current.known;
    tracker.lockedSets = current.locked;
    // Never clear an old array whose records could not be written
    if ([...current.locked].some(name => tracker[name].length)) throw new Error('security rules need updating');
    await pushRecords(tracker, uid);
    const cleared = {};
    [...RECORD_SETS, 'merchantHistory'].forEach(name => { cleared[name] = deleteField(); });
    await updateDoc(doc(db, 'users', uid), { ...cleared, schemaVersion: 2 });
}

// Financial settings are separate fields, so changing one on this device
// does not undo another one changed elsewhere
const FINANCE_KEYS = Object.keys(window.Finance.DEFAULTS);
const settingsOf = tracker => JSON.parse(JSON.stringify({
    budget: tracker.budget,
    currency: tracker.currency,
    theme: tracker.theme,
    heatmapSize: tracker.heatmapSize,
    ...Object.fromEntries(FINANCE_KEYS.map(key => [`finance.${key}`, tracker.finance[key]]))
}));

// Only settings changed here, so an old tab does not undo another device's budget
const changedSettings = tracker => Object.fromEntries(Object.entries(settingsOf(tracker))
    .filter(([key, value]) => stable(tracker.knownSettings?.[key]) !== stable(value)));

async function writeToCloud(tracker, uid) {
    // The signed-in account can change in another tab: never write one into the other
    if (tracker.cloudUid !== uid || window.authManager.currentUser?.uid !== uid) throw new Error('signed-in account changed');
    const all = tracker.schemaVersion !== 2;
    if (!all) await pushRecords(tracker, uid);
    const sent = settingsOf(tracker); // what is true now, not after the write
    let settings = all ? { budget: sent.budget, currency: sent.currency, theme: sent.theme, heatmapSize: sent.heatmapSize }
        : changedSettings(tracker);
    if (all) {
        RECORD_SETS.forEach(name => { settings[name] = tracker[name]; });
        settings.merchantHistory = tracker.merchantHistory;
        settings.finance = tracker.finance;
    } else if (!Object.keys(settings).length) return;
    await updateDoc(doc(db, 'users', uid), { ...settings, lastUpdated: new Date().toISOString() });
    tracker.knownSettings = sent;
}

// Changes the cloud has not confirmed are kept on this device, per account,
// so closing the tab while offline does not lose them. Another tab's changes are
// left alone, unless this tab has just taken them over (`adopted`).
EnhancedExpenseTracker.prototype.storeOutbox = function(adopted) {
    if (!this.cloudReady || this.schemaVersion !== 2 || this.discarding) return;
    this.outboxFailed = false;
    const changes = [...pendingChanges(this).map(({ name, key, record }) =>
        ({ name, key, record, base: this.cloudKnown[name].get(key) ?? null })), ...(this.heldChanges || [])]
        .map(change => ({ ...change, tab: TAB }));
    const settings = changedSettings(this);
    try {
        const base = {}, tabs = {};
        Object.keys(settings).forEach(key => { base[key] = this.knownSettings[key]; tabs[key] = TAB; });
        let stored = null;
        try { stored = JSON.parse(localStorage.getItem(OUTBOX + this.cloudUid)); } catch (error) { /* unreadable: replaced */ }
        if (stored && !adopted) {
            const mine = new Set(changes.map(c => `${c.name}/${c.key}`));
            changes.push(...(stored.changes || []).filter(c => c.tab !== TAB && !mine.has(`${c.name}/${c.key}`)));
            Object.entries(stored.settings || {}).forEach(([key, value]) => {
                if (stored.tabs?.[key] === TAB || key in settings) return;
                settings[key] = value;
                base[key] = stored.base?.[key];
                tabs[key] = stored.tabs?.[key];
            });
        }
        if (!changes.length && !Object.keys(settings).length) return localStorage.removeItem(OUTBOX + this.cloudUid);
        localStorage.setItem(OUTBOX + this.cloudUid, JSON.stringify({ changes, settings, base, tabs }));
    } catch (error) {
        console.warn('Could not keep an offline copy of unsaved changes:', error);
        this.outboxFailed = true;
        if (this.offlineMode) this.showNotice?.('This device is out of space. Keep the app open until you are back online.');
    }
};

EnhancedExpenseTracker.prototype.discardOutbox = function() {
    this.discarding = true; // a late failing save must not store them again
    localStorage.removeItem(OUTBOX + this.cloudUid);
};

// Re-applies unconfirmed changes to freshly read data. Where the cloud has since
// changed the same record, plain entries are kept twice and others are joined.
function restoreOutbox(tracker, uid) {
    let outbox;
    try { outbox = JSON.parse(localStorage.getItem(OUTBOX + uid)); } catch (error) { return 0; }
    if (!outbox) return 0;
    let restored = 0;
    tracker.mergeConflicts = 0;
    // Changes that cannot be applied yet stay in the outbox
    tracker.heldChanges = (outbox.changes || []).filter(change => tracker.lockedSets.has(change.name));
    (outbox.changes || []).forEach(({ name, key, record, base }, n) => {
        if (!RECORD_SETS.includes(name) || tracker.lockedSets.has(name)) return;
        const cloud = tracker.cloudKnown[name].get(key) ?? null;
        const list = tracker[name];
        const index = [...keyed(list).keys()].indexOf(key);
        if (!record) {
            if (cloud === base && index !== -1) { list.splice(index, 1); restored++; }
            return;
        }
        if (cloud === stable(record)) return;
        if (index === -1) list.push(record);
        else if (cloud === base) list[index] = record;
        else if (PLAIN_SETS.includes(name) || base === null) list.push({ ...record, id: Date.now() + n });
        else {
            const merged = window.Finance.mergeRecord(JSON.parse(base), record, list[index]);
            list[index] = merged.record;
            if (merged.conflicts.length) tracker.mergeConflicts++;
        }
        restored++;
    });
    Object.entries(outbox.settings || {}).forEach(([key, value]) => {
        if (stable(settingsOf(tracker)[key]) !== stable(outbox.base?.[key])) return;
        if (key.startsWith('finance.')) tracker.finance[key.slice(8)] = value;
        else tracker[key] = value;
        restored++;
    });
    RECORD_SETS.forEach(name => inOrder(name, tracker[name]));
    return restored;
}

// ---- Opening without internet ----

// A copy is kept only for someone who chose to stay signed in on this device
const mayKeepCopy = () => {
    try { return localStorage.getItem('etp_keep') === '1' && localStorage.getItem(OFFLINE_OFF) !== '1'; }
    catch (error) { return false; }
};

const lostConnection = error => navigator.onLine === false || error?.code === 'unavailable'
    || /offline|network|failed to fetch/i.test(error?.message || '');

EnhancedExpenseTracker.prototype.lostConnection = lostConnection;

// Only what the cloud has confirmed goes in; unsent changes stay in the outbox
EnhancedExpenseTracker.prototype.keepOfflineCopy = async function() {
    if (!this.cloudReady || this.offlineMode || this.schemaVersion !== 2) return;
    try {
        if (!mayKeepCopy()) return await removeCopies();
        await writeCopy(this.cloudUid, {
            savedAt: Date.now(),
            settings: this.knownSettings,
            locked: [...this.lockedSets],
            records: Object.fromEntries(RECORD_SETS.map(name => [name, [...this.cloudKnown[name]]]))
        });
    } catch (error) {
        console.warn('Could not keep a copy for offline use:', error);
    }
};

EnhancedExpenseTracker.prototype.offlineCopyAllowed = mayKeepCopy;

EnhancedExpenseTracker.prototype.setOfflineCopy = async function(on) {
    if (on) localStorage.removeItem(OFFLINE_OFF);
    else localStorage.setItem(OFFLINE_OFF, '1');
    if (on) await this.keepOfflineCopy();
    else await removeCopies();
};

// Opens the account from this device's copy. Nothing is written to the cloud in this state.
EnhancedExpenseTracker.prototype.loadOffline = async function(uid) {
    if (!mayKeepCopy()) return false;
    try {
        const copy = await readCopy(uid);
        if (!copy) return false;
        this.cloudReady = false;
        const finance = {};
        Object.entries(copy.settings).forEach(([key, value]) => {
            if (key.startsWith('finance.')) finance[key.slice(8)] = value;
            else this[key] = value;
        });
        this.finance = window.Finance.clean(finance);
        this.cloudKnown = {};
        RECORD_SETS.forEach(name => {
            this.cloudKnown[name] = new Map(copy.records[name] || []);
            this[name] = inOrder(name, [...this.cloudKnown[name].values()].map(text => JSON.parse(text)));
        });
        this.lockedSets = new Set(copy.locked);
        this.heldChanges = [];
        this.knownSettings = settingsOf(this);
        this.cloudUid = uid;
        this.schemaVersion = 2;
        this.offlineMode = true;
        this.offlineSince = copy.savedAt;
        restoreOutbox(this, uid);
        this.normalizeData();
        this.buildMerchantHistory();
        this.cloudReady = true;
    } catch (error) {
        console.error('Could not open the offline copy:', error);
        return false;
    }
    try {
        this.showAccount();
    } catch (error) {
        console.error('Error showing the offline data:', error);
    }
    return true;
};

EnhancedExpenseTracker.prototype.hasUnsynced = function() {
    return pendingChanges(this).length > 0 || (this.heldChanges || []).length > 0
        || Object.keys(changedSettings(this)).length > 0;
};

// Used only by "reset all": the copies kept from the account upgrade go too
EnhancedExpenseTracker.prototype.deleteCloudBackups = async function() {
    try {
        const uid = this.cloudUid;
        const copies = await getDocs(collection(db, 'users', uid, 'backups'));
        const batch = writeBatch(db);
        copies.docs.forEach(copy => batch.delete(doc(db, 'users', uid, 'backups', copy.id)));
        if (copies.docs.length) await batch.commit();
    } catch (error) {
        console.error('Could not remove old cloud copies:', error);
        this.showNotice('Old upgrade copies in the cloud could not be removed.');
    }
};

// Resolves true once the cloud confirms, false if it failed or did not answer in time
EnhancedExpenseTracker.prototype.saveToFirebase = function() {
    const uid = window.authManager?.currentUser?.uid;
    // Never overwrite cloud data before it has been loaded
    if (!uid || !this.cloudReady || uid !== this.cloudUid) return Promise.resolve(false);
    // Opened from the device copy: changes wait here until the account is re-read
    if (this.offlineMode) {
        this.storeOutbox();
        this.savePending = this.outboxFailed; // warn before closing only if they could not be stored
        this.showSaveIndicator('offline');
        return Promise.resolve(false);
    }

    // One save at a time; calls made while one waits to start share it
    if (!this.queuedSave) {
        const run = (this.saveChain || Promise.resolve()).then(async () => {
            this.queuedSave = null;
            const seq = this.changeSeq || 0;
            await writeToCloud(this, uid);
            this.savedSeq = seq;
        });
        this.saveChain = run.catch(() => {});
        this.queuedSave = run.then(() => {
            this.retryDelay = 0;
            this.savePending = (this.changeSeq || 0) !== this.savedSeq;
            this.storeOutbox();
            this.keepOfflineCopy();
            this.showSaveIndicator(true);
            return true;
        }, error => {
            console.error('Error saving to Firebase:', error);
            this.savePending = true;
            this.storeOutbox();
            this.showSaveIndicator(false);
            this.retryLater();
            return false;
        });
    }

    let timer;
    const timeout = new Promise(resolve => {
        timer = setTimeout(() => { this.showSaveIndicator('waiting'); resolve(false); }, SAVE_TIMEOUT);
    });
    return Promise.race([this.queuedSave, timeout]).finally(() => clearTimeout(timer));
};

EnhancedExpenseTracker.prototype.retryLater = function() {
    if (this.retryTimer) return;
    this.retryDelay = Math.min((this.retryDelay || 2500) * 2, 60000);
    this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (this.savePending) this.saveToFirebase();
    }, this.retryDelay);
};

// Resolves false if the account's data could not be read; nothing is saved then
EnhancedExpenseTracker.prototype.loadFromFirebase = function(userData) {
    this.loading = this.loading || this.readAccount(userData).finally(() => { this.loading = null; });
    return this.loading;
};

EnhancedExpenseTracker.prototype.readAccount = async function(userData) {
    this.cloudReady = false;
    this.offlineMode = false;
    this.loadError = null;
    let restored = 0;
    try {
        const uid = window.authManager.currentUser.uid;
        this.applySettings(userData);
        this.lockedSets = new Set();
        this.heldChanges = [];
        this.knownSettings = settingsOf(this);
        this.cloudUid = uid;

        if (userData.schemaVersion === 2) {
            const { records, known, locked } = await readRecords(uid);
            Object.assign(this, records);
            this.cloudKnown = known;
            this.lockedSets = locked;
            this.schemaVersion = 2;
            restored = restoreOutbox(this, uid);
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

        this.normalizeData();
        this.buildMerchantHistory();
        this.saveLocal();
        this.cloudReady = true;
        this.lastRead = Date.now();
        this.storeOutbox(true);
    } catch (error) {
        console.error('Error loading from Firebase:', error);
        this.loadError = error;
        return false;
    }

    this.keepOfflineCopy();

    // The data is in; a drawing problem must not count as a failed load
    try {
        if (restored) this.saveAllData();
        const autoAdded = this.addDueRecurring();
        this.showAccount();
        this.announceRecurring(autoAdded);
        if (restored) this.showNotice('Restored changes that had not reached the cloud.');
        if (this.mergeConflicts) this.showNotice('Something was changed on two devices. Check your loans, recurring payments and goals.');
    } catch (error) {
        console.error('Error showing the loaded data:', error);
    }
    return true;
};

EnhancedExpenseTracker.prototype.applySettings = function(userData) {
    this.budget = Math.max(0, Number(userData.budget) || 0);
    this.currency = this.currencies[userData.currency] ? userData.currency : 'PKR';
    this.theme = userData.theme || 'dark';
    this.heatmapSize = userData.heatmapSize || 'large';
    this.finance = window.Finance.clean(userData.finance);
};

// Picks up what other devices saved. Does nothing while this one has unsent changes,
// so nothing typed here can be replaced. Resolves true if the data is now current.
EnhancedExpenseTracker.prototype.refreshFromCloud = async function() {
    if (!this.cloudReady || this.offlineMode || this.schemaVersion !== 2 || this.refreshing || this.hasUnsynced()) return false;
    this.refreshing = true;
    try {
        const uid = this.cloudUid;
        const seq = this.changeSeq || 0;
        const user = await getDoc(doc(db, 'users', uid));
        if (!user.exists() || user.metadata?.fromCache) return false;
        const { records, known, locked } = await readRecords(uid);
        // Something was entered while reading: leave it be
        if (uid !== this.cloudUid || seq !== (this.changeSeq || 0) || this.hasUnsynced()) return false;
        this.applySettings(user.data());
        this.knownSettings = settingsOf(this);
        Object.assign(this, records);
        this.cloudKnown = known;
        this.lockedSets = locked;
        this.normalizeData();
        this.buildMerchantHistory();
        this.saveLocal();
        this.lastRead = Date.now();
        this.keepOfflineCopy();
        this.announceRecurring(this.addDueRecurring());
        this.showAccount();
        return true;
    } catch (error) {
        console.warn('Could not refresh from the cloud:', error);
        return false;
    } finally {
        this.refreshing = false;
    }
};

// Coming back to a tab that has been away a while: it may be out of date
document.addEventListener('visibilitychange', () => {
    const tracker = window.tracker;
    if (document.hidden || !tracker?.cloudReady || Date.now() - tracker.lastRead < STALE_AFTER) return;
    if (document.querySelector('.modal.active') || document.activeElement?.matches('input, textarea, select')) return;
    tracker.refreshFromCloud();
});

EnhancedExpenseTracker.prototype.showAccount = function() {
    this.applyTheme(this.theme);
    this.updateBudgetDisplay();
    this.renderAll();
    // Analytics is drawn when it is opened; redraw it now only if it is already showing
    if (document.getElementById('analyticsPage')?.classList.contains('active')) this.renderAnalytics();
    this.renderChallenges();
    this.renderRecurringExpenses();
    this.renderLoans();
};

EnhancedExpenseTracker.prototype.showSaveIndicator = function(state = true) {
    let indicator = document.getElementById('saveIndicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.id = 'saveIndicator';
        indicator.setAttribute('role', 'status');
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
            pointer-events: none;
            color: white;
        `;
        document.body.appendChild(indicator);
    }

    const [color, icon, text] = state === true ? ['var(--success)', 'fa-cloud-upload-alt', 'Saved to cloud']
        : state === 'offline' ? ['var(--warning, #b7791f)', 'fa-mobile-alt', 'Saved on this device']
        : state === 'waiting' ? ['var(--warning, #b7791f)', 'fa-clock', 'Not uploaded yet. Waiting for connection']
        : ['var(--error)', 'fa-exclamation-triangle', 'Save failed. Will retry'];
    indicator.style.opacity = '1';
    indicator.style.backgroundColor = color;
    indicator.innerHTML = `<i class="fas ${icon}"></i> ${text}`;

    clearTimeout(this.indicatorTimer);
    this.indicatorTimer = setTimeout(() => { indicator.style.opacity = '0'; }, state === true ? 2000 : 5000);
};

// Save shortly after a change (bursts of changes are grouped into one write)
EnhancedExpenseTracker.prototype.scheduleCloudSave = function() {
    if (!this.cloudReady) return;
    clearTimeout(this.saveTimer);
    this.savePending = true;
    this.saveTimer = setTimeout(() => {
        this.saveTimer = null;
        this.saveToFirebase();
    }, 500);
};

// Back online: start again from the cloud's data, which merges the waiting changes.
// Never while something is being typed, so no half-filled form is thrown away.
EnhancedExpenseTracker.prototype.reconnect = async function() {
    if (!this.offlineMode || this.reconnecting || navigator.onLine === false) return;
    this.reconnecting = true;
    try {
        await getDoc(doc(db, 'users', this.cloudUid));
        this.storeOutbox();
        if (this.outboxFailed) { // no room to carry them over a reload, so send them from here
            this.offlineMode = false;
            this.saveToFirebase();
        } else if (document.querySelector('.modal.active') || document.activeElement?.matches('input, textarea, select')) {
            this.backOnline = true;
        } else {
            window.location.reload();
        }
    } catch (error) {
        console.warn('Still offline:', error.message);
    } finally {
        this.reconnecting = false;
        this.showOfflineBanner?.();
    }
};

window.addEventListener('online', () => {
    if (window.tracker?.offlineMode) return window.tracker.reconnect();
    if (window.tracker?.savePending) window.tracker.saveToFirebase();
});
// Weak connections do not always announce that they are back
setInterval(() => window.tracker?.reconnect(), 30000);

// Warn if the page is closed before the latest change reaches the cloud
window.addEventListener('beforeunload', (event) => {
    if (window.tracker && window.tracker.savePending) {
        window.tracker.saveToFirebase();
        event.preventDefault();
        event.returnValue = '';
    }
});
