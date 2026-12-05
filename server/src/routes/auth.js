import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, requireAuth } from '../auth.js';

const router = Router();

router.post('/register', (req, res) => {
  const { name, type, coordinator_name, email, password, city } = req.body || {};

  if (!name?.trim() || !type?.trim() || !coordinator_name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ error: 'All required fields must be filled.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM organizations WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An organization with this email is already registered.' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare(
      `INSERT INTO organizations (name, type, coordinator_name, email, password_hash, city)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name.trim(), type.trim(), coordinator_name.trim(), normalizedEmail, passwordHash, (city || 'Vijayapura').trim());

  const org = db
    .prepare('SELECT id, name, type, coordinator_name, email, city, created_at FROM organizations WHERE id = ?')
    .get(Number(result.lastInsertRowid));

  const token = signToken(org);
  res.status(201).json({ token, organization: org });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email?.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const org = db
    .prepare('SELECT * FROM organizations WHERE email = ?')
    .get(email.trim().toLowerCase());

  if (!org || !bcrypt.compareSync(password, org.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const safeOrg = {
    id: org.id,
    name: org.name,
    type: org.type,
    coordinator_name: org.coordinator_name,
    email: org.email,
    city: org.city,
    created_at: org.created_at,
  };

  const token = signToken(safeOrg);
  res.json({ token, organization: safeOrg });
});

router.get('/me', requireAuth, (req, res) => {
  const org = db
    .prepare('SELECT id, name, type, coordinator_name, email, city, created_at FROM organizations WHERE id = ?')
    .get(req.org.id);

  if (!org) {
    return res.status(404).json({ error: 'Organization not found.' });
  }
  res.json({ organization: org });
});

export default router;
