package com.daytrace.upi.ui

import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.text.TextUtils
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import com.daytrace.upi.model.UpiTransaction
import com.daytrace.upi.service.SuperMoneyNotificationListener
import com.daytrace.upi.storage.EncryptedTransactionQueue
import com.daytrace.upi.sync.SyncWorker
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.text.NumberFormat
import java.util.Locale

private val NavyBg = Color(0xFF0B1120)
private val CardBg = Color(0xFF151F32)
private val InputBg = Color(0xFF111827)
private val Purple = Color(0xFF7C3AED)
private val TextPrimary = Color(0xFFF8FAFC)
private val TextSecondary = Color(0xFF94A3B8)
private val Emerald = Color(0xFF10B981)
private val Rose = Color(0xFFEF4444)

class MainActivity : ComponentActivity() {

    private lateinit var queue: EncryptedTransactionQueue
    private val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        queue = EncryptedTransactionQueue(applicationContext)

        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Purple,
                    background = NavyBg,
                    surface = CardBg,
                    onBackground = TextPrimary,
                    onSurface = TextPrimary
                )
            ) {
                Surface(modifier = Modifier.fillMaxSize(), color = NavyBg) {
                    DayTraceUpiScreen()
                }
            }
        }
    }

    private fun isNotificationAccessGranted(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners")
            ?: return false
        val target = ComponentName(this, SuperMoneyNotificationListener::class.java).flattenToString()
        return flat.split(":").any {
            !TextUtils.isEmpty(it) && it.equals(target, ignoreCase = true)
        }
    }

    private fun openNotificationAccessSettings() {
        startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    @Composable
    private fun DayTraceUpiScreen() {
        var currentUser by remember { mutableStateOf(auth.currentUser) }
        var email by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        var authError by remember { mutableStateOf("") }
        var authBusy by remember { mutableStateOf(false) }

        var hasListenerPermission by remember { mutableStateOf(isNotificationAccessGranted()) }
        var consentGranted by remember { mutableStateOf(queue.isConsentGranted) }
        var syncEnabled by remember { mutableStateOf(queue.isSyncEnabled) }
        var showConsentDialog by remember { mutableStateOf(false) }
        var pendingList by remember { mutableStateOf(queue.getPending()) }
        var recentList by remember { mutableStateOf(queue.getRecent()) }
        var statusMsg by remember { mutableStateOf(queue.lastSyncMessage) }

        val refreshState: () -> Unit = {
            hasListenerPermission = isNotificationAccessGranted()
            pendingList = queue.getPending()
            recentList = queue.getRecent()
            statusMsg = queue.lastSyncMessage
        }

        val inrFmt = remember { NumberFormat.getCurrencyInstance(Locale("en", "IN")) }

        if (currentUser == null) {
            // Firebase Email/Password Sign-In (invite-only enforced by DayTrace backend)
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(24.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    "DayTrace UPI Sync",
                    fontSize = 26.sp,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    "super.money · SBI · Encrypted offline queue",
                    fontSize = 13.sp,
                    color = TextSecondary
                )
                Spacer(Modifier.height(28.dp))

                Card(
                    colors = CardDefaults.cardColors(containerColor = CardBg),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Text(
                            "Sign in with your approved DayTrace account",
                            fontSize = 13.sp,
                            color = TextSecondary
                        )
                        Spacer(Modifier.height(14.dp))
                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it; authError = "" },
                            label = { Text("Email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it; authError = "" },
                            label = { Text("Password") },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (authError.isNotBlank()) {
                            Spacer(Modifier.height(10.dp))
                            Text(authError, color = Rose, fontSize = 12.sp)
                        }
                        Spacer(Modifier.height(16.dp))
                        Button(
                            onClick = {
                                if (email.isBlank() || password.isBlank()) {
                                    authError = "Enter your email and password."
                                    return@Button
                                }
                                authBusy = true
                                authError = ""
                                lifecycleScope.launch {
                                    try {
                                        val res = auth.signInWithEmailAndPassword(
                                            email.trim(),
                                            password
                                        ).await()
                                        currentUser = res.user
                                        refreshState()
                                    } catch (e: Exception) {
                                        authError = e.localizedMessage ?: "Sign-in failed."
                                    } finally {
                                        authBusy = false
                                    }
                                }
                            },
                            enabled = !authBusy,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text(if (authBusy) "Signing in..." else "Sign In")
                        }
                    }
                }
            }
            return
        }

        // Main Companion Dashboard
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            "DayTrace UPI Sync",
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary
                        )
                        Text(
                            currentUser?.email.orEmpty(),
                            fontSize = 12.sp,
                            color = TextSecondary
                        )
                    }
                    TextButton(onClick = {
                        auth.signOut()
                        currentUser = null
                    }) {
                        Text("Sign Out", color = TextSecondary)
                    }
                }
            }

            // Status & Toggle Card
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = CardBg),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = if (hasListenerPermission && consentGranted && syncEnabled)
                                    Icons.Default.CheckCircle else Icons.Default.Lock,
                                contentDescription = null,
                                tint = if (hasListenerPermission && consentGranted && syncEnabled) Emerald else Purple
                            )
                            Text(
                                text = when {
                                    !consentGranted -> "Consent required"
                                    !hasListenerPermission -> "Notification Access not granted"
                                    syncEnabled -> "Listening to super.money only"
                                    else -> "Auto Sync paused"
                                },
                                fontWeight = FontWeight.SemiBold,
                                color = TextPrimary,
                                fontSize = 14.sp
                            )
                        }

                        Text(statusMsg, fontSize = 12.sp, color = TextSecondary)

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Enable Auto Sync", fontSize = 13.sp, color = TextPrimary)
                            Switch(
                                checked = syncEnabled && consentGranted,
                                onCheckedChange = { wantEnable ->
                                    if (wantEnable && !consentGranted) {
                                        showConsentDialog = true
                                    } else {
                                        syncEnabled = wantEnable
                                        queue.isSyncEnabled = wantEnable
                                        if (wantEnable && hasListenerPermission) {
                                            SyncWorker.enqueueSync(applicationContext)
                                        }
                                    }
                                }
                            )
                        }

                        if (!consentGranted || !hasListenerPermission) {
                            Button(
                                onClick = {
                                    if (!consentGranted) showConsentDialog = true
                                    else openNotificationAccessSettings()
                                },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Default.Security, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(if (!consentGranted) "Review Consent & Enable" else "Grant Notification Access")
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                "Encrypted offline queue: ${pendingList.size}",
                                fontSize = 12.sp,
                                color = TextSecondary
                            )
                            OutlinedButton(
                                onClick = {
                                    SyncWorker.enqueueSync(applicationContext)
                                    refreshState()
                                },
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Sync Now", fontSize = 12.sp)
                            }
                        }
                    }
                }
            }

            // Privacy Pledge Card
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = InputBg),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "Privacy Guarantee: Only notifications from money.super.payments are processed locally. OTPs, UPI PINs, passwords, bank account numbers, and unrelated notifications are discarded immediately and never uploaded.",
                        fontSize = 11.5.sp,
                        color = TextSecondary,
                        modifier = Modifier.padding(14.dp),
                        lineHeight = 16.sp
                    )
                }
            }

            item {
                Text(
                    "Recent Captured Transactions",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = TextPrimary,
                    modifier = Modifier.padding(top = 6.dp)
                )
            }

            if (recentList.isEmpty()) {
                item {
                    Text(
                        "No super.money payment notifications captured yet.",
                        fontSize = 12.sp,
                        color = TextSecondary
                    )
                }
            } else {
                items(recentList, key = { it.localId }) { tx ->
                    CapturedTxCard(tx = tx, inrFmt = inrFmt) { newReason ->
                        queue.updateDescription(tx.localId, newReason)
                        refreshState()
                    }
                }
            }
        }

        // Explicit User Consent & Permission Explanation Dialog
        if (showConsentDialog) {
            AlertDialog(
                onDismissRequest = { showConsentDialog = false },
                containerColor = CardBg,
                title = { Text("Notification Access Consent", color = TextPrimary) },
                text = {
                    Text(
                        "To automatically track UPI payments in your DayTrace Finance Tracker, this app requests Android Notification Access.\n\n" +
                            "• Reads ONLY notifications from super.money (money.super.payments).\n" +
                            "• Parses amount, merchant, time, and debit/credit locally on your phone.\n" +
                            "• NEVER reads or uploads OTPs, UPI PINs, passwords, account numbers, or other apps' notifications.\n" +
                            "• Stores unsynced items in AES-256 encrypted storage until online.\n\n" +
                            "You can pause or revoke access anytime.",
                        fontSize = 13.sp,
                        color = TextSecondary,
                        lineHeight = 18.sp
                    )
                },
                confirmButton = {
                    Button(onClick = {
                        consentGranted = true
                        syncEnabled = true
                        queue.isConsentGranted = true
                        queue.isSyncEnabled = true
                        showConsentDialog = false
                        if (!isNotificationAccessGranted()) {
                            openNotificationAccessSettings()
                        }
                    }) {
                        Text("I Consent — Continue")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showConsentDialog = false }) {
                        Text("Not Now", color = TextSecondary)
                    }
                }
            )
        }
    }

    @Composable
    private fun CapturedTxCard(
        tx: UpiTransaction,
        inrFmt: NumberFormat,
        onSaveReason: (String) -> Unit
    ) {
        var editing by remember { mutableStateOf(false) }
        var draftReason by remember(tx.description) { mutableStateOf(tx.description) }
        val isCredit = tx.direction == "credit"

        Card(
            colors = CardDefaults.cardColors(containerColor = CardBg),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(tx.description, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary)
                        Text(
                            "${tx.transactionDate} · ${tx.transactionTime} · ${tx.category}",
                            fontSize = 11.sp,
                            color = TextSecondary
                        )
                    }
                    Text(
                        text = "${if (isCredit) "+" else "-"}${inrFmt.format(tx.amount)}",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isCredit) Emerald else Rose
                    )
                }

                if (editing) {
                    OutlinedTextField(
                        value = draftReason,
                        onValueChange = { draftReason = it },
                        label = { Text("Edit reason") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                        TextButton(onClick = { editing = false }) { Text("Cancel") }
                        TextButton(onClick = {
                            if (draftReason.isNotBlank()) onSaveReason(draftReason.trim())
                            editing = false
                        }) { Text("Save") }
                    }
                } else {
                    TextButton(
                        onClick = { editing = true },
                        contentPadding = PaddingValues(0.dp)
                    ) {
                        Text("Edit reason", fontSize = 11.sp, color = Purple)
                    }
                }
            }
        }
    }
}
