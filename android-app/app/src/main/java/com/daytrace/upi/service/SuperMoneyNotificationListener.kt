package com.daytrace.upi.service

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.daytrace.upi.parser.SuperMoneyNotificationParser
import com.daytrace.upi.storage.EncryptedTransactionQueue
import com.daytrace.upi.sync.SyncWorker

/**
 * Listens ONLY for payment notifications posted by super.money (`money.super.payments`).
 * Parses transaction fields locally, discards raw text immediately, encrypts the minimal
 * DTO offline, and schedules a WorkManager sync when online.
 */
class SuperMoneyNotificationListener : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return

        // 1. Strict package gate before touching any notification extras
        if (sbn.packageName != SuperMoneyNotificationParser.VERIFIED_PACKAGE) return

        // 2. Respect explicit user consent & enable toggle
        val queue = EncryptedTransactionQueue(applicationContext)
        if (!queue.isConsentGranted || !queue.isSyncEnabled) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString().orEmpty()
        val bodyText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val text = if (bigText.isNotBlank()) bigText else bodyText

        // 3. Parse locally — raw text is dropped immediately after this call
        val parsed = SuperMoneyNotificationParser.parse(
            packageName = sbn.packageName,
            title = title,
            text = text,
            postTimeMillis = sbn.postTime
        ) ?: return

        // 4. Persist encrypted DTO offline & trigger background sync
        if (queue.enqueue(parsed)) {
            SyncWorker.enqueueSync(applicationContext)
        }
    }
}
