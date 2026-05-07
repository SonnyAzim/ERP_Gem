import React, { useState, useEffect, useMemo } from 'react';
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
  monthlyData: Record<string, {
    gross: number;
    available: number;
    pipeline: number;
    net: number;
  }>;
}

const MRPView: React.FC = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [pipeline, setPipeline] = useState<PipelineItem[]>([]);
  const [forecasts, setForecasts] = useState<ForecastEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<MRPResultRow[]>([]);
  const [months, setMonths] = useState<string[]>([]);

  // Consideration Settings
  const [considerFG, setConsiderFG] = useState(false);
  const [considerSFG, setConsiderSFG] = useState(false);
  const [considerRM, setConsiderRM] = useState(false);
  const [considerPipeline, setConsiderPipeline] = useState(false);
  const [pipelineReference, setPipelineReference] = useState<'current' | 'previous'>('current');
  
  // Selection Settings
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [activePlanTab, setActivePlanTab] = useState<'FG' | 'SFG' | 'RM'>('FG');
  const [showDetailedView, setShowDetailedView] = useState(false);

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
        projectedStock[item.id!] = item.quantity;
        mrpMatrix[item.id!] = {
          itemId: item.id!,
          name: item.name,
          sku: item.sku,
          category: item.category,
          unit: item.unit,
          monthlyData: {}
        };
      });

      const allMonths = months.sort();
      const bomCache: Record<number, any[]> = {};

      for (let i = 0; i < allMonths.length; i++) {
        const month = allMonths[i];
        const prevMonth = i > 0 ? allMonths[i-1] : null;
        const isSelected = selectedMonths.includes(month);

        // Map to hold gross requirements for THIS month (initially from Forecasts)
        const grossThisMonth: Record<number, number> = {};
        
        // Load initial demand from forecasts
        forecasts.filter(f => f.month === month).forEach(f => {
          grossThisMonth[f.item_id] = (grossThisMonth[f.item_id] || 0) + f.quantity;
        });

        // Process items level by level: FG -> SFG -> RM
        // This ensures parent requirements are netted and exploded BEFORE children are processed
        const processingOrder: ('FG' | 'SFG' | 'RM')[] = ['FG', 'SFG', 'RM'];

        for (const cat of processingOrder) {
          const catItems = items.filter(it => it.category === cat);
          
          for (const item of catItems) {
            const id = item.id!;
            const gross = grossThisMonth[id] || 0;
            
            // 1. Pipeline Consideration (Arrives at start of month)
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

            // 2. Decide if we should net against stock
            let shouldNet = false;
            if (cat === 'FG' && considerFG) shouldNet = true;
            if (cat === 'SFG' && considerSFG) shouldNet = true;
            if (cat === 'RM' && considerRM) shouldNet = true;

            // 3. Calculate Net Requirement
            let net = gross;
            if (shouldNet) {
              net = Math.max(0, gross - projectedStock[id]);
              projectedStock[id] = Math.max(0, projectedStock[id] - gross);
            }

            // 4. Store matrix data if month is selected
            if (isSelected) {
              mrpMatrix[id].monthlyData[month] = { 
                gross, 
                available: availableAtStart - pipelineQty, // Opening Stock (before pipeline)
                pipeline: pipelineQty, 
                net 
              };
            }

            // 5. Explode NET requirement to children (ONLY for FG and SFG)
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

      const allResults = Object.values(mrpMatrix).filter(row => {
        return Object.values(row.monthlyData).some(d => d.gross > 0 || d.net > 0);
      });
      
      allResults.sort((a, b) => a.name.localeCompare(b.name));
      setResults(allResults);
    } catch (err) {
      console.error('MRP Calculation Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (results.length === 0) return;

    const filtered = results.filter(r => r.category === activePlanTab);
    const exportData = filtered.map(row => {
      const rowObj: any = {
        'Category': row.category,
        'Item Name': row.name,
        'SKU': row.sku,
        'Unit': row.unit
      };
      selectedMonths.forEach(m => {
        if (showDetailedView) {
          rowObj[`${m} Gross`] = Math.round(row.monthlyData[m]?.gross || 0);
          rowObj[`${m} Pipe`] = Math.round(row.monthlyData[m]?.pipeline || 0);
        }
        rowObj[`${m} Stock`] = Math.round(row.monthlyData[m]?.available || 0);
        rowObj[`${m} Net`] = Math.round(row.monthlyData[m]?.net || 0);
      });
      return rowObj;
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `MRP_${activePlanTab}_Plan`);
    
    // Generate filename with timestamp
    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `MRP_${activePlanTab}_Plan_${dateStr}.xlsx`);
  };

  const filteredResults = results.filter(r => r.category === activePlanTab);

  return (
    <div className="mrp-container fade-in">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Material Requirements Planning (MRP)</h2>
          {filteredResults.length > 0 && (
            <button className="btn btn-primary" onClick={handleExportExcel}>
              ↓ Export {activePlanTab} to Excel
            </button>
          )}
        </div>
        <p>Generates a month-wise production and purchase plan based on Forecast explosion and stock netting.</p>

        <div className="mrp-settings" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', marginTop: '1.5rem' }}>
          <div className="settings-group">
            <h4>1. Stock & Pipeline Considerations</h4>
            <div className="checkbox-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
              <label className="checkbox-item"><input type="checkbox" checked={considerFG} onChange={e => setConsiderFG(e.target.checked)} /> Consider FG Stock</label>
              <label className="checkbox-item"><input type="checkbox" checked={considerSFG} onChange={e => setConsiderSFG(e.target.checked)} /> Consider SFG Stock</label>
              <label className="checkbox-item"><input type="checkbox" checked={considerRM} onChange={e => setConsiderRM(e.target.checked)} /> Consider RM Stock</label>
              <label className="checkbox-item">
                <input type="checkbox" checked={considerPipeline} onChange={e => setConsiderPipeline(e.target.checked)} /> Consider Pipeline
              </label>
              {considerPipeline && (
                <div style={{ marginLeft: '20px', fontSize: '0.85rem', display: 'flex', gap: '10px' }}>
                  <span>Reference:</span>
                  <label><input type="radio" name="pipeRef" checked={pipelineReference === 'current'} onChange={() => setPipelineReference('current')} /> Current Month</label>
                  <label><input type="radio" name="pipeRef" checked={pipelineReference === 'previous'} onChange={() => setPipelineReference('previous')} /> Previous Month</label>
                </div>
              )}
            </div>
          </div>

          <div className="settings-group">
            <h4>2. Planning Horizon & View</h4>
            <div className="month-picker" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
              {months.map(m => (
                <button key={m} className={`btn btn-small ${selectedMonths.includes(m) ? 'btn-primary' : ''}`} onClick={() => toggleMonth(m)}>{m}</button>
              ))}
            </div>
            <div style={{ marginTop: '1rem' }}>
              <label className="checkbox-item">
                <input type="checkbox" checked={showDetailedView} onChange={e => setShowDetailedView(e.target.checked)} /> Show Detailed View (Gross/Pipeline)
              </label>
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: '2rem' }}>
          <button className="btn btn-primary" style={{ padding: '1rem 4rem' }} onClick={runMRP} disabled={loading || selectedMonths.length === 0}>
            {loading ? 'Analyzing BOM Explosion...' : 'Generate Comprehensive Plan'}
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="card fade-in" style={{ overflowX: 'auto' }}>
          <div className="mrp-summary" style={{ display: 'flex', gap: '2rem', marginBottom: '2rem', padding: '1rem', background: '#f8f9fa', borderRadius: '8px', borderLeft: '4px solid var(--primary-color)' }}>
            <div>
              <small style={{ color: '#666', textTransform: 'uppercase', letterSpacing: '1px' }}>Total Items with Req</small>
              <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{results.length}</div>
            </div>
            <div>
              <small style={{ color: '#666', textTransform: 'uppercase', letterSpacing: '1px' }}>Total {activePlanTab} Net Req</small>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--danger-color)' }}>
                {Math.round(filteredResults.reduce((sum, r) => sum + Object.values(r.monthlyData).reduce((s, d) => s + d.net, 0), 0))}
              </div>
            </div>
            <div>
              <small style={{ color: '#666', textTransform: 'uppercase', letterSpacing: '1px' }}>Planning Horizon</small>
              <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{selectedMonths.length} Months</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <h3 style={{ margin: 0 }}>MRP Results: {activePlanTab === 'FG' ? 'Production Plan (FG)' : 'Purchase Plan (RM)'}</h3>
            <div className="mini-tabs" style={{ display: 'flex', gap: '10px', background: '#f1f2f6', padding: '5px', borderRadius: '8px' }}>
              <button 
                className={`btn btn-small ${activePlanTab === 'FG' ? 'btn-primary' : ''}`} 
                onClick={() => setActivePlanTab('FG')}
                style={{ minWidth: '100px' }}
              >
                Production (FG)
              </button>
              <button 
                className={`btn btn-small ${activePlanTab === 'SFG' ? 'btn-primary' : ''}`} 
                onClick={() => setActivePlanTab('SFG')}
                style={{ minWidth: '100px' }}
              >
                Semi-Finished (SFG)
              </button>
              <button 
                className={`btn btn-small ${activePlanTab === 'RM' ? 'btn-primary' : ''}`} 
                onClick={() => setActivePlanTab('RM')}
                style={{ minWidth: '100px' }}
              >
                Procurement (RM)
              </button>
            </div>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th rowSpan={2} style={{ minWidth: '150px' }}>Item Details</th>
                {selectedMonths.map(m => (
                  <th key={m} colSpan={showDetailedView ? 4 : 2} style={{ textAlign: 'center', borderLeft: '2px solid #eee' }}>{m}</th>
                ))}
              </tr>
              <tr>
                {selectedMonths.map(m => (
                  <React.Fragment key={`${m}-sub`}>
                    {showDetailedView && (
                      <>
                        <th style={{ textAlign: 'center', fontSize: '0.7rem', borderLeft: '2px solid #eee', color: '#888' }}>Gross</th>
                        <th style={{ textAlign: 'center', fontSize: '0.7rem', color: '#888' }}>Pipe</th>
                      </>
                    )}
                    <th style={{ textAlign: 'center', fontSize: '0.75rem', borderLeft: showDetailedView ? 'none' : '2px solid #eee', background: '#fcfcfc', color: '#666' }}>Stock</th>
                    <th style={{ textAlign: 'center', fontSize: '0.75rem', background: '#f8f9fa', color: '#333' }}>Net Req</th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredResults.map(row => (
                <tr key={row.itemId}>
                  <td>
                    <strong>{row.name}</strong><br/>
                    <small>{row.sku}</small>
                  </td>
                  {selectedMonths.map(m => {
                    const data = row.monthlyData[m];
                    const gross = Math.round(data?.gross || 0);
                    const pipe = Math.round(data?.pipeline || 0);
                    const stock = Math.round(data?.available || 0);
                    const net = Math.round(data?.net || 0);
                    return (
                      <React.Fragment key={`${row.itemId}-${m}`}>
                        {showDetailedView && (
                          <>
                            <td style={{ textAlign: 'center', borderLeft: '2px solid #eee', fontSize: '0.85rem', color: '#999' }}>
                              {gross > 0 ? gross : '-'}
                            </td>
                            <td style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--primary-color)' }}>
                              {pipe > 0 ? pipe : '-'}
                            </td>
                          </>
                        )}
                        <td style={{ textAlign: 'center', borderLeft: showDetailedView ? 'none' : '2px solid #eee', color: '#666' }}>
                          {stock > 0 ? stock : '-'}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{ fontWeight: 700, color: net > 0 ? 'var(--danger-color)' : '#ccc' }}>
                            {net > 0 ? net : '-'}
                          </span>
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              ))}
              {filteredResults.length === 0 && (
                <tr>
                  <td colSpan={1 + (selectedMonths.length * 2)} style={{ textAlign: 'center', padding: '3rem', color: '#999' }}>
                    No {activePlanTab} requirements found for the selected horizon.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default MRPView;
