import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { Item, PipelineItem } from '../types';

interface PipelineViewProps {}

const PipelineView: React.FC<PipelineViewProps> = () => {
  const [pipeline, setPipeline] = useState<PipelineItem[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [showFormat, setShowFormat] = useState(false);

  // Mapping Modal State
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [importData, setImportData] = useState<any[]>([]);
  const [fileColumns, setFileColumns] = useState<string[]>([]);
  const [mapping, setMapping] = useState({
    sku: '',
    quantity: '',
    date: '',
    notes: ''
  });

  // Form state
  const [selectedItemId, setSelectedItemId] = useState<number | ''>('');
  const [qty, setQty] = useState<number>(0);
  const [date, setDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [p, i] = await Promise.all([
        window.electronAPI.getPipeline(),
        window.electronAPI.getItems()
      ]);
      setPipeline(p);
      setItems(i);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItemId === '' || qty <= 0) return;

    const result = await window.electronAPI.addPipelineItem({
      itemId: selectedItemId as number,
      quantity: qty,
      expectedDate: date,
      notes: notes
    });

    if (result.success) {
      fetchData();
      setSelectedItemId('');
      setQty(0);
      setDate('');
      setNotes('');
    }
  };

  const handleReceive = async (pItem: PipelineItem) => {
    const success = await window.electronAPI.receivePipelineItem({
      id: pItem.id!,
      itemId: pItem.item_id,
      quantity: pItem.quantity
    });
    if (success) fetchData();
  };

  const handleDelete = async (id: number) => {
    if (confirm('Delete this pipeline entry?')) {
      const success = await window.electronAPI.deletePipelineItem(id);
      if (success) fetchData();
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array', cellDates: true });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      
      // Use header: 1 to get raw arrays, ensuring we see ALL column headers
      const rows: any[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });

      if (rows.length > 0) {
        const headers = rows[0].map(h => String(h || '').trim());
        const validHeaders = headers.filter(h => h !== '');
        setFileColumns(validHeaders);
        
        // Convert the rest of the rows to objects for easier processing
        const json = rows.slice(1).map(row => {
          const obj: any = {};
          headers.forEach((h, i) => {
            if (h) obj[h] = row[i];
          });
          return obj;
        }).filter(obj => Object.values(obj).some(v => v !== ''));

        setImportData(json);
        
        // Try to auto-guess mapping
        setMapping({
          sku: validHeaders.find(c => ['sku', 'item', 'part number', 'code'].includes(c.toLowerCase())) || '',
          quantity: validHeaders.find(c => ['quantity', 'qty', 'amount', 'units'].includes(c.toLowerCase())) || '',
          date: validHeaders.find(c => ['expected date', 'date', 'delivery', 'eta', 'expected'].includes(c.toLowerCase())) || '',
          notes: validHeaders.find(c => ['notes', 'remarks', 'comment', 'po', 'reference'].includes(c.toLowerCase())) || ''
        });

        setShowMappingModal(true);
      } else {
        alert('File is empty.');
      }
    } catch (err) {
      alert('Failed to read file.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const normalizeSku = (sku: any) => {
    if (sku === null || sku === undefined) return '';
    let s = String(sku).trim();
    s = s.replace(/\.0$/, '');
    if (/^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s)) {
      s = String(Math.floor(Number(s)));
    }
    return s;
  };

  const formatDate = (val: any) => {
    if (!val) return '';
    
    let num = NaN;
    if (typeof val === 'number') {
      num = val;
    } else if (typeof val === 'string' && /^\d+(\.\d+)?$/.test(val)) {
      num = parseFloat(val);
    }

    // Excel dates are usually between 30000 (1982) and 60000 (2064)
    if (!isNaN(num) && num > 30000 && num < 60000) {
      // Excel uses 1900-01-01 as day 1. 
      // JavaScript Date uses 1970-01-01 as epoch.
      // Offset is 25569.
      const date = new Date(Math.round((num - 25569) * 86400 * 1000));
      if (!isNaN(date.getTime())) {
        return date.toISOString().split('T')[0];
      }
    }

    if (val instanceof Date) {
      return val.toISOString().split('T')[0];
    }

    try {
      const d = new Date(val);
      if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
    } catch (e) {}

    return String(val);
  };

  const executeImport = async () => {
    if (!mapping.sku || !mapping.quantity) {
      alert('Please map at least SKU and Quantity.');
      return;
    }

    setLoading(true);
    try {
      const entries = importData.map((row: any) => {
        const skuVal = normalizeSku(row[mapping.sku]);
        const item = items.find(i => normalizeSku(i.sku) === skuVal);
        
        // If we found the item in the frontend, use its ID. 
        // Otherwise, send the SKU and let the backend try to resolve it.
        return {
          itemId: item?.id,
          sku: skuVal,
          quantity: parseFloat(row[mapping.quantity]) || 0,
          expectedDate: mapping.date ? formatDate(row[mapping.date]) : '',
          notes: mapping.notes ? String(row[mapping.notes] || '') : 'Bulk Upload'
        };
      }).filter(e => e.quantity > 0 && (e.itemId || e.sku));

      if (entries.length > 0) {
        const result = await window.electronAPI.bulkAddPipeline(entries as any);
        if (result.success) {
          alert(`Imported ${result.count} entries.`);
          fetchData();
          setShowMappingModal(false);
        } else {
          alert(`Import failed: ${result.error}`);
        }
      } else {
        alert('No valid items found in the file matching your SKU list.');
      }
    } catch (err) {
      alert('Import failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pipeline-container fade-in">
      {showMappingModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex',
          justifyContent: 'center', alignItems: 'center', zIndex: 1000
        }}>
          <div className="card" style={{ width: '800px', maxWidth: '95vw', maxHeight: '95vh', overflowY: 'auto' }}>
            <h3>Map Pipeline Columns</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Choose which columns from your file match the required fields.
            </p>

            <div style={{ marginTop: '1rem', border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
              <div style={{ padding: '0.5rem 1rem', background: '#f8f9fa', borderBottom: '1px solid var(--border-color)', fontSize: '0.8rem', fontWeight: 600 }}>
                Data Preview (First 3 rows)
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="mini-table" style={{ width: '100%', fontSize: '0.75rem' }}>
                  <thead>
                    <tr style={{ background: '#eee' }}>
                      {fileColumns.map(c => <th key={c} style={{ padding: '8px', borderRight: '1px solid #ddd' }}>{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {importData.slice(0, 3).map((row, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                        {fileColumns.map(c => <td key={c} style={{ padding: '8px', borderRight: '1px solid #ddd' }}>{String(row[c] || '')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            
            <div className="form-row" style={{ marginTop: '1.5rem' }}>
              <div className="form-group">
                <label>SKU (Required)</label>
                <select value={mapping.sku} onChange={e => setMapping({...mapping, sku: e.target.value})}>
                  <option value="">-- Select Column --</option>
                  {fileColumns.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Quantity (Required)</label>
                <select value={mapping.quantity} onChange={e => setMapping({...mapping, quantity: e.target.value})}>
                  <option value="">-- Select Column --</option>
                  {fileColumns.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Expected Date</label>
                <select value={mapping.date} onChange={e => setMapping({...mapping, date: e.target.value})}>
                  <option value="">-- Skip / No Date --</option>
                  {fileColumns.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Notes (e.g. PO Number)</label>
                <select value={mapping.notes} onChange={e => setMapping({...mapping, notes: e.target.value})}>
                  <option value="">-- Skip / No Notes --</option>
                  {fileColumns.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '1rem', justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setShowMappingModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={executeImport}>Finish Import</button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Pipeline Materials (Incoming)</h2>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-small" onClick={() => setShowFormat(!showFormat)}>
              {showFormat ? 'Hide Format' : 'ℹ️ Excel Format'}
            </button>
            <label className="btn btn-primary btn-small">
              ↑ Bulk Upload
              <input type="file" hidden accept=".xlsx, .xls" onChange={handleFileSelect} />
            </label>
          </div>
        </div>

        {showFormat && (
          <div className="format-guide fade-in" style={{ background: '#f8f9fa', padding: '1rem', borderRadius: '8px', margin: '1rem 0', border: '1px solid #eee' }}>
            <h4>Pipeline Excel Format:</h4>
            <table className="mini-table" style={{ width: '100%', fontSize: '0.85rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#eee' }}>
                  <th style={{ padding: '5px' }}>SKU</th>
                  <th style={{ padding: '5px' }}>Quantity</th>
                  <th style={{ padding: '5px' }}>Expected Date</th>
                  <th style={{ padding: '5px' }}>Notes</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ padding: '5px' }}>RM-101</td>
                  <td style={{ padding: '5px' }}>500</td>
                  <td style={{ padding: '5px' }}>2024-06-15</td>
                  <td style={{ padding: '5px' }}>L/C Order #44</td>
                </tr>
              </tbody>
            </table>
            <p style={{ fontSize: '0.75rem', marginTop: '5px', color: 'var(--text-muted)' }}>* SKU must match an item in Inventory.</p>
          </div>
        )}

        <form onSubmit={handleAdd} className="form-row inline-form" style={{ marginTop: '1.5rem' }}>
          <div className="form-group">
            <label>Item</label>
            <select value={selectedItemId} onChange={(e) => setSelectedItemId(e.target.value === '' ? '' : parseInt(e.target.value))} required>
              <option value="">-- Select Item --</option>
              {items.map(item => (
                <option key={item.id} value={item.id}>{item.name} ({item.sku})</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Qty</label>
            <input type="number" step="0.001" value={qty} onChange={(e) => setQty(parseFloat(e.target.value))} required />
          </div>
          <div className="form-group">
            <label>Expected Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. PO# 123" />
          </div>
          <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-end' }}>Add</button>
        </form>
      </div>

      <div className="card" style={{ marginTop: '2rem' }}>
        <h3>Pending Receipts</h3>
        <table className="data-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>SKU</th>
              <th>Qty</th>
              <th>Expected</th>
              <th>Notes</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pipeline.filter(p => p.status === 'pending').map(p => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.sku}</td>
                <td><strong>{Math.round(p.quantity)}</strong></td>
                <td>{formatDate(p.expected_date)}</td>
                <td>{p.notes}</td>
                <td><span className="badge badge-warning">Pending</span></td>
                <td>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    <button className="btn btn-small btn-primary" onClick={() => handleReceive(p)}>Receive</button>
                    <button className="btn btn-small btn-danger" onClick={() => handleDelete(p.id!)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PipelineView;
