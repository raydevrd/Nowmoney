import { state, fmt, ACC_TYPES, CURRENCIES, toMainCurrency, showToast, getContrastYIQ, glyphIcon } from './store.js';
import { txnHTML } from './dashboard.js';

let currentDetailAccId = null;

export function initAccounts() {
    const handleAdd = () => window.openAccountModal();
    document.getElementById('btn-add-account')?.addEventListener('click', handleAdd);
    document.getElementById('btn-add-account-fab')?.addEventListener('click', handleAdd);

    document.getElementById('btn-add-payable').addEventListener('click', () => {
        window.openPayableModal();
    });

    document.getElementById('acc-detail-back')?.addEventListener('click', () => window.navigateTo('accounts', 'right'));
    document.getElementById('topbar-acc-detail-back')?.addEventListener('click', () => window.navigateTo('accounts', 'right'));

    document.getElementById('payable-detail-back')?.addEventListener('click', () => window.navigateTo('accounts', 'right'));
    document.getElementById('topbar-payable-detail-back')?.addEventListener('click', () => window.navigateTo('accounts', 'right'));

    document.getElementById('topbar-acc-detail-edit')?.addEventListener('click', () => {
        window.openAccountModal(currentDetailAccId);
    });
    document.getElementById('btn-acc-detail-edit')?.addEventListener('click', () => {
        window.openAccountModal(currentDetailAccId);
    });

    document.getElementById('btn-acc-detail-expense')?.addEventListener('click', () => {
        window.openTransactionModal('expense', null, currentDetailAccId);
    });
    document.getElementById('btn-acc-detail-income')?.addEventListener('click', () => {
        window.openTransactionModal('income', null, currentDetailAccId);
    });
    document.getElementById('btn-acc-detail-transfer')?.addEventListener('click', () => {
        if (window.openTransferModal) window.openTransferModal(currentDetailAccId);
    });
}

export function renderAccounts() {
    renderNetWorth();
    renderAccountsList();
    renderPayablesList();
    renderCapitalDonut();
    updateProfileStats();
}

function renderNetWorth() {
    let assets = 0;
    let debts = 0;

    state.accounts.forEach(a => {
        const cfg = ACC_TYPES[a.type] || ACC_TYPES.cash;
        const valInDOP = toMainCurrency(Math.abs(a.balance), a.currency || 'DOP');
        if (cfg.debt) {
            debts += valInDOP;
        } else {
            if (a.balance >= 0) assets += valInDOP;
            else debts += valInDOP;
        }
    });

    const net = assets - debts;
    document.getElementById('net-worth-amount').textContent = fmt(net);
    document.getElementById('total-assets').textContent = fmt(assets);
    document.getElementById('total-debts').textContent = fmt(debts);
}

let dashboardDonut = null;

