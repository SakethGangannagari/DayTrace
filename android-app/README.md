# DayTrace UPI Sync — Android Companion App (super.money)

Companion Kotlin Android app for automatically tracking successful **super.money** (`money.super.payments`) UPI transactions (SBI or any linked bank) and syncing them securely with your DayTrace **Finance Tracker** (`/finance`).

## Privacy & Security Architecture
- **Verified Package Only:** Immediately drops notifications from every package except `money.super.payments`.
- **Explicit Consent:** Shows a clear permission explanation dialog before opening Android Notification Access settings.
- **Local-Only Parsing:** Raw notification text is discarded immediately after extracting amount, merchant, direction, date/time (`Asia/Kolkata`), and optional UTR reference.
- **Zero Sensitive Data:** Never reads or uploads OTPs, UPI PINs, passwords, bank account numbers, SMS messages, contacts, or unrelated notifications.
- **Encrypted Offline Queue:** Uses Android Keystore **AES-256-GCM** (`EncryptedSharedPreferences`) + `WorkManager` with exponential backoff to retry when internet connectivity returns.
- **No Unofficial Banking APIs:** Never asks for SBI or banking login credentials.
- **Strict Authorization:** Authenticates with Firebase Auth and syncs via your DayTrace backend (`POST /api/finance/sync-upi`), which enforces invite-only verification and per-user MySQL isolation.

---

## Android Studio Setup & Building the Test APK

> **Note:** Android Studio / Android SDK is **not installed** on the development machine where this source project was generated, so you will build the signed/debug APK directly in Android Studio on your PC.

### 1. Prerequisites
- Install **Android Studio** (Ladybug or newer) with **Android SDK Platform 35** and JDK 17.
- An Android phone running **Android 8.0 (API 26) or newer** with **super.money** installed.

### 2. Add Firebase Config (`google-services.json`)
1. Open **Firebase Console** → your **DayTrace** project → **Project Settings** → **Your apps** → **Add app → Android**.
2. Register package name: **`com.daytrace.upi`**.
3. Download **`google-services.json`** and place it inside:
   ```text
   android-app/app/google-services.json
   ```
   *(Already git-ignored — never commit private credentials.)*

### 3. Configure Backend API URL
Open `android-app/app/build.gradle.kts` and update `API_BASE_URL`:
- **Production (Railway):** `"https://your-backend.up.railway.app"` *(HTTPS recommended)*
- **Local Emulator:** `"http://10.0.2.2:5000"` *(also temporarily enable `usesCleartextTraffic` only for local HTTP debugging)*

### 4. Build the Debug / Test APK
1. Open `d:\DayTrace\android-app` in **Android Studio**.
2. Wait for **Gradle Sync** to complete.
3. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Android Studio outputs the test APK at:
   ```text
   android-app/app/build/outputs/apk/debug/app-debug.apk
   ```
5. Transfer and install `app-debug.apk` on your Android phone (or click **Run ▶** via USB debugging).

### 5. First-Time Setup on Your Phone
1. Open **DayTrace UPI Sync** and sign in with your approved DayTrace email & password.
2. Tap **Review Consent & Enable**, read the privacy disclosure, and tap **I Consent — Continue**.
3. On Android 13/14/15, if Notification Access is greyed out ("Restricted setting"):
   - Open **Settings → Apps → DayTrace UPI Sync → ⋮ (top right) → Allow restricted settings**.
   - Return to **Notification Access** and enable **DayTrace super.money Payment Sync**.
4. Make a test payment in **super.money** (or tap **Sync Now** once online) and verify it appears automatically inside **DayTrace → Finance Tracker** (`/finance`) with the **Auto** badge.

### 6. Run Unit Tests
In Android Studio, right-click `SuperMoneyNotificationParserTest.kt` → **Run**, or run:
```bash
./gradlew testDebugUnitTest
```
