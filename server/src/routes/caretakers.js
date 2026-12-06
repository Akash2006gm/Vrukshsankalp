import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

// List all caretakers belonging to the signed-in coordinator's organization
router.get('/', requireAuth, requireRole('coordinator', 'admin'), (req, res) => {
  const caretakers = db
    .prepare(
      `SELECT
         u.id,
         u.organization_id,
         u.name,
         u.email,
         u.role,
         u.created_at,
         COUNT(DISTINCT z.id) AS assigned_zones
       FROM users u
       LEFT JOIN zones z ON (z.caretaker_id = u.id OR z.backup_caretaker_id = u.id)
       WHERE u.organization_id = ? AND u.role = 'caretaker'
       GROUP BY u.id
       ORDER BY u.name ASC`
    )
    .all(req.user.organization_id);

  res.json({ caretakers });
});

// Coordinator/Admin creates a caretaker account for their organization
router.post('/', requireAuth, requireRole('coordinator', 'admin'), (req, res) => {
  const { name, email, password } = req.body || {};

  if (!name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'A user with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare(
      `INSERT INTO users (organization_id, name, email, password_hash, role)
       VALUES (?, ?, ?, ?, 'caretaker')`
    )
    .run(req.user.organization_id, name.trim(), normalizedEmail, passwordHash);

  const caretaker = db
    .prepare('SELECT id, organization_id, name, email, role, created_at FROM users WHERE id = ?')
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ caretaker });
});

export default router;
