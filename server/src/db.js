import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { getDefaultCanopySize } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'vrukshsankalp.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// Core schema: organizations, users (roles), zones, plantation_drives, trees, and status_logs
db.exec(`
  CREATE TABLE IF NOT EXISTS organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    coordinator_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Vijayapura',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'coordinator', 'caretaker')) DEFAULT 'caretaker',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    area_sqm REAL NOT NULL DEFAULT 1000,
    caretaker_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    backup_caretaker_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS plantation_drives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER NOT NULL REFERENCES organizations(id),
    title TEXT NOT NULL,
    site_name TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    planted_date TEXT NOT NULL,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS trees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tree_code TEXT UNIQUE NOT NULL,
    drive_id INTEGER NOT NULL REFERENCES plantation_drives(id),
    organization_id INTEGER NOT NULL REFERENCES organizations(id),
    zone_id INTEGER REFERENCES zones(id),
    species TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('healthy', 'needs_care', 'dead')) DEFAULT 'healthy',
    canopy_size TEXT NOT NULL CHECK(canopy_size IN ('small', 'medium', 'large')) DEFAULT 'small',
    photo_url TEXT DEFAULT '',
    planted_date TEXT NOT NULL,
    last_checked_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_updated TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS status_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tree_id INTEGER NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
    previous_status TEXT,
    new_status TEXT NOT NULL CHECK(new_status IN ('healthy', 'needs_care', 'dead')),
    note TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    latitude REAL,
    longitude REAL,
    updated_by_org_id INTEGER REFERENCES organizations(id),
    updated_by_user_id INTEGER REFERENCES users(id),
    updated_by_name TEXT DEFAULT '',
    verification_status TEXT NOT NULL CHECK(verification_status IN ('submitted', 'verified')) DEFAULT 'submitted',
    verified_by_user_id INTEGER REFERENCES users(id),
    verified_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_users_org ON users(organization_id);
  CREATE INDEX IF NOT EXISTS idx_zones_org ON zones(organization_id);
  CREATE INDEX IF NOT EXISTS idx_zones_caretaker ON zones(caretaker_id);
  CREATE INDEX IF NOT EXISTS idx_trees_org ON trees(organization_id);
  CREATE INDEX IF NOT EXISTS idx_trees_status ON trees(status);
  CREATE INDEX IF NOT EXISTS idx_trees_species ON trees(species);
  CREATE INDEX IF NOT EXISTS idx_trees_code ON trees(tree_code);
  CREATE INDEX IF NOT EXISTS idx_status_logs_tree ON status_logs(tree_id);
`);

// Safe column migrations for existing SQLite databases created before these extensions
const alterStatements = [
  "ALTER TABLE trees ADD COLUMN photo_url TEXT DEFAULT ''",
  'ALTER TABLE trees ADD COLUMN zone_id INTEGER REFERENCES zones(id)',
  'ALTER TABLE trees ADD COLUMN last_updated TEXT',
  "ALTER TABLE trees ADD COLUMN canopy_size TEXT DEFAULT 'small'",
  "ALTER TABLE status_logs ADD COLUMN photo_url TEXT DEFAULT ''",
  'ALTER TABLE status_logs ADD COLUMN latitude REAL',
  'ALTER TABLE status_logs ADD COLUMN longitude REAL',
  'ALTER TABLE status_logs ADD COLUMN updated_by_user_id INTEGER REFERENCES users(id)',
  "ALTER TABLE status_logs ADD COLUMN updated_by_name TEXT DEFAULT ''",
  "ALTER TABLE status_logs ADD COLUMN verification_status TEXT DEFAULT 'verified'",
  'ALTER TABLE status_logs ADD COLUMN verified_by_user_id INTEGER REFERENCES users(id)',
  'ALTER TABLE status_logs ADD COLUMN verified_at TEXT',
];

for (const sql of alterStatements) {
  try {
    db.exec(sql);
  } catch {
    // Column already exists
  }
}

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_trees_zone ON trees(zone_id);
  CREATE INDEX IF NOT EXISTS idx_status_logs_verif ON status_logs(verification_status);