async function renderCapitalDonut() {
    const canvas = document.getElementById('dashboard-donut-chart');
    if (!canvas) return;

    // 1. Group accounts by institution/bank
    const groups = {};
    const { toMainCurrency } = await import('./store.js');
    const { db, collection, getDocs, query, orderBy } = await import('./firebase-config.js');

    // Use cached banks from modals or fetch if needed
    let banksDir = [];
    try {
        const { cachedBanks } = await import('./modals.js');
        if (cachedBanks) {
            banksDir = cachedBanks;
        } else {
            const q = query(collection(db, 'banks_directory'), orderBy('name', 'asc'));
            const snap = await getDocs(q);
            banksDir = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        }
    } catch (err) { console.warn('Could not fetch banks for donut', err); }

    state.accounts.forEach(acc => {
        if (acc.type === 'loan' || acc.type === 'credit') return;

        // Try to match account to a bank in directory by name
        const bankMatch = banksDir.find(b => acc.name.toLowerCase().includes(b.name.toLowerCase()) || b.name.toLowerCase().includes(acc.name.toLowerCase()));

        const groupKey = bankMatch ? bankMatch.name : (acc.type === 'cash' ? window.t('accs.typeCashLabel') : window.t('chart.others'));
        if (!groups[groupKey]) {
            groups[groupKey] = {
                balance: 0,
                color: bankMatch ? bankMatch.brand_color : (acc.type === 'cash' ? '#00D48B' : '#6C63FF'),
                textColor: bankMatch ? bankMatch.text_color : '#FFFFFF',
                logo: bankMatch ? bankMatch.logo_url : null
            };
        }
        groups[groupKey].balance += toMainCurrency(acc.balance, acc.currency);
    });

    const sortedGroups = Object.keys(groups)
        .map(key => ({ name: key, ...groups[key] }))
        .sort((a, b) => b.balance - a.balance);

    if (sortedGroups.length === 0) {
        canvas.parentElement.classList.add('hidden');
        return;
    }
    canvas.parentElement.classList.remove('hidden');

    // 2. Prepare Data
    const top3 = sortedGroups.slice(0, 3);
    const others = sortedGroups.slice(3);
    const othersBalance = others.reduce((sum, g) => sum + g.balance, 0);

    const labels = top3.map(g => g.name);
    const dataValues = top3.map(g => g.balance);
    const bgColors = top3.map(g => g.color);

    if (othersBalance > 0) {
        labels.push(window.t('chart.others'));
        dataValues.push(othersBalance);
        bgColors.push('#E9ECEF');
    }

    // 3. Render Chart
    if (dashboardDonut) dashboardDonut.destroy();

    dashboardDonut = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: dataValues,
                backgroundColor: bgColors,
                borderWidth: 0,
                hoverOffset: 4,
                cutout: '75%'
            }]
        },
        options: {
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            const val = context.raw;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const pct = Math.round((val / total) * 100);
                            return ` ${context.label}: ${fmt(val)} (${pct}%)`;
                        }
                    }
                }
            },
            maintainAspectRatio: false
        }
    });

    // 4. Update Central Logo
    const topBank = sortedGroups[0];
    const centerWrap = document.getElementById('donut-center-logo');

    if (topBank && topBank.logo) {
        centerWrap.innerHTML = `<img src="${topBank.logo}" class="donut-logo-img" alt="Logo" />`;
    } else {
        centerWrap.innerHTML = glyphIcon('💰', true, `color:${topBank?.color || 'var(--accent)'}`);
    }

    // 5. Render Custom Legend
    const legendWrap = document.getElementById('dashboard-donut-legend');
    if (legendWrap) {
        legendWrap.innerHTML = labels.map((label, i) => `
            <div class="legend-item">
                <span class="legend-dot" style="background:${bgColors[i]}"></span>
                <span>${label}</span>
            </div>
        `).join('');
    }
}

function renderAccountsList() {
    const wrap = document.getElementById('accounts-list');
    wrap.innerHTML = state.accounts.map(acc => {
        const cfg = ACC_TYPES[acc.type] || ACC_TYPES.cash;
        const neg = acc.balance < 0 || cfg.debt;
        const currency = acc.currency || 'DOP';
        const curObj = CURRENCIES.find(c => c.id === currency) || CURRENCIES[0];

        // Custom style if brand color is present (detect if it's not a default one)
        const hasBrandColor = acc.color && acc.color !== '#00D48B' && acc.color !== '#6C63FF' && acc.color !== '#FFC107' && acc.color !== '#FF5722';
        const bgColor = acc.color || 'var(--surface)';
        const textColor = hasBrandColor ? getContrastYIQ(acc.color) : 'var(--text-1)';
        const subTextColor = hasBrandColor ? (textColor === '#FFFFFF' ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)') : 'var(--text-2)';
        const borderStyle = hasBrandColor ? `background:${bgColor}; color:${textColor}; border:none; box-shadow: 0 4px 12px ${bgColor}44;` : `border-left-color:${acc.color || 'var(--accent)'};`;

        // Icon color matches text color for better contrast
        const iconStyle = hasBrandColor ? `color:${textColor}; border-color:rgba(255,255,255,0.2); background:rgba(255,255,255,0.1);` : '';

        return `
        <div class="account-card premium-bank" style="${borderStyle} cursor:pointer;" data-id="${acc.id}">
            <span class="acc-icon">${glyphIcon(cfg.icon, false, iconStyle)}</span>
            <div class="acc-info">
                <p class="acc-name" style="color:inherit">${acc.name}</p>
                <p class="acc-type" style="color:${subTextColor}">${cfg.label} · <span class="acc-cur-tag">${curObj.symbol}</span></p>
                ${!hasBrandColor ? `<span class="acc-badge ${cfg.debt ? 'debt' : 'active'}">${cfg.debt ? window.t('acc.debt') : window.t('acc.active')}</span>` : ''}
            </div>
            <div style="text-align:right">
                <p class="acc-bal ${neg && !hasBrandColor ? 'negative' : ''}" style="color:inherit">${fmt(acc.balance, currency)}</p>
                ${state.settings.convertToMain && currency !== 'DOP' ?
                `<p class="acc-converted" style="color:${subTextColor}">≈ ${fmt(toMainCurrency(acc.balance, currency))}</p>` : ''}
            </div>
        </div>`;
    }).join('') || `<div class="txn-empty">${window.t('dash.noAccs')}</div>`;

    wrap.querySelectorAll('.account-card').forEach(el => {
        el.addEventListener('click', () => {
            openAccountDetail(el.dataset.id);
        });
    });
}

