// Checks firestore.rules against the local Firebase emulator: npm run test:rules
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, writeBatch, serverTimestamp } from 'firebase/firestore';

const SETS = ['expenses', 'recurringExpenses', 'loans', 'challenges', 'incomes', 'savingsGoals', 'savingsTransactions', 'backups'];
let env;
const as = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const seed = fn => env.withSecurityRulesDisabled(context => fn(context.firestore()));

test.before(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-expense', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
test.after(() => env.cleanup());
test.beforeEach(async () => {
    await env.clearFirestore();
    await seed(async db => {
        await setDoc(doc(db, 'users/alice'), { schemaVersion: 2, budget: 10 });
        await setDoc(doc(db, 'users/alice/expenses/1'), { amount: 5 });
        await setDoc(doc(db, 'invitations/free'), { status: 'available' });
    });
});

test('a member can read and write every one of their own collections', async () => {
    const db = as('alice');
    for (const name of SETS) {
        await assertSucceeds(setDoc(doc(db, `users/alice/${name}/x`), { amount: 1 }));
        await assertSucceeds(getDocs(collection(db, `users/alice/${name}`)));
        await assertSucceeds(deleteDoc(doc(db, `users/alice/${name}/x`)));
    }
    await assertSucceeds(updateDoc(doc(db, 'users/alice'), { budget: 20, 'finance.semester': null }));
});

test('nobody else can read or change them', async () => {
    for (const db of [as('mallory'), as(null)]) {
        await assertFails(getDoc(doc(db, 'users/alice')));
        await assertFails(updateDoc(doc(db, 'users/alice'), { budget: 0 }));
        for (const name of SETS) {
            await assertFails(getDocs(collection(db, `users/alice/${name}`)));
            await assertFails(setDoc(doc(db, `users/alice/${name}/x`), { amount: 1 }));
        }
    }
});

test('signing up without an invitation gets nothing', async () => {
    const db = as('bob');
    await assertFails(setDoc(doc(db, 'users/bob'), { schemaVersion: 2 }));
    await assertFails(setDoc(doc(db, 'users/bob/expenses/1'), { amount: 1 }));
});

test('an invitation works once, only together with the profile', async () => {
    const join = (uid) => {
        const db = as(uid);
        const batch = writeBatch(db);
        batch.update(doc(db, 'invitations/free'), { status: 'claimed', claimedBy: uid, claimedAt: serverTimestamp() });
        batch.set(doc(db, `users/${uid}`), { invitationId: 'free', schemaVersion: 2 });
        return batch.commit();
    };
    await assertSucceeds(join('bob'));
    await assertFails(join('carol'));
    await assertFails(getDocs(collection(as('carol'), 'invitations')));
});

test('an upgraded account cannot go back to the old arrays', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { expenses: [] }));
});

test('admin and unknown paths are closed', async () => {
    await assertFails(getDoc(doc(as('alice'), 'admin/x')));
    await assertFails(setDoc(doc(as('alice'), 'public/x'), { a: 1 }));
    await assertFails(setDoc(doc(as('alice'), 'anything/x'), { a: 1 }));
});

test('records must keep a sensible shape', async () => {
    const at = id => doc(as('alice'), `users/alice/expenses/${id}`);
    await assertSucceeds(setDoc(at('2'), { amount: null, description: 'old record', receiptImage: null }));
    await assertFails(setDoc(at('3'), { amount: 'lots' }));
    await assertFails(setDoc(at('4'), { receiptImage: 'x'.repeat(1000001) }));
    await assertFails(setDoc(at('5'), Object.fromEntries(Array.from({ length: 61 }, (_, i) => [`k${i}`, i]))));
});

test('an expired invitation can no longer be read or used', async () => {
    await seed(async db => {
        await setDoc(doc(db, 'invitations/old'), { status: 'available', expiresAt: new Date(Date.now() - 60000) });
        await setDoc(doc(db, 'invitations/new'), { status: 'available', expiresAt: new Date(Date.now() + 3600000) });
    });
    await assertFails(getDoc(doc(as(null), 'invitations/old')));
    await assertSucceeds(getDoc(doc(as(null), 'invitations/new')));
    const db = as('dave'), batch = writeBatch(db);
    batch.update(doc(db, 'invitations/old'), { status: 'claimed', claimedBy: 'dave', claimedAt: serverTimestamp() });
    batch.set(doc(db, 'users/dave'), { invitationId: 'old', schemaVersion: 2 });
    await assertFails(batch.commit());
});
