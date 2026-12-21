# DayTrace

> **Record Today. Remember Yesterday.**

DayTrace is a modern personal online diary, daily work tracker, and isolated cash-flow finance tracker built with React, Node.js/Express, MySQL, and Firebase Authentication.

Its signature feature—**On This Day**—automatically rediscovers published diary entries written on the same day and month in previous years using local calendar dates (`Asia/Kolkata` by default, configurable per user) and leap-year-aware matching.

---

## Features

- **Authentication (Firebase Auth):** Email/Password registration and login, Google Sign-In, forgot password, persistent sessions, and protected routes.
- **Dashboard:** Personalized greeting, live clock/date in user timezone, entry & streak metrics, task summary, quick actions, recent entries, On This Day memories, weekly productivity chart, and monthly activity calendar.
- **Write Diary:** Distraction-free rich-text editor with focus mode, `Ctrl+S` save shortcut, word/character count, reading time, autosave, moods, categories, tags, photo attachments, favorites, and collapsible daily reflection cards.
- **On This Day:** Automatically retrieves previous-year entries matching today's `MM-DD`, excludes current-year entries, and handles February 29 leap-day memories.
- **Work Tracker:** List & 4-column Board views, custom status dropdown (`Pending`, `In Progress`, `Completed`, `On Hold`, auto-computed `Overdue`), individual progress sliders (`0–100%`), optional start/end timings with automatic duration, task-level reminder scheduling, date filters (`All`, `Today`, `This Week`, `This Month`, `Select Date`, `Custom Date Range`), and Undo toasts.
- **Calendar & Automatic Past-Date Locking:** Independent Month and searchable Year (`1900–2100`) selectors; past dates automatically become read-only across UI and backend APIs in `Asia/Kolkata` timezone.
- **Finance Tracker (`/finance`):** Strictly isolated personal cash-flow tracking (zero financial data exposed on any other page or in search). INR formatting, `PROFIT` / `LOSS` / `BREAK EVEN` / `N/A` savings rate, period-wise P/L cards, 5 Recharts visualizations, future-dated exclusion until due date, and paginated history.
- **Notifications & Scheduled Reminders:** Persistent server-side scheduler (`node-cron` + MySQL `next_run_at`), built-in smart reminders (On This Day, Daily Diary, Pending Tasks), custom reminders (`Once`, `Daily`, `Weekdays`, `Weekends`, `Weekly`, `Monthly`, `Yearly`, `Custom days`), upgraded 12-hour `CustomTimePicker` (`01–12`, `00–59`, `Apply`/`Cancel`), Notification Centre tabs, date grouping, snooze (`5`/`10`/`15` min), delivery logs, and Firebase Cloud Messaging infrastructure.
- **Global Search (`/search`):** Debounced unified search across diary entries, attachments, and tasks with keyword highlighting and historical date filters (never queries financial records).
- **Analytics & Exports:** Writing streaks, mood & category analysis, yearly activity heatmap, plus client-side **PDF** and **JSON** exports.
- **Design:** Dark navy & purple theme with full **Light** and **Dark** mode support and responsive mobile navigation drawer.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, Tailwind CSS, React Router 6, Recharts, Framer Motion, Lucide React, DOMPurify, jsPDF |
| **Backend** | Node.js, Express.js, `mysql2` (connection pooling + parameterized queries), `firebase-admin`, `node-cron`, Helmet, CORS, `sanitize-html` |
| **Database** | MySQL 8.0+ (`utf8mb4_unicode_ci`, 10 normalized tables with foreign keys and indexes) |
| **Auth & Push** | Firebase Authentication (Email/Password + Google), Firebase Cloud Messaging (optional Web Push) |
| **Hosting** | Vercel (frontend) · Railway (backend + MySQL) |

---

## Project Structure

```text
DayTrace/
├── public/
│   ├── favicon.svg
│   └── firebase-messaging-sw.js   # FCM background service worker
├── src/
│   ├── components/                # Reusable UI, diary, tasks, calendar, finance, search & notifications
│   ├── context/                   # AppContext & ThemeContext
│   ├── lib/                       # API client, Firebase/FCM, date/time/export utilities
│   └── pages/                     # Route views (Dashboard, WriteDiary, WorkTracker, Finance, etc.)
├── backend/
│   ├── migrations/                # Safe incremental SQL migrations (001–004)
│   ├── scripts/                   # Standalone Node migration runners
│   ├── src/
│   │   ├── config/                # env, MySQL pool, Firebase Admin
│   │   ├── jobs/                  # Persistent node-cron reminder scheduler
│   │   ├── middleware/            # Firebase ID token verification
│   │   ├── routes/                # REST APIs (bootstrap, users, entries, tasks, reminders, notifications, search, finance)
│   │   ├── services/              # FCM multicast push & delivery logger
│   │   └── utils/                 # Date, reminder schedule, mappers & sanitization
│   ├── .env.example
│   ├── package.json
│   └── railway.json
├── daytrace_db.sql                # Clean complete MySQL 8.0+ schema (no user data)
├── .env.example
├── .gitignore
├── vercel.json
└── package.json
```

---

## Local Development Setup