`);

// Migrate existing organizations, trees, and logs without losing any data
function migrateExistingRecords() {
  // 1. Ensure every existing organization has a coordinator user row in `users`
  const orgs = db.prepare('SELECT * FROM organizations').all();
  for (const org of orgs) {
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(org.email);
    if (!existingUser) {
      db.prepare(
        `INSERT INTO users (organization_id, name, email, password_hash, role)
         VALUES (?, ?, ?, ?, 'coordinator')`
      ).run(org.id, org.coordinator_name, org.email, org.password_hash);
    }
  }

  // 2. Assign any existing trees with NULL zone_id to a Default Zone for their organization
  const orgsWithUnzonedTrees = db
    .prepare('SELECT DISTINCT organization_id FROM trees WHERE zone_id IS NULL')
    .all();

  for (const { organization_id } of orgsWithUnzonedTrees) {
    let defaultZone = db
      .prepare("SELECT id FROM zones WHERE organization_id = ? AND name = 'Default Zone' LIMIT 1")
      .get(organization_id);

    if (!defaultZone) {
      const coord = db
        .prepare("SELECT id FROM users WHERE organization_id = ? AND role IN ('coordinator', 'admin') LIMIT 1")
        .get(organization_id);
      const res = db
        .prepare(
          `INSERT INTO zones (organization_id, name, area_sqm, caretaker_id)
           VALUES (?, 'Default Zone', 1000, ?)`
        )
        .run(organization_id, coord?.id || null);
      defaultZone = { id: Number(res.lastInsertRowid) };
    }

    db.prepare('UPDATE trees SET zone_id = ? WHERE organization_id = ? AND zone_id IS NULL').run(
      defaultZone.id,
      organization_id
    );
  }

  // 3. Backfill last_updated and canopy_size on existing trees
  db.exec(`
    UPDATE trees
    SET last_updated = COALESCE(last_checked_at, created_at, datetime('now'))
    WHERE last_updated IS NULL OR last_updated = '';
  `);

  const treesMissingCanopy = db
    .prepare("SELECT id, species, planted_date FROM trees WHERE canopy_size IS NULL OR canopy_size = ''")
    .all();
  const updateCanopy = db.prepare('UPDATE trees SET canopy_size = ? WHERE id = ?');
  for (const t of treesMissingCanopy) {
    updateCanopy.run(getDefaultCanopySize(t.species, t.planted_date), t.id);
  }

  // 4. Backfill verification_status on legacy status_logs
  db.exec(`
    UPDATE status_logs
    SET verification_status = 'verified'
    WHERE verification_status IS NULL;
  `);
}

// Seed "College Campus" demo organization, zones, caretakers, and ~30 realistic trees
function seedCollegeCampusData() {
  const existingCampus = db
    .prepare("SELECT id FROM organizations WHERE email = 'campus@college.edu'")
    .get();
  if (existingCampus) {
    return;
  }

  const passwordHash = bcrypt.hashSync('password123', 10);

  db.exec('BEGIN');
  try {
    // 1. Organization: College Campus
    const orgId = Number(
      db
        .prepare(
          `INSERT INTO organizations (name, type, coordinator_name, email, password_hash, city)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          'College Campus',
          'College Campus',
          'Dr. Ramesh Kulkarni',
          'campus@college.edu',
          passwordHash,
          'Vijayapura'
        ).lastInsertRowid
    );

    // 2. Coordinator & Caretaker accounts
    const coordinatorId = Number(
      db
        .prepare(
          `INSERT INTO users (organization_id, name, email, password_hash, role)
           VALUES (?, ?, ?, ?, 'coordinator')`
        )
        .run(orgId, 'Dr. Ramesh Kulkarni', 'campus@college.edu', passwordHash).lastInsertRowid
    );

    const gardenerId = Number(
      db
        .prepare(
          `INSERT INTO users (organization_id, name, email, password_hash, role)
           VALUES (?, ?, ?, ?, 'caretaker')`
        )
        .run(orgId, 'College Gardener', 'gardener@college.edu', passwordHash).lastInsertRowid
    );

    const assistantId = Number(
      db
        .prepare(
          `INSERT INTO users (organization_id, name, email, password_hash, role)
           VALUES (?, ?, ?, ?, 'caretaker')`
        )
        .run(orgId, 'Assistant Gardener', 'assistant@college.edu', passwordHash).lastInsertRowid
    );

    // 3. Zones: Main Block, Hostel, Playground
    const mainBlockId = Number(
      db
        .prepare(
          `INSERT INTO zones (organization_id, name, area_sqm, caretaker_id, backup_caretaker_id)
           VALUES (?, 'Main Block', 1200, ?, ?)`
        )
        .run(orgId, gardenerId, assistantId).lastInsertRowid
    );

    const hostelId = Number(
      db
        .prepare(
          `INSERT INTO zones (organization_id, name, area_sqm, caretaker_id, backup_caretaker_id)
           VALUES (?, 'Hostel', 900, ?, NULL)`
        )
        .run(orgId, gardenerId).lastInsertRowid
    );

    const playgroundId = Number(
      db
        .prepare(
          `INSERT INTO zones (organization_id, name, area_sqm, caretaker_id, backup_caretaker_id)
           VALUES (?, 'Playground', 1500, ?, ?)`
        )
        .run(orgId, gardenerId, assistantId).lastInsertRowid
    );

    // Helper to build ISO date strings relative to today
    const daysAgoDate = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const daysAgoTs = (days) =>
      new Date(Date.now() - days * 86400000).toISOString().slice(0, 19).replace('T', ' ');

    // 4. Plantation drives for the 3 zones
    const driveMain = Number(
      db
        .prepare(
          `INSERT INTO plantation_drives (organization_id, title, site_name, latitude, longitude, planted_date, notes)
           VALUES (?, 'Campus Avenue Greening', 'Main Block', 16.8482, 75.7176, ?, 'Shade trees along main academic block')`
        )
        .run(orgId, daysAgoDate(120)).lastInsertRowid
    );

    const driveHostel = Number(
      db
        .prepare(
          `INSERT INTO plantation_drives (organization_id, title, site_name, latitude, longitude, planted_date, notes)
           VALUES (?, 'Hostel Courtyard Drive', 'Hostel', 16.8468, 75.7192, ?, 'Fruit and shade saplings near student hostel')`
        )
        .run(orgId, daysAgoDate(75)).lastInsertRowid
    );

    const drivePlayground = Number(
      db
        .prepare(
          `INSERT INTO plantation_drives (organization_id, title, site_name, latitude, longitude, planted_date, notes)
           VALUES (?, 'Playground Perimeter Belt', 'Playground', 16.8491, 75.7198, ?, 'Boundary windbreak and shade belt')`
        )
        .run(orgId, daysAgoDate(35)).lastInsertRowid
    );

    // 5. 30 sample trees across the 3 zones (with varied ages, canopy sizes, and overdue flags)
    const sampleTrees = [
      // Main Block (10 trees)
      { zoneId: mainBlockId, driveId: driveMain, species: 'Neem', lat: 16.8481, lng: 75.7173, status: 'healthy', canopy: 'large', plantedDaysAgo: 400, updatedDaysAgo: 5 },
      { zoneId: mainBlockId, driveId: driveMain, species: 'Peepal', lat: 16.8483, lng: 75.7175, status: 'healthy', canopy: 'large', plantedDaysAgo: 400, updatedDaysAgo: 12 },
      { zoneId: mainBlockId, driveId: driveMain, species: 'Ashoka', lat: 16.8485, lng: 75.7177, status: 'healthy', canopy: 'medium', plantedDaysAgo: 120, updatedDaysAgo: 8 },
      { zoneId: mainBlockId, driveId: driveMain, species: 'Banyan', lat: 16.8480, lng: 75.7179, status: 'healthy', canopy: 'large', plantedDaysAgo: 420, updatedDaysAgo: 38 }, // Overdue
      { zoneId: mainBlockId, driveId: driveMain, species: 'Pongamia', lat: 16.8484, lng: 75.7181, status: 'needs_care', canopy: 'medium', plantedDaysAgo: 120, updatedDaysAgo: 34 }, // Overdue
      { zoneId: mainBlockId, driveId: driveMain, species: 'Neem', lat: 16.8486, lng: 75.7174, status: 'healthy', canopy: 'medium', plantedDaysAgo: 110, updatedDaysAgo: 25 }, // Due this week
      { zoneId: mainBlockId, driveId: driveMain, species: 'Gulmohar', lat: 16.8479, lng: 75.7176, status: 'healthy', canopy: 'medium', plantedDaysAgo: 95, updatedDaysAgo: 4 },
      { zoneId: mainBlockId, driveId: driveMain, species: 'Jamun', lat: 16.8482, lng: 75.7182, status: 'healthy', canopy: 'small', plantedDaysAgo: 55, updatedDaysAgo: 14 },
      { zoneId: mainBlockId, driveId: driveMain, species: 'Ashoka', lat: 16.8487, lng: 75.7179, status: 'dead', canopy: 'small', plantedDaysAgo: 120, updatedDaysAgo: 20 },
      { zoneId: mainBlockId, driveId: driveMain, species: 'Arjun', lat: 16.8481, lng: 75.7184, status: 'healthy', canopy: 'small', plantedDaysAgo: 25, updatedDaysAgo: 3 },

      // Hostel (10 trees)
      { zoneId: hostelId, driveId: driveHostel, species: 'Mango', lat: 16.8466, lng: 75.7190, status: 'healthy', canopy: 'medium', plantedDaysAgo: 180, updatedDaysAgo: 6 },
      { zoneId: hostelId, driveId: driveHostel, species: 'Jamun', lat: 16.8468, lng: 75.7193, status: 'healthy', canopy: 'medium', plantedDaysAgo: 180, updatedDaysAgo: 10 },
      { zoneId: hostelId, driveId: driveHostel, species: 'Neem', lat: 16.8470, lng: 75.7191, status: 'needs_care', canopy: 'medium', plantedDaysAgo: 120, updatedDaysAgo: 42 }, // Overdue
      { zoneId: hostelId, driveId: driveHostel, species: 'Custard Apple', lat: 16.8467, lng: 75.7195, status: 'healthy', canopy: 'small', plantedDaysAgo: 75, updatedDaysAgo: 33 }, // Overdue
      { zoneId: hostelId, driveId: driveHostel, species: 'Pongamia', lat: 16.8469, lng: 75.7188, status: 'healthy', canopy: 'small', plantedDaysAgo: 75, updatedDaysAgo: 26 }, // Due this week
      { zoneId: hostelId, driveId: driveHostel, species: 'Mango', lat: 16.8471, lng: 75.7194, status: 'healthy', canopy: 'small', plantedDaysAgo: 70, updatedDaysAgo: 9 },
      { zoneId: hostelId, driveId: driveHostel, species: 'Tamarind', lat: 16.8465, lng: 75.7192, status: 'healthy', canopy: 'large', plantedDaysAgo: 380, updatedDaysAgo: 7 },
      { zoneId: hostelId, driveId: driveHostel, species: 'Ashoka', lat: 16.8472, lng: 75.7190, status: 'needs_care', canopy: 'small', plantedDaysAgo: 65, updatedDaysAgo: 24 }, // Due this week
      { zoneId: hostelId, driveId: driveHostel, species: 'Neem', lat: 16.8466, lng: 75.7196, status: 'healthy', canopy: 'small', plantedDaysAgo: 20, updatedDaysAgo: 2 },
      { zoneId: hostelId, driveId: driveHostel, species: 'Jamun', lat: 16.8469, lng: 75.7197, status: 'dead', canopy: 'small', plantedDaysAgo: 75, updatedDaysAgo: 18 },

      // Playground (10 trees)
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Rain Tree', lat: 16.8490, lng: 75.7195, status: 'healthy', canopy: 'large', plantedDaysAgo: 450, updatedDaysAgo: 11 },
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Peepal', lat: 16.8492, lng: 75.7197, status: 'healthy', canopy: 'large', plantedDaysAgo: 450, updatedDaysAgo: 45 }, // Overdue
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Neem', lat: 16.8494, lng: 75.7199, status: 'healthy', canopy: 'medium', plantedDaysAgo: 150, updatedDaysAgo: 31 }, // Overdue
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Gulmohar', lat: 16.8489, lng: 75.7201, status: 'needs_care', canopy: 'medium', plantedDaysAgo: 150, updatedDaysAgo: 36 }, // Overdue
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Pongamia', lat: 16.8493, lng: 75.7202, status: 'healthy', canopy: 'small', plantedDaysAgo: 35, updatedDaysAgo: 25 }, // Due this week
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Arjun', lat: 16.8495, lng: 75.7196, status: 'healthy', canopy: 'small', plantedDaysAgo: 35, updatedDaysAgo: 5 },
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Tamarind', lat: 16.8488, lng: 75.7198, status: 'healthy', canopy: 'small', plantedDaysAgo: 35, updatedDaysAgo: 8 },
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Neem', lat: 16.8491, lng: 75.7204, status: 'healthy', canopy: 'small', plantedDaysAgo: 30, updatedDaysAgo: 13 },
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Ashoka', lat: 16.8496, lng: 75.7200, status: 'healthy', canopy: 'small', plantedDaysAgo: 18, updatedDaysAgo: 4 },
      { zoneId: playgroundId, driveId: drivePlayground, species: 'Mango', lat: 16.8492, lng: 75.7193, status: 'healthy', canopy: 'small', plantedDaysAgo: 15, updatedDaysAgo: 1 },
    ];

    let seq = getNextTreeSequence();
    const insertTree = db.prepare(`
      INSERT INTO trees (
        tree_code, drive_id, organization_id, zone_id, species,
        latitude, longitude, status, canopy_size, planted_date, last_checked_at, last_updated
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertLog = db.prepare(`
      INSERT INTO status_logs (
        tree_id, previous_status, new_status, note, photo_url,
        latitude, longitude, updated_by_org_id, updated_by_user_id, updated_by_name,
        verification_status, verified_by_user_id, verified_at, created_at
      )
      VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    sampleTrees.forEach((item, idx) => {
      const plantedDate = daysAgoDate(item.plantedDaysAgo);
      const year = parseInt(plantedDate.slice(0, 4), 10) || new Date().getFullYear();
      const treeCode = formatTreeCode(seq++, year);
      const updatedTs = daysAgoTs(item.updatedDaysAgo);

      const treeId = Number(
        insertTree.run(
          treeCode,
          item.driveId,
          orgId,
          item.zoneId,
          item.species,
          item.lat,
          item.lng,
          item.status,
          item.canopy,
          plantedDate,
          updatedTs,
          updatedTs
        ).lastInsertRowid
      );

      // Initial planting log (verified by coordinator)
      insertLog.run(
        treeId,
        null,
        'healthy',
        `Planted ${item.species} sapling in campus zone.`,
        item.lat,
        item.lng,
        orgId,
        coordinatorId,
        'Dr. Ramesh Kulkarni',
        'verified',
        coordinatorId,
        daysAgoTs(item.plantedDaysAgo),
        daysAgoTs(item.plantedDaysAgo)
      );

      // Add a follow-up caretaker log for recently updated trees; leave 3 as 'submitted' for coordinator demo
      if (item.updatedDaysAgo < 20) {
        const isPendingReview = idx === 0 || idx === 6 || idx === 10;
        insertLog.run(
          treeId,
          'healthy',
          item.status,
          item.status === 'needs_care'
            ? 'Soil dry, added mulch and watered.'
            : 'Routine check complete; sapling growing steadily.',
          item.lat,
          item.lng,
          orgId,
          gardenerId,
          'College Gardener',
          isPendingReview ? 'submitted' : 'verified',
          isPendingReview ? null : coordinatorId,
          isPendingReview ? null : updatedTs,
          updatedTs
        );
      }
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Failed to seed College Campus data:', err);
  }
}

export function getNextTreeSequence() {
  const row = db.prepare('SELECT MAX(id) as maxId FROM trees').get();
  return (row?.maxId || 0) + 1;
}

export function formatTreeCode(seq, year = new Date().getFullYear()) {
  return `VS-${year}-${String(seq).padStart(4, '0')}`;
}

migrateExistingRecords();
seedCollegeCampusData();
