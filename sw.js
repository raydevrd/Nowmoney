/**
 * Nowmoney - PWA Service Worker
 * Handles caching and Push Notifications
 */

importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

// Initialize the Firebase app in the service worker
firebase.initializeApp({
    apiKey: "AIzaSyD_xsIENU0pBztecMze4oYWDmIzjGhzgeg",
    authDomain: "nowmoney-dc1a4.firebaseapp.com",
    projectId: "nowmoney-dc1a4",
    storageBucket: "nowmoney-dc1a4.firebasestorage.app",
    messagingSenderId: "513859988994",
    appId: "1:513859988994:web:7f1511e832066c4c4e811b"
});

// Retrieve an instance of Firebase Messaging
const messaging = firebase.messaging();

const CACHE_NAME = 'nowmoney-cache-v1';
const ASSETS = [
    '/',
    '/index.html',
    '/css/app.css',
    '/js/app.js',
    '/js/store.js',
    '/js/modals.js',
    '/js/dashboard.js',
    '/js/transactions.js',
    '/js/accounts.js',
    '/js/goals.js',
    '/js/export.js',
    '/js/sync.js'
];

// Install Event - Precache assets
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(ASSETS);
        })
    );
    self.skipWaiting();
});

// Activate Event - Clean up old caches
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

// Fetch Event - Network-first with cache fallback (graceful offline)
// We ONLY cache static assets (same-origin, no Firestore API calls)
self.addEventListener('fetch', event => {
    const url = event.request.url;

    // Skip non-GET, cross-origin API calls (Firestore, auth) — never cache these
    if (event.request.method !== 'GET') return;
    if (url.includes('firestore.googleapis.com') || url.includes('googleapis.com')) return;

    event.respondWith(
        fetch(event.request)
            .then(networkResponse => {
                // Stash the fresh response in cache for static assets
                if (networkResponse && networkResponse.status === 200) {
                    const clone = networkResponse.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                }
                return networkResponse;
            })
            .catch(() => {
                // Network failed — serve from cache (offline fallback)
                return caches.match(event.request).then(cached => {
                    return cached || new Response('<h2>Sin conexión</h2><p>Reconecta para continuar.</p>', {
                        headers: { 'Content-Type': 'text/html' }
                    });
                });
            })
    );
});

// Listen for incoming FCM Push events (background)
messaging.onBackgroundMessage((payload) => {
    console.log('[firebase-messaging-sw.js] Received background message ', payload);

    const notificationTitle = payload.notification?.title || 'Nowmoney 💰';
    const notificationOptions = {
        body: payload.notification?.body || 'Tienes una actualización en tus finanzas.',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/badge.png',
        vibrate: [200, 100, 200],
        data: {
            url: payload.data?.url || '/?action=new_transaction'
        }
    };

    self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle Notification Clicks
self.addEventListener('notificationclick', event => {
    event.notification.close();

    // This looks to see if the current is already open and
    // focuses if it is
    event.waitUntil(
        clients.matchAll({ type: 'window' }).then(windowClients => {
            const urlToOpen = new URL(event.notification.data.url, self.location.origin).href;

            // Check if there is already a window/tab open with the target URL
            for (let i = 0; i < windowClients.length; i++) {
                const client = windowClients[i];
                if (client.url === urlToOpen && 'focus' in client) {
                    return client.focus();
                }
            }

            // If not, open a new window/tab
            if (clients.openWindow) {
                return clients.openWindow(urlToOpen);
            }
        })
    );
});

// --- PERDIODIC SYNC & SMART REMINDERS ---

self.addEventListener('message', event => {
    if (event.data && event.data.type === 'UPDATE_NOTIFICATIONS') {
        caches.open('nowmoney-config').then(cache => {
            cache.put('/notif-config', new Response(JSON.stringify(event.data.settings)));
        });
    }
});

self.addEventListener('periodicsync', event => {
    if (event.tag === 'daily-reminder') {
        event.waitUntil(checkAndSendReminder());
    }
});

async function checkAndSendReminder() {
    const cache = await caches.open('nowmoney-config');
    const res = await cache.match('/notif-config');
    if (!res) return;
    const config = await res.json();

    if (!config.enabled) return;

    // Check frequency
    const day = new Date().getDay(); // 0 is Sunday, 6 is Saturday
    if (config.frequency === 'weekdays' && (day === 0 || day === 6)) return;
    if (config.frequency === 'weekends' && (day !== 0 && day !== 6)) return;

    await self.registration.showNotification('¡Hora de registrar tus finanzas!', {
        body: '¿Tuviste algún movimiento hoy? Haz clic aquí para registrar un ingreso o gasto.',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/badge.png',
        data: { url: '/?action=new_transaction' } // Directs to new transaction form
    });
}
