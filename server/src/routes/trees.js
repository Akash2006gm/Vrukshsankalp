import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, getNextTreeSequence, formatTreeCode } from '../db.js';
import { requireAuth } from '../auth.js';
import { OVERDUE_DAYS, getDefaultCanopySize } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.heic'].includes(ext) ? ext : '.jpg';
    cb(null, `tree-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype?.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed.'));
    }
  },
});

const router = Router();

// Adds computed overdue flag and days_since_update to a tree row
function withOverdueFlag(tree) {
  const days = Math.max(0, tree.days_since_update ?? 0);
  const isOverdue = tree.status !== 'dead' && days >= OVERDUE_DAYS;
  return {
    ...tree,
    days_since_update: days,
    is_overdue: isOverdue,
  };
}

router.get('/', (req, res) => {
  const { search, status, species, org_id, zone_id, overdue } = req.query;

  const conditions = [];
  const params = [];

  if (status && ['healthy', 'needs_care', 'dead'].includes(status)) {
    conditions.push('t.status = ?');
    params.push(status);
  }

  if (status === 'overdue' || overdue === '1' || overdue === 'true') {
    conditions.push("t.status != 'dead' AND (julianday('now') - julianday(t.last_updated)) >= ?");
    params.push(OVERDUE_DAYS);
  }

  if (species && species.trim()) {
    conditions.push('t.species = ?');
    params.push(species.trim());
  }

  if (org_id && !Number.isNaN(Number(org_id))) {
    conditions.push('t.organization_id = ?');
    params.push(Number(org_id));
  }

  if (zone_id && !Number.isNaN(Number(zone_id))) {
    conditions.push('t.zone_id = ?');
    params.push(Number(zone_id));
  }

  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push('(t.tree_code LIKE ? OR t.species LIKE ? OR d.site_name LIKE ? OR o.name LIKE ? OR z.name LIKE ?)');
    params.push(q, q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const trees = db
    .prepare(`
      SELECT
        t.*,
        o.name AS organization_name,
        o.type AS organization_type,
        d.title AS drive_title,
        d.site_name,
        z.name AS zone_name,
        ct.name AS caretaker_name,
        CAST(julianday('now') - julianday(t.last_updated) AS INTEGER) AS days_since_update
      FROM trees t
      JOIN organizations o ON o.id = t.organization_id
      JOIN plantation_drives d ON d.id = t.drive_id
      LEFT JOIN zones z ON z.id = t.zone_id
      LEFT JOIN users ct ON ct.id = z.caretaker_id
      ${whereClause}
      ORDER BY t.id DESC
    `)
    .all(...params)
    .map(withOverdueFlag);

  res.json({ trees });
});

router.post('/', requireAuth, upload.single('photo'), (req, res) => {
  const { drive_title, site_name, species, status, latitude, longitude, planted_date, notes, zone_id, canopy_size } =
    req.body || {};

  if (!req.file) {
    return res.status(400).json({ error: 'A GPS photo of the tree is required.' });
  }

  if (!species?.trim() || !site_name?.trim() || !drive_title?.trim()) {
    return res.status(400).json({ error: 'Drive title, site name, and tree variety/species are required.' });
  }

  const treeStatus = status || 'healthy';
  if (!['healthy', 'needs_care', 'dead'].includes(treeStatus)) {
    return res.status(400).json({ error: 'Status must be healthy, needs_care, or dead.' });
  }

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid GPS latitude and longitude are required.' });
  }

  const dateStr = planted_date?.trim() || new Date().toISOString().slice(0, 10);
  const year = parseInt(dateStr.slice(0, 4), 10) || new Date().getFullYear();
  const photoUrl = `/uploads/${req.file.filename}`;

  const resolvedCanopy = ['small', 'medium', 'large'].includes(canopy_size)
    ? canopy_size
    : getDefaultCanopySize(species.trim(), dateStr);

  // Resolve target zone (or pick/create a default zone for the organization)
  let targetZoneId = zone_id ? Number(zone_id) : null;
  if (targetZoneId) {
    const validZone = db
      .prepare('SELECT id, caretaker_id, backup_caretaker_id FROM zones WHERE id = ? AND organization_id = ?')
      .get(targetZoneId, req.org.id);
    if (!validZone) {
      return res.status(400).json({ error: 'Selected zone does not belong to your organization.' });
    }
    if (
      req.user.role === 'caretaker' &&
      validZone.caretaker_id !== req.user.id &&
      validZone.backup_caretaker_id !== req.user.id
    ) {
      return res.status(403).json({ error: 'Caretakers can only log trees in their assigned zones.' });
    }
  } else {
    const firstZone = db
      .prepare('SELECT id FROM zones WHERE organization_id = ? ORDER BY id ASC LIMIT 1')
      .get(req.org.id);
    if (firstZone) {
      targetZoneId = firstZone.id;
    } else {
      const zRes = db
        .prepare("INSERT INTO zones (organization_id, name, area_sqm, caretaker_id) VALUES (?, 'Default Zone', 1000, ?)")
        .run(req.org.id, req.user.id || null);
      targetZoneId = Number(zRes.lastInsertRowid);
    }
  }

  let createdTree;
  db.exec('BEGIN');
  try {
    let drive = db
      .prepare(
        `SELECT id FROM plantation_drives
         WHERE organization_id = ? AND title = ? AND site_name = ? AND planted_date = ?
         LIMIT 1`
      )
      .get(req.org.id, drive_title.trim(), site_name.trim(), dateStr);

    let driveId;
    if (drive) {
      driveId = drive.id;
    } else {
      driveId = Number(
        db
          .prepare(
            `INSERT INTO plantation_drives (organization_id, title, site_name, latitude, longitude, planted_date, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(req.org.id, drive_title.trim(), site_name.trim(), lat, lng, dateStr, (notes || '').trim())
          .lastInsertRowid
      );
    }

    const seq = getNextTreeSequence();
    const treeCode = formatTreeCode(seq, year);

    const treeId = Number(
      db
        .prepare(
          `INSERT INTO trees (
             tree_code, drive_id, organization_id, zone_id, species,
             latitude, longitude, status, canopy_size, photo_url, planted_date, last_checked_at, last_updated
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
        )
        .run(treeCode, driveId, req.org.id, targetZoneId, species.trim(), lat, lng, treeStatus, resolvedCanopy, photoUrl, dateStr)
        .lastInsertRowid
    );

    const initialNote = (notes || '').trim() || `Logged at ${site_name.trim()} (${drive_title.trim()}).`;
    db.prepare(
      `INSERT INTO status_logs (
         tree_id, previous_status, new_status, note, photo_url, latitude, longitude,
         updated_by_org_id, updated_by_user_id, updated_by_name, verification_status
       )
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'verified')`
    ).run(treeId, treeStatus, initialNote, photoUrl, lat, lng, req.org.id, req.user.id, req.user.name);

    createdTree = db
      .prepare(`
        SELECT
          t.*,
          o.name AS organization_name,
          o.type AS organization_type,
          d.title AS drive_title,
          d.site_name,
          z.name AS zone_name,
          CAST(julianday('now') - julianday(t.last_updated) AS INTEGER) AS days_since_update
        FROM trees t
        JOIN organizations o ON o.id = t.organization_id
        JOIN plantation_drives d ON d.id = t.drive_id
        LEFT JOIN zones z ON z.id = t.zone_id
        WHERE t.id = ?
      `)
      .get(treeId);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Failed to save tree record.', details: err.message });
  }

  res.status(201).json({ tree: withOverdueFlag(createdTree) });
});

router.get('/:id', (req, res) => {
  const idOrCode = req.params.id;
  const isNumeric = /^\d+$/.test(idOrCode);

  const tree = db
    .prepare(`
      SELECT
        t.*,
        o.name AS organization_name,
        o.type AS organization_type,
        o.coordinator_name,
        d.title AS drive_title,
        d.site_name,
        d.notes AS drive_notes,
        z.name AS zone_name,
        z.caretaker_id,
        z.backup_caretaker_id,
        ct.name AS caretaker_name,
        CAST(julianday('now') - julianday(t.last_updated) AS INTEGER) AS days_since_update
      FROM trees t
      JOIN organizations o ON o.id = t.organization_id
      JOIN plantation_drives d ON d.id = t.drive_id
      LEFT JOIN zones z ON z.id = t.zone_id
      LEFT JOIN users ct ON ct.id = z.caretaker_id
      WHERE ${isNumeric ? 't.id = ?' : 't.tree_code = ?'}
    `)
    .get(isNumeric ? Number(idOrCode) : idOrCode);

  if (!tree) {
    return res.status(404).json({ error: 'Tree record not found.' });
  }

  const history = db
    .prepare(`
      SELECT
        l.*,
        o.name AS updated_by_org_name,
        v.name AS verified_by_name
      FROM status_logs l
      LEFT JOIN organizations o ON o.id = l.updated_by_org_id
      LEFT JOIN users v ON v.id = l.verified_by_user_id
      WHERE l.tree_id = ?
      ORDER BY l.created_at DESC, l.id DESC
    `)
    .all(tree.id);

  res.json({ tree: withOverdueFlag(tree), history });
});

// Photo-proof status update (photo is mandatory; updates enter 'submitted' state for coordinator verification)
router.patch('/:id/status', requireAuth, upload.single('photo'), (req, res) => {
  const treeId = Number(req.params.id);
  const { status, note, latitude, longitude, canopy_size } = req.body || {};

  if (!['healthy', 'needs_care', 'dead'].includes(status)) {
    return res.status(400).json({ error: 'Status must be healthy, needs_care, or dead.' });
  }

  // Enforce photo proof on every status update
  if (!req.file) {
    return res.status(400).json({ error: 'A photo proof is required to submit a tree status update.' });
  }

  const tree = db
    .prepare(
      `SELECT t.*, z.caretaker_id, z.backup_caretaker_id
       FROM trees t
       LEFT JOIN zones z ON z.id = t.zone_id
       WHERE t.id = ?`
    )
    .get(treeId);

  if (!tree) {
    return res.status(404).json({ error: 'Tree record not found.' });
  }

  // Role-based permission check
  if (req.user.role === 'caretaker') {
    const isAssigned = tree.caretaker_id === req.user.id || tree.backup_caretaker_id === req.user.id;
    if (!isAssigned) {
      return res.status(403).json({
        error: 'Caretakers can only update trees in their assigned zones.',
      });
    }
  } else if (req.user.role !== 'admin' && tree.organization_id !== req.user.organization_id) {
    return res.status(403).json({
      error: 'Only the organization or assigned caretaker can update this tree.',
    });
  }

  const newPhotoUrl = `/uploads/${req.file.filename}`;
  const lat = latitude !== undefined && latitude !== '' && !Number.isNaN(Number(latitude)) ? Number(latitude) : null;
  const lng = longitude !== undefined && longitude !== '' && !Number.isNaN(Number(longitude)) ? Number(longitude) : null;
  const nextCanopy = ['small', 'medium', 'large'].includes(canopy_size) ? canopy_size : tree.canopy_size;

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE trees
      SET status = ?,
          canopy_size = ?,
          photo_url = ?,
          last_checked_at = datetime('now'),
          last_updated = datetime('now')
      WHERE id = ?
    `).run(status, nextCanopy, newPhotoUrl, treeId);

    db.prepare(`
      INSERT INTO status_logs (
        tree_id, previous_status, new_status, note, photo_url,
        latitude, longitude, updated_by_org_id, updated_by_user_id, updated_by_name,
        verification_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted')
    `).run(
      treeId,
      tree.status,
      status,
      (note || '').trim(),
      newPhotoUrl,
      lat,
      lng,
      tree.organization_id,
      req.user.id,
      req.user.name
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Failed to update tree status.' });
  }

  const updated = db
    .prepare(`
      SELECT
        t.*,
        o.name AS organization_name,
        o.type AS organization_type,
        o.coordinator_name,
        d.title AS drive_title,
        d.site_name,
        z.name AS zone_name,
        z.caretaker_id,
        z.backup_caretaker_id,
        ct.name AS caretaker_name,
        CAST(julianday('now') - julianday(t.last_updated) AS INTEGER) AS days_since_update
      FROM trees t
      JOIN organizations o ON o.id = t.organization_id
      JOIN plantation_drives d ON d.id = t.drive_id
      LEFT JOIN zones z ON z.id = t.zone_id
      LEFT JOIN users ct ON ct.id = z.caretaker_id
      WHERE t.id = ?
    `)
    .get(treeId);

  const history = db
    .prepare(`
      SELECT
        l.*,
        o.name AS updated_by_org_name,
        v.name AS verified_by_name
      FROM status_logs l
      LEFT JOIN organizations o ON o.id = l.updated_by_org_id
      LEFT JOIN users v ON v.id = l.verified_by_user_id
      WHERE l.tree_id = ?
      ORDER BY l.created_at DESC, l.id DESC
    `)
    .all(treeId);

  res.json({ tree: withOverdueFlag(updated), history });
});

export default router;