export function openAccountDetail(id) {
    currentDetailAccId = id;
    renderAccountDetailCurrent();
    window.navigateTo('account-detail', 'left');
}

export function renderAccountDetailCurrent() {
    if (!currentDetailAccId) return;
    const acc = state.accounts.find(a => a.id === currentDetailAccId);
    if (!acc) return;

    document.getElementById('d-acc-detail-title').textContent = acc.name;
    document.getElementById('acc-detail-title').textContent = acc.name;

    const cfg = ACC_TYPES[acc.type] || ACC_TYPES.cash;
    document.getElementById('acc-detail-type').textContent = cfg.label;

    const currency = acc.currency || 'DOP';
    const neg = acc.balance < 0 || cfg.debt;
    const balEl = document.getElementById('acc-detail-bal');
    balEl.textContent = fmt(acc.balance, currency);
    balEl.className = `acc-bal${neg ? ' negative' : ''}`;

    document.getElementById('acc-detail-hero').style.borderLeftColor = acc.color || 'var(--accent)';

    const conv = document.getElementById('acc-detail-converted');
    if (state.settings.convertToMain && currency !== 'DOP') {
        conv.textContent = `≈ ${fmt(toMainCurrency(acc.balance, currency))} `;
        conv.classList.remove('hidden');
    } else {
        conv.classList.add('hidden');
    }

    const wrap = document.getElementById('account-detail-transactions');
    const txns = state.transactions
        .filter(t => t.accountId === currentDetailAccId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 100);

    wrap.innerHTML = txns.length
        ? txns.map(t => txnHTML(t)).join('')
        : `<div class="txn-empty">${window.t('acc.noTxns')}</div>`;

    wrap.querySelectorAll('.txn-item').forEach(el => {
        el.addEventListener('click', () => {
            const tId = el.dataset.id;
            const txn = state.transactions.find(t => t.id === tId);
            if (txn) window.openTransactionModal(txn.type, txn);
        });
    });
}

function renderPayablesList() {
    const wrap = document.getElementById('payables-list');
    wrap.innerHTML = state.payables.map(p => {
        const typeCls = p.type === 'payable' ? 'pay' : 'rec';
        const typeLabel = p.type === 'payable' ? window.t('acc.payable') : window.t('acc.receivable');
        const statusClass = p.paid ? 'paid' : '';
        const paidAmount = p.payments ? p.payments.reduce((sum, pay) => sum + pay.amount, 0) : 0;

        return `<div class="payable-item ${statusClass}" data-id="${p.id}" style="cursor: pointer;">
      <span class="payable-type-badge ${typeCls}">${typeLabel}</span>
      <div class="payable-info">
        <p class="payable-desc" style="${p.paid ? 'text-decoration:line-through;opacity:0.5' : ''}">${p.desc}</p>
        <p class="payable-person">${p.person}</p>
        <p class="payable-due">📅 ${new Date(p.due).toLocaleDateString('es-DO', { day: 'numeric', month: 'short' })}</p>
      </div>
      <div style="text-align: right;">
        <span class="payable-amount" style="color:${p.type === 'payable' ? 'var(--danger)' : 'var(--accent)'}">${fmt(p.amount)}</span>
        <p style="font-size: 11px; color: var(--text-3); margin-top: 4px;">${window.t('acc.paid')}${fmt(paidAmount)}</p>
      </div>
    </div>`;
    }).join('') || `<div class="txn-empty">${window.t('acc.noPayables')}</div>`;

    wrap.querySelectorAll('.payable-item').forEach(el => {
        el.addEventListener('click', () => {
            currentDetailPayableId = el.dataset.id;
            renderPayableDetailCurrent();
            window.navigateTo('payable-detail', 'left');
        });
    });
}

export function saveAccount({ id, name, type, balance, currency, color }) {
    if (id) {
        let acc = state.accounts.find(a => a.id === id);
        if (acc) {
            acc.name = name;
            acc.type = type;
            acc.balance = parseFloat(balance) || 0;
            acc.currency = currency || 'DOP';
            acc.color = color;
        }
    } else {
        const newId = 'acc_' + Date.now();
        state.accounts.push({
            id: newId,
            name,
            type,
            balance: parseFloat(balance) || 0,
            currency: currency || 'DOP',
            color,
        });
    }
    showToast('✅ ' + window.t('toast.accSaved'));
}

