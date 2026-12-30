// offline-store.js — One copy of each account's last confirmed data, on this device only.
// It exists so the app can open without internet, and is removed on logout.
const DB = 'etp-offline', STORE = 'copies';

const run = (mode, work) => new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(STORE, mode);
        const request = work(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); resolve(request.result); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
});

export const readCopy = uid => run('readonly', store => store.get(uid));
export const writeCopy = (uid, copy) => run('readwrite', store => store.put(copy, uid));
export const removeCopies = () => run('readwrite', store => store.clear());
