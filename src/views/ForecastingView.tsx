import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { Item } from '../types';

interface ForecastEntry {
  item_id: number;
  month: string;
  quantity: number;
  category: string;
  sku: string;
  name: string;
}

const ForecastingView: React.FC = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [forecasts, setForecasts] = useState<ForecastEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'FG' | 'SFG'>('FG');
  const [searchTerm, setSearchTerm] = useState('');
  const [showFormat, setShowFormat] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [itemList, forecastList] = await Promise.all([
        window.electronAPI.getItems(),
        window.electronAPI.getForecastData()
      ]);
      setItems(itemList);
      setForecasts(forecastList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      
      let allEntries: any[] = [];
      
      workbook.SheetNames.forEach(sheetName => {
        const worksheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json(worksheet);
        
        json.forEach((row: any) => {
          const sku = String(row.SKU || row.sku || '').trim();
          if (!sku) return;
          
          const item = items.find(i => String(i.sku).trim() === sku);
          if (!item) return;

          Object.keys(row).forEach(key => {
            if (/^\d{4}-\d{2}$/.test(key)) {
              const qty = parseFloat(row[key]) || 0;
              if (qty > 0) {
                allEntries.push({ itemId: item.id, month: key, quantity: qty });
              }
            }
          });
        });
      });

      if (allEntries.length > 0) {
        const result = await window.electronAPI.bulkAddForecasts(allEntries);
        if (result.success) {
          alert(`Successfully uploaded ${result.count} forecast entries.`);
          fetchData();
        }
      }
    } catch (err) {
      alert('Error parsing file. Ensure months are YYYY-MM.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const uniqueMonths = useMemo(() => {
    return Array.from(new Set(forecasts.map(f => f.month))).sort();
  }, [forecasts]);

  const filteredItems = useMemo(() => {
    return items
      .filter(i => i.category === activeTab)
      .filter(i => i.name.toLowerCase().includes(searchTerm.toLowerCase()) || i.sku.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [items, activeTab, searchTerm]);

  return (
    <div className="forecasting-container fade-in">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div>
            <h2 style={{ margin: 0 }}>Sales Demand Forecast</h2>
            <p style={{ color: 'var(--text-muted)', margin: '5px 0 0 0' }}>Upload monthly demand projections for netting requirements.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-small" onClick={() => setShowFormat(!showFormat)}>
              {showFormat ? 'Hide Format' : 'ℹ️ Excel Format'}
            </button>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              📁 Bulk Upload (FG/SFG Tabs)
              <input type="file" hidden accept=".xlsx, .xls" onChange={handleBulkUpload} />
            </label>
          </div>
        </div>

        {showFormat && (
          <div className="format-guide fade-in" style={{ background: '#f8f9fa', padding: '1rem', borderRadius: '8px', margin: '1rem 0', border: '1px solid #eee' }}>
            <h4>Forecast Excel Format:</h4>
            <p style={{ fontSize: '0.85rem' }}>Use a separate tab for <strong>FG</strong> and <strong>SFG</strong>. Month columns must be in <strong>YYYY-MM</strong> format.</p>
            <table className="mini-table" style={{ width: '100%', fontSize: '0.85rem', textAlign: 'left', marginTop: '10px' }}>
              <thead>
                <tr style={{ background: '#eee' }}>
                  <th style={{ padding: '5px' }}>SKU</th>
                  <th style={{ padding: '5px' }}>2024-05</th>
                  <th style={{ padding: '5px' }}>2024-06</th>
                  <th style={{ padding: '5px' }}>2024-07</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ padding: '5px' }}>CHAIR-01</td>
                  <td style={{ padding: '5px' }}>150</td>
                  <td style={{ padding: '5px' }}>200</td>
                  <td style={{ padding: '5px' }}>180</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="view-controls" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f1f2f6', padding: '0.8rem', borderRadius: '12px', marginTop: '1rem' }}>
          <div className="tab-group" style={{ display: 'flex', background: '#e2e4e8', padding: '3px', borderRadius: '8px' }}>
            <button className={`btn btn-small ${activeTab === 'FG' ? 'btn-primary' : ''}`} onClick={() => setActiveTab('FG')}>Finished Goods (FG)</button>
            <button className={`btn btn-small ${activeTab === 'SFG' ? 'btn-primary' : ''}`} onClick={() => setActiveTab('SFG')}>Semi-Finished (SFG)</button>
          </div>
          <div className="search-bar" style={{ width: '300px' }}>
            <input type="text" placeholder="Quick Search Item..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
        </div>

        <div className="forecast-table-wrapper" style={{ marginTop: '1.5rem', overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ minWidth: '200px' }}>Item Details</th>
                {uniqueMonths.map(m => <th key={m} style={{ textAlign: 'center' }}>{m}</th>)}
              </tr>
            </thead>
            <tbody>
              {filteredItems.map(item => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.name}</strong><br/>
                    <small style={{ color: 'var(--text-muted)' }}>{item.sku}</small>
                  </td>
                  {uniqueMonths.map(m => {
                    const entry = forecasts.find(f => f.item_id === item.id && f.month === m);
                    const qty = entry ? Math.round(entry.quantity) : 0;
                    return (
                      <td key={`${item.id}-${m}`} style={{ textAlign: 'center', color: qty > 0 ? 'var(--primary-color)' : '#ccc' }}>
                        {qty > 0 ? qty : '-'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ForecastingView;
