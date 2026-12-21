import { Router } from 'express';
import { pool } from '../config/db.js';
import { ensureUserExists } from './bootstrap.js';
import { hasMessagingCredentials } from '../config/firebaseAdmin.js';
import { mapNotificationRow } from '../utils/mappers.js';
import { cleanText } from '../utils/sanitize.js';
import { toMysqlDateTime } from '../utils/dateUtils.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const nowMysql = toMysqlDateTime(new Date());
    const [rows] = await pool.execute(
      `SELECT * FROM notifications
       WHERE user_id = ? AND (snoozed_until IS NULL OR snoozed_until <= ?)
       ORDER BY created_at DESC
       LIMIT 150`,
      [req.user.uid, nowMysql]
    );
    res.json({ notifications: rows.map(mapNotificationRow) });
  } catch (err) {
    next(err);
  }
});

// Honest FCM push capability & registration status
router.get('/push-status', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const [[tokenRow]] = await pool.execute(
      'SELECT COUNT(*) AS cnt FROM push_tokens WHERE user_id = ?',
      [uid]
    );
    const [[settingsRow]] = await pool.execute(
      'SELECT browser_notifications_enabled FROM user_settings WHERE user_id = ?',
      [uid]
    );
    res.json({
      serverConfigured: hasMessagingCredentials(),
      tokenCount: Number(tokenRow?.cnt || 0),
      browserNotificationsEnabled: Boolean(settingsRow?.browser_notifications_enabled),
    });
  } catch (err) {
    next(err);
  }
});

// Register or refresh an FCM device push token
router.post('/push-token', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const token = String(req.body.token || '').trim();
    if (!token || token.length < 20 || token.length > 512) {
      return res.status(400).json({ error: 'Valid FCM device token is required.' });
    }
    const deviceLabel = cleanText(req.body.deviceLabel || 'Web Browser', 120);

    await pool.execute(
      `INSERT INTO push_tokens (user_id, token, device_label, last_seen_at)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         user_id = VALUES(user_id),
         device_label = VALUES(device_label),
         last_seen_at = NOW()`,
      [uid, token, deviceLabel]
    );
    await pool.execute(
      'UPDATE user_settings SET browser_notifications_enabled = 1 WHERE user_id = ?',
      [uid]
    );

    const [[countRow]] = await pool.execute(
      'SELECT COUNT(*) AS cnt FROM push_tokens WHERE user_id = ?',
      [uid]
    );
    res.json({
      registered: true,
      tokenCount: Number(countRow?.cnt || 0),
      serverConfigured: hasMessagingCredentials(),
    });
  } catch (err) {
    next(err);
  }
});

// Unregister FCM device token
router.delete('/push-token', async (req, res, next) => {
  try {
    const uid = req.user.uid;
    const token = String(req.body?.token || req.query?.token || '').trim();
    if (token) {
      await pool.execute('DELETE FROM push_tokens WHERE user_id = ? AND token = ?', [uid, token]);
    } else {
      await pool.execute('DELETE FROM push_tokens WHERE user_id = ?', [uid]);
    }
    const [[countRow]] = await pool.execute(
      'SELECT COUNT(*) AS cnt FROM push_tokens WHERE user_id = ?',
      [uid]
    );
    if (Number(countRow?.cnt || 0) === 0) {
      await pool.execute(
        'UPDATE user_settings SET browser_notifications_enabled = 0 WHERE user_id = ?',
        [uid]
      );
    }
    res.json({ removed: true, tokenCount: Number(countRow?.cnt || 0) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    await ensureUserExists(req.user);
    const uid = req.user.uid;
    const dedupeKey = req.body.dedupeKey ? cleanText(req.body.dedupeKey, 160) : null;
    const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const [result] = await pool.execute(
      `INSERT IGNORE INTO notifications
       (id, user_id, title, body, type, is_read, delivery_status, dedupe_key, link, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 'delivered', ?, ?, ?)`,
      [
        id,
        uid,
        cleanText(req.body.title, 200),
        cleanText(req.body.body, 600),
        cleanText(req.body.type || 'custom', 40),
        dedupeKey,
        cleanText(req.body.link || '/notifications', 200),
        toMysqlDateTime(new Date()),
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(200).json({ created: false, duplicatePrevented: true });
    }

    const [[row]] = await pool.execute(
      'SELECT * FROM notifications WHERE id = ? AND user_id = ?',
      [id, uid]
    );
    res.status(201).json({ created: true, notification: mapNotificationRow(row) });
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req, res, next) => {
  try {
    await pool.execute(
      'UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0 AND snoozed_until IS NULL',
      [req.user.uid]
    );
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
});

// Snooze a notification for 5, 10, or 15 minutes
router.patch('/:id/snooze', async (req, res, next) => {
  try {
    const minutes = Number(req.body.minutes);
    if (![5, 10, 15].includes(minutes)) {
      return res.status(400).json({ error: 'Snooze duration must be 5, 10, or 15 minutes.' });
    }
    const snoozeUntil = new Date(Date.now() + minutes * 60_000);
    const [result] = await pool.execute(
      `UPDATE notifications
       SET snoozed_until = ?, delivery_status = 'snoozed', is_read = 1
       WHERE id = ? AND user_id = ?`,
      [toMysqlDateTime(snoozeUntil), req.params.id, req.user.uid]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Notification not found.' });
    res.json({ snoozed: true, snoozedUntil: snoozeUntil.toISOString(), minutes });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      'UPDATE notifications SET is_read = ? WHERE id = ? AND user_id = ?',
      [req.body.read ? 1 : 0, req.params.id, req.user.uid]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Notification not found.' });
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await pool.execute('DELETE FROM notifications WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user.uid,
    ]);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
