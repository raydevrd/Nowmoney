/* ─── NOWMONEY — Modals Module ─── */
import { state, CATEGORIES_EXPENSE, CATEGORIES_INCOME, fmt, today, CURRENCIES, glyphIcon } from './store.js';
import { saveTransaction, renderTransactions } from './transactions.js';
import { saveAccount, savePayable, renderAccounts } from './accounts.js';
import { saveGoal, renderGoals } from './goals.js';
import { renderDashboard } from './dashboard.js';

import { db, collection, getDocs, query, orderBy } from './firebase-config.js';

let txnType = 'expense';
let txnCurrency = 'DOP';
let selectedCat = 'food';
let selectedAccId = null;
let selectedAccColor = '#00D48B';
let selectedAccType = 'cash';
let selectedAccCurrency = 'DOP';
let payableType = 'payable';
let goalEmoji = '🎯';
let editingAccountId = null;

export let cachedBanks = null;

export function initModals() {
    buildCatGrid();
    setTodayDate();
    setupTransactionModal();
    setupAccountModal();
    setupGoalModal();
    setupPayableModal();
    setupPayablePaymentModal();
    setupBudgetsModal();
    setupTransferModal();
    setupBankSearch();

    // Global openers
    window.openTransactionModal = openTransactionModal;
    window.openAccountModal = openAccountModal;
    window.openGoalModal = openGoalModal;
    window.openPayableModal = openPayableModal;
    window.openPayablePaymentModal = openPayablePaymentModal;
    window.openBudgetsModal = openBudgetsModal;
    window.openTransferModal = openTransferModal;
    window.navigateTo = (id, direction) => { import('./app.js').then(m => m.navigateTo(id, direction)); };
    window.exportPDF = () => { import('./export.js').then(m => m.exportPDF()); };
    window.exportExcel = () => { import('./export.js').then(m => m.exportExcel()); };
}

/* ── BUDGETS MODAL ── */
function openBudgetsModal() {
    const modal = document.getElementById('modal-budgets');
    modal.classList.remove('hidden');
    renderBudgetConfig();
}

function setupBudgetsModal() {
    document.getElementById('budgets-modal-close').addEventListener('click', closeModal.bind(null, 'modal-budgets'));
    document.getElementById('modal-budgets').addEventListener('click', e => { if (e.target.id === 'modal-budgets') closeModal('modal-budgets'); });

    document.getElementById('btn-add-budget-row').addEventListener('click', () => {
        state.budgets.push({ id: 'b' + Date.now(), category: CATEGORIES_EXPENSE[0].id, limit: 1000, currency: 'DOP' });
        renderBudgetConfig();
    });

    document.getElementById('btn-save-budgets').addEventListener('click', async () => {
        // Collect data from rows
        const rows = document.querySelectorAll('.budget-config-row');
        state.budgets = Array.from(rows).map(row => ({
            id: row.dataset.id,
            category: row.querySelector('.budget-cat-select').value,
            limit: parseFloat(row.querySelector('.budget-amount-input').value) || 0,
            currency: 'DOP'
        }));

        const { triggerSync } = await import('./sync.js');
        triggerSync('budgets');

        closeModal('modal-budgets');
        renderDashboard();
        import('./store.js').then(m => m.showToast(window.t('toast.budgetsUpdated')));
    });
}

function renderBudgetConfig() {
    const wrap = document.getElementById('budgets-config-list');
    wrap.innerHTML = state.budgets.map(b => `
    <div class="budget-config-row" data-id="${b.id}">
        <select class="budget-cat-select">
            ${CATEGORIES_EXPENSE.map(c => `<option value="${c.id}" ${c.id === b.category ? 'selected' : ''}>${c.emoji} ${c.label}</option>`).join('')}
        </select>
        <input type="number" class="budget-amount-input" value="${b.limit}" placeholder="0" />
        <button class="btn-remove-budget" onclick="removeBudgetRow('${b.id}')">✕</button>
    </div>`).join('');

    window.removeBudgetRow = (id) => {
        state.budgets = state.budgets.filter(b => b.id !== id);
        renderBudgetConfig();
    };
}

