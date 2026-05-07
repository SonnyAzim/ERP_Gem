const Database = require('better-sqlite3');
const db = new Database('C:\\Users\\azim26542\\AppData\\Roaming\\inventory-mrp-app\\inventory.db');

const items = db.prepare('SELECT id, name, sku FROM items').all();
console.log('--- DB ITEMS ---');
items.forEach(i => {
  console.log(`ID: ${i.id} | SKU: "${i.sku}" | TYPE OF SKU: ${typeof i.sku} | NAME: ${i.name}`);
});
console.log('----------------');
