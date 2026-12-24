package com.daytrace.upi.model

import org.json.JSONObject

/**
 * Minimal parsed transaction DTO.
 * Never contains raw notification text, OTPs, UPI PINs, passwords, or bank account numbers.
 */
data class UpiTransaction(
    val localId: String,
    val amount: Double,
    val merchant: String,
    val description: String,
    val transactionDate: String, // YYYY-MM-DD (Asia/Kolkata)
    val transactionTime: String, // HH:mm (24-hour, Asia/Kolkata)
    val direction: String,       // "debit" or "credit"
    val entryKind: String,       // "standard" | "refund" | "cashback" | "self_transfer"
    val category: String,
    val reference: String = "",
    val status: String = "success",
    val attempts: Int = 0
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("localId", localId)
        put("amount", amount)
        put("merchant", merchant)
        put("description", description)
        put("transactionDate", transactionDate)
        put("transactionTime", transactionTime)
        put("direction", direction)
        put("entryKind", entryKind)
        put("category", category)
        put("reference", reference)
        put("status", status)
        put("attempts", attempts)
    }

    fun toApiPayload(): JSONObject = JSONObject().apply {
        put("amount", amount)
        put("merchant", merchant)
        put("description", description)
        put("transactionDate", transactionDate)
        put("transactionTime", transactionTime)
        put("direction", direction)
        put("entryKind", entryKind)
        put("category", category)
        put("reference", reference)
        put("status", status)
    }

    companion object {
        fun fromJson(obj: JSONObject): UpiTransaction = UpiTransaction(
            localId = obj.getString("localId"),
            amount = obj.getDouble("amount"),
            merchant = obj.optString("merchant", ""),
            description = obj.optString("description", "super.money UPI"),
            transactionDate = obj.getString("transactionDate"),
            transactionTime = obj.optString("transactionTime", ""),
            direction = obj.optString("direction", "debit"),
            entryKind = obj.optString("entryKind", "standard"),
            category = obj.optString("category", "Other Expenses"),
            reference = obj.optString("reference", ""),
            status = obj.optString("status", "success"),
            attempts = obj.optInt("attempts", 0)
        )
    }
}