/* ── TRANSACTION MODAL ── */
let editingTxnId = null;

function openTransactionModal(type = 'expense', txn = null, forceAccountId = null) {
    txnType = type;
    editingTxnId = txn ? txn.id : null;

    const modal = document.getElementById('modal-transaction');
    modal.classList.remove('hidden');

    document.getElementById('txn-modal-title').textContent = txn ? window.t('modal.txn.editTitle') : (type === 'income' ? window.t('modal.txn.newIncome') : window.t('modal.txn.newExpense'));
    document.getElementById('txn-amount').value = txn ? txn.amount : '';
    document.getElementById('txn-note').value = txn ? (txn.note || '') : '';
    document.getElementById('txn-date').value = txn ? txn.date : today();

    // Reset recurring
    const recToggle = document.getElementById('txn-recurring-toggle');
    const recOpts = document.getElementById('txn-recurring-options');
    const recMonthlySettings = document.getElementById('txn-recurring-monthly-settings');
    const recSameDayToggle = document.getElementById('txn-recurring-same-day');
    const recSpecDayWrap = document.getElementById('txn-recurring-specific-day-wrap');
    const recSpecDayInput = document.getElementById('txn-recurring-specific-day');

    if (recToggle) recToggle.checked = !!txn?.recurring;
    if (recOpts) recOpts.classList.toggle('hidden', !txn?.recurring);
    if (txn?.recurring) {
        document.querySelectorAll('#txn-recurring-freq .type-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.freq === txn.recurring.frequency);
        });
        if (txn.recurring.frequency === 'monthly') {
            if (recMonthlySettings) recMonthlySettings.classList.remove('hidden');
            if (recSameDayToggle) {
                recSameDayToggle.checked = !txn.recurring.specificDay;
                if (recSpecDayWrap) recSpecDayWrap.classList.toggle('hidden', !txn.recurring.specificDay);
                if (txn.recurring.specificDay && recSpecDayInput) {
                    recSpecDayInput.value = txn.recurring.specificDay;
                }
            }
        } else {
            if (recMonthlySettings) recMonthlySettings.classList.add('hidden');
        }
    } else {
        document.querySelectorAll('#txn-recurring-freq .type-pill').forEach(btn => btn.classList.remove('active'));
        const defaultMonthly = document.querySelector('#txn-recurring-freq .type-pill[data-freq="monthly"]');
        if (defaultMonthly) defaultMonthly.classList.add('active'); // default to monthly
        if (recMonthlySettings) recMonthlySettings.classList.remove('hidden');
        if (recSameDayToggle) recSameDayToggle.checked = true;
        if (recSpecDayWrap) recSpecDayWrap.classList.add('hidden');
        if (recSpecDayInput) recSpecDayInput.value = '';
    }

    txnCurrency = txn ? txn.currency : 'DOP';
    document.getElementById('txn-currency-toggle').textContent = txnCurrency === 'DOP' ? 'RD$' : '$';
    updateConversion();

    // Highlight type button
    document.querySelectorAll('.type-toggle').forEach(b => b.classList.remove('active'));
    if (type === 'expense') document.getElementById('type-expense').classList.add('active');
    if (type === 'income') document.getElementById('type-income').classList.add('active');

    // Save button style
    const saveBtn = document.getElementById('btn-save-transaction');
    saveBtn.className = type === 'expense' ? 'btn-save expense-mode' : 'btn-save';

    buildCatGrid(type, txn ? txn.category : null);
    buildAccountChips(txn ? txn.accountId : forceAccountId);
}

