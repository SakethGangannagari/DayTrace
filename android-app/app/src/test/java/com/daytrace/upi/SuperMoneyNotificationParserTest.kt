package com.daytrace.upi

import com.daytrace.upi.parser.SuperMoneyNotificationParser
import org.junit.Assert.*
import org.junit.Test

class SuperMoneyNotificationParserTest {

    private val sampleTimeMs = 1766470200000L // Fixed timestamp

    @Test
    fun rejectsUnverifiedPackages() {
        val res = SuperMoneyNotificationParser.parse(
            packageName = "com.example.otherapp",
            title = "Paid ₹250 to Swiggy",
            text = "Payment successful",
            postTimeMillis = sampleTimeMs
        )
        assertNull(res)
    }

    @Test
    fun rejectsOtpAndPinNotifications() {
        val res = SuperMoneyNotificationParser.parse(
            packageName = "money.super.payments",
            title = "OTP 482910",
            text = "Do not share your OTP for ₹500 transaction",
            postTimeMillis = sampleTimeMs
        )
        assertNull(res)
    }

    @Test
    fun ignoresFailedAndPendingPayments() {
        val failed = SuperMoneyNotificationParser.parse(
            packageName = "money.super.payments",
            title = "Payment failed",
            text = "Paid ₹499 to Amazon failed due to bank error",
            postTimeMillis = sampleTimeMs
        )
        val pending = SuperMoneyNotificationParser.parse(
            packageName = "money.super.payments",
            title = "Processing ₹300",
            text = "Payment to Zomato is pending",
            postTimeMillis = sampleTimeMs
        )
        assertNull(failed)
        assertNull(pending)
    }

    @Test
    fun parsesDebitAndCategorizesFood() {
        val tx = SuperMoneyNotificationParser.parse(
            packageName = "money.super.payments",
            title = "Payment Successful",
            text = "You paid ₹345.50 to Swiggy via SBI. UTR: 432198765432",
            postTimeMillis = sampleTimeMs
        )
        assertNotNull(tx)
        assertEquals(345.50, tx!!.amount, 0.001)
        assertEquals("debit", tx.direction)
        assertEquals("standard", tx.entryKind)
        assertEquals("Food", tx.category)
        assertEquals("432198765432", tx.reference)
    }

    @Test
    fun classifiesCashbackSeparately() {
        val tx = SuperMoneyNotificationParser.parse(
            packageName = "money.super.payments",
            title = "Cashback Received",
            text = "You received ₹12 cashback from super.money",
            postTimeMillis = sampleTimeMs
        )
        assertNotNull(tx)
        assertEquals("credit", tx!!.direction)
        assertEquals("cashback", tx.entryKind)
        assertEquals(12.0, tx.amount, 0.001)
    }

    @Test
    fun classifiesRefundSeparately() {
        val tx = SuperMoneyNotificationParser.parse(
            packageName = "money.super.payments",
            title = "Refund Credited",
            text = "Refund of ₹899 from Flipkart received in SBI",
            postTimeMillis = sampleTimeMs
        )
        assertNotNull(tx)
        assertEquals("credit", tx!!.direction)
        assertEquals("refund", tx.entryKind)
    }
}
