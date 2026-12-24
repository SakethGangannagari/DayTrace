package com.daytrace.upi.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.daytrace.upi.storage.EncryptedTransactionQueue
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.tasks.await
import java.util.concurrent.TimeUnit

/**
 * Reliable background retry worker that drains the encrypted offline queue
 * whenever internet connectivity is available.
 */
class SyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val queue = EncryptedTransactionQueue(applicationContext)
        if (!queue.isConsentGranted || !queue.isSyncEnabled) {
            return Result.success()
        }

        val pending = queue.getPending()
        if (pending.isEmpty()) {
            return Result.success()
        }

        val user = FirebaseAuth.getInstance().currentUser ?: run {
            queue.lastSyncMessage = "Sign in required to upload ${pending.size} queued payment(s)."
            return Result.failure()
        }

        val token = try {
            user.getIdToken(false).await().token
        } catch (_: Exception) {
            return Result.retry()
        } ?: return Result.failure()

        val apiClient = DayTraceApiClient()
        val result = apiClient.syncBatch(token, pending)

        return if (result.ok) {
            queue.removeSynced(pending.map { it.localId }.toSet())
            queue.lastSyncMessage =
                "Synced ${result.synced} · ${result.duplicates} duplicate(s) ignored"
            Result.success()
        } else {
            queue.incrementAttempts(pending.map { it.localId }.toSet())
            queue.lastSyncMessage = result.message
            if (result.shouldRetry) Result.retry() else Result.failure()
        }
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "daytrace_upi_sync_work"

        fun enqueueSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = OneTimeWorkRequestBuilder<SyncWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(
                    BackoffPolicy.EXPONENTIAL,
                    30,
                    TimeUnit.SECONDS
                )
                .build()

            WorkManager.getInstance(context).enqueueUniqueWork(
                UNIQUE_WORK_NAME,
                ExistingWorkPolicy.KEEP,
                request
            )
        }
    }
}
