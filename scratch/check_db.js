const Database = require('better-sqlite3');
const path = require('path');
const os = require('os');

// In Electron, userData is usually: C:\Users\<user>\AppData\Roaming\<app-name>
const dbPath = path.join(os.homedir(), 'AppData', 'Roaming', 'inventory-mrp-app', 'inventory.db');

try {
  const db = new Database(dbPath);
  const count = db.prepare('SELECT COUNT(*) as count FROM forecasts').get().count;
  console.log(`Total forecast entries: ${count}`);
  
  if (count > 0) {
    const samples = db.prepare('SELECT f.*, i.sku FROM forecasts f JOIN items i ON f.item_id = i.id LIMIT 5').all();
    console.log('Sample data:', JSON.stringify(samples, null, 2));
  }
} catch (err) {
  console.error('Error checking DB:', err.message);
}