function setupTransactionModal() {
    document.getElementById('txn-modal-close').addEventListener('click', closeModal.bind(null, 'modal-transaction'));
    document.getElementById('modal-transaction').addEventListener('click', e => { if (e.target.id === 'modal-transaction') closeModal('modal-transaction'); });

    // Currency toggle
    document.getElementById('txn-currency-toggle').addEventListener('click', () => {
        txnCurrency = txnCurrency === 'DOP' ? 'USD' : 'DOP';
        document.getElementById('txn-currency-toggle').textContent = txnCurrency === 'DOP' ? 'RD$' : '$';
        updateConversion();
    });
    document.getElementById('txn-amount').addEventListener('input', updateConversion);

    // Type toggle
    document.querySelectorAll('.type-toggle').forEach(btn => {
        btn.addEventListener('click', () => {
            txnType = btn.dataset.type;
            document.querySelectorAll('.type-toggle').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById('txn-modal-title').textContent = txnType === 'income' ? window.t('modal.txn.newIncome') : window.t('modal.txn.newExpense');
            document.getElementById('btn-save-transaction').className = txnType === 'expense' ? 'btn-save expense-mode' : 'btn-save';
            buildCatGrid(txnType);
        });
    });

    // Recurring toggle
    const recToggle = document.getElementById('txn-recurring-toggle');
    const recOpts = document.getElementById('txn-recurring-options');
    const recMonthlySettings = document.getElementById('txn-recurring-monthly-settings');
    const recSameDayToggle = document.getElementById('txn-recurring-same-day');
    const recSpecDayWrap = document.getElementById('txn-recurring-specific-day-wrap');

    if (recToggle && recOpts) {
        recToggle.addEventListener('change', (e) => {
            recOpts.classList.toggle('hidden', !e.target.checked);
        });
    }

    if (recSameDayToggle && recSpecDayWrap) {
        recSameDayToggle.addEventListener('change', (e) => {
            recSpecDayWrap.classList.toggle('hidden', e.target.checked);
        });
    }

    // Recurring frequency pills
    const recFreqPills = document.querySelectorAll('#txn-recurring-freq .type-pill');
    recFreqPills.forEach(btn => {
        btn.addEventListener('click', () => {
            recFreqPills.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            if (recMonthlySettings) {
                recMonthlySettings.classList.toggle('hidden', btn.dataset.freq !== 'monthly');
            }
        });
    });

    // Save
    document.getElementById('btn-save-transaction').addEventListener('click', () => {
        const amount = parseFloat(document.getElementById('txn-amount').value);
        if (!amount || amount <= 0) { import('./store.js').then(m => m.showToast(window.t('toast.invalidAmount'), 'error')); return; }

        const isRecurring = document.getElementById('txn-recurring-toggle')?.checked || false;
        const recurringFreq = isRecurring ? document.querySelector('#txn-recurring-freq .type-pill.active')?.dataset.freq : null;
        let specificDay = null;
        if (isRecurring && recurringFreq === 'monthly') {
            const sameDay = document.getElementById('txn-recurring-same-day')?.checked;
            if (!sameDay) {
                specificDay = parseInt(document.getElementById('txn-recurring-specific-day')?.value) || null;
            }
        }

        saveTransaction({
            id: editingTxnId,
            type: txnType,
            amount,
            currency: txnCurrency,
            category: selectedCat,
            accountId: selectedAccId || state.accounts[0]?.id || 'a1',
            note: document.getElementById('txn-note').value.trim(),
            date: document.getElementById('txn-date').value || today(),
            recurring: isRecurring ? { frequency: recurringFreq, specificDay } : null
        });
        closeModal('modal-transaction');
        renderDashboard();
        renderTransactions();
    });
}

function buildCatGrid(type = 'expense', preselected = null) {
    const grid = document.getElementById('cat-grid');
    const cats = type === 'income' ? CATEGORIES_INCOME : CATEGORIES_EXPENSE;
    selectedCat = preselected || cats[0].id;
    grid.innerHTML = cats.map(c => `
    <button class="cat-btn ${c.id === selectedCat ? 'active' : ''}" data-cat="${c.id}">
      <span class="cat-glyph">${glyphIcon(c.emoji)}</span>
      <span class="cat-name">${c.label}</span>
    </button>`).join('');
    grid.querySelectorAll('.cat-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedCat = btn.dataset.cat;
            grid.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });
}

