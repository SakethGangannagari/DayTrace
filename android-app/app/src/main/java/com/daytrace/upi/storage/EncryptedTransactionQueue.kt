package com.daytrace.upi.storage

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.daytrace.upi.model.UpiTransaction
import org.json.JSONArray

/**
 * AES-256-GCM encrypted offline queue & consent settings backed by Android Keystore.
 * Stores ONLY minimal parsed transaction DTOs — never raw notifications or bank credentials.
 */
class EncryptedTransactionQueue(context: Context) {

    private val prefs: SharedPreferences = run {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "daytrace_upi_secure_store",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    var isConsentGranted: Boolean
        get() = prefs.getBoolean(KEY_CONSENT, false)
        set(value) = prefs.edit().putBoolean(KEY_CONSENT, value).apply()

    var isSyncEnabled: Boolean
        get() = prefs.getBoolean(KEY_SYNC_ENABLED, false)
        set(value) = prefs.edit().putBoolean(KEY_SYNC_ENABLED, value).apply()

    var lastSyncMessage: String
        get() = prefs.getString(KEY_LAST_SYNC_MSG, "Not synced yet") ?: "Not synced yet"
        set(value) = prefs.edit().putString(KEY_LAST_SYNC_MSG, value).apply()

    @Synchronized
    fun enqueue(tx: UpiTransaction): Boolean {
        val current = getPending().toMutableList()
        if (current.any { it.localId == tx.localId }) return false
        current.add(tx)
        savePending(current)
        // Track lightweight recent history (max 15 parsed entries for UI editing)
        val recent = getRecent().toMutableList()
        if (recent.none { it.localId == tx.localId }) {
            recent.add(0, tx)
            saveRecent(recent.take(15))
        }
        return true
    }

    @Synchronized
    fun getPending(): List<UpiTransaction> {
        val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
        val arr = JSONArray(raw)
        return (0 until arr.length()).mapNotNull { idx ->
            runCatching { UpiTransaction.fromJson(arr.getJSONObject(idx)) }.getOrNull()
        }
    }

    @Synchronized
    fun removeSynced(localIds: Set<String>) {
        if (localIds.isEmpty()) return
        val remaining = getPending().filterNot { it.localId in localIds }
        savePending(remaining)
    }

    @Synchronized
    fun incrementAttempts(localIds: Set<String>) {
        val updated = getPending().map {
            if (it.localId in localIds) it.copy(attempts = it.attempts + 1) else it
        }
        savePending(updated)
    }

    @Synchronized
    fun getRecent(): List<UpiTransaction> {
        val raw = prefs.getString(KEY_RECENT, "[]") ?: "[]"
        val arr = JSONArray(raw)
        return (0 until arr.length()).mapNotNull { idx ->
            runCatching { UpiTransaction.fromJson(arr.getJSONObject(idx)) }.getOrNull()
        }
    }

    @Synchronized
    fun updateDescription(localId: String, newDescription: String) {
        val updatedPending = getPending().map {
            if (it.localId == localId) it.copy(description = newDescription) else it
        }
        savePending(updatedPending)
        val updatedRecent = getRecent().map {
            if (it.localId == localId) it.copy(description = newDescription) else it
        }
        saveRecent(updatedRecent)
    }

    @Synchronized
    fun clearAll() {
        prefs.edit()
            .remove(KEY_PENDING_QUEUE)
            .remove(KEY_RECENT)
            .apply()
    }

    private fun savePending(list: List<UpiTransaction>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        prefs.edit().putString(KEY_PENDING_QUEUE, arr.toString()).apply()
    }

    private fun saveRecent(list: List<UpiTransaction>) {
        val arr = JSONArray()
        list.forEach { arr.put(it.toJson()) }
        prefs.edit().putString(KEY_RECENT, arr.toString()).apply()
    }

    companion object {
        private const val KEY_CONSENT = "user_consent_granted"
        private const val KEY_SYNC_ENABLED = "auto_sync_enabled"
        private const val KEY_PENDING_QUEUE = "pending_encrypted_tx"
        private const val KEY_RECENT = "recent_parsed_tx"
        private const val KEY_LAST_SYNC_MSG = "last_sync_message"
    }
}
