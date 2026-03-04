/* ─── NOWMONEY — Settings Module ─── */
import { state, showToast } from './store.js';
import { setViewMode, getViewModePref } from './device-mode.js';
import { renderAccounts } from './accounts.js';
import { renderDashboard } from './dashboard.js';
import { messaging, getToken, db, doc, setDoc } from './firebase-config.js';

const EXCHANGE_API = 'https://open.er-api.com/v6/latest/USD';

export async function initSettings() {
    // Load persisted settings into UI
    loadSettingsToUI();

    // Language Toggle
    const languageSelect = document.getElementById('language-select');
    if (languageSelect) {
        languageSelect.addEventListener('change', (e) => {
            window.I18N.setLang(e.target.value);
            // Optionally triggering a render if some JS generated text needs an update
            renderAccounts();
            renderDashboard();
        });
    }

    // Exchange rate mode toggle
    document.getElementById('rate-mode-manual').addEventListener('click', () => setRateMode('manual'));
    document.getElementById('rate-mode-auto').addEventListener('click', () => setRateMode('auto'));

    // Fetch live rates button
    document.getElementById('btn-fetch-rates').addEventListener('click', fetchExchangeRates);

    // Save rates button
    document.getElementById('btn-save-rates').addEventListener('click', saveRates);

    // Convert to main currency toggle
    document.getElementById('toggle-convert-main').addEventListener('change', (e) => {
        state.settings.convertToMain = e.target.checked;
        saveSettingsToState();
        renderAccounts();
        renderDashboard();
    });

    // View mode pills
    const viewPills = document.getElementById('view-mode-pills');
    if (viewPills) {
        // Set active state from saved pref
        const pref = getViewModePref();
        viewPills.querySelectorAll('.cur-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === pref);
        });
        viewPills.addEventListener('click', (e) => {
            const btn = e.target.closest('.cur-pill');
            if (!btn || !btn.dataset.mode) return;
            setViewMode(btn.dataset.mode);
        });
    }

    // Budget View Mode
    const budgetViewSelect = document.getElementById('budget-view-select');
    if (budgetViewSelect) {
        budgetViewSelect.addEventListener('change', (e) => {
            state.settings.budgetViewMode = e.target.value;
            saveSettingsToState();
            renderDashboard(); // Re-render to show changes
        });
    }

    // Notifications Preferences
    const toggleNotif = document.getElementById('toggle-notif');
    const notifAdvanced = document.getElementById('notif-advanced-settings');
    const notifTime = document.getElementById('notif-time');
    const notifFreq = document.getElementById('notif-frequency');

    if (toggleNotif) {
        toggleNotif.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            state.settings.notifications.enabled = enabled;
            if (notifAdvanced) notifAdvanced.classList.toggle('hidden', !enabled);

            // If turning on, ask for permissions explicitly if not granted
            if (enabled) {
                if (!('Notification' in window)) {
                    showToast(window.t('toast.noPush'), 'error');
                    toggleNotif.checked = false;
                    state.settings.notifications.enabled = false;
                    if (notifAdvanced) notifAdvanced.classList.toggle('hidden', true);
                } else if (Notification.permission !== 'granted') {
                    try {
                        const permission = await Notification.requestPermission();
                        if (permission !== 'granted') {
                            showToast(window.t('toast.pushDenied'), 'error');
                            toggleNotif.checked = false;
                            state.settings.notifications.enabled = false;
                            if (notifAdvanced) notifAdvanced.classList.toggle('hidden', true);
                        } else {
                            showToast('✅ ' + window.t('toast.pushOn'));
                            subscribeUserToPush();
                        }
                    } catch (err) {
                        console.error('Error requesting notification permission:', err);
                    }
                } else {
                    subscribeUserToPush();
                }
            }
            saveSettingsToState();
        });
    }

    async function subscribeUserToPush() {
        if (!('serviceWorker' in navigator)) return;

        try {
            const reg = await navigator.serviceWorker.ready;

            // 1. Get FCM Token from Firebase
            const currentToken = await getToken(messaging, {
                vapidKey: 'BIAaOoSMdibEdu3xvmNAv7_0su4qrrQW5n026RTCGwjm-6E-BLcvcfHK1ACDBS0-Q8BNe0yrB9LYItFZbwObENY',
                serviceWorkerRegistration: reg
            });

            if (currentToken) {
                console.log('FCM Token retrieved:', currentToken);

                // 2. Save token to user profile
                if (state.user) {
                    const userRef = doc(db, 'users', state.user.uid);
                    await setDoc(userRef, {
                        fcmToken: currentToken,
                        notifTime: state.settings.notifications?.time || '20:00',
                        notifTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone
                    }, { merge: true });
                    console.log('FCM token saved to Firestore');
                }
            } else {
                console.warn('No registration token available. Request permission to generate one.');
            }

            // Show a test notification to the user right away
            setTimeout(() => {
                reg.showNotification('Nowmoney 💰', {
                    body: window.t('settings.pushTest'),
                    icon: '/icons/icon-192x192.png',
                    badge: '/icons/badge.png',
                    vibrate: [200, 100, 200, 100, 200], // WhatsApp-like double vibration
                    data: { url: '/?action=new_transaction' } // Open app directly
                });
            }, 3000);
        } catch (e) {
            console.error('Error in Push subscription: ', e);
            showToast(window.t('toast.pushErr'), 'error');
        }
    }

    if (notifTime) {
        notifTime.addEventListener('change', (e) => {
            state.settings.notifications.time = e.target.value;
            saveSettingsToState();
            if (state.settings.notifications.enabled) scheduleNotification();
        });
    }

    if (notifFreq) {
        notifFreq.addEventListener('change', (e) => {
            state.settings.notifications.frequency = e.target.value;
            saveSettingsToState();
            if (state.settings.notifications.enabled) scheduleNotification();
        });
    }

    // Schedule on startup if notifications are enabled
    if (state.settings.notifications?.enabled && Notification.permission === 'granted') {
        scheduleNotification();
    }

    // Dark Mode Toggle
    const toggleDark = document.getElementById('toggle-dark-mode');
    if (toggleDark) {
        toggleDark.addEventListener('change', (e) => {
            state.settings.darkMode = e.target.checked;
            document.documentElement.classList.toggle('dark', e.target.checked);
            saveSettingsToState();
        });
    }
}

