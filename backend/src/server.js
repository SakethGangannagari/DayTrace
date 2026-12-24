import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { pool, testDbConnection } from './config/db.js';
import { requireAdmin, requireAuth } from './middleware/auth.js';
import { startScheduler } from './jobs/scheduler.js';

import bootstrapRouter from './routes/bootstrap.js';
import usersRouter from './routes/users.js';
import entriesRouter from './routes/entries.js';
import tasksRouter from './routes/tasks.js';
import remindersRouter from './routes/reminders.js';
import notificationsRouter from './routes/notifications.js';
import searchRouter from './routes/search.js';
import financeRouter from './routes/finance.js';
import adminRouter from './routes/admin.js';

const app = express();
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: (origin, callback) => {
      const normalized = origin ? origin.replace(/\/+$/, '') : '';
      if (!origin || env.frontendOrigins.includes(normalized)) {
        return callback(null, true);
      }
      const corsErr = new Error(`Origin ${origin} not allowed by CORS`);
      corsErr.status = 403;
      return callback(corsErr);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '12mb' }));

// Public health check
app.get('/api/health', async (_req, res) => {
  try {
    await testDbConnection();
    res.json({
      status: 'ok',
      database: 'connected',
      databaseName: env.db.database,
      timezone: env.defaultTimezone,
      schedulerEnabled: env.enableScheduler,
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      error: err.code || err.message,
      hint: 'Verify MySQL Server is running, daytrace_db.sql is imported, and backend/.env credentials match.',
    });
  }
});

// All private API routes require verified Firebase ID token
app.use('/api/bootstrap', requireAuth, bootstrapRouter);
app.use('/api/users', requireAuth, usersRouter);
app.use('/api/entries', requireAuth, entriesRouter);
app.use('/api/tasks', requireAuth, tasksRouter);
app.use('/api/reminders', requireAuth, remindersRouter);
app.use('/api/notifications', requireAuth, notificationsRouter);
app.use('/api/search', requireAuth, searchRouter);
app.use('/api/finance', requireAuth, financeRouter);
app.use('/api/admin', requireAuth, requireAdmin, adminRouter);

app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  console.error('[api]', err.code || err.message);
  res.status(status).json({
    error: status >= 500 ? 'Internal server error.' : err.message,
  });
});

let cronTask = null;

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`DayTrace API listening on port ${env.port}`);
  testDbConnection()
    .then(() => {
      console.log(`MySQL connected to database "${env.db.database}"`);
    })
    .catch((err) => {
      console.warn(
        `MySQL not connected yet (${err.code || err.message}). Update backend/.env and import daytrace_db.sql.`
      );
    });

  if (env.adminFirebaseUids.length === 0) {
    console.warn(
      '[auth] WARNING: ADMIN_UID is not set in backend/.env. Invite-only mode is blocking all unapproved sign-ins until ADMIN_UID is configured.'
    );
  }
  if (env.enableScheduler) {
    cronTask = startScheduler();
    console.log('Scheduled reminder & On This Day memory jobs started (every 30s + startup catch-up).');
  }
});

async function shutdown() {
  if (cronTask) cronTask.stop();
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
