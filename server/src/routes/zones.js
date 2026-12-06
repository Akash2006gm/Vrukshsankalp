import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { CANOPY_AREA_SQM, DUE_SOON_DAYS, OVERDUE_DAYS } from '../config.js';

const router = Router();

// Computes per-zone tree counts, overdue count, and estimated green cover %
function enrichZoneStats(zone) {
  const trees = db
    .prepare(
      `SELECT id, status, canopy_size,
              CAST(julianday('now') - julianday(last_updated) AS INTEGER) AS days_since_update
       FROM trees
       WHERE zone_id = ?`
    )
    .all(zone.id);

  let aliveTrees = 0;
  let overdueTrees = 0;
  let canopySqm = 0;

  for (const t of trees) {
    if (t.status !== 'dead') {
      aliveTrees += 1;
      canopySqm += CANOPY_AREA_SQM[t.canopy_size] || CANOPY_AREA_SQM.small;
      if ((t.days_since_update ?? 0) >= OVERDUE_DAYS) {
        overdueTrees += 1;
      }
    }
  }

  const areaSqm = Number(zone.area_sqm) || 1;
  const greenCoverPct = Math.min(100, Number(((canopySqm / areaSqm) * 100).toFixed(1)));

  return {
    ...zone,
    total_trees: trees.length,
    alive_trees: aliveTrees,
    overdue_trees: overdueTrees,
    estimated_canopy_sqm: canopySqm,
    green_cover_pct: greenCoverPct,
  };
}

// Public or org-filtered list of zones with green cover & caretaker info
router.get('/', (req, res) => {
  const { org_id, caretaker_id } = req.query;
  const conditions = [];
  const params = [];

  if (org_id && !Number.isNaN(Number(org_id))) {
    conditions.push('z.organization_id = ?');
    params.push(Number(org_id));
  }
  if (caretaker_id && !Number.isNaN(Number(caretaker_id))) {
    conditions.push('(z.caretaker_id = ? OR z.backup_caretaker_id = ?)');
    params.push(Number(caretaker_id), Number(caretaker_id));
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const zones = db
    .prepare(
      `SELECT
         z.*,
         o.name AS organization_name,
         c.name AS caretaker_name,
         c.email AS caretaker_email,
         bc.name AS backup_caretaker_name
       FROM zones z
       JOIN organizations o ON o.id = z.organization_id
       LEFT JOIN users c ON c.id = z.caretaker_id
       LEFT JOIN users bc ON bc.id = z.backup_caretaker_id
       ${whereClause}
       ORDER BY o.name ASC, z.name ASC`
    )
    .all(...params)
    .map(enrichZoneStats);

  res.json({ zones });
});

// Caretaker's "Due this week" checklist (trees in their assigned zones needing an update)
router.get('/due-this-week', requireAuth, (req, res) => {
  const isCaretaker = req.user.role === 'caretaker';

  const zones = isCaretaker
    ? db
        .prepare(
          `SELECT z.*, c.name AS caretaker_name
           FROM zones z
           LEFT JOIN users c ON c.id = z.caretaker_id
           WHERE z.organization_id = ? AND (z.caretaker_id = ? OR z.backup_caretaker_id = ?)
           ORDER BY z.name ASC`
        )
        .all(req.user.organization_id, req.user.id, req.user.id)
    : db
        .prepare(
          `SELECT z.*, c.name AS caretaker_name
           FROM zones z
           LEFT JOIN users c ON c.id = z.caretaker_id
           WHERE z.organization_id = ?
           ORDER BY z.name ASC`
        )
        .all(req.user.organization_id);

  const zoneIds = zones.map((z) => z.id);
  if (zoneIds.length === 0) {
    return res.json({ zones: [], due_trees: [] });
  }

  const placeholders = zoneIds.map(() => '?').join(',');
  const dueTrees = db
    .prepare(
      `SELECT
         t.*,
         z.name AS zone_name,
         d.site_name,
         CAST(julianday('now') - julianday(t.last_updated) AS INTEGER) AS days_since_update
       FROM trees t
       JOIN zones z ON z.id = t.zone_id
       JOIN plantation_drives d ON d.id = t.drive_id
       WHERE t.zone_id IN (${placeholders})
         AND t.status != 'dead'
         AND (julianday('now') - julianday(t.last_updated)) >= ?
       ORDER BY days_since_update DESC, t.id ASC`
    )
    .all(...zoneIds, DUE_SOON_DAYS)
    .map((t) => ({
      ...t,
      is_overdue: (t.days_since_update ?? 0) >= OVERDUE_DAYS,
    }));

  res.json({
    zones: zones.map(enrichZoneStats),
    due_trees: dueTrees,
    due_soon_days: DUE_SOON_DAYS,
    overdue_days: OVERDUE_DAYS,
  });
});

// Coordinator/Admin creates a new zone for their organization
router.post('/', requireAuth, requireRole('coordinator', 'admin'), (req, res) => {
  const { name, area_sqm, caretaker_id, backup_caretaker_id } = req.body || {};

  if (!name?.trim()) {
    return res.status(400).json({ error: 'Zone name is required.' });
  }

  const area = Number(area_sqm);
  if (Number.isNaN(area) || area <= 0) {
    return res.status(400).json({ error: 'Approximate area (area_sqm) must be a positive number.' });
  }

  const ctId = caretaker_id ? Number(caretaker_id) : null;
  const bctId = backup_caretaker_id ? Number(backup_caretaker_id) : null;

  if (ctId) {
    const validCt = db
      .prepare('SELECT id FROM users WHERE id = ? AND organization_id = ?')
      .get(ctId, req.user.organization_id);
    if (!validCt) {
      return res.status(400).json({ error: 'Selected caretaker does not belong to your organization.' });
    }
  }
  if (bctId) {
    const validBct = db
      .prepare('SELECT id FROM users WHERE id = ? AND organization_id = ?')
      .get(bctId, req.user.organization_id);
    if (!validBct) {
      return res.status(400).json({ error: 'Selected backup caretaker does not belong to your organization.' });
    }
  }

  const result = db
    .prepare(
      `INSERT INTO zones (organization_id, name, area_sqm, caretaker_id, backup_caretaker_id)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(req.user.organization_id, name.trim(), area, ctId, bctId);

  const created = db
    .prepare(
      `SELECT z.*, o.name AS organization_name, c.name AS caretaker_name, bc.name AS backup_caretaker_name
       FROM zones z
       JOIN organizations o ON o.id = z.organization_id
       LEFT JOIN users c ON c.id = z.caretaker_id
       LEFT JOIN users bc ON bc.id = z.backup_caretaker_id
       WHERE z.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ zone: enrichZoneStats(created) });
});

