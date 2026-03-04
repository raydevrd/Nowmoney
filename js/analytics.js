/* ─── NOWMONEY — Analytics Module ─── */
import { state, fmt, catById } from './store.js';

let lineChart = null;
let donutChart = null;
let barWeeklyChart = null;
let savingsLineChart = null;

// Shared Chart.js axis styles to avoid repetition
function chartScales(yTickCb) {
    const tickStyle = { color: 'rgba(0,0,0,0.5)', font: { family: 'Outfit' } };
    return {
        x: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: tickStyle },
        y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { ...tickStyle, callback: yTickCb } }
    };
}

export function initAnalytics() {
    document.getElementById('month-prev').addEventListener('click', () => {
        state.analytics.currentMonth.setMonth(state.analytics.currentMonth.getMonth() - 1);
        renderAnalytics();
    });
    document.getElementById('month-next').addEventListener('click', () => {
        state.analytics.currentMonth.setMonth(state.analytics.currentMonth.getMonth() + 1);
        renderAnalytics();
    });
    document.getElementById('btn-export-pdf').addEventListener('click', () => window.exportPDF());
    document.getElementById('btn-export-excel').addEventListener('click', () => window.exportExcel());

    // Period selector for savings trend
    document.getElementById('savings-period-select')?.addEventListener('change', () => {
        renderSavingsTrend();
    });
}

export function renderAnalytics() {
    const cur = state.analytics.currentMonth;
    const months = window.t('analytics.months').split(',');
    document.getElementById('month-label').textContent = `${months[cur.getMonth()]} ${cur.getFullYear()}`;

    const txns = state.transactions.filter(t => {
        const d = new Date(t.date); return d.getMonth() === cur.getMonth() && d.getFullYear() === cur.getFullYear();
    });
    const income = txns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = txns.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const saving = income - expense;
    document.getElementById('analytics-income').textContent = fmt(income);
    document.getElementById('analytics-expense').textContent = fmt(expense);
    document.getElementById('analytics-saving').textContent = fmt(saving);

    // Extra metrics
    renderAvgDailyExpense(txns, cur);
    renderDaysNoExpense(txns, cur);

    renderLineChart();
    renderDonutChart(txns);
    renderEntityDonutChart(txns);
    renderWeeklyBarChart(txns);
    renderSavingsTrend();
    renderTopExpenses(txns);
    renderViciosBadges(txns);
}

let entityDonutChart = null;

async function renderEntityDonutChart(txns) {
    const canvas = document.getElementById('entity-donut-chart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (entityDonutChart) { entityDonutChart.destroy(); }

    // 1. Fetch Banks Dir (using same cache logic as dashboard)
    let banksDir = [];
    try {
        const { cachedBanks } = await import('./modals.js');
        if (cachedBanks) {
            banksDir = cachedBanks;
        } else {
            const { db, collection, getDocs, query, orderBy } = await import('./firebase-config.js');
            const q = query(collection(db, 'banks_directory'), orderBy('name', 'asc'));
            const snap = await getDocs(q);
            banksDir = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            // Note: Ideally update cache in modals.js
        }
    } catch (err) { console.warn('Bank dir load failed for analytics', err); }

    // 2. Map expenses by bank (via accountId)
    const entityMap = {};
    const expenseTxns = txns.filter(t => t.type === 'expense');

    expenseTxns.forEach(t => {
        const acc = state.accounts.find(a => a.id === t.accountId);
        if (!acc) return;

        // Brand Matching logic
        const bankMatch = banksDir.find(b =>
            acc.name.toLowerCase().includes(b.name.toLowerCase()) ||
            b.name.toLowerCase().includes(acc.name.toLowerCase())
        );

        const entityName = bankMatch ? bankMatch.name : acc.name;
        const color = bankMatch ? bankMatch.brand_color : (acc.color || '#6C63FF');

        if (!entityMap[entityName]) {
            entityMap[entityName] = { amount: 0, color: color };
        }
        entityMap[entityName].amount += t.amount;
    });

    const sorted = Object.entries(entityMap).sort((a, b) => b[1].amount - a[1].amount).slice(0, 6);
    if (sorted.length === 0) {
        canvas.parentElement.parentElement.classList.add('hidden');
        return;
    }
    canvas.parentElement.parentElement.classList.remove('hidden');

    const labels = sorted.map(([name]) => name);
    const data = sorted.map(([, info]) => info.amount);
    const colors = sorted.map(([, info]) => info.color);

    entityDonutChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data,
                backgroundColor: colors,
                borderWidth: 0,
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '68%',
            plugins: { legend: { display: false } }
        }
    });

    // Custom Legend
    const total = data.reduce((s, v) => s + v, 0);
    const legendEl = document.getElementById('entity-chart-legend');
    if (legendEl) {
        legendEl.innerHTML = sorted.map(([name, info], i) => `
            <div class="legend-item">
                <span class="legend-dot" style="background:${info.color}"></span>
                <span>${name} ${total > 0 ? Math.round(info.amount / total * 100) : 0}%</span>
            </div>
        `).join('');
    }
}

