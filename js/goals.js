/* ─── NOWMONEY — Goals & Gamification Module ─── */
import { state, fmt, showToast } from './store.js';
import { txnHTML } from './dashboard.js';

let currentDetailGoalId = null;

const CIRCUMFERENCE_G = 2 * Math.PI * 26; // r=26 for goal rings

const BADGE_DEFS = [
  { id: 'first_txn', emoji: '🎉', key: 'badge.firstTxn', earned: true },
  { id: 'week_streak', emoji: '🔥', key: 'badge.streak', earned: false },
  { id: 'saver', emoji: '💰', key: 'badge.saver', earned: true },
  { id: 'no_debt', emoji: '✅', key: 'badge.noDebt', earned: false },
  { id: 'analyst', emoji: '📊', key: 'badge.analyst', earned: false },
  { id: 'budget_pro', emoji: '🏆', key: 'badge.budgetPro', earned: false },
  { id: 'remesa', emoji: '💸', key: 'badge.remesa', earned: false },
  { id: 'christmas', emoji: '🎄', key: 'badge.christmas', earned: false },
];
const BADGES = BADGE_DEFS.map(b => ({ ...b, get label() { return window.t(b.key); } }));

export function initGoals() {
  document.getElementById('btn-add-goal').addEventListener('click', () => window.openGoalModal());
  document.getElementById('topbar-add-goal')?.addEventListener('click', () => window.openGoalModal());

  document.getElementById('goal-detail-back')?.addEventListener('click', () => window.navigateTo('statistics', 'right'));
  document.getElementById('topbar-goal-detail-back')?.addEventListener('click', () => window.navigateTo('statistics', 'right'));

  document.getElementById('btn-goal-detail-add')?.addEventListener('click', () => {
    if (currentDetailGoalId) window.addToGoal(currentDetailGoalId);
  });
}

export function renderGoals() {
  renderGoalsList();
  renderChallenges();
  renderBadges();
  updateProfileStreaks();
}

function renderGoalsList() {
  const wrap = document.getElementById('goals-list');
  wrap.innerHTML = state.goals.map(g => {
    const pct = Math.min(Math.round((g.saved / g.target) * 100), 100);
    const done = g.saved >= g.target;
    const r = 26;
    const circ = 2 * Math.PI * r;
    const offset = circ - (pct / 100) * circ;
    const dlLabel = g.deadline ? new Date(g.deadline).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    return `<div class="goal-card glass-card" data-id="${g.id}" style="cursor: pointer;">
      <div class="goal-header">
        <div class="goal-title">
          <span class="goal-emoji">${g.emoji || '🎯'}</span>
          <div>
            <p class="goal-name">${g.name}</p>
            ${dlLabel ? `<p class="goal-deadline">${window.t('goals.due')}${dlLabel}</p>` : ''}
          </div>
        </div>
        <div class="goal-ring-wrap">
          <svg class="goal-ring" viewBox="0 0 60 60" width="60" height="60">
            <circle class="goal-ring-bg"   cx="30" cy="30" r="${r}" stroke-width="5"/>
            <circle class="goal-ring-fill ${done ? 'done' : ''}" cx="30" cy="30" r="${r}" stroke-width="5"
              stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
          </svg>
          <span class="goal-ring-pct">${pct}%</span>
        </div>
      </div>
      <div class="goal-amounts">
        <span class="goal-saved">${fmt(g.saved)}</span>
        <span class="goal-target">${window.t('export.colTarget')}: ${fmt(g.target)}</span>
      </div>
      <div class="goal-progress"><div class="goal-fill ${done ? 'done' : ''}" style="width:${pct}%"></div></div>
      ${done ? `<span class="goal-done-badge">${window.t('goals.done')}</span>` : ''}
    </div>`;
  }).join('') || `<div class="txn-empty">${window.t('goals.empty')}</div>`;

  wrap.querySelectorAll('.goal-card').forEach(el => {
    el.addEventListener('click', () => {
      openGoalDetail(el.dataset.id);
    });
  });

  // Add-to-goal prompt
  window.addToGoal = async (id) => {
    const amt = prompt(window.t('goals.promptAmt'));
    const n = parseFloat(amt);
    if (!isNaN(n) && n > 0) {
      const g = state.goals.find(x => x.id === id);
      if (g) {
        // Determine account to deduct from or track (defaulting to first cash account)
        const sourceAcc = state.accounts.find(a => a.type === 'cash') || state.accounts[0];
        const accId = sourceAcc ? sourceAcc.id : 'a1';

        // Save transaction explicitly tied to goal
        const { saveTransaction } = await import('./transactions.js');
        saveTransaction({
          id: null,
          type: 'expense',
          amount: n,
          currency: 'DOP',
          category: 'savings',
          accountId: accId,
          note: window.t('goals.txNote') + g.name,
          date: new Date().toISOString().split('T')[0],
          goalId: g.id // Custom relationship
        });

        g.saved = Math.min(g.saved + n, g.target);
        renderGoalsList();
        if (currentDetailGoalId === id) renderGoalDetailCurrent();
        showToast('✅ ' + window.t('toast.goalSaved'));
      }
    }
  };
}

function openGoalDetail(id) {
  currentDetailGoalId = id;
  renderGoalDetailCurrent();
  window.navigateTo('goal-detail', 'left');
}

