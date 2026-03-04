/* ─── NOWMONEY — Dashboard Module ─── */
import { state, fmt, catById, getContrastYIQ, getIcon, glyphIcon } from './store.js';

const CIRCUMFERENCE = 2 * Math.PI * 16; // r=16

export function initDashboard() {
    const handleExpense = () => window.openTransactionModal('expense');
    const handleIncome = () => window.openTransactionModal('income');

    document.getElementById('btn-add-expense')?.addEventListener('click', handleExpense);
    document.getElementById('btn-add-expense-fab')?.addEventListener('click', handleExpense);
    document.getElementById('btn-add-income')?.addEventListener('click', handleIncome);
    document.getElementById('btn-add-income-fab')?.addEventListener('click', handleIncome);
    document.getElementById('link-budgets').addEventListener('click', () => {
        window.openBudgetsModal();
    });
    // Topbar add-txn button
    document.getElementById('topbar-add-txn')?.addEventListener('click', handleExpense);
    document.getElementById('topbar-add-account')?.addEventListener('click', () => {
        document.getElementById('btn-add-account-fab')?.click();
    });
    document.getElementById('topbar-add-goal')?.addEventListener('click', () => {
        document.getElementById('btn-add-goal')?.click();
    });
    // Topbar avatar -> profile
    document.getElementById('topbar-avatar-btn')?.addEventListener('click', () => window.navigateTo('profile'));
    document.getElementById('link-goals')?.addEventListener('click', () => window.navigateTo('statistics'));
}

export function renderDashboard() {
    renderAccountChips();
    renderHeroBalance();
    renderAlertsDashboard();
    renderBudgetBars();
    renderGoalsGrid();
    import('./app.js').then(m => m.updateIcons());
    renderRecentTransactions();
    renderVariableIncomeHint();
    renderDesktopStats();
}



function renderAccountChips() {
    const wrap = document.getElementById('accounts-chips');
    if (!state.accounts.length) { wrap.innerHTML = `<div class="txn-empty">${window.t('dash.noAccs')}</div>`; return; }
    wrap.innerHTML = state.accounts.map(acc => {
        const isDOP = acc.currency !== 'USD';
        const bal = fmt(acc.balance, acc.currency);
        const neg = acc.balance < 0 ? 'negative' : '';
        const icons = { cash: '💵', savings: '🏦', credit: '💳', loan: '📋', usd: '🌐' };


        // Actually store.js is already imported at the top.

        const hasBrandColor = acc.color && acc.color !== '#00D48B' && acc.color !== '#6C63FF' && acc.color !== '#FFC107' && acc.color !== '#FF5722';
        const bgColor = acc.color || 'var(--surface)';
        const textColor = hasBrandColor ? getContrastYIQ(acc.color) : 'var(--text-1)';
        const subTextColor = hasBrandColor ? (textColor === '#FFFFFF' ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)') : 'var(--text-3)';
        const borderStyle = hasBrandColor ? `background:${bgColor}; color:${textColor}; border:none; box-shadow: 0 2px 8px ${bgColor}33;` : '';

        // Same logic as in accounts.js for icon colors
        const iconStyle = hasBrandColor ? `color:${textColor}; border-color:rgba(255,255,255,0.2); background:rgba(255,255,255,0.1);` : '';

        return `<div class="account-chip" data-id="${acc.id}" style="${borderStyle}">
      <span class="chip-icon">${glyphIcon(icons[acc.type] || '💰', false, iconStyle)}</span>
      <div class="chip-info">
        <p class="chip-name" style="color:inherit">${acc.name}</p>
        <p class="chip-bal ${neg && !hasBrandColor ? 'negative' : ''}" style="color:inherit">${bal}</p>
      </div>
    </div>`;
    }).join('');

    // Add click event to account chips to navigate to account detail
    wrap.querySelectorAll('.account-chip').forEach(el => {
        el.addEventListener('click', async () => {
            const accId = el.dataset.id;
            const { openAccountDetail } = await import('./accounts.js');
            openAccountDetail(accId);
        });
    });
}