function renderAvgDailyExpense(txns, cur) {
    const expenseTxns = txns.filter(t => t.type === 'expense');
    const total = expenseTxns.reduce((s, t) => s + t.amount, 0);
    const daysInMonth = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
    const avg = total / daysInMonth;
    const el = document.getElementById('avg-daily-expense');
    if (el) el.textContent = fmt(avg);
}

function renderDaysNoExpense(txns, cur) {
    const daysInMonth = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
    const daysWithExpense = new Set(
        txns.filter(t => t.type === 'expense').map(t => new Date(t.date).getDate())
    ).size;
    const daysWithout = daysInMonth - daysWithExpense;
    const el = document.getElementById('days-no-expense');
    if (el) el.textContent = window.t('analytics.daysWithoutExp').replace('{days}', daysWithout);
}

function renderLineChart() {
    const ctx = document.getElementById('line-chart').getContext('2d');
    if (lineChart) { lineChart.destroy(); }
    const now = new Date();
    const labels = [];
    const incomeData = [];
    const expenseData = [];
    const months = window.t('analytics.months').split(',');
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now); d.setMonth(d.getMonth() - i);
        labels.push(months[d.getMonth()]);
        const mo = state.transactions.filter(t => { const td = new Date(t.date); return td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear(); });
        incomeData.push(mo.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0));
        expenseData.push(mo.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0));
    }
    lineChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: window.t('export.income'), data: incomeData, borderColor: '#00D48B', backgroundColor: 'rgba(0,212,139,0.1)', tension: 0.4, fill: true, pointBackgroundColor: '#00D48B', pointRadius: 4 },
                { label: window.t('export.expense'), data: expenseData, borderColor: '#FF6B6B', backgroundColor: 'rgba(255,107,107,0.1)', tension: 0.4, fill: true, pointBackgroundColor: '#FF6B6B', pointRadius: 4 },
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: true,
            plugins: { legend: { labels: { color: 'rgba(0,0,0,0.55)', font: { family: 'Outfit', size: 12 } } } },
            scales: chartScales(v => `${(v / 1000).toFixed(0)}k`)
        }
    });
}

