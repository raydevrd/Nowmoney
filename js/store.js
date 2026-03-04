/* ─── NOWMONEY — Global State & Helpers ─── */

// In-memory store (synced with Firestore)
export const state = {
    user: null,
    accounts: [],
    transactions: [],
    budgets: [],
    goals: [],
    payables: [],
    recurringPayments: [],
    challenges: [],
    settings: {
        currency: 'DOP',
        variableIncome: false,
        notifications: {
            enabled: true,
            time: '20:00',
            frequency: 'daily' // 'daily' | 'weekdays' | 'weekends'
        },
        budgetViewMode: 'list', // 'list' | 'icons'
        exchangeRateMode: 'manual',
        convertToMain: false,
        usdRate: 60,
        eurRate: 65,
        // Extended currency rates (RD$ per 1 unit of foreign currency)
        rates: {
            USD: 60,
            EUR: 65,
            GBP: 76,
            CHF: 67,
            JPY: 0.41,
            CAD: 44,
            BRL: 12,
            MXN: 3.5,
            COP: 0.015,
            ARS: 0.07,
        },
        darkMode: false,
    },
    analytics: { currentMonth: new Date() },
    USD_RATE: 60,
    EUR_RATE: 65,
};

/* ── Currency helper ── */
export function fmt(amount, currency) {
    const curCode = currency || state.settings?.currency || 'DOP';
    const abs = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';
    const curObj = CURRENCIES.find(c => c.id === curCode);
    const symbol = curObj ? curObj.symbol : curCode;

    // Use es-DO as base for RD$, en-US for $, etc.
    const locale = (curCode === 'USD' || curCode === 'CAD') ? 'en-US'
        : (curCode === 'EUR' || curCode === 'CHF' || curCode === 'GBP') ? 'de-DE'
            : 'es-DO';

    return `${sign}${symbol}${abs.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Contrast helper: returns #FFFFFF or #000000 based on hex color */
export function getContrastYIQ(hexcolor) {
    if (!hexcolor) return '#000000';
    hexcolor = hexcolor.replace("#", "");
    const r = parseInt(hexcolor.substr(0, 2), 16);
    const g = parseInt(hexcolor.substr(2, 2), 16);
    const b = parseInt(hexcolor.substr(4, 2), 16);
    const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
    return (yiq >= 128) ? '#000000' : '#FFFFFF';
}

/** Convert any amount to the system main currency (DOP by default) */
export function toMainCurrency(amount, currency = 'DOP') {
    if (currency === 'DOP') return amount;
    const rates = state.settings.rates || {};
    const rate = rates[currency] ?? state.USD_RATE; // fallback to USD rate
    return amount * rate;
}

export function dopToUsd(amount) { return amount / state.USD_RATE; }
export function usdToDop(amount) { return amount * state.USD_RATE; }
export function dopToEur(amount) { return amount / state.EUR_RATE; }
export function eurToDop(amount) { return amount * state.EUR_RATE; }

/* ── Date helpers ── */
export function today() {
    const d = new Date();
    return d.toISOString().split('T')[0];
}
export function greeting() {
    const h = new Date().getHours();
    if (h < 12) return window.t('dash.goodMorning');
    if (h < 18) return window.t('dash.goodAfternoon');
    return window.t('dash.goodEvening');
}

/* ── Toast ── */
let toastTimer;
export function showToast(msg, type = 'success') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast ${type}`;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

/* ── Categories ── */
export const CATEGORIES_EXPENSE = [
    { id: 'food', emoji: '🍔' },
    { id: 'rent', emoji: '🏠' },
    { id: 'transport', emoji: '🚌' },
    { id: 'entertainment', emoji: '🎉' },
    { id: 'health', emoji: '💊' },
    { id: 'education', emoji: '📚' },
    { id: 'clothes', emoji: '👔' },
    { id: 'netflix', emoji: '🎬' },
    { id: 'spotify', emoji: '🎵' },
    { id: 'amazon', emoji: '📦' },
    { id: 'gym', emoji: '🏋️' },
    { id: 'internet', emoji: '🌐' },
    { id: 'mobile', emoji: '📱' },
    { id: 'utilities', emoji: '💧' },
    { id: 'other_exp', emoji: '💸' },
].map(c => ({ ...c, get label() { return window.t('cat.' + c.id); } }));

export const CATEGORIES_INCOME = [
    { id: 'salary', emoji: '💼' },
    { id: 'freelance', emoji: '💻' },
    { id: 'gift', emoji: '🎁' },
    { id: 'random', emoji: '🎲' },
    { id: 'sale', emoji: '🏷️' },
    { id: 'remesa', emoji: '🌍' },
    { id: 'investment', emoji: '📈' },
    { id: 'savings', emoji: '🏦' },
    { id: 'other_inc', emoji: '💰' },
].map(c => ({ ...c, get label() { return window.t('cat.' + c.id); } }));

export function catById(id) {
    const c = CATEGORIES_EXPENSE.find(c => c.id === id) || CATEGORIES_INCOME.find(c => c.id === id);
    return c || { id: 'unknown', emoji: '❔', get label() { return window.t('cat.unknown'); } };
}

/* ── Account type config ── */
export const ACC_TYPES = {
    cash: { get label() { return window.t('accs.typeCashLabel'); }, icon: '💵', debt: false },
    savings: { get label() { return window.t('accs.typeSavingsLabel'); }, icon: '🏦', debt: false },
    checking: { get label() { return window.t('accs.typeCheckingLabel'); }, icon: '🏛️', debt: false },
    credit: { get label() { return window.t('accs.typeCreditLabel'); }, icon: '💳', debt: true },
    loan: { get label() { return window.t('accs.typeLoanLabel'); }, icon: '📋', debt: true },
    investment: { get label() { return window.t('accs.typeInvLabel'); }, icon: '📈', debt: false },
    mortgage: { get label() { return window.t('accs.typeMortLabel'); }, icon: '🏠', debt: true },
};

/* ── Currency display names ── */
export const CURRENCIES = [
    { id: 'DOP', label: 'RD$ — Peso Dom.', symbol: 'RD$' },
    { id: 'USD', label: '$ — Dólar USD', symbol: '$' },
    { id: 'EUR', label: '€ — Euro', symbol: '€' },
    { id: 'GBP', label: '£ — Libra Esterlina', symbol: '£' },
    { id: 'CHF', label: 'CHF — Franco Suizo', symbol: 'CHF' },
    { id: 'JPY', label: '¥ — Yen Japonés', symbol: '¥' },
    { id: 'CAD', label: 'C$ — Dólar Canadiense', symbol: 'C$' },
    { id: 'BRL', label: 'R$ — Real Brasileño', symbol: 'R$' },
    { id: 'MXN', label: 'MX$ — Peso Mexicano', symbol: 'MX$' },
    { id: 'COP', label: 'COP$ — Peso Colombiano', symbol: 'COP$' },
    { id: 'ARS', label: 'AR$ — Peso Argentino', symbol: 'AR$' },
];

/* ── Glyph Icon System ── */
export const EMOJI_MAP = {
    '💰': 'wallet',
    '📊': 'pie-chart',
    '🏦': 'landmark',
    '💳': 'credit-card',
    '💵': 'banknote',
    '📋': 'sticky-note',
    '🌐': 'globe',
    '🎯': 'target',
    '🏠': 'home',
    '⚙️': 'settings',
    '⚠️': 'alert-triangle',
    '📅': 'calendar',
    '📉': 'trending-down',
    '🎄': 'trees',
    '📚': 'book',
    '✈️': 'plane',
    '💸': 'send',
    '🆘': 'life-buoy',
    '💻': 'monitor',
    '🛒': 'shopping-cart',
    '🍔': 'utensils',
    '🚗': 'car',
    '💊': 'pill',
    '🎮': 'gamepad',
    '🎬': 'clapperboard',
    '👕': 'shirt',
    '🚌': 'bus',
    '🎉': 'party-popper',
    '👔': 'shirt',
    '🎵': 'music',
    '📦': 'package',
    '🏋️': 'dumbbell',
    '📱': 'smartphone',
    '💧': 'droplets',
    '💼': 'briefcase',
    '🎁': 'gift',
    '🎲': 'dices',
    '🏷️': 'tag',
    '🌍': 'globe-2',
    '📈': 'trending-up',
    '📉': 'trending-down',
    '❔': 'help-circle',
    '＋': 'plus',
    '−': 'minus',
    '⇄': 'replace',
    '⇄': 'repeat',
    '🏛️': 'building-2',
    '🏠': 'home'
};

export function getIcon(emoji) {
    return EMOJI_MAP[emoji] || 'circle';
}

export function glyphIcon(emoji, active = false, extraStyle = '') {
    const icon = getIcon(emoji);
    return `<div class="glyph-icon-circle ${active ? 'active' : ''}" style="${extraStyle}"><i data-lucide="${icon}"></i></div>`;
}

