PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  passwordHash TEXT NOT NULL,
  role TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS machines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT 'HPR260XD',
  notes TEXT
);

CREATE TABLE IF NOT EXISTS consumables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partNumber TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  materialApplication TEXT,
  amperageRange TEXT,
  compatibleTorch TEXT NOT NULL DEFAULT 'HPR260XD / HPRXD',
  imageUrl TEXT,
  imageLocalPath TEXT,
  unit TEXT NOT NULL DEFAULT 'UN',
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS stock_locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS inventory_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  consumableId INTEGER NOT NULL,
  locationId INTEGER NOT NULL,
  minQty REAL NOT NULL DEFAULT 0,
  maxQty REAL NOT NULL DEFAULT 0,
  reorderPoint REAL NOT NULL DEFAULT 0,
  UNIQUE(consumableId, locationId),
  FOREIGN KEY(consumableId) REFERENCES consumables(id) ON DELETE CASCADE,
  FOREIGN KEY(locationId) REFERENCES stock_locations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  consumableId INTEGER NOT NULL,
  locationId INTEGER NOT NULL,
  type TEXT NOT NULL,
  qty REAL NOT NULL,
  unitCost REAL,
  reference TEXT,
  machineId INTEGER,
  createdAt TEXT NOT NULL,
  createdBy TEXT NOT NULL,
  FOREIGN KEY(consumableId) REFERENCES consumables(id),
  FOREIGN KEY(locationId) REFERENCES stock_locations(id),
  FOREIGN KEY(machineId) REFERENCES machines(id)
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  consumableId INTEGER,
  filename TEXT NOT NULL,
  filePath TEXT NOT NULL,
  mimeType TEXT,
  uploadedAt TEXT NOT NULL,
  FOREIGN KEY(consumableId) REFERENCES consumables(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  blockNegativeStock INTEGER NOT NULL DEFAULT 1
);

INSERT OR IGNORE INTO app_settings (id, blockNegativeStock) VALUES (1, 1);