function renderHeroBalance() {
    // Sum all DOP accounts (convert USD at rate)
    const total = state.accounts.reduce((sum, acc) => {
        if (acc.type === 'loan' || acc.type === 'credit') return sum; // exclude debts from "available"
        const dop = acc.currency === 'USD' ? acc.balance * state.USD_RATE
            : acc.currency === 'EUR' ? acc.balance * state.EUR_RATE
                : acc.balance;
        return sum + dop;
    }, 0);
    const balanceEl = document.getElementById('total-balance');
    if (balanceEl) balanceEl.textContent = fmt(total);
}

function renderBudgetBars() {
    const wrap = document.getElementById('budget-bars');
    if (!state.budgets.length) {
        wrap.innerHTML = `<p style="color:var(--text-3);font-size:13px;padding:8px 0">${window.t('dash.noBudgets')}</p>`;
        return;
    }

    const now = new Date();
    const mode = state.settings.budgetViewMode || 'list';

    if (mode === 'icons') {
        wrap.className = 'budget-grid';
        wrap.innerHTML = state.budgets.map(b => {
            const cat = catById(b.category);
            const spent = state.transactions.filter(t => {
                const d = new Date(t.date);
                return t.type === 'expense' && t.category === b.category &&
                    d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            }).reduce((s, t) => s + t.amount, 0);

            const pct = Math.min(Math.round((spent / b.limit) * 100), 120); // allow slight overflow visuals
            const displayPct = Math.min(pct, 100);
            const r = 26; // Smaller radius
            const circ = 2 * Math.PI * r;
            const offset = circ - (displayPct / 100) * circ;
            const cls = pct >= 100 ? 'danger' : pct >= 75 ? 'warning' : '';

            return `
            <div class="budget-ring-card">
              <div class="budget-ring-container">
                <svg class="budget-ring-svg" viewBox="0 0 64 64" width="60" height="60">
                  <circle class="budget-ring-bg" cx="32" cy="32" r="${r}" />
                  <circle class="budget-ring-fill ${cls}" cx="32" cy="32" r="${r}" 
                    stroke-dasharray="${circ}" stroke-dashoffset="${offset}" />
                </svg>
                <div class="budget-ring-glyph"><i data-lucide="${getIcon(cat.emoji)}"></i></div>
              </div>
              <span class="budget-ring-pct">${pct}%</span>
            </div>`;
        }).join('');
    } else {
        wrap.className = 'budget-bars-list'; // Remove grid class
        wrap.innerHTML = state.budgets.slice(0, 4).map(b => {
            const cat = catById(b.category);
            const spent = state.transactions.filter(t => {
                const d = new Date(t.date);
                return t.type === 'expense' && t.category === b.category &&
                    d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            }).reduce((s, t) => s + t.amount, 0);
            const pct = Math.min((spent / b.limit) * 100, 100);
            const cls = pct >= 100 ? 'danger' : pct >= 75 ? 'warning' : '';
            return `<div class="budget-bar-item">
          <div class="budget-bar-header">
            <span class="budget-cat" style="display:flex;align-items:center;gap:8px;">${glyphIcon(cat.emoji, false, 'width:28px;height:28px;')} ${cat.label}</span>
            <span class="budget-amounts">${fmt(spent)} / ${fmt(b.limit)}</span>
          </div>
          <div class="budget-track"><div class="budget-fill ${cls}" style="width:${pct}%"></div></div>
        </div>`;
        }).join('');
    }
}

