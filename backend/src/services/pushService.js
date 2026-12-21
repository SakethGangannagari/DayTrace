import { pool } from '../config/db.js';
import { getFirebaseAdminMessaging, hasMessagingCredentials } from '../config/firebaseAdmin.js';
import { toMysqlDateTime } from '../utils/dateUtils.js';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

/**
 * Sends a Firebase Cloud Messaging push notification to all registered devices
 * for a user. Cleans up stale/invalid tokens automatically and returns honest
 * delivery status for logging.
 */
export async function sendPushToUser(userId, { title, body, link = '/notifications', data = {} }) {
  if (!hasMessagingCredentials()) {
    return {
      status: 'skipped_not_configured',
      sentCount: 0,
      failedCount: 0,
      reason: 'Firebase Admin service account credentials are not configured on the backend.',
    };
  }

  const [tokenRows] = await pool.execute(
    'SELECT id, token FROM push_tokens WHERE user_id = ?',
    [userId]
  );
  if (tokenRows.length === 0) {
    return {
      status: 'skipped_no_token',
      sentCount: 0,
      failedCount: 0,
      reason: 'No registered push device tokens for this user.',
    };
  }

  const messaging = getFirebaseAdminMessaging();
  if (!messaging) {
    return {
      status: 'skipped_not_configured',
      sentCount: 0,
      failedCount: 0,
      reason: 'Firebase Messaging unavailable.',
    };
  }

  const tokens = tokenRows.map((r) => r.token);
  try {
    const resp = await messaging.sendEachForMulticast({
      tokens,
      notification: {
        title: String(title || 'DayTrace'),
        body: String(body || ''),
      },
      data: {
        link: String(link || '/notifications'),
        ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v ?? '')])),
      },
      webpush: {
        fcmOptions: {
          link: String(link || '/notifications'),
        },
        notification: {
          icon: '/favicon.svg',
          badge: '/favicon.svg',
        },
      },
    });

    // Automatic invalid token cleanup
    const invalidIds = [];
    resp.responses.forEach((r, idx) => {
      if (!r.success && INVALID_TOKEN_CODES.has(r.error?.code)) {
        invalidIds.push(tokenRows[idx].id);
      }
    });
    if (invalidIds.length > 0) {
      await pool.query(
        `DELETE FROM push_tokens WHERE id IN (${invalidIds.map(() => '?').join(',')})`,
        invalidIds
      );
    }

    return {
      status: resp.successCount > 0 ? 'sent' : 'failed',
      sentCount: resp.successCount,
      failedCount: resp.failureCount,
      cleanedTokens: invalidIds.length,
      reason:
        resp.successCount > 0
          ? `Delivered to ${resp.successCount} device${resp.successCount === 1 ? '' : 's'}.`
          : resp.responses.find((r) => !r.success)?.error?.code || 'Push delivery failed.',
    };
  } catch (err) {
    return {
      status: 'failed',
      sentCount: 0,
      failedCount: tokens.length,
      reason: err.code || err.message || 'FCM send error',
    };
  }
}

export async function logDeliveryAttempt({
  userId,
  reminderId = null,
  taskId = null,
  scheduledFor = null,
  channel = 'in_app',
  status,
  reason = null,
}) {
  try {
    await pool.execute(
      `INSERT INTO reminder_delivery_logs
       (user_id, reminder_id, task_id, scheduled_for, attempted_at, channel, status, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        reminderId,
        taskId,
        scheduledFor,
        toMysqlDateTime(new Date()),
        channel,
        status,
        reason ? String(reason).slice(0, 255) : null,
      ]
    );
  } catch {
    // Do not interrupt notification delivery if audit logging fails
  }
}
