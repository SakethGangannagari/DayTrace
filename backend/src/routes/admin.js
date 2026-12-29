import { Router } from 'express';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import { fromMysqlDateTime } from '../utils/dateUtils.js';
import { cleanText } from '../utils/sanitize.js';

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function mapMemberRow(row) {
  return {
    id: row.id,
    email: row.email,
    role: row.role || 'member',
    status: row.status || 'active',
    displayName: row.display_name || '',
    notes: row.notes || '',
    hasSignedIn: Boolean(row.last_login_at),
    isDesignatedAdmin: Boolean(row.firebase_uid && env.adminFirebaseUids.includes(row.firebase_uid)),
    lastLoginAt: fromMysqlDateTime(row.last_login_at),
    createdAt: fromMysqlDateTime(row.created_at),
    updatedAt: fromMysqlDateTime(row.updated_at),
  };
}

/**
 * Privacy-by-design guarantee:
 * Admin routes query ONLY the `approved_members` access-control table.
 * They NEVER read diaries, tasks, finances, reminders, or notifications.
 */

// GET /api/admin/members
router.get('/members', async (_req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, email, role, status, firebase_uid, display_name, notes, last_login_at, created_at, updated_at
       FROM approved_members
       ORDER BY (status = 'pending') DESC, (role = 'admin') DESC, status ASC, created_at DESC`
    );
    const members = rows.map(mapMemberRow);
    const stats = {
      total: members.length,
      pending: members.filter((m) => m.status === 'pending').length,
      active: members.filter((m) => m.status === 'active').length,
      inactive: members.filter((m) => m.status === 'inactive').length,
      signedIn: members.filter((m) => m.hasSignedIn).length,
    };
    res.json({ members, stats });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/members — approve a new email address
router.post('/members', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const displayName = cleanText(req.body.displayName || '', 160);
    const notes = cleanText(req.body.notes || '', 255);
    const role = req.body.role === 'admin' ? 'admin' : 'member';

    const [[existing]] = await pool.execute(
      'SELECT id FROM approved_members WHERE email = ? LIMIT 1',
      [email]
    );
    if (existing) {
      return res.status(409).json({ error: 'This email address is already in the approved members list.' });
    }

    const [result] = await pool.execute(
      `INSERT INTO approved_members (email, role, status, display_name, notes, added_by_uid)
       VALUES (?, ?, 'active', ?, ?, ?)`,
      [email, role, displayName, notes, req.user.uid]
    );

    const [[row]] = await pool.execute(
      `SELECT id, email, role, status, firebase_uid, display_name, notes, last_login_at, created_at, updated_at
       FROM approved_members WHERE id = ?`,
      [result.insertId]
    );
    res.status(201).json({ member: mapMemberRow(row) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/members/:id — activate/deactivate or update metadata
router.patch('/members/:id', async (req, res, next) => {
  try {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return res.status(400).json({ error: 'Invalid member id.' });
    }
    const [[existing]] = await pool.execute(
      `SELECT * FROM approved_members WHERE id = ? LIMIT 1`,
      [memberId]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Approved member not found.' });
    }

    const isProtectedAdmin =
      existing.firebase_uid && env.adminFirebaseUids.includes(existing.firebase_uid);
    const nextStatus = req.body.status ?? existing.status;
    if (req.body.expectedStatus && req.body.expectedStatus !== existing.status) {
      return res.status(409).json({ error: 'This request changed. Refresh the member list.' });
    }
    const transitions = {
      pending: ['active', 'rejected'],
      rejected: ['active'],
      active: ['inactive'],
      inactive: ['active'],
    };
    if (nextStatus !== existing.status && !transitions[existing.status]?.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid membership change.' });
    }

    if (isProtectedAdmin && nextStatus !== 'active') {
      return res.status(400).json({ error: 'You cannot deactivate the designated administrator account.' });
    }

    const nextRole =
      isProtectedAdmin
        ? 'admin'
        : req.body.role === 'admin' || req.body.role === 'member'
        ? req.body.role
        : existing.role;

    const displayName =
      req.body.displayName !== undefined
        ? cleanText(req.body.displayName, 160)
        : existing.display_name;
    const notes =
      req.body.notes !== undefined ? cleanText(req.body.notes, 255) : existing.notes;

    const [change] = await pool.execute(
      `UPDATE approved_members
       SET role = ?, status = ?, display_name = ?, notes = ?
       WHERE id = ? AND status = ?`,
      [nextRole, nextStatus, displayName, notes, memberId, existing.status]
    );
    if (!change.affectedRows) {
      return res.status(409).json({ error: 'This request changed. Refresh the member list.' });
    }

    const [[row]] = await pool.execute(
      `SELECT id, email, role, status, firebase_uid, display_name, notes, last_login_at, created_at, updated_at
       FROM approved_members WHERE id = ?`,
      [memberId]
    );
    res.json({ member: mapMemberRow(row) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/admin/members/:id — remove member access ONLY (preserves all user data!)
router.delete('/members/:id', async (req, res, next) => {
  try {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      return res.status(400).json({ error: 'Invalid member id.' });
    }
    const [[existing]] = await pool.execute(
      'SELECT id, firebase_uid FROM approved_members WHERE id = ? LIMIT 1',
      [memberId]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Approved member not found.' });
    }
    if (existing.firebase_uid && env.adminFirebaseUids.includes(existing.firebase_uid)) {
      return res.status(400).json({ error: 'You cannot remove the designated administrator account.' });
    }

    // Strictly delete ONLY from approved_members — never delete user data tables!
    await pool.execute('DELETE FROM approved_members WHERE id = ?', [memberId]);
    res.json({ removed: true, id: memberId, dataPreserved: true });
  } catch (err) {
    next(err);
  }
});

export default router;
