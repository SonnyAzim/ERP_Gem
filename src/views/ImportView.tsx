import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { Item } from '../types';

interface ImportViewProps {
  onComplete: () => void;
  onCancel: () => void;
}

type ImportMode = 'items' | 'bom';

interface BOMSheetData {
  sheetName: string;
  parentSku: string;
  headers: string[];
  dataRows: any[][];
  preHeaderRows: any[][];
}

interface ImportProgress {
  progress: number;
  current: number;
  total: number;
}

const ImportView: React.FC<ImportViewProps> = ({ onComplete, onCancel }) => {
  const [mode, setMode] = useState<ImportMode>('items');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [columns, setColumns] = useState<string[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [dbItems, setDbItems] = useState<Item[]>([]);
  const [bomSheets, setBomSheets] = useState<BOMSheetData[]>([]);
  const [selectedSheets, setSelectedSheets] = useState<Record<number, boolean>>({});
  const [showFormat, setShowFormat] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);

  const itemFields = ['name', 'sku', 'category', 'sub_category', 'unit', 'quantity', 'min_stock', 'price', 'description', 'source'];
  const bomFields = ['childSku', 'quantity'];
  const currentFields = mode === 'items' ? itemFields : bomFields;

  useEffect(() => {
    fetchDbItems();
    
    // Listen for progress updates from main process
    const cleanup = window.electronAPI.onImportProgress((data: ImportProgress) => {
      setProgress(data);
    });
    
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  }, []);

  const fetchDbItems = async () => {
    try {
      const items = await window.electronAPI.getItems();
      setDbItems(items);
    } catch (err) {
      console.error('Failed to fetch items', err);
    }
  };

  const handleClearData = async (type: 'forecasts' | 'pipeline' | 'inventory' | 'all') => {
    const messages = {
      forecasts: 'This will delete ALL demand forecasts. Are you sure?',
      pipeline: 'This will delete ALL incoming pipeline entries. Are you sure?',
      inventory: 'This will delete ALL Items, BOMs, and Stock History. Are you sure?',
      all: 'CRITICAL: This will delete EVERYTHING. Are you absolutely sure?'
    };
    if (confirm(messages[type])) {
      const result = await window.electronAPI.clearDatabase(type);
      if (result.success) { alert('Cleared.'); fetchDbItems(); }
    }
  };

  const normalizeSku = (sku: any) => {
    if (sku === null || sku === undefined) return '';
    let s = String(sku).trim();
    s = s.replace(/\.0$/, '');
    if (/^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s)) s = String(Math.floor(Number(s)));
    return s;
  };

  const dbSkuMap = useMemo(() => {
    const map = new Map<string, Item>();
    dbItems.forEach(i => { if (i.sku) map.set(normalizeSku(i.sku), i); });
    return map;
  }, [dbItems]);

  const handleModeChange = (newMode: ImportMode) => {
    setMode(newMode);
    setFile(null);
    setColumns([]);
    setMapping({});
    setBomSheets([]);
    setSelectedSheets({});
    setImportError(null);
    setProgress(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      if (mode === 'items') parseFileItems(selectedFile);
      else parseFileBOM(selectedFile);
    }
  };

  const parseFileItems = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        const headers = (json[0] as string[]) || [];
        setColumns(headers.map(h => String(h || '').trim()));
        autoMap(headers, itemFields);
      } catch (err: any) { setImportError(`Parse failed: ${err.message}`); }
    };
    reader.readAsArrayBuffer(file);
  };

  const parseFileBOM = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const parsedSheets: BOMSheetData[] = [];
        
        workbook.SheetNames.forEach(sheetName => {
          const worksheet = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
          let headerRowIndex = -1;
          const headerKeywords = ['rm code', 'item code', 'sku', 'component', 'material', 'qty', 'quantity'];
          for (let r = 0; r < Math.min(rows.length, 50); r++) {
            const row = rows[r];
            if (!row || !Array.isArray(row)) continue;
            const keywordCount = row.filter(cell => typeof cell === 'string' && headerKeywords.some(kw => cell.toLowerCase().includes(kw))).length;
            if (keywordCount >= 1 && row.filter(Boolean).length >= 2) { headerRowIndex = r; break; }
          }
          if (headerRowIndex !== -1) {
            const headers = (rows[headerRowIndex] || []).map(h => String(h || '').trim());
            const dataRows = rows.slice(headerRowIndex + 1);
            const preHeaderRows = rows.slice(0, headerRowIndex);
            parsedSheets.push({ sheetName, parentSku: '', headers, dataRows, preHeaderRows });
          }
        });

        if (parsedSheets.length > 0) {
          setBomSheets(parsedSheets);
          const initialSelected: Record<number, boolean> = {};
          parsedSheets.forEach((_, idx) => initialSelected[idx] = true);
          setSelectedSheets(initialSelected);
          setColumns(parsedSheets[0].headers);
          autoMap(parsedSheets[0].headers, bomFields);
        } else {
          setImportError('No valid BOM structure found.');
        }
      } catch (err: any) { setImportError(`Parse failed: ${err.message}`); }
    };
    reader.readAsArrayBuffer(file);
  };

  const autoMap = (headers: string[], targetFields: string[]) => {
    const newMapping: Record<string, string> = {};
    targetFields.forEach(field => {
      let match = headers.find(h => {
        const lowerH = String(h || '').toLowerCase();
        if (field === 'childSku') return lowerH.includes('sku') || lowerH.includes('code') || lowerH.includes('component');
        if (field === 'quantity') return lowerH === 'qty' || lowerH.includes('quantity');
        return lowerH.includes(field.toLowerCase());
      });
      if (match) newMapping[field] = match;
    });
    setMapping(newMapping);
  };

  const bomPreviewData = useMemo(() => {
    if (mode !== 'bom' || !bomSheets || bomSheets.length === 0) return [];
    return bomSheets.map(sheet => {
      let finalParentSku = sheet.parentSku || '';
      const preRows = sheet.preHeaderRows || [];
      if (!finalParentSku && preRows.length > 0 && preRows[0][0]) {
        const a1Val = String(preRows[0][0]).trim();
        const normA1 = normalizeSku(a1Val);
        if (dbSkuMap.has(normA1)) finalParentSku = dbSkuMap.get(normA1)?.sku || a1Val;
        else {
          const parts = a1Val.split(/[:\s]+/);
          for (const p of parts) { if (dbSkuMap.has(normalizeSku(p))) { finalParentSku = dbSkuMap.get(normalizeSku(p))?.sku || p; break; } }
        }
      }
      if (!finalParentSku) {
        for (let r = 0; r < preRows.length; r++) {
          const row = preRows[r];
          if (!row || !Array.isArray(row)) continue;
          for (let c = 0; c < row.length; c++) {
            const cellText = String(row[c] || '').trim();
            if (dbSkuMap.has(normalizeSku(cellText))) { finalParentSku = dbSkuMap.get(normalizeSku(cellText))?.sku || cellText; break; }
          }
          if (finalParentSku) break;
        }
      }
      const parentItem = dbSkuMap.get(normalizeSku(finalParentSku));
      const childSkuColIdx = sheet.headers?.indexOf(mapping.childSku) ?? -1;
      const qtyColIdx = sheet.headers?.indexOf(mapping.quantity) ?? -1;
      const components = (sheet.dataRows || []).map(row => {
        const childSkuRaw = childSkuColIdx !== -1 ? String(row[childSkuColIdx] || '').trim() : '';
        const childItem = dbSkuMap.get(normalizeSku(childSkuRaw));
        return { childSku: childSkuRaw, childName: childItem?.name || 'Unknown Item', quantity: qtyColIdx !== -1 ? parseFloat(row[qtyColIdx]) || 0 : 0, isMissing: !childItem };
      }).filter(c => c.childSku && c.quantity > 0);
      return { sheetName: sheet.sheetName, parentSku: finalParentSku, parentName: parentItem?.name || 'Unknown Parent', parentMissing: !parentItem, components, hasMissingChildren: components.some(c => c.isMissing) };
    });
  }, [bomSheets, mapping, dbSkuMap, mode]);

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);
    setProgress({ progress: 0, current: 0, total: 0 });
    try {
      if (mode === 'items') {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        const allData = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
        const itemsToInsert = allData.map(row => {
          const item: any = {};
          itemFields.forEach(field => {
            const mappedCol = mapping[field];
            let val = (row as any)[mappedCol];
            if (field === 'sku') val = normalizeSku(val);
            if (field === 'quantity' || field === 'min_stock' || field === 'price') val = parseFloat(val) || 0;
            if (field === 'category') {
              const rawCat = String(val || '').toUpperCase().trim();
              if (rawCat === 'FG' || rawCat.includes('FINISHED')) {
                val = 'FG';
              } else if (rawCat === 'SFG' || rawCat.includes('SEMI')) {
                val = 'SFG';
              } else if (rawCat === 'RM' || rawCat.includes('RAW') || rawCat.includes('COMPONENT') || rawCat.includes('MATERIAL')) {
                val = 'RM';
              } else {
                val = 'RM'; // Default fallback
              }
            }
            item[field] = val || (field === 'unit' ? 'pcs' : '');
          });
          return item;
        }).filter(i => i.sku && i.name);
        const result = await window.electronAPI.bulkAddItems(itemsToInsert);
        if (result.success) { alert(`Imported ${result.count} items.`); onComplete(); }
      } else {
        const sheetsData = bomPreviewData.filter((_, idx) => selectedSheets[idx]).map(sheet => ({
          parentSku: sheet.parentSku,
          components: sheet.components.map(c => ({ childSku: c.childSku, quantity: c.quantity }))
        })).filter(s => s.parentSku && s.components.length > 0);
        const result = await window.electronAPI.bulkAddBom(sheetsData);
        if (result.success) { alert(`Linked ${result.count} components.`); onComplete(); }
      }
    } catch (err: any) { setImportError(`Import failed: ${err.message}`); }
    finally { setLoading(false); setProgress(null); }
  };

  const handleManualParentSelect = (sheetIndex: number, newParentSku: string) => {
    const updatedSheets = [...bomSheets];
    updatedSheets[sheetIndex].parentSku = newParentSku;
    setBomSheets(updatedSheets);
  };

  return (
    <div className="import-container fade-in" style={{ paddingBottom: '120px' }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div><h2 style={{ margin: 0 }}>Bulk Import</h2><p style={{ color: 'var(--text-muted)' }}>Optimized for Large Data</p></div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-small" onClick={() => setShowFormat(!showFormat)}>{showFormat ? 'Hide Format' : 'ℹ️ Format Help'}</button>
            <div className="toggle-group" style={{ display: 'flex', background: '#eee', padding: '3px', borderRadius: '8px' }}>
              <button className={`btn btn-small ${mode === 'items' ? 'btn-primary' : ''}`} onClick={() => handleModeChange('items')}>Items</button>
              <button className={`btn btn-small ${mode === 'bom' ? 'btn-primary' : ''}`} onClick={() => handleModeChange('bom')}>BOM</button>
            </div>
          </div>
        </div>

        {loading && progress && (
          <div className="progress-overlay" style={{ marginTop: '20px', padding: '1.5rem', background: '#f0f4f8', borderRadius: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontWeight: 600 }}>{mode === 'items' ? 'Importing Items...' : 'Linking BOMs...'}</span>
              <span>{progress.progress}% ({progress.current} / {progress.total})</span>
            </div>
            <div style={{ height: '12px', background: '#e2e8f0', borderRadius: '6px', overflow: 'hidden' }}>
              <div style={{ width: `${progress.progress}%`, height: '100%', background: 'var(--primary-color)', transition: 'width 0.3s ease' }}></div>
            </div>
            <p style={{ marginTop: '10px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Processing in background. Please wait...</p>
          </div>
        )}

        {showFormat && (
          <div className="format-guide fade-in" style={{ background: '#f8f9fa', padding: '1.2rem', borderRadius: '12px', margin: '1rem 0', border: '1px solid #eee' }}>
            <h4>Excel Format:</h4>
            {mode === 'items' ? <p>Required: <strong>Name, SKU, Category, Unit, Source</strong>.</p> : <p><strong>Parent SKU</strong> in A1. Components table with <strong>SKU</strong> and <strong>Qty</strong> below.</p>}
          </div>
        )}
        
        {importError && <div className="alert alert-error">{importError}</div>}

        <div className="form-group" style={{ marginTop: '20px' }}>
          <label>Choose File (.xlsx, .xls, .csv)</label>
          <input type="file" accept=".xlsx, .xls, .csv" onChange={handleFileChange} />
        </div>

        {columns.length > 0 && !loading && (
          <div style={{ marginTop: '2rem' }}>
            <h3>Column Mapping</h3>
            <table className="data-table">
              <thead><tr><th>Field</th><th>Excel Column</th></tr></thead>
              <tbody>
                {currentFields.map(field => (
                  <tr key={field}><td><strong>{field}</strong></td><td><select value={mapping[field] || ''} onChange={(e) => setMapping({...mapping, [field]: e.target.value})}><option value="">-- Ignore --</option>{columns.map(col => <option key={col} value={col}>{col}</option>)}</select></td></tr>
                ))}
              </tbody>
            </table>

            {mode === 'bom' && (
              <div style={{ marginTop: '2.5rem' }}>
                <h3>BOM Preview ({bomPreviewData.length} sheets)</h3>
                {bomPreviewData.map((sheet, idx) => (
                  <div key={idx} className="bom-preview-card fade-in" style={{ marginBottom: '2rem', padding: '1.5rem', borderRadius: '16px', border: '1px solid #eee', background: selectedSheets[idx] ? '#fff' : '#fafafa' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                      <label style={{ display: 'flex', gap: '15px', fontWeight: 600 }}>
                        <input type="checkbox" checked={selectedSheets[idx]} onChange={(e) => setSelectedSheets({...selectedSheets, [idx]: e.target.checked})} style={{ width: '22px' }} />
                        <div>{sheet.sheetName} <br/><small style={{ color: 'var(--text-muted)' }}>{sheet.parentName} ({sheet.parentSku})</small></div>
                      </label>
                      <select value={sheet.parentSku} onChange={(e) => handleManualParentSelect(idx, e.target.value)} style={{ minWidth: '220px' }}>
                        <option value="">-- Match Parent --</option>
                        {dbItems.filter(i => i.category !== 'RM').map(i => <option key={i.sku} value={i.sku}>[{i.sku}] {i.name}</option>)}
                      </select>
                    </div>
                    {sheet.components.length > 0 && (
                      <table className="mini-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                        <thead><tr style={{ background: '#f1f2f6' }}><th>SKU</th><th>Name</th><th>Qty</th><th>Status</th></tr></thead>
                        <tbody>{sheet.components.map((c, ci) => (<tr key={ci}><td>{c.childSku}</td><td>{c.childName}</td><td>{c.quantity}</td><td>{c.isMissing ? '❌' : '✅'}</td></tr>))}</tbody>
                      </table>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="form-actions" style={{ marginTop: '3rem' }}>
              <button className="btn" onClick={onCancel}>Cancel</button>
              <button className="btn btn-primary" style={{ padding: '0.8rem 3rem' }} onClick={handleImport}>🚀 Start Import</button>
            </div>
          </div>
        )}
      </div>

      <div className="card danger-zone" style={{ marginTop: '4rem', border: '2px dashed #ff7675', background: '#fffafa' }}>
        <h3 style={{ color: '#d63031' }}>🛑 Danger Zone</h3>
        <div style={{ display: 'flex', gap: '1.2rem', flexWrap: 'wrap' }}>
          <button className="btn btn-danger btn-outline" onClick={() => handleClearData('inventory')}>🗑️ Clear Inventory</button>
          <button className="btn btn-danger btn-outline" onClick={() => handleClearData('forecasts')}>🗑️ Clear Forecasts</button>
          <button className="btn btn-danger btn-outline" onClick={() => handleClearData('pipeline')}>🗑️ Clear Pipeline</button>
          <button className="btn btn-danger" style={{ marginLeft: 'auto' }} onClick={() => handleClearData('all')}>🔥 FULL SYSTEM RESET</button>
        </div>
      </div>
    </div>
  );
};

export default ImportView;
