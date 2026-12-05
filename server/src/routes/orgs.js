import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const organizations = db
    .prepare(`
      SELECT
        o.id,
        o.name,
        o.type,
        o.coordinator_name,
        o.email,
        o.city,
        o.created_at,
        COUNT(DISTINCT d.id) AS total_drives,
        COUNT(t.id) AS total_trees,
        SUM(CASE WHEN t.status = 'healthy' THEN 1 ELSE 0 END) AS healthy_count,
        SUM(CASE WHEN t.status = 'needs_care' THEN 1 ELSE 0 END) AS needs_care_count,
        SUM(CASE WHEN t.status = 'dead' THEN 1 ELSE 0 END) AS dead_count
      FROM organizations o
      LEFT JOIN plantation_drives d ON d.organization_id = o.id
      LEFT JOIN trees t ON t.organization_id = o.id
      GROUP BY o.id
      ORDER BY total_trees DESC, o.name ASC
    `)
    .all()
    .map((org) => {
      const total = org.total_trees || 0;
      const alive = (org.healthy_count || 0) + (org.needs_care_count || 0);
      return {
        ...org,
        alive_count: alive,
        survival_rate: total > 0 ? Number(((alive / total) * 100).toFixed(1)) : 0,
      };
    });

  res.json({ organizations });
});

export default router;
