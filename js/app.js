/* ─── NOWMONEY — App Bootstrap & Router ─── */
import { initAuth } from './auth.js';
import { state, showToast, greeting } from './store.js';
import { renderDashboard, initDashboard } from './dashboard.js';
import { renderTransactions, initTransactions } from './transactions.js';
import { renderAccounts, initAccounts } from './accounts.js';
import { renderAnalytics, initAnalytics } from './analytics.js';
import { renderGoals, initGoals } from './goals.js';
import { initProfile } from './profile.js';
import { initModals } from './modals.js';
import { initSettings } from './settings.js';
import { initViewModeListener } from './device-mode.js';

let currentScreen = 'dashboard';
const TABS = ['statistics', 'transactions', 'accounts', 'dashboard', 'profile'];
let touchStartX = 0;
let touchStartY = 0;

/* ── Boot after login ── */
export function bootApp() {
    document.getElementById('screen-login').classList.remove('active');
    document.getElementById('app').classList.remove('hidden');
    populateProfileUI();
    initModals();
    initDashboard();
    initTransactions();
    initAccounts();
    initAnalytics();
    initGoals();
    initProfile();
    initSettings();
    navigateTo('dashboard');
    initNavBar();
    initDesktopSidebar();
    initSwipeNavigation();

    document.getElementById('btn-search-fab')?.addEventListener('click', () => {
        navigateTo('transactions');
        setTimeout(() => {
            const searchInput = document.getElementById('txn-search');
            if (searchInput) searchInput.focus();
        }, 300); // Allow screen transition to complete
    });

    handleUrlActions();
    registerServiceWorker();
    if (window.lucide) lucide.createIcons();
}

function handleUrlActions() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('action') === 'new_transaction') {
        setTimeout(() => {
            if (window.openTransactionModal) {
                window.openTransactionModal();
            }
        }, 500); // Small wait to make sure everything is rendered

        // Clean up URL without reloading
        const cleanUrl = window.location.protocol + "//" + window.location.host + window.location.pathname;
        window.history.replaceState({ path: cleanUrl }, '', cleanUrl);
    }
}

async function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        try {
            const registration = await navigator.serviceWorker.register('/sw.js');
            console.log('SW Registered', registration);

            // Check permissions and ask if not asked (the Settings module will handle explicit toggles)
            // Send current configs to SW just in case
            if (state.settings && state.settings.notifications) {
                if (registration.active) {
                    registration.active.postMessage({
                        type: 'UPDATE_NOTIFICATIONS',
                        settings: state.settings.notifications
                    });
                }
            }

            // Periodic sync registration
            if ('periodicSync' in registration) {
                try {
                    const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
                    if (status.state === 'granted') {
                        // Register daily sync (24 hours)
                        await registration.periodicSync.register('daily-reminder', {
                            minInterval: 24 * 60 * 60 * 1000 // 1 day
                        });
                    }
                } catch (e) {
                    console.log('Periodic sync not available or denied', e);
                }
            } else {
                console.log('Periodic sync API not supported by browser');
            }

        } catch (e) {
            console.error('SW Registration Failed', e);
        }
    }
}

/* ── Navigation ── */
export function navigateTo(screenId, direction = 'none') {
    // Update screen class while PRESERVING desktop-mode / mobile-mode classes
    const keep = ['desktop-mode', 'mobile-mode'].filter(c => document.body.classList.contains(c));
    document.body.className = ['screen-' + screenId, ...keep].join(' ');

    document.querySelectorAll('.app-screen').forEach(s => {
        s.classList.remove('active', 'fade-in', 'slide-left-in', 'slide-right-in');
    });
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active', 'active-screen'));

    const screen = document.getElementById(`screen-${screenId}`);
    if (screen) {
        screen.classList.add('active');
        if (direction === 'left') screen.classList.add('slide-left-in');
        else if (direction === 'right') screen.classList.add('slide-right-in');
        else screen.classList.add('fade-in');
    }

    const navBtns = document.querySelectorAll(`.nav-item[data-screen="${screenId}"]`);
    navBtns.forEach(btn => btn.classList.add('active'));
    currentScreen = screenId;

    const globalFab = document.getElementById('global-fab-container');
    if (globalFab) {
        if (screenId === 'account-detail' || screenId === 'goal-detail') globalFab.classList.add('hidden');
        else globalFab.classList.remove('hidden');
    }

    // Render on navigate
    if (screenId === 'dashboard') renderDashboard();
    if (screenId === 'transactions') renderTransactions();
    if (screenId === 'accounts') renderAccounts();
    if (screenId === 'statistics') {
        renderAnalytics();
        renderGoals();
    }
    if (window.lucide) lucide.createIcons();
}