function buildAccountChips(preselectedId = null) {
    const wrap = document.getElementById('txn-account-chips');
    const icons = { cash: '💵', savings: '🏦', credit: '💳', loan: '📋', usd: '🌐' };
    if (!state.accounts.length) { wrap.innerHTML = ''; return; }
    selectedAccId = preselectedId || state.accounts[0].id;
    wrap.innerHTML = state.accounts.map((a) => `
    <button class="acc-chip-sel ${a.id === selectedAccId ? 'active' : ''}" data-id="${a.id}" style="display:flex;align-items:center;gap:8px;">
      ${glyphIcon(icons[a.type] || '💰', a.id === selectedAccId, 'width:28px;height:28px;')} ${a.name}
    </button>`).join('');

    const updateBalanceHint = () => {
        const hintEl = document.getElementById('txn-account-balance-hint');
        const acc = state.accounts.find(a => a.id === selectedAccId);
        if (hintEl && acc) {
            hintEl.textContent = `Balance disponible: ${fmt(acc.balance, acc.currency)}`;
        }
    };

    updateBalanceHint(); // Initial

    wrap.querySelectorAll('.acc-chip-sel').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedAccId = btn.dataset.id;
            wrap.querySelectorAll('.acc-chip-sel').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            updateBalanceHint();
        });
    });
    import('./app.js').then(m => m.updateIcons());
}

function updateConversion() {
    const val = parseFloat(document.getElementById('txn-amount').value) || 0;
    const converted = txnCurrency === 'DOP' ? (val / state.USD_RATE).toFixed(2) : (val * state.USD_RATE).toFixed(2);
    const label = txnCurrency === 'DOP' ? `≈ $${converted} USD` : `≈ RD$${converted}`;
    document.getElementById('txn-amount-converted').textContent = label;
}

/* ── ACCOUNT MODAL ── */
function openAccountModal(accId = null) {
    editingAccountId = accId;
    document.getElementById('modal-account').classList.remove('hidden');

    // Set title
    document.getElementById('account-modal-title').textContent = accId ? window.t('modal.acc.editTitle') : window.t('modal.acc.title');

    // Reset or populate fields
    if (accId) {
        const acc = state.accounts.find(a => a.id === accId);
        if (acc) {
            document.getElementById('acc-name').value = acc.name || '';
            document.getElementById('acc-balance').value = acc.balance || 0;
            const bankSearch = document.getElementById('acc-bank-search');
            if (bankSearch) bankSearch.value = acc.bankId ? (cachedBanks?.find(b => b.id === acc.bankId)?.name || window.t('bank.detected')) : '';
            selectedAccType = acc.type || 'cash';
            selectedAccColor = acc.color || '#00D48B';
            selectedAccCurrency = acc.currency || 'DOP';
        }
    } else {
        document.getElementById('acc-name').value = '';
        document.getElementById('acc-balance').value = '';
        const bankSearch = document.getElementById('acc-bank-search');
        if (bankSearch) bankSearch.value = '';
        selectedAccType = 'cash';
        selectedAccColor = '#00D48B';
        selectedAccCurrency = 'DOP';
    }

    const results = document.getElementById('bank-search-results');
    if (results) results.classList.add('hidden');

    // Update UI pills & colors
    document.querySelectorAll('#acc-currency-pills .cur-pill').forEach(b => {
        b.classList.toggle('active', b.dataset.currency === selectedAccCurrency);
    });
    document.querySelectorAll('#acc-type-pills .type-pill').forEach(b => {
        b.classList.toggle('active', b.dataset.type === selectedAccType);
    });
    document.querySelectorAll('#acc-color-picker .color-dot').forEach(b => {
        b.classList.toggle('active', b.dataset.color.toUpperCase() === selectedAccColor.toUpperCase());
    });
}

