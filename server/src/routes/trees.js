import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, getNextTreeSequence, formatTreeCode } from '../db.js';
import { requireAuth } from '../auth.js';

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

router.get('/', (req, res) => {
  const { search, status, species, org_id } = req.query;

  const conditions = [];
  const params = [];

  if (status && ['healthy', 'needs_care', 'dead'].includes(status)) {
    conditions.push('t.status = ?');
    params.push(status);
  }

  if (species && species.trim()) {
    conditions.push('t.species = ?');
    params.push(species.trim());
  }

  if (org_id && !Number.isNaN(Number(org_id))) {
    conditions.push('t.organization_id = ?');
    params.push(Number(org_id));
  }

  if (search && search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push('(t.tree_code LIKE ? OR t.species LIKE ? OR d.site_name LIKE ? OR o.name LIKE ?)');
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const trees = db
    .prepare(`
      SELECT
        t.*,
        o.name AS organization_name,
        o.type AS organization_type,
        d.title AS drive_title,
        d.site_name
      FROM trees t
      JOIN organizations o ON o.id = t.organization_id
      JOIN plantation_drives d ON d.id = t.drive_id
      ${whereClause}
      ORDER BY t.id DESC
    `)
    .all(...params);

  res.json({ trees });
});

router.post('/', requireAuth, upload.single('photo'), (req, res) => {
  const { drive_title, site_name, species, status, latitude, longitude, planted_date, notes } = req.body || {};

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

  let createdTree;
  db.exec('BEGIN');
  try {
    // Reuse drive if same org + title + site + date, otherwise create one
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
          `INSERT INTO trees (tree_code, drive_id, organization_id, species, latitude, longitude, status, photo_url, planted_date, last_checked_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .run(treeCode, driveId, req.org.id, species.trim(), lat, lng, treeStatus, photoUrl, dateStr)
        .lastInsertRowid
    );

    const initialNote = (notes || '').trim() || `Logged at ${site_name.trim()} (${drive_title.trim()}).`;
    db.prepare(
      `INSERT INTO status_logs (tree_id, previous_status, new_status, note, photo_url, updated_by_org_id)
       VALUES (?, NULL, ?, ?, ?, ?)`
    ).run(treeId, treeStatus, initialNote, photoUrl, req.org.id);

    createdTree = db
      .prepare(`
        SELECT t.*, o.name AS organization_name, o.type AS organization_type, d.title AS drive_title, d.site_name
        FROM trees t
        JOIN organizations o ON o.id = t.organization_id
        JOIN plantation_drives d ON d.id = t.drive_id
        WHERE t.id = ?
      `)
      .get(treeId);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Failed to save tree record.', details: err.message });
  }

  res.status(201).json({ tree: createdTree });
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
        d.notes AS drive_notes
      FROM trees t
      JOIN organizations o ON o.id = t.organization_id
      JOIN plantation_drives d ON d.id = t.drive_id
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
        o.name AS updated_by_org_name
      FROM status_logs l
      LEFT JOIN organizations o ON o.id = l.updated_by_org_id
      WHERE l.tree_id = ?
      ORDER BY l.created_at DESC, l.id DESC
    `)
    .all(tree.id);

  res.json({ tree, history });
});

router.patch('/:id/status', requireAuth, upload.single('photo'), (req, res) => {
  const treeId = Number(req.params.id);
  const { status, note } = req.body || {};

  if (!['healthy', 'needs_care', 'dead'].includes(status)) {
    return res.status(400).json({ error: 'Status must be healthy, needs_care, or dead.' });
  }

  const tree = db.prepare('SELECT * FROM trees WHERE id = ?').get(treeId);
  if (!tree) {
    return res.status(404).json({ error: 'Tree record not found.' });
  }

  if (tree.organization_id !== req.org.id) {
    return res.status(403).json({
      error: 'Only the organization that planted this tree can update its status.',
    });
  }

  const newPhotoUrl = req.file ? `/uploads/${req.file.filename}` : '';

  db.exec('BEGIN');
  try {
    if (newPhotoUrl) {
      db.prepare(`
        UPDATE trees
        SET status = ?, photo_url = ?, last_checked_at = datetime('now')
        WHERE id = ?
      `).run(status, newPhotoUrl, treeId);
    } else {
      db.prepare(`
        UPDATE trees
        SET status = ?, last_checked_at = datetime('now')
        WHERE id = ?
      `).run(status, treeId);
    }

    db.prepare(`
      INSERT INTO status_logs (tree_id, previous_status, new_status, note, photo_url, updated_by_org_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(treeId, tree.status, status, (note || '').trim(), newPhotoUrl, req.org.id);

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
        d.site_name
      FROM trees t
      JOIN organizations o ON o.id = t.organization_id
      JOIN plantation_drives d ON d.id = t.drive_id
      WHERE t.id = ?
    `)
    .get(treeId);

  const history = db
    .prepare(`
      SELECT l.*, o.name AS updated_by_org_name
      FROM status_logs l
      LEFT JOIN organizations o ON o.id = l.updated_by_org_id
      WHERE l.tree_id = ?
      ORDER BY l.created_at DESC, l.id DESC
    `)
    .all(treeId);

  res.json({ tree: updated, history });
});

export default router;