function renderDonutChart(txns) {
    const ctx = document.getElementById('donut-chart').getContext('2d');
    if (donutChart) { donutChart.destroy(); }
    const catMap = {};
    txns.filter(t => t.type === 'expense').forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + t.amount; });
    const sorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const colors = ['#00D48B', '#6C63FF', '#FF6B6B', '#FFB347', '#4CC9F0', '#FF90BB'];
    const labels = sorted.map(([id]) => catById(id).emoji + ' ' + catById(id).label);
    const data = sorted.map(([, v]) => v);

    donutChart = new Chart(ctx, {
        type: 'doughnut',
        data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0, hoverOffset: 6 }] },
        options: {
            responsive: true, maintainAspectRatio: false, cutout: '68%',
            plugins: { legend: { display: false } }
        }
    });

    const total = data.reduce((s, v) => s + v, 0);
    document.getElementById('chart-legend').innerHTML = sorted.map(([id, v], i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${colors[i]}"></span>
      <span>${catById(id).label} ${total > 0 ? Math.round(v / total * 100) : 0}%</span>
    </div>`).join('');
}

function renderWeeklyBarChart(txns) {
    const ctx = document.getElementById('weekly-bar-chart')?.getContext('2d');
    if (!ctx) return;
    if (barWeeklyChart) { barWeeklyChart.destroy(); }

    const days = window.t('analytics.days').split(',');
    const totals = [0, 0, 0, 0, 0, 0, 0];
    txns.filter(t => t.type === 'expense').forEach(t => {
        const day = new Date(t.date).getDay();
        totals[day] += t.amount;
    });

    barWeeklyChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: days,
            datasets: [{
                label: window.t('export.expense'),
                data: totals,
                backgroundColor: totals.map((v, i) => {
                    const max = Math.max(...totals);
                    return v === max ? 'rgba(255,107,107,0.9)' : 'rgba(108,99,255,0.5)';
                }),
                borderRadius: 8,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: true,
            plugins: { legend: { display: false } },
            scales: chartScales(v => `${(v / 1000).toFixed(0)}k`)
        }
    });
}

function renderSavingsTrend() {
    const ctx = document.getElementById('savings-trend-chart')?.getContext('2d');
    if (!ctx) return;
    if (savingsLineChart) { savingsLineChart.destroy(); }

    const periodEl = document.getElementById('savings-period-select');
    const months = parseInt(periodEl?.value || '6');
    const now = new Date();
    const labels = [];
    const savingPcts = [];
    const monthNames = window.t('analytics.months').split(',');

    for (let i = months - 1; i >= 0; i--) {
        const d = new Date(now); d.setMonth(d.getMonth() - i);
        labels.push(monthNames[d.getMonth()]);
        const mo = state.transactions.filter(t => {
            const td = new Date(t.date);
            return td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear();
        });
        const inc = mo.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
        const exp = mo.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
        const pct = inc > 0 ? Math.round(((inc - exp) / inc) * 100) : 0;
        savingPcts.push(pct);
    }

    savingsLineChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: window.t('analytics.savingPct'),
                data: savingPcts,
                borderColor: '#00D48B',
                backgroundColor: 'rgba(0,212,139,0.08)',
                tension: 0.4, fill: true,
                pointBackgroundColor: savingPcts.map(p => p >= 0 ? '#00D48B' : '#FF6B6B'),
                pointRadius: 5,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: true,
            plugins: { legend: { display: false } },
            scales: chartScales(v => `${v}%`)
        }
    });
}

function renderViciosBadges(txns) {
    const el = document.getElementById('vicios-list');
    if (!el) return;

    // Count frequency (number of transactions) per category
    const catFreq = {};
    txns.filter(t => t.type === 'expense').forEach(t => {
        catFreq[t.category] = (catFreq[t.category] || { count: 0, total: 0 });
        catFreq[t.category].count++;
        catFreq[t.category].total += t.amount;
    });

    const sorted = Object.entries(catFreq).sort((a, b) => b[1].count - a[1].count).slice(0, 3);
    if (!sorted.length) { el.innerHTML = `<p style="color:var(--text-3);font-size:13px">${window.t('analytics.noData')}</p>`; return; }

    el.innerHTML = sorted.map(([id, { count, total }], i) => {
        const cat = catById(id);
        const medal = ['🥇', '🥈', '🥉'][i];
        return `<div class="vicio-badge">
            <span class="vicio-emoji">${cat.emoji}</span>
            <div class="vicio-info">
                <p class="vicio-name">${medal} ${cat.label}</p>
                <p class="vicio-desc">${count} ${window.t('analytics.expenses')} · ${fmt(total)}</p>
            </div>
        </div>`;
    }).join('');
}

function renderTopExpenses(txns) {
    const expenses = txns.filter(t => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 5);
    const wrap = document.getElementById('top-expenses');
    wrap.innerHTML = expenses.length
        ? expenses.map(t => {
            const cat = catById(t.category);
            const d = new Date(t.date).toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });
            return `<div class="txn-item">
          <div class="txn-icon">${cat.emoji}</div>
          <div class="txn-info"><p class="txn-name">${t.note || cat.label}</p>
            <div class="txn-meta"><span class="txn-cat">${cat.label}</span><span class="txn-date">${d}</span></div>
          </div>
          <span class="txn-amount expense">-${fmt(t.amount, t.currency)}</span>
        </div>`;
        }).join('')
        : `<div class="txn-empty">${window.t('analytics.noExpenses')}</div>`;
}