export function updateIcons() {
    if (window.lucide) lucide.createIcons();
}

function initNavBar() {
    // Both bottom-nav AND sidebar nav items share .nav-item
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', () => navigateTo(btn.dataset.screen));
    });
    document.getElementById('link-transactions')?.addEventListener('click', () => navigateTo('transactions'));
    document.getElementById('link-budgets')?.addEventListener('click', () => navigateTo('statistics'));
    // Profile/Settings avatar button (mobile header)
    document.getElementById('avatar-btn')?.addEventListener('click', () => navigateTo('profile'));
    // Desktop sidebar new transaction button
    document.getElementById('sidebar-btn-new-txn')?.addEventListener('click', () => {
        document.getElementById('btn-add-expense-fab')?.click();
    });
    // Desktop sidebar sign out
    document.getElementById('sidebar-btn-signout')?.addEventListener('click', () => {
        document.getElementById('btn-signout')?.click();
    });
}

function initDesktopSidebar() {
    // Keep sidebar nav in sync with active screen
    // (navigateTo already sets .active on all .nav-item)
}

let swipeTarget = null; // To check what element started the swipe

function initSwipeNavigation() {
    const appEl = document.getElementById('app');
    appEl.addEventListener('touchstart', e => {
        touchStartX = e.changedTouches[0].screenX;
        touchStartY = e.changedTouches[0].screenY;
        swipeTarget = e.target;
    }, { passive: true });

    appEl.addEventListener('touchend', e => {
        const touchEndX = e.changedTouches[0].screenX;
        const touchEndY = e.changedTouches[0].screenY;
        handleSwipe(touchEndX, touchEndY);
    }, { passive: true });
}

function handleSwipe(touchEndX, touchEndY) {
    if (document.querySelector('.modal-overlay:not(.hidden)')) return;
    if (currentScreen === 'account-detail' || currentScreen === 'goal-detail') return;

    // Ignore swipes originating from the horizontally scrollable accounts list
    if (swipeTarget && swipeTarget.closest('#accounts-chips')) {
        return;
    }

    const diffX = touchEndX - touchStartX;
    const diffY = touchEndY - touchStartY;

    if (Math.abs(diffX) > 60 && Math.abs(diffX) > Math.abs(diffY) * 1.5) {
        const currentIndex = TABS.indexOf(currentScreen);
        if (currentIndex === -1) return;

        if (diffX > 0) {
            if (currentIndex > 0) navigateTo(TABS[currentIndex - 1], 'right');
        } else {
            if (currentIndex < TABS.length - 1) navigateTo(TABS[currentIndex + 1], 'left');
        }
    }
}

function populateProfileUI() {
    const u = state.user;
    if (!u) return;
    const name = u.displayName || u.email || window.t('nav.user');
    const init = name.charAt(0).toUpperCase();
    document.getElementById('user-display-name').textContent = name.split(' ')[0];
    document.getElementById('greeting-text').textContent = greeting() + ' 👋';
    document.getElementById('profile-name-display').textContent = name;
    document.getElementById('profile-email-display').textContent = u.email || '';
    document.getElementById('profile-avatar-lg').textContent = init;
    document.getElementById('user-avatar').textContent = init;
    // Desktop sidebar & topbar
    const sidebarAvatar = document.getElementById('sidebar-avatar');
    const sidebarName = document.getElementById('sidebar-user-name');
    const sidebarEmail = document.getElementById('sidebar-user-email');
    const topbarAvatar = document.getElementById('topbar-avatar');
    const topbarGreeting = document.getElementById('topbar-greeting');
    if (sidebarAvatar) sidebarAvatar.textContent = init;
    if (sidebarName) sidebarName.textContent = name.split(' ')[0];
    if (sidebarEmail) sidebarEmail.textContent = u.email || '';
    if (topbarAvatar) topbarAvatar.textContent = init;
    if (topbarGreeting) topbarGreeting.textContent = greeting() + ' 👋';
    if (u.photoURL) {
        ['user-avatar', 'profile-avatar-lg', 'sidebar-avatar', 'topbar-avatar'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = `<img src="${u.photoURL}" alt="${name}" />`;
        });
    }
}

/* ── App entry point ── */
initViewModeListener();
initAuth();
