/* ─── NOWMONEY — Auth Module ─── */
import {
    auth, db, googleProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged,
    doc, getDoc, setDoc
} from './firebase-config.js';
import { state, showToast } from './store.js';
import { bootApp } from './app.js';
import { loadUserData, syncCollection } from './sync.js';

/* ── Demo user (no Firebase needed) ── */
export const DEMO_USER = {
    uid: 'demo_user', displayName: 'Ray (Demo)', email: 'demo@nowmoney.app',
    photoURL: null, isDemo: true,
};

// Flag to prevent onAuthStateChanged from triggering bootApp 
// while a manual register/login is already handling that flow.
let isHandlingAuth = false;

function toggleLoading(loading) {
    const loginBtn = document.getElementById('btn-email-login');
    const registerBtn = document.getElementById('btn-email-register');
    const googleBtn = document.getElementById('btn-google-login');
    const loader = loginBtn.querySelector('.loader-icon');
    const btnText = loginBtn.querySelector('.btn-text');

    if (loading) {
        if (loginBtn) loginBtn.disabled = true;
        if (registerBtn) registerBtn.disabled = true;
        if (googleBtn) googleBtn.disabled = true;
        if (loader) loader.classList.remove('hidden');
        if (btnText) btnText.classList.add('hidden');
    } else {
        if (loginBtn) loginBtn.disabled = false;
        if (registerBtn) registerBtn.disabled = false;
        if (googleBtn) googleBtn.disabled = false;
        if (loader) loader.classList.add('hidden');
        if (btnText) btnText.classList.remove('hidden');
    }
}

export function initAuth() {
    // Google login
    document.getElementById('btn-google-login').addEventListener('click', async () => {
        try {
            isHandlingAuth = true;
            toggleLoading(true);
            const result = await signInWithPopup(auth, googleProvider);
            await ensureUserDoc(result.user);
            state.user = result.user;
            await loadUserSettings(result.user.uid);
            await loadUserData();
            bootApp();
        } catch (e) {
            isHandlingAuth = false;
            toggleLoading(false);
            showToast(window.t('toast.loginErr'), 'error');
            console.error(e);
        }
    });

    // Email/Password Login
    document.getElementById('btn-email-login').addEventListener('click', async (e) => {
        e.preventDefault();
        const email = document.getElementById('auth-email').value.trim();
        const pass = document.getElementById('auth-password').value;
        if (!email || !pass) { showToast(window.t('toast.fillLogin'), 'error'); return; }

        try {
            isHandlingAuth = true;
            toggleLoading(true);
            const result = await signInWithEmailAndPassword(auth, email, pass);
            await ensureUserDoc(result.user);
            state.user = result.user;
            await loadUserSettings(result.user.uid);
            await loadUserData();
            isHandlingAuth = false;
            bootApp();
        } catch (e) {
            isHandlingAuth = false;
            toggleLoading(false);
            let msg = window.t('toast.badCreds');
            if (e.code === 'auth/invalid-email') msg = window.t('toast.badEmail');
            if (e.code === 'auth/user-not-found') msg = window.t('toast.noUser');
            if (e.code === 'auth/wrong-password') msg = window.t('toast.wrongPass');
            showToast(msg, 'error');
            console.error(e);
        }
    });

    // Email/Password Register
    document.getElementById('btn-email-register').addEventListener('click', async () => {
        const email = document.getElementById('auth-email').value.trim();
        const pass = document.getElementById('auth-password').value;
        if (!email || pass.length < 6) { showToast(window.t('toast.invalidLogin'), 'error'); return; }
        try {
            isHandlingAuth = true;
            toggleLoading(true);
            const result = await createUserWithEmailAndPassword(auth, email, pass);
            // Set displayName locally (Firebase email signup doesn't have one yet)
            const displayName = email.split('@')[0];
            state.user = result.user;
            state.user.displayName = displayName;

            // Do not use object spread on result.user as it strips prototype getters (like uid)
            await ensureUserDoc(result.user);
            await loadUserSettings(result.user.uid);
            await loadUserData();

            showToast(window.t('toast.accountCreated'));
            isHandlingAuth = false;
            bootApp();
        } catch (e) {
            isHandlingAuth = false;
            toggleLoading(false);
            let msg = window.t('toast.createErr') + (e.message || '');
            if (e.code === 'auth/email-already-in-use') msg = window.t('toast.emailInUse');
            else if (e.code === 'auth/invalid-email') msg = window.t('toast.badEmail');
            else if (e.code === 'auth/weak-password') msg = window.t('toast.weakPass');
            else if (e.code === 'auth/operation-not-allowed') msg = window.t('toast.noRegister');
            showToast(msg, 'error');
            console.error('Register error:', e);
        }
    });

    // Demo mode
    document.getElementById('btn-demo-login').addEventListener('click', () => {
        state.user = DEMO_USER;
        seedDemoData();
        bootApp();
    });

    // Firebase auth state — ONLY handles page reloads when a session already exists
    onAuthStateChanged(auth, async (user) => {
        if (isHandlingAuth) return; // Skip if a manual button click is already handling this
        if (user) {
            state.user = user;
            await loadUserSettings(user.uid);
            await loadUserData();
            bootApp();
        }
    });
}

async function ensureUserDoc(user) {
    const ref = doc(db, 'users', user.uid, 'profile', 'info');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
        await setDoc(ref, {
            name: user.displayName || user.email.split('@')[0],
            email: user.email,
            avatar: user.photoURL || null,
            currency: 'DOP',
            variableIncomeMode: false,
            createdAt: new Date().toISOString(),
        });
    }
}