// Coordinator/Admin assigns or reassigns a caretaker to a zone
router.patch('/:id/assign', requireAuth, requireRole('coordinator', 'admin'), (req, res) => {
  const zoneId = Number(req.params.id);
  const { caretaker_id, backup_caretaker_id } = req.body || {};

  const zone = db.prepare('SELECT * FROM zones WHERE id = ?').get(zoneId);
  if (!zone) {
    return res.status(404).json({ error: 'Zone not found.' });
  }
  if (zone.organization_id !== req.user.organization_id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You can only reassign zones in your own organization.' });
  }

  const ctId = caretaker_id ? Number(caretaker_id) : null;
  const bctId = backup_caretaker_id !== undefined ? (backup_caretaker_id ? Number(backup_caretaker_id) : null) : zone.backup_caretaker_id;

  if (ctId) {
    const validCt = db
      .prepare('SELECT id FROM users WHERE id = ? AND organization_id = ?')
      .get(ctId, zone.organization_id);
    if (!validCt) {
      return res.status(400).json({ error: 'Caretaker must belong to the same organization.' });
    }
  }

  db.prepare('UPDATE zones SET caretaker_id = ?, backup_caretaker_id = ? WHERE id = ?').run(
    ctId,
    bctId,
    zoneId
  );

  const updated = db
    .prepare(
      `SELECT z.*, o.name AS organization_name, c.name AS caretaker_name, bc.name AS backup_caretaker_name
       FROM zones z
       JOIN organizations o ON o.id = z.organization_id
       LEFT JOIN users c ON c.id = z.caretaker_id
       LEFT JOIN users bc ON bc.id = z.backup_caretaker_id
       WHERE z.id = ?`
    )
    .get(zoneId);

  res.json({ zone: enrichZoneStats(updated) });
});

export default router;