function loadSettingsToUI() {
    const s = state.settings;

    // Language
    const languageSelect = document.getElementById('language-select');
    if (languageSelect) {
        languageSelect.value = window.I18N.lang || 'es';
    }

    // Exchange rate mode
    setRateMode(s.exchangeRateMode || 'manual', false);

    // Rate values
    const usdEl = document.getElementById('rate-usd');
    const eurEl = document.getElementById('rate-eur');
    if (usdEl) usdEl.value = s.usdRate || state.USD_RATE;
    if (eurEl) eurEl.value = s.eurRate || state.EUR_RATE;

    // Convert toggle
    const toggleConvert = document.getElementById('toggle-convert-main');
    if (toggleConvert) toggleConvert.checked = !!s.convertToMain;

    // Budget View mode
    const budgetViewSelect = document.getElementById('budget-view-select');
    if (budgetViewSelect) budgetViewSelect.value = s.budgetViewMode || 'list';

    // Notifications
    const toggleNotif = document.getElementById('toggle-notif');
    const notifAdvanced = document.getElementById('notif-advanced-settings');
    const notifTime = document.getElementById('notif-time');
    const notifFreq = document.getElementById('notif-frequency');

    if (s.notifications) {
        if (toggleNotif) toggleNotif.checked = !!s.notifications.enabled;
        if (notifAdvanced) notifAdvanced.classList.toggle('hidden', !s.notifications.enabled);
        if (notifTime && s.notifications.time) notifTime.value = s.notifications.time;
        if (notifFreq && s.notifications.frequency) notifFreq.value = s.notifications.frequency;
    }

    // Dark Mode UI state
    const toggleDark = document.getElementById('toggle-dark-mode');
    if (toggleDark) {
        toggleDark.checked = !!s.darkMode;
        document.documentElement.classList.toggle('dark', !!s.darkMode);
    }
}

function setRateMode(mode, updateState = true) {
    const isManual = mode === 'manual';
    document.getElementById('rates-manual').classList.toggle('hidden', !isManual);
    document.getElementById('rates-auto').classList.toggle('hidden', isManual);
    document.getElementById('rate-mode-manual').classList.toggle('active', isManual);
    document.getElementById('rate-mode-auto').classList.toggle('active', !isManual);

    if (updateState) {
        state.settings.exchangeRateMode = mode;
        saveSettingsToState();
    }
}