function setupAccountModal() {
    document.getElementById('account-modal-close').addEventListener('click', closeModal.bind(null, 'modal-account'));
    document.getElementById('modal-account').addEventListener('click', e => { if (e.target.id === 'modal-account') closeModal('modal-account'); });
    document.querySelectorAll('#acc-type-pills .type-pill').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedAccType = btn.dataset.type;
            document.querySelectorAll('#acc-type-pills .type-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });
    document.querySelectorAll('#acc-color-picker .color-dot').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedAccColor = btn.dataset.color;
            document.querySelectorAll('#acc-color-picker .color-dot').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });
    // Currency pills
    document.querySelectorAll('#acc-currency-pills .cur-pill').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedAccCurrency = btn.dataset.currency;
            document.querySelectorAll('#acc-currency-pills .cur-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    document.getElementById('btn-save-account').addEventListener('click', async () => {
        const name = document.getElementById('acc-name').value.trim();
        const balance = document.getElementById('acc-balance').value;
        if (!name) { import('./store.js').then(m => m.showToast(window.t('toast.enterName'), 'error')); return; }

        let accountData = { name, type: selectedAccType, balance, currency: selectedAccCurrency, color: selectedAccColor };
        if (editingAccountId) accountData.id = editingAccountId;

        saveAccount(accountData);
        const { triggerSync } = await import('./sync.js');
        triggerSync('accounts');
        closeModal('modal-account');
        renderAccounts();
        renderDashboard();
    });
}

/* ── GOAL MODAL ── */
function openGoalModal() {
    document.getElementById('modal-goal').classList.remove('hidden');
    document.getElementById('goal-name').value = '';
    document.getElementById('goal-target').value = '';
    document.getElementById('goal-deadline').value = '';
    goalEmoji = '🎯';
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
}

function setupGoalModal() {
    document.getElementById('goal-modal-close').addEventListener('click', closeModal.bind(null, 'modal-goal'));
    document.getElementById('modal-goal').addEventListener('click', e => { if (e.target.id === 'modal-goal') closeModal('modal-goal'); });
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.getElementById('goal-name').value = btn.dataset.name;
            goalEmoji = btn.dataset.emoji;
            document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });
    document.getElementById('btn-save-goal').addEventListener('click', () => {
        const name = document.getElementById('goal-name').value.trim();
        const target = document.getElementById('goal-target').value;
        if (!name || !target) { import('./store.js').then(m => m.showToast(window.t('toast.fillFields'), 'error')); return; }
        saveGoal({ name, emoji: goalEmoji, target, deadline: document.getElementById('goal-deadline').value });
        closeModal('modal-goal'); renderGoals();
    });
}

/* ── PAYABLE MODAL ── */
function openPayableModal() {
    document.getElementById('modal-payable').classList.remove('hidden');
    payableType = 'payable';
    document.getElementById('payable-type-pay').classList.add('active');
    document.getElementById('payable-type-rec').classList.remove('active');
    ['payable-desc', 'payable-person', 'payable-amount', 'payable-due'].forEach(id => document.getElementById(id).value = '');
}

function setupPayableModal() {
    document.getElementById('payable-modal-close').addEventListener('click', closeModal.bind(null, 'modal-payable'));
    document.getElementById('modal-payable').addEventListener('click', e => { if (e.target.id === 'modal-payable') closeModal('modal-payable'); });
    document.getElementById('payable-type-pay').addEventListener('click', () => {
        payableType = 'payable';
        document.getElementById('payable-type-pay').classList.add('active');
        document.getElementById('payable-type-rec').classList.remove('active');
        document.querySelector('#modal-payable .modal-title').textContent = window.t('modal.pr.payable');
    });
    document.getElementById('payable-type-rec').addEventListener('click', () => {
        payableType = 'receivable';
        document.getElementById('payable-type-rec').classList.add('active');
        document.getElementById('payable-type-pay').classList.remove('active');
        document.querySelector('#modal-payable .modal-title').textContent = window.t('modal.pr.receivable');
    });
    document.getElementById('btn-save-payable').addEventListener('click', () => {
        const desc = document.getElementById('payable-desc').value.trim();
        const amount = document.getElementById('payable-amount').value;
        if (!desc || !amount) { import('./store.js').then(m => m.showToast(window.t('toast.fillFields'), 'error')); return; }
        savePayable({ type: payableType, desc, person: document.getElementById('payable-person').value, amount, due: document.getElementById('payable-due').value || today() });
        closeModal('modal-payable'); renderAccounts();
    });
}