function renderRecentTransactions() {
    const wrap = document.getElementById('recent-transactions');
    const recent = [...state.transactions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
    wrap.innerHTML = recent.length ? recent.map(t => txnHTML(t)).join('') : `<div class="txn-empty">${window.t('dash.noRecentTxns')}</div>`;

    // Add click listeners for editing
    wrap.querySelectorAll('.txn-item').forEach(el => {
        el.addEventListener('click', () => {
            const id = el.dataset.id;
            const txn = state.transactions.find(t => t.id === id);
            if (txn) window.openTransactionModal(txn.type, txn);
        });
    });
}

function renderVariableIncomeHint() {
    if (!state.settings.variableIncome) return;
    const hint = document.getElementById('variable-income-hint');
    const { avg, weekly } = calcVariableIncome();
    if (avg > 0) {
        document.getElementById('vi-text').textContent = window.t('dash.viHint').replace('{avg}', fmt(avg)).replace('{week}', fmt(weekly));
        hint.classList.remove('hidden');
    }
}

export function txnHTML(t) {
    const cat = catById(t.category);
    const sign = t.type === 'income' ? '+' : '-';
    const cls = t.type === 'income' ? 'income' : 'expense';
    const d = new Date(t.date);
    const dateStr = d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });

    let modifiedStr = '';
    if (t.modifiedAt) {
        const md = new Date(t.modifiedAt);
        modifiedStr = `<span style="font-size: 10px; color: var(--text-3); font-style: italic; margin-left: 4px;">${window.t('dash.edited').replace('{date}', md.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' }))}</span>`;
    }

    return `<div class="txn-item fade-in" data-id="${t.id}">
    <div class="txn-icon" style="background:none;">${glyphIcon(cat.emoji)}</div>
    <div class="txn-info">
      <p class="txn-name">${t.note || cat.label}</p>
      <div class="txn-meta">
        <span class="txn-cat">${cat.label}</span>
        <span class="txn-date">${dateStr}${modifiedStr}</span>
      </div>
    </div>
    <span class="txn-amount ${cls}">${sign}${fmt(t.amount, t.currency)}</span>
  </div>`;
}

export function calcVariableIncome() {
    const now = new Date();
    let total = 0; let months = 0;
    for (let i = 1; i <= 3; i++) {
        const mo = new Date(now); mo.setMonth(mo.getMonth() - i);
        const inc = state.transactions.filter(t => {
            const d = new Date(t.date);
            return t.type === 'income' && d.getMonth() === mo.getMonth() && d.getFullYear() === mo.getFullYear();
        }).reduce((s, t) => s + t.amount, 0);
        if (inc > 0) { total += inc; months++; }
    }
    const avg = months > 0 ? total / months : 0;
    const weekly = avg / 4.33;
    return { avg: Math.round(avg), weekly: Math.round(weekly) };
}