async function fetchExchangeRates() {
    const btn = document.getElementById('btn-fetch-rates');
    const label = document.getElementById('rates-auto-label');
    btn.disabled = true;
    btn.textContent = '⏳ ' + window.t('settings.btnFetching');
    try {
        const res = await fetch(EXCHANGE_API);
        const data = await res.json();
        if (data.result !== 'success') throw new Error('API error');

        // API returns rates relative to USD
        const dop = data.rates.DOP;
        const eur = data.rates.EUR;
        // USD→DOP: 1 USD = dop DOP
        // EUR→DOP: 1 EUR = (dop / eur) DOP
        const usdRate = parseFloat(dop.toFixed(2));
        const eurRate = parseFloat((dop / eur).toFixed(2));

        state.USD_RATE = usdRate;
        state.EUR_RATE = eurRate;
        state.settings.usdRate = usdRate;
        state.settings.eurRate = eurRate;

        label.textContent = `✅ ` + window.t('settings.ratesLabel').replace('{usd}', usdRate).replace('{eur}', eurRate);
        showToast('✅ ' + window.t('toast.ratesUpdated').replace('{rate}', usdRate));
        saveSettingsToState();
        renderAccounts();
        renderDashboard();
    } catch (err) {
        console.error('Exchange rate fetch failed:', err);
        label.textContent = '⚠️ ' + window.t('settings.ratesLabelErr');
        showToast(window.t('toast.ratesErr'), 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '🔄 ' + window.t('settings.btnUpdate');
    }
}

function saveRates() {
    const usdVal = parseFloat(document.getElementById('rate-usd').value);
    const eurVal = parseFloat(document.getElementById('rate-eur').value);
    if (!usdVal || !eurVal || usdVal <= 0 || eurVal <= 0) {
        showToast(window.t('toast.invalidRate'), 'error');
        return;
    }
    if (!state.settings.rates) state.settings.rates = {};
    state.USD_RATE = usdVal;
    state.EUR_RATE = eurVal;
    state.settings.usdRate = usdVal;
    state.settings.eurRate = eurVal;
    state.settings.rates.USD = usdVal;
    state.settings.rates.EUR = eurVal;

    // Save all extended currency rates from inputs
    const extraCurrencies = ['GBP', 'CHF', 'JPY', 'CAD', 'BRL', 'MXN', 'COP', 'ARS'];
    extraCurrencies.forEach(cur => {
        const el = document.getElementById(`rate-${cur.toLowerCase()}`);
        if (el) {
            const val = parseFloat(el.value);
            if (val > 0) state.settings.rates[cur] = val;
        }
    });

    saveSettingsToState();
    renderAccounts();
    renderDashboard();
    showToast('✅ ' + window.t('toast.ratesSaved'));
}

// --- Notification Scheduling ---
let _notifTimer = null;

export function scheduleNotification() {
    if (_notifTimer) { clearTimeout(_notifTimer); _notifTimer = null; }

    const cfg = state.settings.notifications;
    if (!cfg?.enabled || !cfg.time) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const [hh, mm] = cfg.time.split(':').map(Number);
    const now = new Date();
    const target = new Date();
    target.setHours(hh, mm, 0, 0);

    // If the time already passed today, schedule for tomorrow
    if (target <= now) target.setDate(target.getDate() + 1);

    // Check frequency
    const day = target.getDay();
    const isWeekend = day === 0 || day === 6;
    if (cfg.frequency === 'weekdays' && isWeekend) { target.setDate(target.getDate() + (isWeekend ? (day === 6 ? 2 : 1) : 0)); }
    if (cfg.frequency === 'weekends' && !isWeekend) {
        // Advance to Saturday
        const daysUntilSat = (6 - day + 7) % 7 || 7;
        target.setDate(target.getDate() + daysUntilSat);
    }

    const delay = target - now;
    console.log(`📅 Notificación agendada en ${Math.round(delay / 60000)} minutos (${target.toLocaleTimeString()})`);

    _notifTimer = setTimeout(async () => {
        navigator.serviceWorker?.ready.then(reg => {
            reg.showNotification('💰 Nowmoney — Hora de registrar', {
                body: window.t('settings.pushSched'),
                icon: '/icons/icon-192x192.png',
                badge: '/icons/badge.png',
                vibrate: [200, 100, 200, 100, 200],
                data: { url: '/?action=new_transaction' }
            });
        });
        // Re-schedule for next time
        scheduleNotification();
    }, delay);
}


function saveSettingsToState() {
    // Persist to localStorage for rapid access without server
    if (state.settings && state.settings.notifications) {
        localStorage.setItem('nowmoney_notifs', JSON.stringify(state.settings.notifications));

        // Let the Service Worker know settings changed so it can manage local alarms if it has the capability
        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({
                type: 'UPDATE_NOTIFICATIONS',
                settings: state.settings.notifications
            });
        }
    }
    // Persist to Firestore via sync
    import('./sync.js').then(m => m.triggerSync('settings'));
}

/** Called externally when user settings are loaded from Firestore */
export function applySettingsFromFirestore(data) {
    if (!data) return;
    if (data.usdRate) { state.USD_RATE = data.usdRate; state.settings.usdRate = data.usdRate; }
    if (data.eurRate) { state.EUR_RATE = data.eurRate; state.settings.eurRate = data.eurRate; }
    if (data.exchangeRateMode) state.settings.exchangeRateMode = data.exchangeRateMode;
    if (typeof data.convertToMain === 'boolean') state.settings.convertToMain = data.convertToMain;
    if (data.currency) state.settings.currency = data.currency;
    if (typeof data.variableIncomeMode === 'boolean') state.settings.variableIncome = data.variableIncomeMode;
    if (data.budgetViewMode) state.settings.budgetViewMode = data.budgetViewMode;
    if (typeof data.darkMode === 'boolean') {
        state.settings.darkMode = data.darkMode;
        document.documentElement.classList.toggle('dark', data.darkMode);
    }
    if (data.notifications) {
        state.settings.notifications = { ...state.settings.notifications, ...data.notifications };
        localStorage.setItem('nowmoney_notifs', JSON.stringify(state.settings.notifications));
    }
    loadSettingsToUI();
}