/* ── PAYABLE PAYMENT MODAL ── */
let currentPayablePaymentId = null;

function openPayablePaymentModal(payableId) {
    currentPayablePaymentId = payableId;
    document.getElementById('modal-payable-payment').classList.remove('hidden');
    document.getElementById('payable-payment-amount').value = '';
    document.getElementById('payable-payment-date').value = today();

    const accSel = document.getElementById('payable-payment-account');
    accSel.innerHTML = state.accounts.map(a => `<option value="${a.id}">${a.name} (${fmt(a.balance, a.currency)})</option>`).join('');
}

function setupPayablePaymentModal() {
    document.getElementById('payable-payment-modal-close').addEventListener('click', closeModal.bind(null, 'modal-payable-payment'));
    document.getElementById('modal-payable-payment').addEventListener('click', e => { if (e.target.id === 'modal-payable-payment') closeModal('modal-payable-payment'); });

    document.getElementById('btn-save-payable-payment').addEventListener('click', async () => {
        const amount = document.getElementById('payable-payment-amount').value;
        const accountId = document.getElementById('payable-payment-account').value;
        const date = document.getElementById('payable-payment-date').value || today();

        if (!amount || amount <= 0) { import('./store.js').then(m => m.showToast(window.t('toast.invalidAmount'), 'error')); return; }

        const { savePayablePayment, renderPayableDetailCurrent } = await import('./accounts.js');
        savePayablePayment({ payableId: currentPayablePaymentId, accountId, amount, date });

        closeModal('modal-payable-payment');
        renderAccounts();
        if (typeof renderPayableDetailCurrent === 'function') renderPayableDetailCurrent();
        renderDashboard();
    });
}

/* ── TRANSFER MODAL ── */
function openTransferModal(fromAccId = null) {
    document.getElementById('modal-transfer').classList.remove('hidden');
    document.getElementById('transfer-amount').value = '';
    document.getElementById('transfer-note').value = '';
    document.getElementById('transfer-date').value = today();

    const fromSel = document.getElementById('transfer-from-account');
    const toSel = document.getElementById('transfer-to-account');

    const opts = state.accounts.map(a => `<option value="${a.id}">${a.name} (${fmt(a.balance, a.currency)})</option>`).join('');
    fromSel.innerHTML = opts;
    toSel.innerHTML = opts;

    if (fromAccId) fromSel.value = fromAccId;
    if (state.accounts.length > 1) {
        if (!fromAccId) fromSel.value = state.accounts[0].id;
        toSel.value = state.accounts.find(a => a.id !== fromSel.value)?.id || state.accounts[0].id;
    }
}

function setupTransferModal() {
    document.getElementById('transfer-modal-close').addEventListener('click', closeModal.bind(null, 'modal-transfer'));
    document.getElementById('modal-transfer').addEventListener('click', e => { if (e.target.id === 'modal-transfer') closeModal('modal-transfer'); });

    document.getElementById('btn-save-transfer').addEventListener('click', async () => {
        const amount = parseFloat(document.getElementById('transfer-amount').value);
        const fromId = document.getElementById('transfer-from-account').value;
        const toId = document.getElementById('transfer-to-account').value;
        const note = document.getElementById('transfer-note').value.trim();
        const date = document.getElementById('transfer-date').value || today();

        if (!amount || amount <= 0) { import('./store.js').then(m => m.showToast(window.t('toast.invalidAmount'), 'error')); return; }
        if (fromId === toId) { import('./store.js').then(m => m.showToast(window.t('toast.diffAccounts'), 'error')); return; }

        const { saveTransfer } = await import('./transactions.js');
        saveTransfer({ amount, fromId, toId, note, date });
        closeModal('modal-transfer');
        renderAccounts();
        renderDashboard();

        const { renderAccountDetailCurrent } = await import('./accounts.js');
        if (typeof renderAccountDetailCurrent === 'function') renderAccountDetailCurrent();
    });
}

