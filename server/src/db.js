import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'vrukshsankalp.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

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
    species TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('healthy', 'needs_care', 'dead')) DEFAULT 'healthy',
    photo_url TEXT DEFAULT '',
    planted_date TEXT NOT NULL,
    last_checked_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS status_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tree_id INTEGER NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
    previous_status TEXT,
    new_status TEXT NOT NULL CHECK(new_status IN ('healthy', 'needs_care', 'dead')),
    note TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    updated_by_org_id INTEGER REFERENCES organizations(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_trees_org ON trees(organization_id);
  CREATE INDEX IF NOT EXISTS idx_trees_status ON trees(status);
  CREATE INDEX IF NOT EXISTS idx_trees_species ON trees(species);
  CREATE INDEX IF NOT EXISTS idx_trees_code ON trees(tree_code);
  CREATE INDEX IF NOT EXISTS idx_status_logs_tree ON status_logs(tree_id);
`);

export function getNextTreeSequence() {
  const row = db.prepare('SELECT MAX(id) as maxId FROM trees').get();
  return (row?.maxId || 0) + 1;
}

export function formatTreeCode(seq, year = new Date().getFullYear()) {
  return `VS-${year}-${String(seq).padStart(4, '0')}`;
}

// Ensure photo_url columns exist on older SQLite files
for (const sql of [
  "ALTER TABLE trees ADD COLUMN photo_url TEXT DEFAULT ''",
  "ALTER TABLE status_logs ADD COLUMN photo_url TEXT DEFAULT ''",
]) {
  try {
    db.exec(sql);
  } catch {
    // Column already exists
  }
}
