const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// Simple logger
const logPath = path.join(__dirname, '../app-debug.log');
function log(msg) {
  try {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${msg}`);
    fs.appendFileSync(logPath, `${timestamp} - ${msg}\n`);
  } catch (e) {
    // Fail silently if pipe is broken
  }
}

log('--- NEW SESSION ---');
log('Starting main process...');

let database;
try {
  database = require('./database');
  log('Database module loaded.');
} catch (err) {
  log(`FAILED to load database module: ${err.message}\n${err.stack}`);
}

const { initDb, db } = database || {};
const isDev = !app.isPackaged;

function createWindow() {
  log('Creating window...');
  try {
    const mainWindow = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
      title: "Gemini Inventory & MRP",
    });

    if (isDev) {
      log('Loading dev URL: http://localhost:5173');
      mainWindow.loadURL('http://localhost:5173');
      // mainWindow.webContents.openDevTools();
    } else {
      log('Loading production file.');
      mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    }

    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
      log(`Window FAILED to load: ${errorDescription} (${errorCode})`);
    });

    mainWindow.on('closed', () => {
      log('Window closed.');
    });

  } catch (err) {
    log(`FAILED to create window: ${err.message}\n${err.stack}`);
  }
}

app.whenReady().then(() => {
  log('App ready events fired.');
  try {
    if (initDb) {
      initDb();
      log('Database initialized.');
    }
  } catch (err) {
    log(`FAILED during initDb: ${err.message}`);
  }
  createWindow();
});

function normalizeSku(sku) {
  if (sku === null || sku === undefined) return '';
  let s = String(sku).trim();
  s = s.replace(/\.0$/, '');
  if (/^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s)) {
    s = String(Math.floor(Number(s)));
  }
  return s;
}

// IPC Handlers - Items
ipcMain.handle('get-items', () => {
  return database.db.prepare('SELECT * FROM items ORDER BY name ASC').all();
});

ipcMain.handle('add-item', (event, item) => {
  const sku = normalizeSku(item.sku);
  const stmt = database.db.prepare(`
    INSERT INTO items (name, sku, category, sub_category, unit, min_stock, price, description, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(item.name, sku, item.category, item.sub_category, item.unit, item.min_stock, item.price, item.description, item.source || 'Local');
  return info.lastInsertRowid;
});

ipcMain.handle('update-item', (event, item) => {
  const sku = normalizeSku(item.sku);
  const stmt = database.db.prepare(`
    UPDATE items SET name = ?, sku = ?, category = ?, sub_category = ?, unit = ?, min_stock = ?, price = ?, description = ?, source = ?
    WHERE id = ?
  `);
  const info = stmt.run(item.name, sku, item.category, item.sub_category, item.unit, item.min_stock, item.price, item.description, item.source || 'Local', item.id);
  return info.changes > 0;
});

ipcMain.handle('delete-item', (event, id) => {
  const stmt = database.db.prepare('DELETE FROM items WHERE id = ?');
  const info = stmt.run(id);
  return info.changes > 0;
});

// IPC Handlers - BOM
ipcMain.handle('get-bom', (event, parentId) => {
  return database.db.prepare(`
    SELECT bom.*, items.name, items.sku, items.unit 
    FROM bom 
    JOIN items ON bom.child_item_id = items.id 
    WHERE parent_item_id = ?
  `).all(parentId);
});

ipcMain.handle('get-bom-tree', (event, parentId) => {
  function explode(id) {
    const components = database.db.prepare(`
      SELECT 
        bom.id as bom_id, 
        bom.quantity as bom_qty, 
        items.id, 
        items.name, 
        items.sku, 
        items.category, 
        items.sub_category, 
        items.unit, 
        items.quantity as stock_qty, 
        items.min_stock, 
        items.price, 
        items.description 
      FROM bom 
      JOIN items ON bom.child_item_id = items.id 
      WHERE parent_item_id = ?
    `).all(id);

    if (components.length > 0) {
      log(`Exploding ID ${id}: Found ${components.length} components. First SKU: ${components[0].sku}, BOM Qty: ${components[0].bom_qty}`);
    }

    return components.map(comp => ({
      ...comp,
      children: explode(comp.id)
    }));
  }

  return explode(parentId);
});

ipcMain.handle('add-bom-item', (event, { parentId, childId, quantity }) => {
  const stmt = database.db.prepare('INSERT INTO bom (parent_item_id, child_item_id, quantity) VALUES (?, ?, ?)');
  const info = stmt.run(parentId, childId, quantity);
  return info.lastInsertRowid;
});

ipcMain.handle('update-bom-item', (event, { id, quantity }) => {
  const stmt = database.db.prepare('UPDATE bom SET quantity = ? WHERE id = ?');
  const info = stmt.run(quantity, id);
  return info.changes > 0;
});

ipcMain.handle('remove-bom-item', (event, bomId) => {
  const stmt = database.db.prepare('DELETE FROM bom WHERE id = ?');
  const info = stmt.run(bomId);
  return info.changes > 0;
});

ipcMain.handle('get-where-used', (event, childId) => {
  return database.db.prepare(`
    SELECT items.id, items.name, items.sku, items.category, bom.quantity as usage_qty
    FROM bom
    JOIN items ON bom.parent_item_id = items.id
    WHERE bom.child_item_id = ?
  `).all(childId);
});

// IPC Handlers - Stock & Production
ipcMain.handle('get-stock-history', (event, itemId) => {
  return database.db.prepare('SELECT * FROM stock_history WHERE item_id = ? ORDER BY created_at DESC').all(itemId);
});

ipcMain.handle('adjust-stock', (event, { itemId, amount, type, notes }) => {
  const transaction = database.db.transaction(() => {
    database.db.prepare('INSERT INTO stock_history (item_id, change_amount, type, notes) VALUES (?, ?, ?, ?)')
      .run(itemId, amount, type, notes);
    database.db.prepare('UPDATE items SET quantity = quantity + ? WHERE id = ?')
      .run(amount, itemId);
  });
  transaction();
  return true;
});

ipcMain.handle('produce-item', (event, { parentId, quantity }) => {
  const transaction = database.db.transaction(() => {
    const components = database.db.prepare('SELECT child_item_id, quantity FROM bom WHERE parent_item_id = ?').all(parentId);
    for (const comp of components) {
      const item = database.db.prepare('SELECT quantity, name FROM items WHERE id = ?').get(comp.child_item_id);
      const needed = comp.quantity * quantity;
      if (item.quantity < needed) {
        throw new Error(`Insufficient stock for ${item.name}. Need ${needed}, have ${item.quantity}.`);
      }
    }
    for (const comp of components) {
      const needed = comp.quantity * quantity;
      database.db.prepare('UPDATE items SET quantity = quantity - ? WHERE id = ?').run(needed, comp.child_item_id);
      database.db.prepare('INSERT INTO stock_history (item_id, change_amount, type, notes) VALUES (?, ?, ?, ?)')
        .run(comp.child_item_id, -needed, 'production-out', `Produced parent item ID: ${parentId}`);
    }
    database.db.prepare('UPDATE items SET quantity = quantity + ? WHERE id = ?').run(quantity, parentId);
    database.db.prepare('INSERT INTO stock_history (item_id, change_amount, type, notes) VALUES (?, ?, ?, ?)')
      .run(parentId, quantity, 'production-in', `Production run: ${quantity} units`);
  });
  try {
    transaction();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-dashboard-stats', () => {
  const totalItems = database.db.prepare('SELECT COUNT(*) as count FROM items').get().count;
  const lowStock = database.db.prepare('SELECT COUNT(*) as count FROM items WHERE quantity <= min_stock').get().count;
  const totalValue = database.db.prepare('SELECT SUM(quantity * price) as value FROM items').get().value || 0;
  
  // Category breakdown
  const categoryStats = database.db.prepare(`
    SELECT category, COUNT(*) as count, SUM(quantity * price) as value 
    FROM items 
    GROUP BY category
  `).all();

  // Recent stock movements (last 30 days)
  const recentMovements = database.db.prepare(`
    SELECT sh.*, i.name, i.sku
    FROM stock_history sh
    JOIN items i ON sh.item_id = i.id
    ORDER BY sh.created_at DESC
    LIMIT 10
  `).all();

  // Top 5 items by value
  const topValuedItems = database.db.prepare(`
    SELECT name, sku, (quantity * price) as value
    FROM items
    ORDER BY value DESC
    LIMIT 5
  `).all();

  return { 
    totalItems, 
    lowStock, 
    totalValue,
    categoryStats,
    recentMovements,
    topValuedItems
  };
});

ipcMain.handle('bulk-add-items', (event, items) => {
  const checkSku = database.db.prepare('SELECT id FROM items WHERE sku = ?');
  const insert = database.db.prepare(`
    INSERT INTO items (name, sku, category, sub_category, unit, quantity, min_stock, price, description, source)
    VALUES (@name, @sku, @category, @sub_category, @unit, @quantity, @min_stock, @price, @description, @source)
  `);
  const update = database.db.prepare(`
    UPDATE items SET 
      name = @name, category = @category, sub_category = @sub_category, unit = @unit, 
      quantity = @quantity, min_stock = @min_stock, price = @price, description = @description,
      source = @source
    WHERE sku = @sku
  `);

  let count = 0;
  const chunkSize = 250;
  
  try {
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      database.db.transaction((itemsChunk) => {
        for (const item of itemsChunk) {
          const sku = normalizeSku(item.sku);
          const normalizedItem = { ...item, sku, source: item.source || 'Local' };
          const existing = checkSku.get(sku);
          if (existing) update.run(normalizedItem);
          else insert.run(normalizedItem);
        }
      })(chunk);
      count += chunk.length;
      event.sender.send('import-progress', { progress: Math.round((count / items.length) * 100), current: count, total: items.length });
    }
    return { success: true, count };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('bulk-add-bom', (event, sheetsData) => {
  const insertBom = database.db.prepare('INSERT INTO bom (parent_item_id, child_item_id, quantity) VALUES (?, ?, ?)');
  const getItemId = database.db.prepare('SELECT id FROM items WHERE sku = ?');
  const clearBom = database.db.prepare('DELETE FROM bom WHERE parent_item_id = ?');

  let count = 0;
  try {
    for (let i = 0; i < sheetsData.length; i++) {
      const sheet = sheetsData[i];
      database.db.transaction(() => {
        const parentSku = normalizeSku(sheet.parentSku);
        const parentRecord = getItemId.get(parentSku);
        if (parentRecord) {
          clearBom.run(parentRecord.id);
          for (const comp of sheet.components) {
            const childSku = normalizeSku(comp.childSku);
            const childRecord = getItemId.get(childSku);
            if (childRecord) {
              insertBom.run(parentRecord.id, childRecord.id, comp.quantity);
              count++;
            }
          }
        }
      })();
      event.sender.send('import-progress', { progress: Math.round(((i + 1) / sheetsData.length) * 100), current: i + 1, total: sheetsData.length });
    }
    return { success: true, count };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// IPC Handlers - Pipeline
ipcMain.handle('get-pipeline', () => {
  return database.db.prepare(`
    SELECT pipeline.*, items.name, items.sku, items.unit 
    FROM pipeline 
    JOIN items ON pipeline.item_id = items.id 
    ORDER BY expected_date ASC
  `).all();
});

ipcMain.handle('add-pipeline-item', (event, { itemId, quantity, expectedDate, notes }) => {
  const stmt = database.db.prepare(`
    INSERT INTO pipeline (item_id, quantity, expected_date, notes) 
    VALUES (?, ?, ?, ?)
  `);
  const info = stmt.run(itemId, quantity, expectedDate, notes);
  return info.lastInsertRowid;
});

ipcMain.handle('receive-pipeline-item', (event, { id, itemId, quantity }) => {
  const transaction = database.db.transaction(() => {
    // Update item stock
    database.db.prepare('UPDATE items SET quantity = quantity + ? WHERE id = ?').run(quantity, itemId);
    // Add stock history
    database.db.prepare('INSERT INTO stock_history (item_id, change_amount, type, notes) VALUES (?, ?, ?, ?)')
      .run(itemId, quantity, 'pipeline-in', `Received from pipeline ID: ${id}`);
    // Update pipeline status
    database.db.prepare("UPDATE pipeline SET status = 'received' WHERE id = ?").run(id);
  });
  
  try {
    transaction();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('delete-pipeline-item', (event, id) => {
  const stmt = database.db.prepare('DELETE FROM pipeline WHERE id = ?');
  const info = stmt.run(id);
  return info.changes > 0;
});

ipcMain.handle('bulk-add-pipeline', (event, entries) => {
  const getItemId = database.db.prepare('SELECT id FROM items WHERE sku = ?');
  const insert = database.db.prepare(`
    INSERT INTO pipeline (item_id, quantity, expected_date, notes) 
    VALUES (?, ?, ?, ?)
  `);

  const transaction = database.db.transaction((data) => {
    let count = 0;
    for (const entry of data) {
      let finalItemId = entry.itemId;
      
      // If itemId is not provided, look it up by SKU
      if (!finalItemId && entry.sku) {
        const item = getItemId.get(normalizeSku(entry.sku));
        if (item) finalItemId = item.id;
      }

      if (finalItemId) {
        insert.run(finalItemId, entry.quantity, entry.expectedDate, entry.notes);
        count++;
      }
    }
    return count;
  });

  try {
    const count = transaction(entries);
    return { success: true, count };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// IPC Handlers - Forecasts
ipcMain.handle('get-forecast-data', () => {
  return database.db.prepare(`
    SELECT f.*, i.name, i.sku, i.category, i.unit 
    FROM forecasts f 
    JOIN items i ON f.item_id = i.id 
    ORDER BY f.month ASC
  `).all();
});

ipcMain.handle('bulk-add-forecasts', (event, forecastEntries) => {
  log(`Starting bulk forecast upload of ${forecastEntries.length} entries.`);
  const insert = database.db.prepare(`
    INSERT INTO forecasts (item_id, month, quantity) 
    VALUES (@itemId, @month, @quantity)
    ON CONFLICT(item_id, month) DO UPDATE SET quantity = @quantity
  `);

  const transaction = database.db.transaction((entries) => {
    for (const entry of entries) {
      insert.run(entry);
    }
  });

  try {
    transaction(forecastEntries);
    log(`Successfully uploaded ${forecastEntries.length} forecast entries.`);
    return { success: true, count: forecastEntries.length };
  } catch (error) {
    log(`FAILED forecast upload: ${error.message}`);
    return { success: false, error: error.message };
  }
});

// IPC Handlers - Production Plans
ipcMain.handle('get-production-plans', () => {
  return database.db.prepare(`
    SELECT p.*, i.name, i.sku, i.category, i.unit 
    FROM production_plans p 
    JOIN items i ON p.item_id = i.id 
    ORDER BY p.month ASC
  `).all();
});

ipcMain.handle('bulk-add-production-plans', (event, entries) => {
  log(`Starting bulk production plan upload of ${entries.length} entries.`);
  const insert = database.db.prepare(`
    INSERT INTO production_plans (item_id, month, quantity) 
    VALUES (@itemId, @month, @quantity)
    ON CONFLICT(item_id, month) DO UPDATE SET quantity = @quantity
  `);

  const transaction = database.db.transaction((items) => {
    for (const item of items) {
      insert.run(item);
    }
  });

  try {
    transaction(entries);
    log(`Successfully uploaded ${entries.length} production plan entries.`);
    return { success: true, count: entries.length };
  } catch (error) {
    log(`FAILED production plan upload: ${error.message}`);
    return { success: false, error: error.message };
  }
});

// IPC Handlers - Database Cleanup
ipcMain.handle('clear-database', (event, type) => {
  log(`Database cleanup requested for type: ${type}`);
  try {
    if (type === 'forecasts') {
      database.db.prepare('DELETE FROM forecasts').run();
    } else if (type === 'pipeline') {
      database.db.prepare('DELETE FROM pipeline').run();
    } else if (type === 'inventory') {
      database.db.transaction(() => {
        database.db.prepare('DELETE FROM bom').run();
        database.db.prepare('DELETE FROM stock_history').run();
        database.db.prepare('DELETE FROM pipeline').run();
        database.db.prepare('DELETE FROM forecasts').run();
        database.db.prepare('DELETE FROM production_plans').run();
        database.db.prepare('DELETE FROM items').run();
      })();
    } else if (type === 'all') {
      database.db.transaction(() => {
        database.db.prepare('DELETE FROM forecasts').run();
        database.db.prepare('DELETE FROM pipeline').run();
        database.db.prepare('DELETE FROM production_plans').run();
        database.db.prepare('DELETE FROM bom').run();
        database.db.prepare('DELETE FROM stock_history').run();
        database.db.prepare('DELETE FROM items').run();
      })();
    }
    return { success: true };
  } catch (error) {
    log(`Cleanup FAILED: ${error.message}`);
    return { success: false, error: error.message };
  }
});

// IPC Handlers - Sourcing Tracking
ipcMain.handle('get-sourcing-tracking', () => {
  return database.db.prepare('SELECT * FROM sourcing_tracking ORDER BY created_at DESC').all();
});

ipcMain.handle('add-sourcing-tracking', (event, data) => {
  const columns = Object.keys(data).join(', ');
  const placeholders = Object.keys(data).map(() => '?').join(', ');
  const values = Object.values(data);
  
  const stmt = database.db.prepare(`INSERT INTO sourcing_tracking (${columns}) VALUES (${placeholders})`);
  const info = stmt.run(...values);
  return info.lastInsertRowid;
});

ipcMain.handle('update-sourcing-tracking', (event, { id, ...data }) => {
  const sets = Object.keys(data).map(key => `${key} = ?`).join(', ');
  const values = [...Object.values(data), id];
  
  const stmt = database.db.prepare(`UPDATE sourcing_tracking SET ${sets} WHERE id = ?`);
  const info = stmt.run(...values);
  return info.changes > 0;
});

ipcMain.handle('delete-sourcing-tracking', (event, id) => {
  const stmt = database.db.prepare('DELETE FROM sourcing_tracking WHERE id = ?');
  const info = stmt.run(id);
  return info.changes > 0;
});

ipcMain.handle('bulk-add-sourcing-tracking', (event, rows) => {
  const insert = database.db.prepare(`
    INSERT INTO sourcing_tracking (
      order_release_mail_date, product, item_code, item_name_model, uom, planner_order_qty,
      need_by_date_ship_1, need_by_date_ship_2, standard_time_expt_cny, required_time,
      reason, concern_sourcing, concern_commercial, actual_order_qty, mail_for_pr_opening,
      neg_standard_time, neg_actual_time, neg_delay_reason, pr_no, pr_approved_date,
      pr_standard_time, pr_actual_time, pr_delay_reason, sourcing_po_opening_mail_date,
      po_no, po_approved_date, po_standard_time, po_actual_time, po_delay_reason,
      lc_tt_number, lc_tt_swift_date, lc_tt_standard_time, lc_tt_actual_time,
      lc_tt_delay_reason, goods_ready_for_psi, prod_lead_time, prod_actual_time,
      prod_delay_reason, psi_result, psi_lead_time, psi_actual_time, psi_delay_reason,
      ship1_clearance_mail_date, ship1_quantity, ship1_booking_number,
      ship1_forwarder_selection_time, ship1_etd, ship1_tt_time, ship1_eta,
      ship1_customs_clearance_time, ship1_total_time, ship1_factory_receive_date,
      ship1_actual_time, ship1_delay_reason, ship2_clearance_mail_date, ship2_quantity,
      ship2_booking_number, ship2_forwarder_selection_time, ship2_etd, ship2_tt_time,
      ship2_eta, ship2_customs_clearance_time, ship2_total_time, ship2_factory_receive_date,
      ship2_actual_time, ship2_delay_reason
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
  `);

  const insertMany = database.db.transaction((data) => {
    for (const row of data) {
      insert.run(
        row.order_release_mail_date, row.product, row.item_code, row.item_name_model, row.uom, row.planner_order_qty,
        row.need_by_date_ship_1, row.need_by_date_ship_2, row.standard_time_expt_cny, row.required_time,
        row.reason, row.concern_sourcing, row.concern_commercial, row.actual_order_qty, row.mail_for_pr_opening,
        row.neg_standard_time, row.neg_actual_time, row.neg_delay_reason, row.pr_no, row.pr_approved_date,
        row.pr_standard_time, row.pr_actual_time, row.pr_delay_reason, row.sourcing_po_opening_mail_date,
        row.po_no, row.po_approved_date, row.po_standard_time, row.po_actual_time, row.po_delay_reason,
        row.lc_tt_number, row.lc_tt_swift_date, row.lc_tt_standard_time, row.lc_tt_actual_time,
        row.lc_tt_delay_reason, row.goods_ready_for_psi, row.prod_lead_time, row.prod_actual_time,
        row.prod_delay_reason, row.psi_result, row.psi_lead_time, row.psi_actual_time, row.psi_delay_reason,
        row.ship1_clearance_mail_date, row.ship1_quantity, row.ship1_booking_number,
        row.ship1_forwarder_selection_time, row.ship1_etd, row.ship1_tt_time, row.ship1_eta,
        row.ship1_customs_clearance_time, row.ship1_total_time, row.ship1_factory_receive_date,
        row.ship1_actual_time, row.ship1_delay_reason, row.ship2_clearance_mail_date, row.ship2_quantity,
        row.ship2_booking_number, row.ship2_forwarder_selection_time, row.ship2_etd, row.ship2_tt_time,
        row.ship2_eta, row.ship2_customs_clearance_time, row.ship2_total_time, row.ship2_factory_receive_date,
        row.ship2_actual_time, row.ship2_delay_reason
      );
    }
    return data.length;
  });

  try {
    const count = insertMany(rows);
    return { success: true, count };
  } catch (error) {
    console.error('Bulk add sourcing error:', error);
    return { success: false, error: error.message };
  }
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', function () {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
