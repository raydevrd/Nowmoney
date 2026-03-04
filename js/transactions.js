/* ─── NOWMONEY — Transactions Module ─── */
import { state, fmt, catById, showToast } from './store.js';
import { txnHTML } from './dashboard.js';
import { triggerSync } from './sync.js';

let filterType = 'all';

export function initTransactions() {
    document.getElementById('txn-search').addEventListener('input', renderTransactions);
    document.querySelectorAll('#txn-filter-pills .pill').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('#txn-filter-pills .pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            filterType = btn.dataset.filter;
            renderTransactions();
        });
    });
}

export function renderTransactions() {
    const wrap = document.getElementById('all-transactions');
    const q = document.getElementById('txn-search').value.toLowerCase();
    let list = [...state.transactions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    if (filterType !== 'all') list = list.filter(t => t.type === filterType);
    if (q) list = list.filter(t => (t.note || '').toLowerCase().includes(q) || catById(t.category).label.toLowerCase().includes(q));
    wrap.innerHTML = list.length ? list.map(t => txnHTML(t)).join('') : `<div class="txn-empty">${window.t('txns.empty')}</div>`;

    // Add click listeners for editing
    wrap.querySelectorAll('.txn-item').forEach(el => {
        el.addEventListener('click', () => {
            const id = el.dataset.id;
            const txn = state.transactions.find(t => t.id === id);
            if (txn) window.openTransactionModal(txn.type, txn);
        });
    });
}

/* ── Save a transaction (New or Edit) ── */
export function saveTransaction({ id, type, amount, currency, category, accountId, note, date, goalId, recurring }) {
    const isNew = !id;
    const newAmount = parseFloat(amount);

    // Hard validation — never save a zero/invalid amount
    if (!newAmount || isNaN(newAmount) || newAmount <= 0) {
        console.warn('[saveTransaction] Invalid amount, aborting.', amount);
        return null;
    }

    const txnId = id || 'txn_' + Date.now();

    if (!isNew) {
        // Revert old transaction's impact on account
        const oldTxn = state.transactions.find(t => t.id === id);
        if (oldTxn) {
            const oldAcc = state.accounts.find(a => a.id === oldTxn.accountId);
            if (oldAcc) {
                const oldDelta = oldTxn.type === 'income' ? -oldTxn.amount : oldTxn.amount;
                oldAcc.balance += oldDelta;
            }
        }
    }

    // Safe createdAt: guard against missing txn when editing
    const existingTxn = isNew ? null : state.transactions.find(t => t.id === id);
    const createdAt = isNew ? new Date().toISOString() : (existingTxn?.createdAt || new Date().toISOString());
    const modifiedAt = !isNew ? new Date().toISOString() : null;
    const txn = { id: txnId, type, amount: newAmount, currency, category, accountId, note, date, createdAt, modifiedAt, ...(goalId ? { goalId } : {}), ...(recurring ? { recurring } : {}) };

    if (isNew) {
        state.transactions.unshift(txn);
    } else {
        const idx = state.transactions.findIndex(t => t.id === id);
        state.transactions[idx] = txn;
    }

    // Apply new transaction's impact on account
    const acc = state.accounts.find(a => a.id === accountId);
    if (acc) {
        const delta = type === 'income' ? txn.amount : -txn.amount;
        acc.balance += delta;
    }

    // Handle Recurring logic
    if (recurring) {
        const calculateNextDate = (dt, freq, specDay) => {
            const next = new Date(dt);
            if (freq === 'weekly') next.setDate(next.getDate() + 7);
            else if (freq === 'biweekly') next.setDate(next.getDate() + 14);
            else if (freq === 'monthly') {
                if (specDay) {
                    next.setMonth(next.getMonth() + 1);
                    // Ensure valid day (e.g., Feb 30 -> Feb 28)
                    const lastDayOfMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
                    next.setDate(Math.min(specDay, lastDayOfMonth));
                } else {
                    next.setMonth(next.getMonth() + 1);
                }
            }
            return next.toISOString().split('T')[0];
        };

        const existingRec = state.recurringPayments.find(r => r.txnId === txnId);
        const recObj = {
            id: existingRec?.id || 'rec_' + Date.now(),
            txnId: txnId,
            desc: note || catById(category).label,
            amount: newAmount,
            currency,
            accountId,
            category,
            type,
            frequency: recurring.frequency,
            specificDay: recurring.specificDay || null,
            lastRunDate: date,
            nextRunDate: calculateNextDate(date, recurring.frequency, recurring.specificDay),
            active: true
        };


        if (existingRec) {
            const idx = state.recurringPayments.findIndex(r => r.id === existingRec.id);
            state.recurringPayments[idx] = recObj;
        } else {
            state.recurringPayments.push(recObj);
        }
        triggerSync('recurringPayments');
    }

    // Sync
    triggerSync('transactions');
    triggerSync('accounts');

    // Check budget alerts
    checkBudgetAlert(category);
    showToast(isNew ? (type === 'income' ? '✅ ' + window.t('toast.incomeSaved') : '✅ ' + window.t('toast.expenseSaved')) : '✅ ' + window.t('toast.txnUpdated'));
    return txn;
}

function checkBudgetAlert(category) {
    const now = new Date();
    const budget = state.budgets.find(b => b.category === category);
    if (!budget) return;
    const spent = state.transactions.filter(t => {
        const d = new Date(t.date);
        return t.type === 'expense' && t.category === category &&
            d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).reduce((s, t) => s + t.amount, 0);
    const pct = spent / budget.limit;
    if (pct >= 1) showToast(`⚠️ ${window.t('toast.budgetEmpty').replace('{cat}', catById(category).label)}`, 'error');
    else if (pct >= 0.75) showToast(`⚠️ ${window.t('toast.budget75').replace('{cat}', catById(category).label)}`, 'error');
}

export function saveTransfer({ amount, fromId, toId, note, date }) {
    const fromAcc = state.accounts.find(a => a.id === fromId);
    const toAcc = state.accounts.find(a => a.id === toId);
    if (!fromAcc || !toAcc) return;

    const createdAt = new Date().toISOString();
    const noteText = note || window.t('txns.transferTo').replace('{acc}', toAcc.name);
    const txtIdExp = 'txn_' + Date.now() + '_exp';
    const txtIdInc = 'txn_' + Date.now() + '_inc';

    const expTxn = { id: txtIdExp, type: 'expense', amount, currency: fromAcc.currency, category: 'other_exp', accountId: fromId, note: noteText, date, createdAt, linkedTransfer: txtIdInc };
    const incTxn = { id: txtIdInc, type: 'income', amount, currency: toAcc.currency, category: 'other_inc', accountId: toId, note: window.t('txns.transferFrom').replace('{acc}', fromAcc.name), date, createdAt, linkedTransfer: txtIdExp };

    state.transactions.unshift(incTxn);
    state.transactions.unshift(expTxn);

    fromAcc.balance -= amount;
    toAcc.balance += amount;

    triggerSync('transactions');
    triggerSync('accounts');
    showToast('✅ ' + window.t('toast.transferSuccess'));
}