export function renderGoalDetailCurrent() {
  if (!currentDetailGoalId) return;
  const g = state.goals.find(a => a.id === currentDetailGoalId);
  if (!g) return;
  // Guard: avoid division-by-zero if target was never set
  if (!g.target || g.target <= 0) g.target = 1;

  document.getElementById('d-goal-detail-title').textContent = g.name;
  document.getElementById('goal-detail-title').textContent = g.name;

  const pct = Math.min(Math.round((g.saved / g.target) * 100), 100);
  const done = g.saved >= g.target;
  const r = 26;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  const dlLabel = g.deadline ? new Date(g.deadline).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  const hero = document.getElementById('goal-detail-hero');
  hero.innerHTML = `
      <div class="goal-header" style="pointer-events: none;">
        <div class="goal-title">
          <span class="goal-emoji" style="font-size:32px;">${g.emoji || '🎯'}</span>
          <div>
            <p class="goal-name" style="font-size:18px;">${g.name}</p>
            ${dlLabel ? `<p class="goal-deadline">${window.t('goals.due')}${dlLabel}</p>` : ''}
          </div>
        </div>
        <div class="goal-ring-wrap" style="transform: scale(1.2); margin-right:8px;">
          <svg class="goal-ring" viewBox="0 0 60 60" width="60" height="60">
            <circle class="goal-ring-bg" cx="30" cy="30" r="${r}" stroke-width="5"/>
            <circle class="goal-ring-fill ${done ? 'done' : ''}" cx="30" cy="30" r="${r}" stroke-width="5" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
          </svg>
          <span class="goal-ring-pct">${pct}%</span>
        </div>
      </div>
      <div class="goal-amounts" style="margin-top:20px; font-size: 16px;">
        <span class="goal-saved" style="font-size: 24px; color: var(--text-1);">${fmt(g.saved)} <span style="font-size:14px; color:var(--text-3); font-weight:normal;">${window.t('goals.savedText')}</span></span>
        <span class="goal-target" style="font-size:16px;">${window.t('export.colTarget')}: ${fmt(g.target)}</span>
      </div>
      <div class="goal-progress" style="margin-top:16px; height:8px;"><div class="goal-fill ${done ? 'done' : ''}" style="width:${pct}%"></div></div>
    `;

  const wrap = document.getElementById('goal-detail-transactions');
  const txns = state.transactions
    .filter(t => t.goalId === currentDetailGoalId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 100); // Performance: render at most 100 items

  wrap.innerHTML = txns.length
    ? txns.map(t => txnHTML(t)).join('')
    : `<div class="txn-empty">${window.t('goals.noTxns')}</div>`;
}

export function saveGoal({ name, emoji, target, deadline }) {
  const id = 'goal_' + Date.now();
  state.goals.push({ id, name, emoji: emoji || '🎯', target: parseFloat(target) || 0, saved: 0, deadline });
  showToast('✅ Meta creada');
}

function renderChallenges() {
  const wrap = document.getElementById('challenges-list');
  wrap.innerHTML = state.challenges.map(c => {
    const pct = Math.round((c.progress / c.target) * 100);
    return `<div class="challenge-card">
      <div class="challenge-header">
        <p class="challenge-title">${c.title}</p>
        ${c.type === 'weekly' ? `<span class="challenge-streak">🔥 ${c.progress}/${c.target} ${window.t('challenge.days')}</span>` : ''}
      </div>
      <div class="challenge-progress"><div class="challenge-fill" style="width:${pct}%"></div></div>
      <p class="challenge-meta">${c.type === 'weekly' ? window.t('challenge.weekly') : window.t('challenge.monthly')} · ${pct}% ${window.t('challenge.completed')}</p>
    </div>`;
  }).join('') || `<div class="txn-empty">${window.t('challenge.empty')}</div>`;
}

function renderBadges() {
  const wrap = document.getElementById('badges-grid');
  // Dynamic badge checks
  const b = BADGES.map(bad => {
    let earned = bad.earned;
    if (bad.id === 'first_txn' && state.transactions.length > 0) earned = true;
    if (bad.id === 'saver' && state.goals.some(g => g.saved >= g.target)) earned = true;
    if (bad.id === 'analyst' && state.transactions.length >= 30) earned = true;

    let labelKey = 'badge.firstTxn';
    if (bad.id === 'week_streak') labelKey = 'badge.streak';
    else if (bad.id === 'saver') labelKey = 'badge.saver';
    else if (bad.id === 'no_debt') labelKey = 'badge.noDebt';
    else if (bad.id === 'analyst') labelKey = 'badge.analyst';
    else if (bad.id === 'budget_pro') labelKey = 'badge.budgetPro';
    else if (bad.id === 'remesa') labelKey = 'badge.remesa';
    else if (bad.id === 'christmas') labelKey = 'badge.christmas';

    return { ...bad, earned, label: window.t(labelKey) };
  });
  wrap.innerHTML = b.map(bad => `
    <div class="badge-item">
      <div class="badge-icon ${bad.earned ? 'earned' : 'locked'}">${bad.emoji}</div>
      <span class="badge-label">${bad.label}</span>
    </div>`).join('');
}

function updateProfileStreaks() {
  // Count consecutive days with at least one transaction
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const ds = d.toISOString().split('T')[0];
    if (state.transactions.some(t => t.date === ds)) streak++;
    else break;
  }
  const el = document.getElementById('pstat-streak');
  if (el) el.textContent = streak;
}
