/* ─── NOWMONEY — Sync Module (Firestore) ─── */
import { db, doc, getDoc, setDoc } from './firebase-config.js';
import { state } from './store.js';

const ARRAY_COLLECTIONS = ['accounts', 'transactions', 'budgets', 'goals', 'payables', 'challenges', 'recurringPayments'];

/**
 * Saves a collection (or settings doc) to Firestore for the current user.
 */
export async function syncCollection(colName) {
    if (!state.user || state.user.isDemo) return;
    try {
        const ref = doc(db, 'users', state.user.uid, 'data', colName);
        if (colName === 'settings') {
            await setDoc(ref, { ...state.settings, updatedAt: new Date().toISOString() });
        } else {
            await setDoc(ref, { items: state[colName], updatedAt: new Date().toISOString() });
        }
    } catch (e) {
        console.error(`Error syncing ${colName}:`, e);
    }
}

/**
 * Loads all data for the current user from Firestore.
 */
export async function loadUserData() {
    if (!state.user || state.user.isDemo) return;
    const uid = state.user.uid;

    for (const col of ARRAY_COLLECTIONS) {
        try {
            const ref = doc(db, 'users', uid, 'data', col);
            const snap = await getDoc(ref);
            if (snap.exists()) state[col] = snap.data().items || [];
        } catch (e) {
            console.error(`Error loading ${col}:`, e);
        }
    }

    // Load settings and apply exchange rates, etc.
    try {
        const ref = doc(db, 'users', uid, 'data', 'settings');
        const snap = await getDoc(ref);
        if (snap.exists()) {
            const { applySettingsFromFirestore } = await import('./settings.js');
            applySettingsFromFirestore(snap.data());
        }
    } catch (e) {
        console.error('Error loading settings:', e);
    }

    // Default cash account if new user has none
    if (state.accounts.length === 0) {
        const newId = 'acc_' + Date.now();
        state.accounts.push({
            id: newId,
            name: 'Efectivo',
            type: 'cash',
            balance: 0,
            currency: 'DOP',
            color: '#00D48B',
        });
        // Non-blocking sync
        syncCollection('accounts').catch(e => console.error('Failed to sync initial account', e));
    }
}

/**
 * Debounce-free sync trigger — just calls syncCollection.
 */
export function triggerSync(colName) {
    syncCollection(colName);
}
