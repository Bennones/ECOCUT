import sqlite3 from 'sqlite3';
import { open, type Database } from 'sqlite';
import path from 'path';
import fs from 'fs';

const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'data', 'ecocut.db');
const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

let dbPromise: Promise<Database> | null = null;

async function migrate(db: Database) {
  const migrationsDir = path.join(process.cwd(), 'migrations');
  if (!fs.existsSync(migrationsDir)) return;
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  await db.exec('CREATE TABLE IF NOT EXISTS migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, runAt TEXT NOT NULL)');
  for (const file of files) {
    const exists = await db.get('SELECT 1 FROM migrations WHERE name = ?', file);
    if (exists) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    await db.exec(sql);
    await db.run('INSERT INTO migrations (name, runAt) VALUES (?, ?)', file, new Date().toISOString());
    console.log(`Migrated: ${file}`);
  }
}

export async function initDb() {
  if (!dbPromise) {
    dbPromise = open({
      filename: dbPath,
      driver: sqlite3.Database
    }).then(async (db) => {
      await db.exec('PRAGMA foreign_keys = ON');
      await migrate(db);
      return db;
    });
  }
  return dbPromise;
}

export async function run(query: string, params: any[] = []) {
  const db = await initDb();
  return db.run(query, params);
}

export async function get<T = any>(query: string, params: any[] = []) {
  const db = await initDb();
  return db.get<T>(query, params);
}

export async function all<T = any>(query: string, params: any[] = []) {
  const db = await initDb();
  return db.all<T>(query, params);
}

export async function transaction<T>(fn: (db: Database) => Promise<T>) {
  const db = await initDb();
  try {
    await db.exec('BEGIN');
    const result = await fn(db);
    await db.exec('COMMIT');
    return result;
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}

export async function getInventoryBalance(consumableId: number, locationId: number) {
  const row = await get<{ balance: number | null }>(
    `SELECT SUM(CASE WHEN type = 'IN' THEN qty WHEN type = 'OUT' THEN -qty ELSE qty END) as balance
     FROM inventory_movements
     WHERE consumableId = ? AND locationId = ?`,
    [consumableId, locationId]
  );
  return row?.balance ?? 0;
}
