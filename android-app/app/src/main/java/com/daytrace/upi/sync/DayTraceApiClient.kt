package com.daytrace.upi.sync

import android.os.Build
import com.daytrace.upi.BuildConfig
import com.daytrace.upi.model.UpiTransaction
import com.daytrace.upi.parser.SuperMoneyNotificationParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class SyncResult(
    val ok: Boolean,
    val synced: Int = 0,
    val duplicates: Int = 0,
    val skipped: Int = 0,
    val message: String = "",
    val shouldRetry: Boolean = false
)

class DayTraceApiClient {

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .build()

    private val jsonType = "application/json; charset=utf-8".toMediaType()

    suspend fun syncBatch(idToken: String, batch: List<UpiTransaction>): SyncResult =
        withContext(Dispatchers.IO) {
            if (batch.isEmpty()) return@withContext SyncResult(ok = true, message = "Nothing pending")

            val base = BuildConfig.API_BASE_URL.trimEnd('/')
            val txArray = JSONArray()
            batch.forEach { txArray.put(it.toApiPayload()) }

            val payload = JSONObject().apply {
                put("sourcePackage", SuperMoneyNotificationParser.VERIFIED_PACKAGE)
                put("deviceName", "${Build.MANUFACTURER} ${Build.MODEL}".take(120))
                put("transactions", txArray)
            }

            val request = Request.Builder()
                .url("$base/api/finance/sync-upi")
                .addHeader("Authorization", "Bearer $idToken")
                .addHeader("Content-Type", "application/json")
                .post(payload.toString().toRequestBody(jsonType))
                .build()

            try {
                client.newCall(request).execute().use { resp ->
                    val rawBody = resp.body?.string().orEmpty()
                    val json = runCatching { JSONObject(rawBody) }.getOrNull()

                    when {
                        resp.isSuccessful -> SyncResult(
                            ok = true,
                            synced = json?.optInt("synced", 0) ?: 0,
                            duplicates = json?.optInt("duplicates", 0) ?: 0,
                            skipped = json?.optInt("skipped", 0) ?: 0,
                            message = "Synced successfully"
                        )
                        resp.code == 401 -> SyncResult(
                            ok = false,
                            message = "Session expired. Please sign in again.",
                            shouldRetry = false
                        )
                        resp.code == 403 -> SyncResult(
                            ok = false,
                            message = json?.optString("error")
                                ?: "Access denied or Auto Sync paused.",
                            shouldRetry = json?.optString("code") == "AUTO_SYNC_DISABLED"
                        )
                        resp.code >= 500 -> SyncResult(
                            ok = false,
                            message = "Server busy (${resp.code}). Will retry automatically.",
                            shouldRetry = true
                        )
                        else -> SyncResult(
                            ok = false,
                            message = json?.optString("error") ?: "Sync error (${resp.code})",
                            shouldRetry = false
                        )
                    }
                }
            } catch (e: Exception) {
                SyncResult(
                    ok = false,
                    message = "Offline — queued safely in encrypted storage.",
                    shouldRetry = true
                )
            }
        }
}
