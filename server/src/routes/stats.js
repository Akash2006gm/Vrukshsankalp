import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

router.get('/overview', (req, res) => {
  const totals = db
    .prepare(`
      SELECT
        COUNT(*) AS total_trees,
        SUM(CASE WHEN status = 'healthy' THEN 1 ELSE 0 END) AS healthy,
        SUM(CASE WHEN status = 'needs_care' THEN 1 ELSE 0 END) AS needs_care,
        SUM(CASE WHEN status = 'dead' THEN 1 ELSE 0 END) AS dead,
        COUNT(DISTINCT species) AS unique_species
      FROM trees
    `)
    .get();

  const orgCount = db.prepare('SELECT COUNT(*) AS count FROM organizations').get().count;
  const driveCount = db.prepare('SELECT COUNT(*) AS count FROM plantation_drives').get().count;

  const totalTrees = totals.total_trees || 0;
  const healthy = totals.healthy || 0;
  const needsCare = totals.needs_care || 0;
  const dead = totals.dead || 0;
  const alive = healthy + needsCare;
  const survivalRate = totalTrees > 0 ? Number(((alive / totalTrees) * 100).toFixed(1)) : 0;

  const speciesBreakdown = db
    .prepare(`
      SELECT
        species,
        COUNT(*) AS total,
        SUM(CASE WHEN status != 'dead' THEN 1 ELSE 0 END) AS alive,
        SUM(CASE WHEN status = 'healthy' THEN 1 ELSE 0 END) AS healthy,
        SUM(CASE WHEN status = 'needs_care' THEN 1 ELSE 0 END) AS needs_care,
        SUM(CASE WHEN status = 'dead' THEN 1 ELSE 0 END) AS dead
      FROM trees
      GROUP BY species
      ORDER BY total DESC, species ASC
    `)
    .all()
    .map((row) => ({
      ...row,
      survival_rate: row.total > 0 ? Number(((row.alive / row.total) * 100).toFixed(1)) : 0,
    }));

  const recentDrives = db
    .prepare(`
      SELECT
        d.id,
        d.title,
        d.site_name,
        d.latitude,
        d.longitude,
        d.planted_date,
        o.name AS organization_name,
        COUNT(t.id) AS total_trees,
        SUM(CASE WHEN t.status != 'dead' THEN 1 ELSE 0 END) AS alive_trees,
        SUM(CASE WHEN t.status = 'healthy' THEN 1 ELSE 0 END) AS healthy_count,
        SUM(CASE WHEN t.status = 'needs_care' THEN 1 ELSE 0 END) AS needs_care_count,
        SUM(CASE WHEN t.status = 'dead' THEN 1 ELSE 0 END) AS dead_count
      FROM plantation_drives d
      JOIN organizations o ON o.id = d.organization_id
      LEFT JOIN trees t ON t.drive_id = d.id
      GROUP BY d.id
      ORDER BY d.planted_date DESC, d.id DESC
      LIMIT 6
    `)
    .all();

  res.json({
    summary: {
      total_trees: totalTrees,
      healthy,
      needs_care: needsCare,
      dead,
      alive,
      survival_rate: survivalRate,
      unique_species: totals.unique_species || 0,
      total_organizations: orgCount,
      total_drives: driveCount,
    },
    species_breakdown: speciesBreakdown,
    recent_drives: recentDrives,
  });
});

export default router;