function renderDesktopStats() {
    const now = new Date();
    // Total available balance (excluding debts)
    const total = state.accounts.reduce((sum, acc) => {
        if (acc.type === 'loan' || acc.type === 'credit') return sum;
        const dop = acc.currency === 'USD' ? acc.balance * state.USD_RATE
            : acc.currency === 'EUR' ? acc.balance * state.EUR_RATE
                : acc.balance;
        return sum + dop;
    }, 0);
    // Monthly income & expense
    const monthTxns = state.transactions.filter(t => {
        const d = new Date(t.date);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
    const monthIncome = monthTxns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const monthExpense = monthTxns.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const savingPct = monthIncome > 0 ? Math.round(((monthIncome - monthExpense) / monthIncome) * 100) : 0;

    const el = (id) => document.getElementById(id);
    if (el('dstat-balance')) el('dstat-balance').textContent = fmt(total);
    if (el('dstat-income')) el('dstat-income').textContent = fmt(monthIncome);
    if (el('dstat-expense')) el('dstat-expense').textContent = fmt(monthExpense);
    if (el('dstat-saving')) el('dstat-saving').textContent = `${Math.max(0, savingPct)}%`;
}

function renderAlertsDashboard() {
    const alertsWrap = document.getElementById('alerts-dashboard');
    const alertsList = document.getElementById('alerts-list');
    if (!alertsWrap || !alertsList) return;

    const alerts = [];
    const todayStr = state.transactions.length ? new Date().toISOString().split('T')[0] : '';
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    // 1. Low Balance Alerts (< 1000 RD$)
    state.accounts.forEach(acc => {
        const balDOP = acc.currency === 'USD' ? acc.balance * state.USD_RATE : (acc.currency === 'EUR' ? acc.balance * state.EUR_RATE : acc.balance);
        if (balDOP < 1000 && acc.type !== 'loan' && acc.type !== 'credit') {
            alerts.push({ type: 'warning', icon: '⚠️', text: window.t('dash.alertLowBal').replace('{acc}', acc.name).replace('{bal}', fmt(acc.balance, acc.currency)) });
        }
    });

    // 2. Pending Payables (Today/Tomorrow)
    state.payables.forEach(p => {
        if (!p.paid && (p.due === todayStr || p.due === tomorrowStr)) {
            const alertText = p.type === 'payable'
                ? (p.due === todayStr ? window.t('dash.alertPayToday') : window.t('dash.alertPayTom'))
                : (p.due === todayStr ? window.t('dash.alertRecToday') : window.t('dash.alertRecTom'));
            alerts.push({ type: 'danger', icon: '📅', text: alertText.replace('{desc}', p.desc).replace('{amt}', fmt(p.amount)) });
        }
    });

    // 3. Budget Alerts (> 80%)
    const now = new Date();
    state.budgets.forEach(b => {
        const spent = state.transactions.filter(t => {
            const d = new Date(t.date);
            return t.type === 'expense' && t.category === b.category &&
                d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }).reduce((s, t) => s + t.amount, 0);

        const pct = spent / b.limit;
        if (pct >= 0.8) {
            const cat = catById(b.category);
            alerts.push({ type: pct >= 1 ? 'danger' : 'warning', icon: '📉', text: window.t('dash.alertBudget').replace('{cat}', cat.label).replace('{pct}', Math.round(pct * 100)).replace('{spent}', fmt(spent)).replace('{limit}', fmt(b.limit)) });
        }
    });

    if (alerts.length > 0) {
        alertsWrap.classList.remove('hidden');
        alertsList.innerHTML = alerts.map(a => `
            <div class="alert-item alert-${a.type}" style="display:flex; align-items:center; gap:10px; font-size:13px; color:var(--text-1); margin-bottom:8px;">
                ${glyphIcon(a.icon, a.type === 'danger')}
                <span>${a.text}</span>
            </div>
        `).join('');
    } else {
        alertsWrap.classList.add('hidden');
    }
}

function renderGoalsGrid() {
    const wrap = document.getElementById('goals-grid');
    if (!wrap) return;
    if (!state.goals.length) {
        wrap.innerHTML = `<p style="color:var(--text-3);font-size:13px;padding:8px 0">${window.t('dash.noGoals')}</p>`;
        return;
    }

    wrap.innerHTML = state.goals.slice(0, 5).map(g => {
        const pct = Math.min(Math.round((g.saved / g.target) * 100), 100);
        const r = 26;
        const circ = 2 * Math.PI * r;
        const offset = circ - (pct / 100) * circ;
        const cls = pct >= 100 ? 'success' : '';

        return `
        <div class="budget-ring-card goal-ring-click" data-id="${g.id}" style="cursor:pointer;">
          <div class="budget-ring-container">
            <svg class="budget-ring-svg" viewBox="0 0 64 64" width="60" height="60">
              <circle class="budget-ring-bg" cx="32" cy="32" r="${r}" />
              <circle class="budget-ring-fill ${cls}" cx="32" cy="32" r="${r}" 
                stroke-dasharray="${circ}" stroke-dashoffset="${offset}" />
            </svg>
            <div class="budget-ring-glyph"><i data-lucide="${getIcon(g.emoji || '🎯')}"></i></div>
          </div>
          <span class="budget-ring-pct">${pct}%</span>
          <span style="font-size:10px; color:var(--text-3); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; width:60px; text-align:center;">${g.name}</span>
        </div>`;
    }).join('');

    wrap.querySelectorAll('.goal-ring-click').forEach(el => {
        el.addEventListener('click', async () => {
            const { openGoalDetail } = await import('./goals.js');
            openGoalDetail(el.dataset.id);
        });
    });
}
