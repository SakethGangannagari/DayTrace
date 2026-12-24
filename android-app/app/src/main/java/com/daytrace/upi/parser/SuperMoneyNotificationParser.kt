package com.daytrace.upi.parser

import com.daytrace.upi.model.UpiTransaction
import java.security.MessageDigest
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Local-only parser strictly scoped to the verified super.money Android package.
 *
 * Privacy & Safety Rules:
 * 1. Immediately drops notifications from any package other than `money.super.payments`.
 * 2. Immediately drops OTPs, UPI PINs, login codes, passwords, and promotional alerts.
 * 3. Ignores failed, declined, cancelled, or pending payment notifications.
 * 4. Strips any bank account number-like digit sequences before constructing the DTO.
 * 5. Never persists or uploads the raw notification text.
 */
object SuperMoneyNotificationParser {

    const val VERIFIED_PACKAGE = "money.super.payments"
    private val IST = ZoneId.of("Asia/Kolkata")
    private val DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.US)
    private val TIME_FMT = DateTimeFormatter.ofPattern("HH:mm", Locale.US)

    private val SENSITIVE_REJECT = Regex(
        """\b(otp|one[- ]time password|verification code|upi pin|mpin|cvv|password|login code|do not share|secret code)\b""",
        RegexOption.IGNORE_CASE
    )

    private val FAILED_OR_PENDING = Regex(
        """\b(failed|failure|declined|unsuccessful|cancelled|canceled|pending|processing|awaiting|initiated|expired|timed out|could not be completed)\b""",
        RegexOption.IGNORE_CASE
    )

    private val AMOUNT_REGEX = Regex(
        """(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""",
        RegexOption.IGNORE_CASE
    )

    private val REF_REGEX = Regex(
        """\b(?:utr|ref(?:erence)?(?:\s*no\.?|\s*id)?|txn\s*id)[:\s#-]*([A-Z0-9]{6,32})\b""",
        RegexOption.IGNORE_CASE
    )

    private val MERCHANT_PATTERNS = listOf(
        Regex("""\bpaid\s+(?:₹|rs\.?|inr)\s*[0-9,]+(?:\.[0-9]{1,2})?\s+to\s+([^.,;\n]+?)(?:\s+on|\s+via|\s+using|\s+from|\s+utr|\s+ref|$)""", RegexOption.IGNORE_CASE),
        Regex("""\bsent\s+(?:₹|rs\.?|inr)\s*[0-9,]+(?:\.[0-9]{1,2})?\s+to\s+([^.,;\n]+?)(?:\s+on|\s+via|\s+using|\s+from|\s+utr|\s+ref|$)""", RegexOption.IGNORE_CASE),
        Regex("""\breceived\s+(?:₹|rs\.?|inr)\s*[0-9,]+(?:\.[0-9]{1,2})?\s+from\s+([^.,;\n]+?)(?:\s+on|\s+via|\s+using|\s+utr|\s+ref|$)""", RegexOption.IGNORE_CASE),
        Regex("""\bfrom\s+([^.,;\n]+?)(?:\s+to\s+your|\s+on|\s+via|\s+utr|\s+ref|$)""", RegexOption.IGNORE_CASE),
        Regex("""\bto\s+([^.,;\n]+?)(?:\s+from|\s+on|\s+via|\s+utr|\s+ref|$)""", RegexOption.IGNORE_CASE)
    )

    private val ACCOUNT_MASK_REGEX = Regex("""\b(?:a/c|acct|account)\s*(?:no\.?|number)?\s*[x*]*\d{3,18}\b""", RegexOption.IGNORE_CASE)
    private val LONG_DIGITS_REGEX = Regex("""\b\d{9,18}\b""")

    fun parse(
        packageName: String,
        title: String,
        text: String,
        postTimeMillis: Long
    ): UpiTransaction? {
        // 1. Strict verified package check
        if (packageName != VERIFIED_PACKAGE) return null

        val combined = "$title $text".trim()
        if (combined.isBlank()) return null

        // 2. Reject sensitive notifications immediately
        if (SENSITIVE_REJECT.containsMatchIn(combined)) return null

        // 3. Ignore failed / pending / incomplete transactions
        if (FAILED_OR_PENDING.containsMatchIn(combined)) return null

        // 4. Extract INR amount
        val amountMatch = AMOUNT_REGEX.find(combined) ?: return null
        val amount = amountMatch.groupValues[1].replace(",", "").toDoubleOrNull() ?: return null
        if (amount <= 0.0) return null

        // 5. Determine direction & special entry kind (refund / cashback / self-transfer)
        val lower = combined.lowercase(Locale.ROOT)
        val isCashback = Regex("""\b(cashback|cash back|supercash|reward credited)\b""").containsMatchIn(lower)
        val isRefund = Regex("""\b(refund|refunded|reversal|reversed|chargeback)\b""").containsMatchIn(lower)
        val isSelfTransfer = Regex("""\b(self[- ]?transfer|own account|to self|internal transfer)\b""").containsMatchIn(lower)

        val isCredit = isCashback || isRefund || Regex(
            """\b(received|credited|got|money in|refund|cashback)\b"""
        ).containsMatchIn(lower)

        val direction = if (isCredit) "credit" else "debit"
        val entryKind = when {
            isCashback -> "cashback"
            isRefund -> "refund"
            isSelfTransfer -> "self_transfer"
            else -> "standard"
        }

        // 6. Extract & sanitize merchant / recipient
        val rawMerchant = MERCHANT_PATTERNS
            .firstNotNullOfOrNull { it.find(combined)?.groupValues?.getOrNull(1) }
            ?.let { sanitizeMerchant(it) }
            ?: if (isCashback) "super.money Cashback" else "super.money UPI"

        // 7. Extract optional UTR/Reference BEFORE masking long digits
        val reference = REF_REGEX.find(combined)?.groupValues?.getOrNull(1)?.uppercase(Locale.US) ?: ""

        // 8. Local Asia/Kolkata date & time
        val zoned = Instant.ofEpochMilli(postTimeMillis).atZone(IST)
        val dateStr = DATE_FMT.format(zoned)
        val timeStr = TIME_FMT.format(zoned)

        // 9. Deterministic local dedup ID (5-minute bucket fallback if no UTR)
        val dedupSeed = if (reference.isNotBlank()) {
            "ref:$reference"
        } else {
            val bucketMin = (zoned.minute / 5) * 5
            val bucket = String.format(Locale.US, "%02d%02d", zoned.hour, bucketMin)
            "fp:$direction|$entryKind|${Math.round(amount * 100)}|$dateStr|$bucket|${rawMerchant.lowercase(Locale.ROOT)}"
        }
        val localId = sha256Short(dedupSeed)

        val suggestedCategory = suggestCategory(rawMerchant, direction, entryKind)
        val description = when (entryKind) {
            "cashback" -> "Cashback · $rawMerchant"
            "refund" -> "Refund · $rawMerchant"
            "self_transfer" -> "Self Transfer · $rawMerchant"
            else -> rawMerchant
        }.take(255)

        return UpiTransaction(
            localId = localId,
            amount = amount,
            merchant = rawMerchant.take(160),
            description = description,
            transactionDate = dateStr,
            transactionTime = timeStr,
            direction = direction,
            entryKind = entryKind,
            category = suggestedCategory,
            reference = reference,
            status = "success",
            attempts = 0
        )
    }

    private fun sanitizeMerchant(raw: String): String {
        return raw
            .replace(ACCOUNT_MASK_REGEX, "")
            .replace(LONG_DIGITS_REGEX, "")
            .replace(Regex("""\s+"""), " ")
            .trim()
            .ifBlank { "UPI Payment" }
    }

    private fun suggestCategory(merchant: String, direction: String, entryKind: String): String {
        if (entryKind == "cashback" || entryKind == "refund") return "Other Income"
        if (entryKind == "self_transfer") return if (direction == "credit") "Other Income" else "Other Expenses"
        val m = merchant.lowercase(Locale.ROOT)
        return when {
            direction == "credit" -> when {
                listOf("salary", "payroll").any { it in m } -> "Salary"
                listOf("freelance", "invoice").any { it in m } -> "Freelancing"
                else -> "Other Income"
            }
            listOf("swiggy", "zomato", "pizza", "kfc", "cafe", "coffee", "chai", "restaurant", "biryani").any { it in m } -> "Food"
            listOf("blinkit", "zepto", "bigbasket", "dmart", "instamart", "kirana", "grocery").any { it in m } -> "Groceries"
            listOf("hpcl", "bpcl", "iocl", "shell", "petrol", "diesel", "fuel", "cng").any { it in m } -> "Fuel"
            listOf("uber", "ola", "rapido", "irctc", "redbus", "indigo", "metro", "fastag", "toll").any { it in m } -> "Travel"
            listOf("amazon", "flipkart", "myntra", "meesho", "ajio", "zudio", "croma").any { it in m } -> "Shopping"
            listOf("jio", "airtel", "bsnl", "vodafone", "recharge", "broadband").any { it in m } -> "Mobile Recharge"
            listOf("bescom", "tneb", "electricity", "power bill", "tata power").any { it in m } -> "Electricity"
            listOf("apollo", "medplus", "pharmeasy", "1mg", "hospital", "pharmacy", "medical").any { it in m } -> "Medical"
            listOf("netflix", "spotify", "hotstar", "bookmyshow", "pvr", "cinema").any { it in m } -> "Entertainment"
            else -> "Other Expenses"
        }
    }

    private fun sha256Short(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return bytes.joinToString("") { "%02x".format(it) }.take(24)
    }
}
