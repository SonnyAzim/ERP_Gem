import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Item, PipelineItem } from '../types';

interface ForecastEntry {
  item_id: number;
  month: string;
  quantity: number;
  category: string;
  sku: string;
  name: string;
}

interface MRPResultRow {
  itemId: number;
  name: string;
  sku: string;
  category: string;
  unit: string;
  source: string;
  min_stock: number;
  currentStock: number;
  monthlyData: Record<string, {
    gross: number;
    available: number;
    pipeline: number;
    net: number;
  }>;
}

const MRPEngineMRP: React.FC = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [pipeline, setPipeline] = useState<PipelineItem[]>([]);
  const [forecasts, setForecasts] = useState<ForecastEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<MRPResultRow[]>([]);
  const [months, setMonths] = useState<string[]>([]);

  // Consideration Settings
  const [considerFG, setConsiderFG] = useState(true);
  const [considerSFG, setConsiderSFG] = useState(true);
  const [considerRM, setConsiderRM] = useState(true);
  const [considerPipeline, setConsiderPipeline] = useState(true);
  const [pipelineReference, setPipelineReference] = useState<'current' | 'previous'>('current');
  const [useSafetyStock, setUseSafetyStock] = useState(false);
  const [filterSource, setFilterSource] = useState<'All' | 'Local' | 'Import'>('All');
  
  // Selection Settings
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [itemList, pipelineList, forecastList] = await Promise.all([
        window.electronAPI.getItems(),
        window.electronAPI.getPipeline(),
        window.electronAPI.getForecastData()
      ]);
      setItems(itemList);
      setPipeline(pipelineList);
      setForecasts(forecastList);

      const uniqueMonths = Array.from(new Set(forecastList.map(f => f.month))).sort();
      setMonths(uniqueMonths);
      setSelectedMonths(uniqueMonths);
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const toggleMonth = (month: string) => {
    if (selectedMonths.includes(month)) {
      setSelectedMonths(selectedMonths.filter(m => m !== month));
    } else {
      setSelectedMonths([...selectedMonths, month].sort());
    }
  };

  const runMRP = async () => {
    setLoading(true);
    try {
      const mrpMatrix: Record<number, MRPResultRow> = {};
      const projectedStock: Record<number, number> = {};
      
      items.forEach(item => {
        const qty = Number(item.quantity || 0);
        projectedStock[item.id!] = qty;
        mrpMatrix[item.id!] = {
          itemId: item.id!,
          name: item.name,
          sku: item.sku,
          category: item.category,
          unit: item.unit,
          source: item.source || 'Local',
          min_stock: Number(item.min_stock || 0),
          currentStock: qty,
          monthlyData: {}
        };
      });

      const allMonths = months.sort();
      const bomCache: Record<number, any[]> = {};

      for (let i = 0; i < allMonths.length; i++) {
        const month = allMonths[i];
        const prevMonth = i > 0 ? allMonths[i-1] : null;
        const isSelected = selectedMonths.includes(month);

        const grossThisMonth: Record<number, number> = {};
        forecasts.filter(f => f.month === month).forEach(f => {
          grossThisMonth[f.item_id] = (grossThisMonth[f.item_id] || 0) + f.quantity;
        });

        const processingOrder: ('FG' | 'SFG' | 'RM')[] = ['FG', 'SFG', 'RM'];

        for (const cat of processingOrder) {
          const catItems = items.filter(it => it.category === cat);
          
          for (const item of catItems) {
            const id = item.id!;
            const gross = grossThisMonth[id] || 0;
            
            let pipelineQty = 0;
            if (considerPipeline) {
              const refMonth = pipelineReference === 'current' ? month : prevMonth;
              if (refMonth) {
                pipelineQty = pipeline
                  .filter(p => p.item_id === id && p.expected_date?.startsWith(refMonth))
                  .reduce((sum, p) => sum + p.quantity, 0);
              }
            }
            projectedStock[id] += pipelineQty;
            const availableAtStart = projectedStock[id];

            let shouldNet = false;
            if (cat === 'FG' && considerFG) shouldNet = true;
            if (cat === 'SFG' && considerSFG) shouldNet = true;
            if (cat === 'RM' && considerRM) shouldNet = true;

            let net = gross;
            if (shouldNet) {
              // Standard MRP logic: Net = Gross - Available
              // If useSafetyStock: Net = Math.max(0, gross + min_stock - available)
              const safetyBuffer = useSafetyStock ? item.min_stock : 0;
              net = Math.max(0, gross + safetyBuffer - projectedStock[id]);
              projectedStock[id] = Math.max(0, projectedStock[id] - gross);
            }

            if (isSelected) {
              mrpMatrix[id].monthlyData[month] = { 
                gross, 
                available: availableAtStart - pipelineQty, 
                pipeline: pipelineQty, 
                net 
              };
            }

            if (net > 0 && (cat === 'FG' || cat === 'SFG')) {
              if (!bomCache[id]) {
                bomCache[id] = await window.electronAPI.getBom(id);
              }
              const components = bomCache[id];
              for (const comp of components) {
                grossThisMonth[comp.child_item_id] = (grossThisMonth[comp.child_item_id] || 0) + (comp.quantity * net);
              }
            }
          }
        }
      }

      // Filter only RM items with net requirements and matching source
      let rmResults = Object.values(mrpMatrix).filter(row => {
        const matchesCategory = row.category === 'RM';
        const hasRequirement = Object.values(row.monthlyData).some(d => d.net > 0);
        const matchesSource = filterSource === 'All' || row.source === filterSource;
        return matchesCategory && hasRequirement && matchesSource;
      });
      
      rmResults.sort((a, b) => a.name.localeCompare(b.name));
      setResults(rmResults);
    } catch (err) {
      console.error('MRP Calculation Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (results.length === 0) return;

    const exportData = results.map(row => {
      const rowObj: any = {
        'RM Item': row.name,
        'SKU': row.sku,
        'Source': row.source,
        'Unit': row.unit,
        'Current Stock': Math.round(row.currentStock),
        'Total Order Qty': Math.round(Object.values(row.monthlyData).reduce((sum, d) => sum + d.net, 0))
      };
      selectedMonths.forEach(m => {
        rowObj[`${m} Net Req`] = Math.round(row.monthlyData[m]?.net || 0);
      });
      return rowObj;
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'RM_Procurement_Plan');
    XLSX.writeFile(workbook, `RM_Order_Plan_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="mrp-container fade-in">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>RM Order Engine (MRP)</h2>
          {results.length > 0 && (
            <button className="btn btn-primary" onClick={handleExportExcel}>
              ↓ Export RM Order Plan
            </button>
          )}
        </div>
        <p>Generates a raw material procurement plan based on FG/SFG stock levels and multi-level BOM explosion.</p>

        <div className="mrp-settings" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', marginTop: '1.5rem' }}>
          <div className="settings-group">
            <h4>1. Stock & Pipeline Considerations</h4>
            <div className="checkbox-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
              <label className="checkbox-item"><input type="checkbox" checked={considerFG} onChange={e => setConsiderFG(e.target.checked)} /> Consider FG Stock</label>
              <label className="checkbox-item"><input type="checkbox" checked={considerSFG} onChange={e => setConsiderSFG(e.target.checked)} /> Consider SFG Stock</label>
              <label className="checkbox-item"><input type="checkbox" checked={considerRM} onChange={e => setConsiderRM(e.target.checked)} /> Consider RM Stock</label>
              <label className="checkbox-item"><input type="checkbox" checked={considerPipeline} onChange={e => setConsiderPipeline(e.target.checked)} /> Consider Pipeline</label>
              {considerPipeline && (
                <div style={{ marginLeft: '20px', fontSize: '0.85rem', display: 'flex', gap: '10px' }}>
                  <span>Reference:</span>
                  <label><input type="radio" name="pipeRef" checked={pipelineReference === 'current'} onChange={() => setPipelineReference('current')} /> Current Month</label>
                  <label><input type="radio" name="pipeRef" checked={pipelineReference === 'previous'} onChange={() => setPipelineReference('previous')} /> Previous Month</label>
                </div>
              )}
              <label className="checkbox-item" style={{ marginTop: '5px', borderTop: '1px solid #eee', paddingTop: '5px' }}>
                <input type="checkbox" checked={useSafetyStock} onChange={e => setUseSafetyStock(e.target.checked)} /> 
                <strong>Include Safety Stock (Min Stock)</strong>
              </label>
            </div>
          </div>

          <div className="settings-group">
            <h4>2. Source & Planning Horizon</h4>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#666', display: 'block', marginBottom: '5px' }}>Material Source:</label>
              <select 
                value={filterSource} 
                onChange={(e) => setFilterSource(e.target.value as any)}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid #ddd' }}
              >
                <option value="All">All Sources</option>
                <option value="Local">Local Only</option>
                <option value="Import">Import Only</option>
              </select>
            </div>
            <div className="month-picker" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
              {months.map(m => (
                <button key={m} className={`btn btn-small ${selectedMonths.includes(m) ? 'btn-primary' : ''}`} onClick={() => toggleMonth(m)}>{m}</button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: '2rem' }}>
          <button className="btn btn-primary" style={{ padding: '1rem 4rem' }} onClick={runMRP} disabled={loading || selectedMonths.length === 0}>
            {loading ? 'Calculating RM Requirements...' : 'Generate RM Procurement Plan'}
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="card fade-in" style={{ marginTop: '2rem' }}>
          <div className="mrp-summary" style={{ display: 'flex', gap: '2rem', marginBottom: '2rem', padding: '1.5rem', background: '#f0f3f9', borderRadius: '12px', borderLeft: '6px solid var(--primary-color)' }}>
            <div>
              <small style={{ color: '#666', fontWeight: 600 }}>RM ITEMS TO ORDER</small>
              <div style={{ fontSize: '2rem', fontWeight: 800 }}>{results.length}</div>
            </div>
            <div>
              <small style={{ color: '#666', fontWeight: 600 }}>TOTAL RM ORDER QUANTITY</small>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--primary-color)' }}>
                {Math.round(results.reduce((sum, r) => sum + Object.values(r.monthlyData).reduce((s, d) => s + d.net, 0), 0))}
              </div>
            </div>
          </div>

          <table className="data-table">
            <thead>
              <tr style={{ background: '#f8f9fa' }}>
                <th>Raw Material Item</th>
                <th>Unit</th>
                <th style={{ textAlign: 'center' }}>Stock</th>
                <th style={{ textAlign: 'right' }}>Total Needed</th>
                {selectedMonths.map(m => (
                  <th key={m} style={{ textAlign: 'center', borderLeft: '1px solid #ddd' }}>{m} Order</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.map(row => {
                const totalNet = Math.round(Object.values(row.monthlyData).reduce((sum, d) => sum + d.net, 0));
                return (
                  <tr key={row.itemId}>
                    <td>
                      <strong>{row.name}</strong><br/>
                      <small style={{ color: '#666' }}>{row.sku}</small>
                    </td>
                    <td>{row.unit}</td>
                    <td style={{ textAlign: 'center', color: '#666' }}>{Math.round(row.currentStock)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{totalNet}</td>
                    {selectedMonths.map(m => {
                      const net = Math.round(row.monthlyData[m]?.net || 0);
                      return (
                        <td key={m} style={{ textAlign: 'center', borderLeft: '1px solid #eee' }}>
                          <span style={{ color: net > 0 ? 'var(--danger-color)' : '#ccc', fontWeight: net > 0 ? 700 : 400 }}>
                            {net > 0 ? net : '-'}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default MRPEngineMRP;
