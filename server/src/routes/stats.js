import { Router } from 'express';
import { db } from '../db.js';
import { CANOPY_AREA_SQM, OVERDUE_DAYS } from '../config.js';

const router = Router();

router.get('/overview', (req, res) => {
  const orgIdFilter = req.query.org_id && !Number.isNaN(Number(req.query.org_id)) ? Number(req.query.org_id) : null;
  const whereOrg = orgIdFilter ? 'WHERE organization_id = ?' : '';
  const whereTreeOrg = orgIdFilter ? 'WHERE t.organization_id = ?' : '';
  const orgParams = orgIdFilter ? [orgIdFilter] : [];

  const totals = db
    .prepare(`
      SELECT
        COUNT(*) AS total_trees,
        SUM(CASE WHEN status = 'healthy' THEN 1 ELSE 0 END) AS healthy,
        SUM(CASE WHEN status = 'needs_care' THEN 1 ELSE 0 END) AS needs_care,
        SUM(CASE WHEN status = 'dead' THEN 1 ELSE 0 END) AS dead,
        SUM(CASE WHEN status != 'dead' AND (julianday('now') - julianday(last_updated)) >= ? THEN 1 ELSE 0 END) AS overdue_count,
        COUNT(DISTINCT species) AS unique_species
      FROM trees
      ${whereOrg}
    `)
    .get(OVERDUE_DAYS, ...orgParams);

  const orgCount = db.prepare('SELECT COUNT(*) AS count FROM organizations').get().count;
  const driveCount = db.prepare(`SELECT COUNT(*) AS count FROM plantation_drives ${whereOrg}`).get(...orgParams).count;

  const unverifiedCount = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM status_logs l
       JOIN trees t ON t.id = l.tree_id
       WHERE l.verification_status = 'submitted' ${orgIdFilter ? 'AND t.organization_id = ?' : ''}`
    )
    .get(...orgParams).count;

  const totalTrees = totals.total_trees || 0;
  const healthy = totals.healthy || 0;
  const needsCare = totals.needs_care || 0;
  const dead = totals.dead || 0;
  const alive = healthy + needsCare;
  const overdueCount = totals.overdue_count || 0;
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
      ${whereOrg}
      GROUP BY species
      ORDER BY total DESC, species ASC
    `)
    .all(...orgParams)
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
      ${orgIdFilter ? 'WHERE d.organization_id = ?' : ''}
      GROUP BY d.id
      ORDER BY d.planted_date DESC, d.id DESC
      LIMIT 6
    `)
    .all(...orgParams);

  // Overdue trees list for dashboard alerts (zone, tree ID, days since update, assigned caretaker)
  const overdueTrees = db
    .prepare(`
      SELECT
        t.id,
        t.tree_code,
        t.species,
        t.status,
        t.zone_id,
        t.organization_id,
        z.name AS zone_name,
        z.caretaker_id,
        ct.name AS caretaker_name,
        o.name AS organization_name,
        CAST(julianday('now') - julianday(t.last_updated) AS INTEGER) AS days_since_update
      FROM trees t
      JOIN organizations o ON o.id = t.organization_id
      LEFT JOIN zones z ON z.id = t.zone_id
      LEFT JOIN users ct ON ct.id = z.caretaker_id
      WHERE t.status != 'dead'
        AND (julianday('now') - julianday(t.last_updated)) >= ?
        ${orgIdFilter ? 'AND t.organization_id = ?' : ''}
      ORDER BY days_since_update DESC, t.id ASC
    `)
    .all(OVERDUE_DAYS, ...orgParams);

  // Per-zone green cover estimate (alive trees only)
  const zoneRows = db
    .prepare(`
      SELECT
        z.id,
        z.name,
        z.area_sqm,
        z.organization_id,
        z.caretaker_id,
        o.name AS organization_name,
        ct.name AS caretaker_name
      FROM zones z
      JOIN organizations o ON o.id = z.organization_id
      LEFT JOIN users ct ON ct.id = z.caretaker_id
      ${orgIdFilter ? 'WHERE z.organization_id = ?' : ''}
      ORDER BY o.name ASC, z.name ASC
    `)
    .all(...orgParams);

  const allTrees = db
    .prepare(`
      SELECT id, zone_id, status, canopy_size, planted_date,
             CAST(julianday('now') - julianday(last_updated) AS INTEGER) AS days_since_update
      FROM trees t
      ${whereTreeOrg}
    `)
    .all(...orgParams);

  const zonesGreenCover = zoneRows.map((z) => {
    const zTrees = allTrees.filter((t) => t.zone_id === z.id);
    let aliveInZone = 0;
    let overdueInZone = 0;
    let canopySqm = 0;
    for (const t of zTrees) {
      if (t.status !== 'dead') {
        aliveInZone += 1;
        canopySqm += CANOPY_AREA_SQM[t.canopy_size] || CANOPY_AREA_SQM.small;
        if ((t.days_since_update ?? 0) >= OVERDUE_DAYS) {
          overdueInZone += 1;
        }
      }
    }
    const areaSqm = Number(z.area_sqm) || 1;
    const greenCoverPct = Math.min(100, Number(((canopySqm / areaSqm) * 100).toFixed(1)));
    return {
      ...z,
      total_trees: zTrees.length,
      alive_trees: aliveInZone,
      overdue_trees: overdueInZone,
      estimated_canopy_sqm: canopySqm,
      green_cover_pct: greenCoverPct,
    };
  });

  // 3-month green cover estimate trend (based on planting dates of alive trees across all zones)
  const totalZoneArea = zonesGreenCover.reduce((acc, z) => acc + (Number(z.area_sqm) || 0), 0);
  const greenCoverTrend = [];
  if (totalZoneArea > 0 && allTrees.length > 0) {
    const offsets = [
      { monthsAgo: 3, label: '3 months ago' },
      { monthsAgo: 2, label: '2 months ago' },
      { monthsAgo: 1, label: '1 month ago' },
      { monthsAgo: 0, label: 'Current' },
    ];
    for (const pt of offsets) {
      const cutoff = new Date();
      cutoff.setMonth(cutoff.getMonth() - pt.monthsAgo);
      const cutoffStr = cutoff.toISOString().slice(0, 10);

      let canopyAtCutoff = 0;
      let aliveAtCutoff = 0;
      for (const t of allTrees) {
        if (t.status !== 'dead' && t.planted_date <= cutoffStr) {
          aliveAtCutoff += 1;
          canopyAtCutoff += CANOPY_AREA_SQM[t.canopy_size] || CANOPY_AREA_SQM.small;
        }
      }
      const pct = Math.min(100, Number(((canopyAtCutoff / totalZoneArea) * 100).toFixed(1)));
      greenCoverTrend.push({
        label: pt.label,
        date: cutoffStr,
        alive_trees: aliveAtCutoff,
        estimated_canopy_sqm: canopyAtCutoff,
        green_cover_pct: pct,
      });
    }
  }

  res.json({
    summary: {
      total_trees: totalTrees,
      healthy,
      needs_care: needsCare,
      dead,
      alive,
      overdue_count: overdueCount,
      unverified_count: unverifiedCount,
      survival_rate: survivalRate,
      unique_species: totals.unique_species || 0,
      total_organizations: orgCount,
      total_drives: driveCount,
    },
    species_breakdown: speciesBreakdown,
    recent_drives: recentDrives,
    overdue_trees: overdueTrees,
    zones_green_cover: zonesGreenCover,
    green_cover_trend: greenCoverTrend,
    canopy_config: CANOPY_AREA_SQM,
    overdue_days: OVERDUE_DAYS,
  });
});

export default router;
