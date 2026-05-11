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

      CREATE TABLE IF NOT EXISTS sourcing_tracking (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER,
        -- Order Details
        order_release_mail_date TEXT,
        product TEXT,
        item_code TEXT,
        item_name_model TEXT,
        uom TEXT,
        planner_order_qty REAL,
        need_by_date_ship_1 TEXT,
        need_by_date_ship_2 TEXT,
        standard_time_expt_cny TEXT,
        required_time TEXT,
        reason TEXT,
        concern_sourcing TEXT,
        concern_commercial TEXT,
        -- Negotiation
        actual_order_qty REAL,
        mail_for_pr_opening TEXT,
        neg_standard_time INTEGER,
        neg_actual_time INTEGER,
        neg_delay_reason TEXT,
        -- PR Generation
        pr_no TEXT,
        pr_approved_date TEXT,
        pr_standard_time INTEGER,
        pr_actual_time INTEGER,
        pr_delay_reason TEXT,
        -- PO Generation
        sourcing_po_opening_mail_date TEXT,
        po_no TEXT,
        po_approved_date TEXT,
        po_standard_time INTEGER,
        po_actual_time INTEGER,
        po_delay_reason TEXT,
        -- LC/TT Swift
        lc_tt_number TEXT,
        lc_tt_swift_date TEXT,
        lc_tt_standard_time INTEGER,
        lc_tt_actual_time INTEGER,
        lc_tt_delay_reason TEXT,
        -- RM Production
        goods_ready_for_psi TEXT,
        prod_lead_time INTEGER,
        prod_actual_time INTEGER,
        prod_delay_reason TEXT,
        -- PSI
        psi_result TEXT,
        psi_lead_time INTEGER,
        psi_actual_time INTEGER,
        psi_delay_reason TEXT,
        -- Shipment Partial 1
        ship1_clearance_mail_date TEXT,
        ship1_quantity REAL,
        ship1_booking_number TEXT,
        ship1_forwarder_selection_time TEXT,
        ship1_etd TEXT,
        ship1_tt_time TEXT,
        ship1_eta TEXT,
        ship1_customs_clearance_time TEXT,
        ship1_total_time TEXT,
        ship1_factory_receive_date TEXT,
        ship1_actual_time INTEGER,
        ship1_delay_reason TEXT,
        -- Shipment Partial 2
        ship2_clearance_mail_date TEXT,
        ship2_quantity REAL,
        ship2_booking_number TEXT,
        ship2_forwarder_selection_time TEXT,
        ship2_etd TEXT,
        ship2_tt_time TEXT,
        ship2_eta TEXT,
        ship2_customs_clearance_time TEXT,
        ship2_total_time TEXT,
        ship2_factory_receive_date TEXT,
        ship2_actual_time INTEGER,
        ship2_delay_reason TEXT,
        
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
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
