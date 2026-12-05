import { Router } from 'express';
import { db, getNextTreeSequence, formatTreeCode } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

router.get('/', (req, res) => {
  const drives = db
    .prepare(`
      SELECT
        d.*,
        o.name AS organization_name,
        o.type AS organization_type,
        COUNT(t.id) AS total_trees,
        SUM(CASE WHEN t.status = 'healthy' THEN 1 ELSE 0 END) AS healthy_count,
        SUM(CASE WHEN t.status = 'needs_care' THEN 1 ELSE 0 END) AS needs_care_count,
        SUM(CASE WHEN t.status = 'dead' THEN 1 ELSE 0 END) AS dead_count
      FROM plantation_drives d
      JOIN organizations o ON o.id = d.organization_id
      LEFT JOIN trees t ON t.drive_id = d.id
      GROUP BY d.id
      ORDER BY d.planted_date DESC, d.id DESC
    `)
    .all();

  res.json({ drives });
});

router.post('/', requireAuth, (req, res) => {
  const { title, site_name, latitude, longitude, planted_date, notes, batches } = req.body || {};

  if (!title?.trim() || !site_name?.trim()) {
    return res.status(400).json({ error: 'Drive title and site name are required.' });
  }

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid GPS latitude and longitude are required.' });
  }

  if (!Array.isArray(batches) || batches.length === 0) {
    return res.status(400).json({ error: 'Add at least one tree species with a count.' });
  }

  const normalizedBatches = [];
  let totalCount = 0;
  for (const b of batches) {
    const species = b?.species?.trim();
    const count = parseInt(b?.count, 10);
    if (!species || Number.isNaN(count) || count < 1 || count > 200) {
      return res.status(400).json({ error: 'Each species entry needs a name and count between 1 and 200.' });
    }
    normalizedBatches.push({ species, count });
    totalCount += count;
  }

  if (totalCount > 500) {
    return res.status(400).json({ error: 'A single plantation drive can log up to 500 trees at once.' });
  }

  const dateStr = planted_date?.trim() || new Date().toISOString().slice(0, 10);
  const year = parseInt(dateStr.slice(0, 4), 10) || new Date().getFullYear();

  const insertDrive = db.prepare(`
    INSERT INTO plantation_drives (organization_id, title, site_name, latitude, longitude, planted_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertTree = db.prepare(`
    INSERT INTO trees (tree_code, drive_id, organization_id, species, latitude, longitude, status, planted_date, last_checked_at)
    VALUES (?, ?, ?, ?, ?, ?, 'healthy', ?, datetime('now'))
  `);

  const insertLog = db.prepare(`
    INSERT INTO status_logs (tree_id, previous_status, new_status, note, updated_by_org_id)
    VALUES (?, NULL, 'healthy', ?, ?)
  `);

  const createdTrees = [];
  let driveId;

  db.exec('BEGIN');
  try {
    driveId = Number(
      insertDrive.run(req.org.id, title.trim(), site_name.trim(), lat, lng, dateStr, (notes || '').trim()).lastInsertRowid
    );

    let seq = getNextTreeSequence();
    let offsetIdx = 0;

    for (const batch of normalizedBatches) {
      for (let i = 0; i < batch.count; i++) {
        const treeCode = formatTreeCode(seq, year);
        const angle = offsetIdx * 1.1;
        const radius = totalCount === 1 ? 0 : 0.00008 + (offsetIdx % 4) * 0.00006;
        const treeLat = Number((lat + Math.sin(angle) * radius).toFixed(6));
        const treeLng = Number((lng + Math.cos(angle) * radius).toFixed(6));

        const treeId = Number(
          insertTree.run(treeCode, driveId, req.org.id, batch.species, treeLat, treeLng, dateStr).lastInsertRowid
        );

        insertLog.run(treeId, `Planted during ${title.trim()} at ${site_name.trim()}.`, req.org.id);

        createdTrees.push({
          id: treeId,
          tree_code: treeCode,
          species: batch.species,
          latitude: treeLat,
          longitude: treeLng,
          status: 'healthy',
          planted_date: dateStr,
        });

        seq++;
        offsetIdx++;
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Failed to log plantation drive.', details: err.message });
  }

  res.status(201).json({
    drive_id: driveId,
    total_created: createdTrees.length,
    trees: createdTrees,
  });
});

export default router;
