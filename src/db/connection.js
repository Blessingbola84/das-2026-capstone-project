import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

function ensureBookingColumns(db) {
  const columns = db
    .prepare('PRAGMA table_info(bookings)')
    .all()
    .map((col) => col.name);

  if (!columns.includes('refunded_at')) {
    db.exec('ALTER TABLE bookings ADD COLUMN refunded_at TEXT');
  }
  if (!columns.includes('refund_amount_cents')) {
    db.exec('ALTER TABLE bookings ADD COLUMN refund_amount_cents INTEGER');
  }
}

export function openDatabase(dbPath = ':memory:') {
  if (dbPath && dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  ensureBookingColumns(db);
  return db;
}