### Prerequisites
- Node.js 18+ (20+ recommended)
- MySQL Server 8.0+ (with MySQL Workbench recommended)
- A Firebase project with **Authentication** (Email/Password and Google) enabled

### 1. Install Dependencies

```bash
# Frontend
npm install

# Backend
npm install --prefix backend
```

### 2. Database Setup

1. Open MySQL Workbench and connect to your local MySQL server.
2. Open and execute [`daytrace_db.sql`](./daytrace_db.sql).
   - Creates `daytrace_db` with all 10 tables, constraints, foreign keys, and indexes.
   - Contains **no personal or demo records**.

*(For existing installations created prior to migrations, run the safe idempotent scripts in `backend/migrations/` in order `001` → `004`.)*

### 3. Environment Configuration

Copy both example files and fill in your own values (never commit `.env.local` or `backend/.env`):

```bash
# Frontend
cp .env.example .env.local

# Backend
cp backend/.env.example backend/.env
```

**Frontend (`.env.local`):**
- `VITE_DEFAULT_TIMEZONE=Asia/Kolkata`
- `VITE_API_URL=http://127.0.0.1:5000`
- `VITE_FIREBASE_*` (6 values from Firebase Console → Project Settings → Web App)
- `VITE_FIREBASE_VAPID_KEY` *(optional, required only for Web Push)*

**Backend (`backend/.env`):**
- `PORT=5000`
- `FRONTEND_ORIGIN=http://127.0.0.1:5173,http://localhost:5173`
- `DEFAULT_TIMEZONE=Asia/Kolkata`
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_SERVICE_ACCOUNT_PATH` *(or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` for FCM background push)*
- `ENABLE_SCHEDULER=true`

### 4. Run Locally

```bash
# Terminal 1: Backend API (http://127.0.0.1:5000)
npm run dev --prefix backend

# Terminal 2: Frontend App (http://127.0.0.1:5173)
npm run dev
```

Verify connectivity at `http://127.0.0.1:5000/api/health` → `{ "status": "ok", "database": "connected" }`.

---

## Optional: Enable Background FCM Web Push

In-app scheduled reminders work out of the box via the Node.js + MySQL scheduler. To enable background browser push notifications:

1. **Public VAPID key:** Firebase Console → Project Settings → **Cloud Messaging** → **Web Push certificates** → Generate key pair → set `VITE_FIREBASE_VAPID_KEY`.
2. **Backend Service Account:** Firebase Console → Project Settings → **Service accounts** → Generate new private key → set `FIREBASE_SERVICE_ACCOUNT_PATH` locally, or `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` in Railway.
3. Open **Notifications & Reminders** in DayTrace and click **Enable Push**. Status shows **Enabled** only after both browser permission and FCM token registration succeed.

---

## Production Deployment

### Backend + MySQL on Railway

1. Create a new Railway project and add a **MySQL** database service.
2. Add a new service from this GitHub repository and set **Root Directory** to `backend` (Railway automatically reads [`backend/railway.json`](./backend/railway.json)).
3. Import the table definitions from [`daytrace_db.sql`](./daytrace_db.sql) into the Railway MySQL database (using Railway's Query console or connecting MySQL Workbench to Railway's public MySQL URL).
4. Configure these variables on the backend service in Railway:
   - `FRONTEND_ORIGIN=https://your-app.vercel.app` *(exact Vercel URL, no trailing slash)*
   - `DEFAULT_TIMEZONE=Asia/Kolkata`
   - `FIREBASE_PROJECT_ID=your_firebase_project_id`
   - `FIREBASE_CLIENT_EMAIL=...` & `FIREBASE_PRIVATE_KEY=...` *(from Firebase Admin JSON)*
   - `ENABLE_SCHEDULER=true`
   - Link the Railway MySQL variables (`MYSQL_URL` or `MYSQLHOST`/`MYSQLPORT`/`MYSQLUSER`/`MYSQLPASSWORD`/`MYSQLDATABASE` — supported automatically).
5. Deploy and verify `https://your-backend.up.railway.app/api/health` returns `status: "ok"`.

### Frontend on Vercel

1. Import this GitHub repository in Vercel (root directory `.`). [`vercel.json`](./vercel.json) automatically configures Vite build output, SPA route rewrites, and security headers.
2. Add all `VITE_*` environment variables from `.env.example` under **Project Settings → Environment Variables**, setting:
   - `VITE_API_URL=https://your-backend.up.railway.app`
3. Deploy to Vercel.
4. In **Firebase Console → Authentication → Settings → Authorized domains**, add your deployed Vercel domain (`your-app.vercel.app`) so Google Sign-In works in production.

---

## Security Practices

- Every private API route verifies Firebase ID tokens via `firebase-admin`.
- Strict per-user isolation: all reads, updates, and deletes scope strictly by authenticated `user_id`.
- All MySQL queries use parameterized statements (`?` placeholders) via `mysql2/promise` connection pooling.
- Rich-text diary content is sanitized with DOMPurify (client) and `sanitize-html` (server).
- `.gitignore` excludes `.env`, `.env.local`, `backend/.env`, service account JSONs, private keys, and database backup dumps.
- Calendar dates are handled as timezone-safe local strings (`dateStrings: true`), preventing UTC midnight shifts.
