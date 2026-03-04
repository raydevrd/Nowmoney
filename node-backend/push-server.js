/**
 * Backend Node.js Example for Nowmoney Web Push
 * 
 * Install dependencies:
 * npm install web-push express body-parser cors
 * 
 * Generate VAPID Keys once:
 * ./node_modules/.bin/web-push generate-vapid-keys
 */

const express = require('express');
const webpush = require('web-push');
const bodyParser = require('body-parser');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Replace with your generated VAPID keys
const publicVapidKey = process.env.VAPID_PUBLIC_KEY || 'BJthRQ5NxsnBpRgZ-1-IGob_vQWlV-H1q258nOq86_n8x-E2lD2nIf_p_l8C0q2lZqL10t1W4B_z7S-n5Z5b_E';
const privateVapidKey = process.env.VAPID_PRIVATE_KEY || 'YOUR_PRIVATE_KEY_HERE';

webpush.setVapidDetails(
    'mailto:contacto@nowmoney.app',
    publicVapidKey,
    privateVapidKey
);

// In-memory array to store user subscriptions (In production, use a Database)
let subscriptions = [];

// Endpoint to receive the subscription from the Frontend PWA
app.post('/api/subscribe', (req, res) => {
    const subscription = req.body;
    subscriptions.push(subscription);

    res.status(201).json({ message: 'Suscripción guardada exitosamente.' });
});

// Endpoint to trigger a notification to all subscribed users
app.post('/api/notify-all', (req, res) => {
    const notificationPayload = JSON.stringify({
        title: req.body.title || 'Nueva Notificación',
        body: req.body.body || 'Revisa tu presupuesto de este mes.',
        url: req.body.url || '/'
    });

    const promises = subscriptions.map(sub =>
        webpush.sendNotification(sub, notificationPayload)
            .catch(err => console.error('Error enviando notificación a sub:', err))
    );

    Promise.all(promises).then(() => {
        res.status(200).json({ message: 'Notificaciones enviadas.' });
    });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Nowmoney Push Server corriendo en http://localhost:${PORT}`);
});
