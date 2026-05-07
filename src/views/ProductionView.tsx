import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { Item, BOMItem } from '../types';

interface ProductionPlan {
  item_id: number;
  month: string;
  quantity: number;
  category: string;
  name: string;
  sku: string;
  unit: string;
}

interface SimulationResult {
  itemId: number;
  name: string;
  sku: string;
  category: string;
  unit: string;
  required: number;
  onHand: number;
  shortage: number;
}

const ProductionView: React.FC = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [plans, setPlans] = useState<ProductionPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'FG' | 'SFG'>('FG');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [simulationResults, setSimulationResults] = useState<SimulationResult[]>([]);
  const [showFormat, setShowFormat] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [itemList, planList] = await Promise.all([
        window.electronAPI.getItems(),
        window.electronAPI.getProductionPlans()
      ]);
      setItems(itemList);
      setPlans(planList);
      
      const uniqueMonths = Array.from(new Set(planList.map(p => p.month))).sort();
      if (uniqueMonths.length > 0 && !selectedMonth) {
        setSelectedMonth(uniqueMonths[0]);
      }
    } catch (err) {
      console.error('Failed to fetch production data:', err);
    } finally {
      setLoading(false);
    }
  };

  const normalizeSku = (sku: any) => {
    if (sku === null || sku === undefined) return '';
    let s = String(sku).trim();
    s = s.replace(/\.0$/, '');
    return s;
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      
      let allEntries: any[] = [];
      let skippedSkus: string[] = [];
      
      workbook.SheetNames.forEach(sheetName => {
        const worksheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json(worksheet);
        
        json.forEach((row: any) => {
          const rawSku = row.SKU || row.sku || row['Item Code'] || row['ItemCode'];
          const sku = normalizeSku(rawSku);
          if (!sku) return;
          
          const item = items.find(i => normalizeSku(i.sku) === sku);
          if (!item) {
            skippedSkus.push(sku);
            return;
          }

          Object.keys(row).forEach(key => {
            if (/^\d{4}[-/]\d{2}$/.test(key) || /^[A-Za-z]{3}[-/]\d{2}$/.test(key)) {
              const qty = parseFloat(row[key]) || 0;
              if (qty > 0) {
                allEntries.push({ itemId: item.id, month: key, quantity: qty });
              }
            }
          });
        });
      });

      if (allEntries.length > 0) {
        const result = await window.electronAPI.bulkAddProductionPlans(allEntries);
        if (result.success) {
          let msg = `Successfully uploaded ${result.count} production plan entries.`;
          if (skippedSkus.length > 0) {
            const uniqueSkipped = Array.from(new Set(skippedSkus));
            msg += `\n\nNote: ${uniqueSkipped.length} SKUs were skipped as they don't exist in Inventory.`;
          }
          alert(msg);
          fetchData();
        }
      }
    } catch (err: any) {
      alert('Error parsing file: ' + err.message);
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const simulateProduction = async () => {
    if (!selectedMonth) return;
    setLoading(true);
    setSimulationResults([]);
    
    try {
      const monthPlans = plans.filter(p => p.month === selectedMonth);
      const totalRequirements: Record<number, number> = {};
      const bomCache: Record<number, BOMItem[]> = {};

      async function explode(parentId: number, multiplier: number) {
        if (!bomCache[parentId]) {
          bomCache[parentId] = await window.electronAPI.getBom(parentId);
        }
        const components = bomCache[parentId];
        for (const comp of components) {
          const needed = comp.quantity * multiplier;
          totalRequirements[comp.child_item_id] = (totalRequirements[comp.child_item_id] || 0) + needed;
          
          const childItem = items.find(i => i.id === comp.child_item_id);
          if (childItem?.category === 'SFG') {
            await explode(comp.child_item_id, needed);
          }
        }
      }

      for (const plan of monthPlans) {
        await explode(plan.item_id, plan.quantity);
      }

      const results: SimulationResult[] = Object.keys(totalRequirements).map(idStr => {
        const id = parseInt(idStr);
        const item = items.find(i => i.id === id);
        const required = totalRequirements[id];
        const onHand = item?.quantity || 0;
        return {
          itemId: id,
          name: item?.name || 'Unknown',
          sku: item?.sku || 'N/A',
          category: item?.category || 'RM',
          unit: item?.unit || 'pcs',
          required,
          onHand,
          shortage: Math.max(0, required - onHand)
        };
      });

      results.sort((a, b) => b.shortage - a.shortage);
      setSimulationResults(results);
    } catch (err) {
      console.error('Simulation failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredPlans = useMemo(() => {
    return plans
      .filter(p => p.category === activeTab)
      .filter(p => !selectedMonth || p.month === selectedMonth)
      .filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.sku.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [plans, activeTab, searchTerm, selectedMonth]);

  const uniqueMonths = useMemo(() => {
    return Array.from(new Set(plans.map(p => p.month))).sort();
  }, [plans]);

  return (
    <div className="production-container fade-in">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <div>
            <h2 style={{ margin: 0 }}>Monthly Production Plan</h2>
            <p style={{ color: 'var(--text-muted)', margin: '5px 0 0 0' }}>Upload and simulate your manufacturing schedule.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-small" onClick={() => setShowFormat(!showFormat)}>
              {showFormat ? 'Hide Format' : 'ℹ️ Excel Format'}
            </button>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              📁 Bulk Upload Plan
              <input type="file" hidden accept=".xlsx, .xls" onChange={handleBulkUpload} />
            </label>
          </div>
        </div>

        {showFormat && (
          <div className="format-guide fade-in" style={{ background: '#f8f9fa', padding: '1rem', borderRadius: '8px', margin: '1rem 0', border: '1px solid #eee' }}>
            <h4>Production Plan Excel Format:</h4>
            <p style={{ fontSize: '0.85rem' }}>SKU must match Inventory. Months can be <strong>YYYY-MM</strong> or <strong>Month-YY</strong>.</p>
            <table className="mini-table" style={{ width: '100%', fontSize: '0.85rem', textAlign: 'left', marginTop: '10px' }}>
              <thead>
                <tr style={{ background: '#eee' }}>
                  <th style={{ padding: '5px' }}>SKU</th>
                  <th style={{ padding: '5px' }}>2024-05</th>
                  <th style={{ padding: '5px' }}>2024-06</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ padding: '5px' }}>CHAIR-01</td>
                  <td style={{ padding: '5px' }}>150</td>
                  <td style={{ padding: '5px' }}>200</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="view-controls" style={{ display: 'flex', gap: '2rem', alignItems: 'flex-end', background: '#f8f9fa', padding: '1.5rem', borderRadius: '12px' }}>
          <div className="form-group" style={{ margin: 0, flex: 1 }}>
            <label>Filter by Month</label>
            <select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} style={{ width: '100%' }}>
              <option value="">-- All Months --</option>
              {uniqueMonths.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>

          <div className="tab-group" style={{ display: 'flex', background: '#eee', padding: '4px', borderRadius: '8px' }}>
            <button className={`btn btn-small ${activeTab === 'FG' ? 'btn-primary' : ''}`} onClick={() => setActiveTab('FG')} style={{ minWidth: '80px' }}>FG</button>
            <button className={`btn btn-small ${activeTab === 'SFG' ? 'btn-primary' : ''}`} onClick={() => setActiveTab('SFG')} style={{ minWidth: '80px' }}>SFG</button>
          </div>

          <div className="form-group" style={{ margin: 0, flex: 1 }}>
            <label>Search Item</label>
            <input type="text" placeholder="SKU or Name..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>

          <button className="btn btn-primary" style={{ padding: '0.8rem 2rem', background: 'var(--secondary-color)' }} onClick={simulateProduction} disabled={!selectedMonth || loading}>
            ⚡ Simulate Production
          </button>
        </div>

        <div className="plan-table-section" style={{ marginTop: '2rem' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>SKU</th>
                <th>Category</th>
                <th>Month</th>
                <th>Planned Qty</th>
              </tr>
            </thead>
            <tbody>
              {filteredPlans.map((p, idx) => (
                <tr key={idx}>
                  <td><strong>{p.name}</strong></td>
                  <td>{p.sku}</td>
                  <td><span className={`category-badge badge-${p.category.toLowerCase()}`}>{p.category}</span></td>
                  <td>{p.month}</td>
                  <td>{Math.round(p.quantity)} {p.unit || 'pcs'}</td>
                </tr>
              ))}
              {filteredPlans.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    {plans.length === 0 
                      ? 'No data uploaded yet. Please use the "Bulk Upload Plan" button above.' 
                      : 'No items match your filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {simulationResults.length > 0 && (
        <div className="card fade-in" style={{ marginTop: '2rem' }}>
          <h3>Simulation Results: Availability for {selectedMonth}</h3>
          <p style={{ color: 'var(--text-muted)' }}>Checking component availability for the current plan based on <strong>Current Stock</strong>.</p>
          
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>SKU</th>
                  <th>Type</th>
                  <th>Needed</th>
                  <th>On Hand</th>
                  <th>Shortage</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {simulationResults.map(res => (
                  <tr key={res.itemId} style={{ backgroundColor: res.shortage > 0 ? '#fff5f5' : 'transparent' }}>
                    <td>{res.name}</td>
                    <td>{res.sku}</td>
                    <td><span className={`category-badge badge-${res.category.toLowerCase()}`}>{res.category}</span></td>
                    <td>{Math.round(res.required)}</td>
                    <td>{Math.round(res.onHand)}</td>
                    <td>
                      <span style={{ fontWeight: 700, color: res.shortage > 0 ? 'var(--danger-color)' : 'var(--success-color)' }}>
                        {res.shortage > 0 ? Math.round(res.shortage) : '-'}
                      </span>
                    </td>
                    <td>
                      {res.shortage > 0 ? (
                        <span className="badge badge-error">❌ Out of Stock</span>
                      ) : (
                        <span className="badge badge-success">✅ Available</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductionView;
