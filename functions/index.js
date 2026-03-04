const { onSchedule } = require("firebase-functions/v2/scheduler");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const admin = require("firebase-admin");

admin.initializeApp();
const db = getFirestore();
const messaging = getMessaging();

// Run every 15 minutes to check who needs a reminder
exports.sendDailyReminders = onSchedule("every 15 minutes", async (event) => {
    try {
        // Get the current UTC time to compare against user preferences
        const now = new Date();

        // This is a simplified approach. For production with multiple timezones,
        // you would ideally query users, convert 'now' to their timezone, 
        // and check if their preferred time matches.
        // For this MVP, we fetch users who have an FCM token and check in JS.

        const usersSnapshot = await db.collection("users")
            .where("fcmToken", "!=", null)
            .get();

        if (usersSnapshot.empty) {
            console.log("No users with FCM tokens found.");
            return;
        }

        const tokensToSend = [];

        usersSnapshot.forEach((doc) => {
            const userData = doc.data();
            const userTimezone = userData.notifTimezone || "America/Santo_Domingo";
            const preferredTime = userData.notifTime || "20:00"; // default 8 PM
            const isEnabled = userData.notifsEnabled !== false; // assume true if not set

            if (!isEnabled || !userData.fcmToken) return;

            // Get current time in user's timezone
            const userDate = new Date(now.toLocaleString('en-US', { timeZone: userTimezone }));
            const currentHour = userDate.getHours().toString().padStart(2, '0');
            const currentMinute = userDate.getMinutes().toString().padStart(2, '0');

            // Check if it's within a 15-minute window of their preferred time
            const [prefHour, prefMin] = preferredTime.split(":");

            if (currentHour === prefHour && Math.abs(parseInt(currentMinute) - parseInt(prefMin)) <= 15) {
                // Determine day of week to respect frequency settings
                const day = userDate.getDay(); // 0 is Sunday, 6 is Saturday
                const frequency = userData.notifFrequency || "daily";

                let shouldSendInfo = true;
                if (frequency === "weekdays" && (day === 0 || day === 6)) shouldSendInfo = false;
                if (frequency === "weekends" && (day !== 0 && day !== 6)) shouldSendInfo = false;

                if (shouldSendInfo) {
                    tokensToSend.push(userData.fcmToken);
                }
            }
        });

        if (tokensToSend.length === 0) {
            console.log("No reminders to send at this time.");
            return;
        }

        console.log(`Sending ${tokensToSend.length} reminders...`);

        // Send multicast message
        const message = {
            notification: {
                title: "¡Hora de registrar tus finanzas! 💰",
                body: "¿Tuviste algún movimiento hoy? Registra tus ingresos o gastos para mantener tu control."
            },
            data: {
                url: "/?action=new_transaction"
            },
            tokens: tokensToSend,
        };

        const response = await messaging.sendEachForMulticast(message);
        console.log(response.successCount + " messages were sent successfully");

        if (response.failureCount > 0) {
            const failedTokens = [];
            response.responses.forEach((resp, idx) => {
                if (!resp.success) {
                    failedTokens.push(tokensToSend[idx]);
                    console.error("Failure reason:", resp.error);
                    // Depending on error (e.g., messaging/invalid-registration-token),
                    // we could remove the token from the user document here.
                }
            });
            console.log("Failed tokens:", failedTokens);
        }

    } catch (error) {
        console.error("Error sending daily reminders:", error);
    }
});

/**
 * processRecurringPayments — Runs daily (midnight) to process subscriptions/recurring payments.
 * It iterates over users and their recurringPayments configuration in data/recurringPayments.
 */
exports.processRecurringPayments = onSchedule("0 0 * * *", async (event) => {
    try {
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        const usersSnapshot = await db.collection("users").get();

        for (const userDoc of usersSnapshot.docs) {
            const uid = userDoc.id;
            const recurringRef = db.doc(`users/${uid}/data/recurringPayments`);
            const accountsRef = db.doc(`users/${uid}/data/accounts`);
            const txnsRef = db.doc(`users/${uid}/data/transactions`);

            try {
                await db.runTransaction(async (transaction) => {
                    const recSnap = await transaction.get(recurringRef);
                    const accSnap = await transaction.get(accountsRef);
                    const txnsSnap = await transaction.get(txnsRef);

                    if (!recSnap.exists()) return;
                    const recItems = recSnap.data().items || [];
                    const accItems = accSnap.exists() ? accSnap.data().items : [];
                    const txnsItems = txnsSnap.exists() ? txnsSnap.data().items : [];

                    let changed = false;

                    for (const rec of recItems) {
                        if (rec.active && (rec.nextRunDate <= todayStr)) {
                            console.log(`Processing ${rec.frequency} payment for user ${uid}: ${rec.desc}`);

                            // 1. Create Transaction
                            const newTxnId = "txn_auto_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
                            const newTxn = {
                                id: newTxnId,
                                type: rec.type,
                                amount: rec.amount,
                                currency: rec.currency,
                                category: rec.category,
                                accountId: rec.accountId,
                                note: `[Auto] ${rec.desc}`,
                                date: todayStr,
                                createdAt: new Date().toISOString(),
                                isAutomatic: true,
                                recurringId: rec.id
                            };
                            txnsItems.unshift(newTxn);

                            // 2. Adjust Balance
                            const accIdx = accItems.findIndex(a => a.id === rec.accountId);
                            if (accIdx !== -1) {
                                const delta = rec.type === 'income' ? rec.amount : -rec.amount;
                                accItems[accIdx].balance += delta;
                            }

                            // 3. Update Recurring record
                            rec.lastRunDate = todayStr;
                            const next = new Date(todayStr);
                            if (rec.frequency === 'weekly') next.setDate(next.getDate() + 7);
                            else if (rec.frequency === 'biweekly') next.setDate(next.getDate() + 14);
                            else if (rec.frequency === 'monthly') {
                                if (rec.specificDay) {
                                    next.setMonth(next.getMonth() + 1);
                                    const lastDayOfMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
                                    next.setDate(Math.min(rec.specificDay, lastDayOfMonth));
                                } else {
                                    next.setMonth(next.getMonth() + 1);
                                }
                            }
                            rec.nextRunDate = next.toISOString().split('T')[0];

                            changed = true;
                        }
                    }

                    if (changed) {
                        transaction.set(recurringRef, { items: recItems, updatedAt: new Date().toISOString() }, { merge: true });
                        transaction.set(accountsRef, { items: accItems, updatedAt: new Date().toISOString() }, { merge: true });
                        transaction.set(txnsRef, { items: txnsItems, updatedAt: new Date().toISOString() }, { merge: true });
                    }
                });
            } catch (err) {
                console.error(`Error processing recurring payments for user ${uid}:`, err);
            }
        }
    } catch (error) {
        console.error("Global Error in processRecurringPayments:", error);
    }
});