export function savePayable({ type, desc, person, amount, due }) {
    const id = 'pay_' + Date.now();
    state.payables.push({ id, type, desc, person, amount: parseFloat(amount) || 0, due, paid: false, payments: [] });
    showToast('✅ ' + window.t('toast.saved'));
}

let currentDetailPayableId = null;

export function renderPayableDetailCurrent() {
    if (!currentDetailPayableId) return;
    const p = state.payables.find(x => x.id === currentDetailPayableId);
    if (!p) return;

    document.getElementById('d-payable-detail-title').textContent = p.desc;
    document.getElementById('payable-detail-title').textContent = p.desc;

    const paidAmount = p.payments ? p.payments.reduce((sum, pay) => sum + pay.amount, 0) : 0;
    const remaining = Math.max(0, p.amount - paidAmount);
    const pct = p.amount > 0 ? Math.min(100, Math.round((paidAmount / p.amount) * 100)) : 0;

    const color = p.type === 'payable' ? 'var(--danger)' : 'var(--accent)';
    const typeLabel = p.type === 'payable' ? window.t('acc.payableTo') : window.t('acc.receivableFrom');

    document.getElementById('payable-detail-hero').innerHTML = `
      <div class="hero-top">
        <div>
          <p class="hero-label">${typeLabel} ${p.person}</p>
          <h2 class="hero-balance" style="color: ${color}">${fmt(p.amount)}</h2>
        </div>
      </div>
      <div class="hero-bottom" style="margin-top: 16px;">
        <div style="display: flex; justify-content: space-between; font-size: 13px; color: var(--text-2); margin-bottom: 6px;">
            <span>${window.t('acc.amountPaid')}: ${fmt(paidAmount)}</span>
            <span>${window.t('acc.amountRemaining')}: ${fmt(remaining)}</span>
        </div>
        <div class="goal-progress-bar">
          <div class="goal-progress-fill" style="width: ${pct}%; background: ${p.type === 'payable' ? 'var(--accent)' : color};"></div>
        </div>
        <div style="margin-top: 12px; font-size: 12px; color: var(--text-3);">
            ${window.t('acc.due')}: ${new Date(p.due).toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' })}
        </div>
      </div>
    `;

    const wrap = document.getElementById('payable-detail-transactions');
    if (p.payments && p.payments.length > 0) {
        wrap.innerHTML = p.payments.sort((a, b) => new Date(b.date) - new Date(a.date)).map(pay => {
            const acc = state.accounts.find(a => a.id === pay.accountId);
            const d = new Date(pay.date).toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });
            return `<div class="txn-item">
                <div class="txn-icon">${glyphIcon('💸')}</div>
                <div class="txn-info">
                    <p class="txn-name">${window.t('acc.payment')}</p>
                    <div class="txn-meta"><span class="txn-cat">${acc ? acc.name : window.t('acc.account')}</span><span class="txn-date">${d}</span></div>
                </div>
                <span class="txn-amount income">${fmt(pay.amount)}</span>
            </div>`;
        }).join('');
    } else {
        wrap.innerHTML = `<div class="txn-empty">${window.t('acc.noPayments')}</div>`;
    }

    document.getElementById('btn-payable-detail-add').onclick = () => {
        if (window.openPayablePaymentModal) window.openPayablePaymentModal(currentDetailPayableId);
    };
}

export function savePayablePayment({ payableId, accountId, amount, date }) {
    const p = state.payables.find(x => x.id === payableId);
    const acc = state.accounts.find(a => a.id === accountId);

    if (!p || !acc) return;

    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) return;

    if (!p.payments) p.payments = [];
    p.payments.push({ id: 'pmt_' + Date.now(), accountId, amount: amt, date });

    const paidAmount = p.payments.reduce((sum, pay) => sum + pay.amount, 0);
    if (paidAmount >= p.amount) {
        p.paid = true;
    }

    const delta = p.type === 'payable' ? -amt : amt;
    acc.balance += delta;

    showToast('✅ ' + window.t('toast.paymentOk'));
    import('./sync.js').then(m => {
        m.triggerSync('payables');
        m.triggerSync('accounts');
    });
}

function updateProfileStats() {
    document.getElementById('pstat-txns').textContent = state.transactions.length;
    document.getElementById('pstat-goals').textContent = state.goals.filter(g => g.saved < g.target).length;
}
