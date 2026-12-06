import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, requireAuth } from '../auth.js';

const router = Router();

// Register a new organization + its primary coordinator user + a default zone
router.post('/register', (req, res) => {
  const { name, type, coordinator_name, email, password, city } = req.body || {};

  if (!name?.trim() || !type?.trim() || !coordinator_name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ error: 'All required fields must be filled.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingOrg = db.prepare('SELECT id FROM organizations WHERE email = ?').get(normalizedEmail);
  const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existingOrg || existingUser) {
    return res.status(409).json({ error: 'An account with this email is already registered.' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  let org;
  let user;

  db.exec('BEGIN');
  try {
    const orgResult = db
      .prepare(
        `INSERT INTO organizations (name, type, coordinator_name, email, password_hash, city)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(name.trim(), type.trim(), coordinator_name.trim(), normalizedEmail, passwordHash, (city || 'Vijayapura').trim());

    const orgId = Number(orgResult.lastInsertRowid);

    const userResult = db
      .prepare(
        `INSERT INTO users (organization_id, name, email, password_hash, role)
         VALUES (?, ?, ?, ?, 'coordinator')`
      )
      .run(orgId, coordinator_name.trim(), normalizedEmail, passwordHash);

    const userId = Number(userResult.lastInsertRowid);

    // Create a default zone so newly registered organizations can start logging trees right away
    db.prepare(
      `INSERT INTO zones (organization_id, name, area_sqm, caretaker_id)
       VALUES (?, 'Main Zone', 1000, ?)`
    ).run(orgId, userId);

    org = db
      .prepare('SELECT id, name, type, coordinator_name, email, city, created_at FROM organizations WHERE id = ?')
      .get(orgId);
    user = db
      .prepare('SELECT id, organization_id, name, email, role, created_at FROM users WHERE id = ?')
      .get(userId);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Failed to register organization.' });
  }

  const token = signToken(org, user);
  res.status(201).json({ token, organization: org, user });
});

// Unified login for coordinators, admins, and caretakers
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email?.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
  let org;

  if (user) {
    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    org = db
      .prepare('SELECT id, name, type, coordinator_name, email, city, created_at FROM organizations WHERE id = ?')
      .get(user.organization_id);
  } else {
    // Fallback for legacy organization rows without a user entry
    const legacyOrg = db.prepare('SELECT * FROM organizations WHERE email = ?').get(normalizedEmail);
    if (!legacyOrg || !bcrypt.compareSync(password, legacyOrg.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const resUser = db
      .prepare(
        `INSERT INTO users (organization_id, name, email, password_hash, role)
         VALUES (?, ?, ?, ?, 'coordinator')`
      )
      .run(legacyOrg.id, legacyOrg.coordinator_name, legacyOrg.email, legacyOrg.password_hash);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(resUser.lastInsertRowid));
    org = {
      id: legacyOrg.id,
      name: legacyOrg.name,
      type: legacyOrg.type,
      coordinator_name: legacyOrg.coordinator_name,
      email: legacyOrg.email,
      city: legacyOrg.city,
      created_at: legacyOrg.created_at,
    };
  }

  const safeUser = {
    id: user.id,
    organization_id: user.organization_id,
    name: user.name,
    email: user.email,
    role: user.role,
    created_at: user.created_at,
  };

  const token = signToken(org, safeUser);
  res.json({ token, organization: org, user: safeUser });
});

router.get('/me', requireAuth, (req, res) => {
  const org = db
    .prepare('SELECT id, name, type, coordinator_name, email, city, created_at FROM organizations WHERE id = ?')
    .get(req.org.id);

  if (!org) {
    return res.status(404).json({ error: 'Organization not found.' });
  }

  const user = req.user.id
    ? db
        .prepare('SELECT id, organization_id, name, email, role, created_at FROM users WHERE id = ?')
        .get(req.user.id)
    : null;

  res.json({
    organization: org,
    user: user || {
      id: null,
      organization_id: org.id,
      name: org.coordinator_name,
      email: org.email,
      role: req.user.role || 'coordinator',
    },
  });
});

export default router;