async function loadUserSettings(uid) {
    try {
        const ref = doc(db, 'users', uid, 'profile', 'info');
        const snap = await getDoc(ref);
        if (snap.exists()) {
            const d = snap.data();
            state.settings.currency = d.currency || 'DOP';
            state.settings.variableIncome = d.variableIncomeMode || false;
        }
    } catch (_) { }
}

export async function signOutUser() {
    if (state.user?.isDemo) {
        state.user = null;
        location.reload();
        return;
    }

    // Save all data to Firestore BEFORE signing out
    const collections = ['accounts', 'transactions', 'budgets', 'goals', 'payables'];
    await Promise.all(collections.map(col => syncCollection(col)));

    await signOut(auth);
    location.reload();
}

/* ── Seed demo data ── */
function seedDemoData() {
    const now = new Date();
    const mo = (offset = 0) => { const d = new Date(now); d.setMonth(d.getMonth() - offset); return d.toISOString().split('T')[0]; };
    state.accounts = [
        { id: 'a1', name: 'Efectivo', type: 'cash', balance: 4200, currency: 'DOP', color: '#00D48B' },
        { id: 'a2', name: 'BHD Ahorro', type: 'savings', balance: 18500, currency: 'DOP', color: '#6C63FF' },
        { id: 'a3', name: 'Tarjeta BHD', type: 'credit', balance: -3200, currency: 'DOP', color: '#FF6B6B' },
        { id: 'a4', name: 'Cuenta USD', type: 'usd', balance: 240, currency: 'USD', color: '#4CC9F0' },
        { id: 'a5', name: 'Préstamo', type: 'loan', balance: -45000, currency: 'DOP', color: '#FFB347' },
    ];
    state.transactions = [
        { id: 't1', type: 'expense', amount: 1200, currency: 'DOP', category: 'food', accountId: 'a1', note: 'La Sirena', date: mo(0), createdAt: now.toISOString() },
        { id: 't2', type: 'expense', amount: 800, currency: 'DOP', category: 'transport', accountId: 'a1', note: 'Gasolina', date: mo(0), createdAt: now.toISOString() },
        { id: 't3', type: 'income', amount: 32000, currency: 'DOP', category: 'salary', accountId: 'a2', note: 'Salario', date: mo(0), createdAt: now.toISOString() },
        { id: 't4', type: 'expense', amount: 3500, currency: 'DOP', category: 'health', accountId: 'a3', note: 'Farmacia', date: mo(0), createdAt: now.toISOString() },
        { id: 't5', type: 'expense', amount: 2200, currency: 'DOP', category: 'food', accountId: 'a2', note: 'Mercado', date: mo(0), createdAt: now.toISOString() },
        { id: 't6', type: 'income', amount: 28000, currency: 'DOP', category: 'salary', accountId: 'a2', note: 'Salario', date: mo(1), createdAt: now.toISOString() },
        { id: 't7', type: 'expense', amount: 9000, currency: 'DOP', category: 'rent', accountId: 'a2', note: 'Renta', date: mo(1), createdAt: now.toISOString() },
        { id: 't8', type: 'income', amount: 35000, currency: 'DOP', category: 'salary', accountId: 'a2', note: 'Salario', date: mo(2), createdAt: now.toISOString() },
        { id: 't9', type: 'expense', amount: 4500, currency: 'DOP', category: 'education', accountId: 'a1', note: 'Útiles', date: mo(0), createdAt: now.toISOString() },
        { id: 't10', type: 'income', amount: 150, currency: 'USD', category: 'freelance', accountId: 'a4', note: 'Freelance', date: mo(0), createdAt: now.toISOString() },
    ];
    state.budgets = [
        { id: 'b1', category: 'food', limit: 8000, currency: 'DOP' },
        { id: 'b2', category: 'transport', limit: 3000, currency: 'DOP' },
        { id: 'b3', category: 'entertainment', limit: 2000, currency: 'DOP' },
        { id: 'b4', category: 'health', limit: 4000, currency: 'DOP' },
    ];
    state.goals = [
        { id: 'g1', name: 'Navidad 2026', emoji: '🎄', target: 15000, saved: 8000, deadline: `${now.getFullYear()}-12-25` },
        { id: 'g2', name: 'Útiles Escolares', emoji: '📚', target: 5000, saved: 2500, deadline: `${now.getFullYear()}-08-15` },
        { id: 'g3', name: 'Vacaciones', emoji: '✈️', target: 25000, saved: 12000, deadline: `${now.getFullYear()}-06-30` },
        { id: 'g4', name: 'Remesa Mamá', emoji: '💸', target: 3000, saved: 3000, deadline: `${now.getFullYear()}-03-01` },
    ];
    state.payables = [
        { id: 'p1', type: 'receivable', desc: 'Préstamo a Carlos', person: 'Carlos M.', amount: 5000, due: mo(0), paid: false },
        { id: 'p2', type: 'payable', desc: 'Netflix compartido', person: 'Grupo', amount: 350, due: mo(0), paid: false },
        { id: 'p3', type: 'payable', desc: 'Agua/Luz', person: 'CAASD/EDESUR', amount: 1800, due: mo(0), paid: true },
    ];
    state.challenges = [
        { id: 'ch1', title: '🚫 Sin comer fuera esta semana', type: 'weekly', progress: 4, target: 7, completed: false },
        { id: 'ch2', title: '💰 Ahorra RD$500 esta semana', type: 'weekly', progress: 3, target: 5, completed: false },
        { id: 'ch3', title: '📊 Registra 30 transacciones', type: 'monthly', progress: 10, target: 30, completed: false },
    ];
}
