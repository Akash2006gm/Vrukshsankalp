import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

// List status updates for the coordinator's organization (defaults to unverified 'submitted' updates)
router.get('/', requireAuth, requireRole('coordinator', 'admin'), (req, res) => {
  const statusFilter = req.query.status || 'submitted';
  const conditions = [];
  const params = [];

  if (req.user.role !== 'admin') {
    conditions.push('t.organization_id = ?');
    params.push(req.user.organization_id);
  }

  if (['submitted', 'verified'].includes(statusFilter)) {
    conditions.push('l.verification_status = ?');
    params.push(statusFilter);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const updates = db
    .prepare(
      `SELECT
         l.*,
         t.tree_code,
         t.species,
         t.zone_id,
         z.name AS zone_name,
         d.site_name,
         v.name AS verified_by_name
       FROM status_logs l
       JOIN trees t ON t.id = l.tree_id
       LEFT JOIN zones z ON z.id = t.zone_id
       JOIN plantation_drives d ON d.id = t.drive_id
       LEFT JOIN users v ON v.id = l.verified_by_user_id
       ${whereClause}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 100`
    )
    .all(...params);

  res.json({ updates });
});

// Coordinator/Admin marks a submitted photo-proof status update as verified after spot check
router.patch('/:id/verify', requireAuth, requireRole('coordinator', 'admin'), (req, res) => {
  const logId = Number(req.params.id);

  const log = db
    .prepare(
      `SELECT l.*, t.organization_id
       FROM status_logs l
       JOIN trees t ON t.id = l.tree_id
       WHERE l.id = ?`
    )
    .get(logId);

  if (!log) {
    return res.status(404).json({ error: 'Status update record not found.' });
  }

  if (req.user.role !== 'admin' && log.organization_id !== req.user.organization_id) {
    return res.status(403).json({ error: 'You can only verify updates for your own organization.' });
  }

  db.prepare(
    `UPDATE status_logs
     SET verification_status = 'verified',
         verified_by_user_id = ?,
         verified_at = datetime('now')
     WHERE id = ?`
  ).run(req.user.id, logId);

  const updated = db
    .prepare(
      `SELECT
         l.*,
         t.tree_code,
         t.species,
         z.name AS zone_name,
         v.name AS verified_by_name
       FROM status_logs l
       JOIN trees t ON t.id = l.tree_id
       LEFT JOIN zones z ON z.id = t.zone_id
       LEFT JOIN users v ON v.id = l.verified_by_user_id
       WHERE l.id = ?`
    )
    .get(logId);

  res.json({ update: updated });
});

export default router;
