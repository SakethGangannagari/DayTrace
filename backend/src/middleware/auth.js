import { getFirebaseAdminAuth } from '../config/firebaseAdmin.js';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { toMysqlDateTime } from '../utils/dateUtils.js';

export const ACCESS_DENIED_MESSAGE = 'Access denied. Please contact the administrator';

/**
 * Verifies Firebase ID token from Authorization: Bearer <token>, requires a
 * verified email address, and enforces admin-approved access against MySQL
 * approved_members (plus designated ADMIN_FIREBASE_UID from backend/.env).
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header.' });
  }

  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    return res.status(401).json({ error: 'Empty authentication token.' });
  }

  let decoded;
  try {
    decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
  } catch (err) {
    console.warn('[auth] Token verification failed:', err.code || err.message);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }

  const uid = decoded.uid;
  const email = String(decoded.email || '').trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  const isDesignatedAdmin = env.adminFirebaseUids.includes(uid);
  const nowMysql = toMysqlDateTime(new Date());

  try {
    if (isDesignatedAdmin) {
      // Strictly require verified email address for owner/admin
      if (!email || !emailVerified) {
        console.warn('[auth] Designated ADMIN_UID attempted sign-in with an unverified email.');
        return res.status(403).json({
          error: 'Please verify your email address before accessing DayTrace.',
          code: 'EMAIL_NOT_VERIFIED',
        });
      }

      // Ensure designated admin is recorded as active admin and never self-locked
      await pool.execute(
        `INSERT INTO approved_members (email, role, status, firebase_uid, display_name, added_by_uid, last_login_at)
         VALUES (?, 'admin', 'active', ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           role = 'admin',
           status = 'active',
           firebase_uid = VALUES(firebase_uid),
           last_login_at = VALUES(last_login_at)`,
        [email, uid, decoded.name || '', uid, nowMysql]
      );
      await pool.execute("UPDATE users SET access_role = 'admin' WHERE id = ?", [uid]).catch(() => {});

      req.user = {
        uid,
        email,
        emailVerified: true,
        name: decoded.name || '',
        picture: decoded.picture || '',
        accessRole: 'admin',
        isAdmin: true,
        isOwner: true,
      };
      return next();
    }

    if (!email) {
      return res.status(403).json({
        error: ACCESS_DENIED_MESSAGE,
        code: 'ACCESS_DENIED',
      });
    }

    // Only bootstrap may enqueue requests. Repeated sign-ins never reset a decision.
    const lookup = async () => {
      const [[row]] = await pool.execute(
        'SELECT id, role, status, firebase_uid FROM approved_members WHERE email = ? LIMIT 1',
        [email]
      );
      return row;
    };
    let member = await lookup();
    if (!member && req.baseUrl === '/api/bootstrap' && req.method === 'GET') {
      await pool.execute(
        `INSERT INTO approved_members (email, role, status, firebase_uid)
         VALUES (?, 'member', 'pending', ?) ON DUPLICATE KEY UPDATE id = id`,
        [email, uid]
      );
      member = await lookup();
    }

    if (!member || (member.firebase_uid && member.firebase_uid !== uid)) {
      return res.status(403).json({ error: ACCESS_DENIED_MESSAGE, code: 'ACCESS_DENIED' });
    }
    if (member.status === 'rejected') {
      return res.status(403).json({ code: 'APPROVAL_REJECTED', error: 'Access denied. Contact the administrator if you think this was a mistake.' });
    }
    if (member.status === 'pending') {
      return res.status(403).json({
        code: emailVerified ? 'APPROVAL_PENDING' : 'PENDING_UNVERIFIED',
        error: 'Your request has been sent to the administrator. Sign in again after they accept it.',
      });
    }
    if (!emailVerified) {
      return res.status(403).json({ error: 'Verify your email before accessing DayTrace.', code: 'EMAIL_NOT_VERIFIED' });
    }
    if (member.status !== 'active') {
      return res.status(403).json({ error: ACCESS_DENIED_MESSAGE, code: 'ACCESS_DENIED' });
    }

    // Link Firebase UID & record last login timestamp (no private user data touched)
    const [linked] = await pool.execute(
      `UPDATE approved_members
       SET firebase_uid = COALESCE(firebase_uid, ?), last_login_at = ?
       WHERE id = ? AND status = 'active' AND (firebase_uid IS NULL OR BINARY firebase_uid = ?)`,
      [uid, nowMysql, member.id, uid]
    );
    if (!linked.affectedRows) {
      return res.status(403).json({ error: ACCESS_DENIED_MESSAGE, code: 'ACCESS_DENIED' });
    }
    await pool.execute('UPDATE users SET access_role = ? WHERE id = ?', [
      member.role === 'admin' ? 'admin' : 'member',
      uid,
    ]).catch(() => {});

    req.user = {
      uid,
      email,
      emailVerified: true,
      name: decoded.name || '',
      picture: decoded.picture || '',
      accessRole: member.role || 'member',
      // Admin Dashboard access is strictly reserved for designated ADMIN_FIREBASE_UID
      isAdmin: false,
    };
    return next();
  } catch (err) {
    console.error('[auth] Access control lookup failed:', err.code || err.message);
    return res.status(500).json({ error: 'Authorization check failed.' });
  }
}

/**
 * Restricts Admin Dashboard APIs strictly to the designated Firebase UID(s)
 * configured in backend/.env via ADMIN_FIREBASE_UID.
 */
export function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin || !env.adminFirebaseUids.includes(req.user.uid)) {
    return res.status(403).json({
      error: ACCESS_DENIED_MESSAGE,
      code: 'ADMIN_ONLY',
    });
  }
  return next();
}