/* ── Helpers ── */
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }
function setTodayDate() {
    const d = document.getElementById('txn-date');
    if (d) d.value = today();
}

/* ── BANK SEARCH DIRECTORY ── */
async function setupBankSearch() {
    const searchInput = document.getElementById('acc-bank-search');
    const resultsDiv = document.getElementById('bank-search-results');
    if (!searchInput || !resultsDiv) return;

    searchInput.addEventListener('input', async (e) => {
        const queryStr = e.target.value.trim().toLowerCase();
        if (queryStr.length < 2) {
            resultsDiv.innerHTML = '';
            resultsDiv.classList.add('hidden');
            return;
        }

        if (!cachedBanks) {
            try {
                const q = query(collection(db, 'banks_directory'), orderBy('name', 'asc'));
                const snap = await getDocs(q);
                cachedBanks = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            } catch (err) {
                console.warn('Banks directory not yet seeded or unreachable.', err);
                return;
            }
        }

        const filtered = cachedBanks.filter(b =>
            b.name.toLowerCase().includes(queryStr) ||
            b.country.toLowerCase().includes(queryStr)
        ).slice(0, 8);

        if (filtered.length > 0) {
            resultsDiv.innerHTML = filtered.map(b => `
                <div class="bank-result-item" data-id="${b.id}">
                    <img src="${b.logo_url}" class="bank-logo-sm" onerror="this.src='https://ui-avatars.com/api/?name=${encodeURIComponent(b.name)}&background=${b.brand_color.replace('#', '')}&color=fff'" />
                    <div class="bank-info">
                        <span class="bank-name-label">${b.name}</span>
                        <span class="bank-country-label">${b.country} · ${b.region}</span>
                    </div>
                </div>
            `).join('');
            resultsDiv.classList.remove('hidden');

            resultsDiv.querySelectorAll('.bank-result-item').forEach(item => {
                item.addEventListener('click', () => {
                    const bank = filtered.find(b => b.id === item.dataset.id);
                    selectBank(bank);
                });
            });
        } else {
            resultsDiv.innerHTML = `<div class="bank-result-item"><span class="bank-country-label">${window.t('bank.noResults')}</span></div>`;
            resultsDiv.classList.remove('hidden');
        }
    });

    // Close on click outside
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !resultsDiv.contains(e.target)) {
            resultsDiv.classList.add('hidden');
        }
    });
}

function selectBank(bank) {
    document.getElementById('acc-name').value = bank.name;
    document.getElementById('acc-bank-search').value = bank.name;
    document.getElementById('bank-search-results').classList.add('hidden');

    // Auto-assign color
    selectedAccColor = bank.brand_color;

    // Select type as 'savings' (default for banks)
    selectedAccType = 'savings';
    document.querySelectorAll('#acc-type-pills .type-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.type === 'savings');
    });

    // We can also try to match currency based on country, though usually the user chooses CURRENCY.
    if (bank.country === 'US') selectedAccCurrency = 'USD';
    else if (bank.region === 'Europe') selectedAccCurrency = 'EUR';
    else selectedAccCurrency = 'DOP';

    document.querySelectorAll('#acc-currency-pills .cur-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.currency === selectedAccCurrency);
    });

    // Update color picker UI if needed (add a new dot or highlight existing)
    // For now, we'll just store it in selectedAccColor which is used on save.
    // Bonus: add visual feedback that color was applied
    import('./store.js').then(m => m.showToast(window.t('toast.bankSelected').replace('{bank}', bank.name), 'success'));
}
