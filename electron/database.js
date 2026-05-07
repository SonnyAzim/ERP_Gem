const Database = require('better-sqlite3');
const path = require('path');
const { app } = require('electron');

let db;

function initDb() {
  if (db) return db;

  try {
    const dbPath = path.join(app.getPath('userData'), 'inventory.db');
    db = new Database(dbPath);

    db.exec(`
      CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        sku TEXT UNIQUE,
        category TEXT,
        sub_category TEXT,
        unit TEXT,
        quantity REAL DEFAULT 0,
        min_stock REAL DEFAULT 0,
        price REAL DEFAULT 0,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Add columns if they don't exist (for existing databases)
    const tableInfo = db.prepare("PRAGMA table_info(items)").all();
    const hasSubCategory = tableInfo.some(col => col.name === 'sub_category');
    if (!hasSubCategory) {
      db.exec("ALTER TABLE items ADD COLUMN sub_category TEXT");
    }
    const hasSource = tableInfo.some(col => col.name === 'source');
    if (!hasSource) {
      db.exec("ALTER TABLE items ADD COLUMN source TEXT DEFAULT 'Local'");
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS bom (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        parent_item_id INTEGER,
        child_item_id INTEGER,
        quantity REAL NOT NULL,
        FOREIGN KEY (parent_item_id) REFERENCES items(id),
        FOREIGN KEY (child_item_id) REFERENCES items(id)
      );

      CREATE TABLE IF NOT EXISTS stock_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER,
        change_amount REAL NOT NULL,
        type TEXT NOT NULL,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (item_id) REFERENCES items(id)
      );

      CREATE TABLE IF NOT EXISTS pipeline (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER,
        quantity REAL NOT NULL,
        expected_date DATE,
        notes TEXT,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (item_id) REFERENCES items(id)
      );

      CREATE TABLE IF NOT EXISTS forecasts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER,
        month TEXT, -- Format: YYYY-MM
        quantity REAL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(item_id, month),
        FOREIGN KEY (item_id) REFERENCES items(id)
      );

      CREATE TABLE IF NOT EXISTS production_plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER,
        month TEXT, -- Format: YYYY-MM
        quantity REAL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(item_id, month),
        FOREIGN KEY (item_id) REFERENCES items(id)
      );
    `);

    return db;
  } catch (err) {
    console.error('Database initialization error:', err);
    throw err;
  }
}

module.exports = {
  get db() { 
    if (!db) return initDb();
    return db; 
  },
  initDb
};
