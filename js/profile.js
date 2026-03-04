/* ─── NOWMONEY — Profile Module ─── */
import { state, showToast, fmt } from './store.js';
import { signOutUser } from './auth.js';
import { calcVariableIncome } from './dashboard.js';

export function initProfile() {
    document.getElementById('btn-signout').addEventListener('click', () => {
        if (confirm(window.t('profile.confirmLogout'))) signOutUser();
    });

    document.getElementById('toggle-variable-income').addEventListener('change', e => {
        state.settings.variableIncome = e.target.checked;
        const details = document.getElementById('vi-details');
        const hint = document.getElementById('variable-income-hint');
        if (e.target.checked) {
            details.classList.remove('hidden');
            hint?.classList.remove('hidden');
            updateVariableIncomeStats();
        } else {
            details.classList.add('hidden');
            hint?.classList.add('hidden');
        }
    });

    document.getElementById('currency-select').addEventListener('change', e => {
        state.settings.currency = e.target.value;
        showToast(window.t('toast.currencyChanged').replace('{cur}', e.target.value));
    });

    // Restore settings state
    document.getElementById('toggle-variable-income').checked = state.settings.variableIncome;
    document.getElementById('currency-select').value = state.settings.currency;
    if (state.settings.variableIncome) {
        document.getElementById('vi-details').classList.remove('hidden');
        updateVariableIncomeStats();
    }
}

function updateVariableIncomeStats() {
    const { avg, weekly } = calcVariableIncome();
    const now = new Date();
    // Current month income
    const curInc = state.transactions.filter(t => {
        const d = new Date(t.date);
        return t.type === 'income' && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).reduce((s, t) => s + t.amount, 0);

    document.getElementById('vi-avg').textContent = `RD$${avg.toLocaleString('es-DO')}`;
    document.getElementById('vi-weekly').textContent = `RD$${weekly.toLocaleString('es-DO')}`;

    let trend = '—';
    if (avg > 0 && curInc > 0) {
        const diff = ((curInc - avg) / avg * 100).toFixed(1);
        trend = curInc >= avg ? `↑ +${diff}%` : `↓ ${diff}%`;
    }
    document.getElementById('vi-trend').textContent = trend;
    document.getElementById('vi-trend').style.color = curInc >= avg ? 'var(--accent)' : 'var(--danger)';

    // Also update dashboard hint
    const vi = document.getElementById('vi-text');
    if (vi) vi.textContent = window.t('dash.viHint').replace('{avg}', fmt(avg)).replace('{week}', fmt(weekly));
}
