import React, { useState, useEffect } from 'react';
import { Item } from '../types';

interface WhereUsedViewProps {
  item: Item;
  onBack: () => void;
}

const WhereUsedView: React.FC<WhereUsedViewProps> = ({ item, onBack }) => {
  const [parents, setParents] = useState<(Partial<Item> & { usage_qty: number })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchWhereUsed();
  }, [item.id]);

  const fetchWhereUsed = async () => {
    if (!item.id) return;
    setLoading(true);
    try {
      const data = await window.electronAPI.getWhereUsed(item.id);
      setParents(data);
    } catch (error) {
      console.error('Failed to fetch where used data:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="where-used-container fade-in">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>"Where Used" Analysis</h2>
          <button className="btn" onClick={onBack}>Back to Inventory</button>
        </div>
        <div style={{ marginTop: '1rem', padding: '1rem', background: '#f1f2f6', borderRadius: '8px' }}>
          <strong>Selected Item:</strong> {item.name} ({item.sku}) [{item.category}]
        </div>
      </div>

      <div className="card">
        <h3>Products Depending on this Item</h3>
        <p>This list shows all Semi-Finished Goods (SFG) or Finished Goods (FG) that include this item in their BOM.</p>

        {loading ? (
          <div className="loading">Analyzing dependencies...</div>
        ) : parents.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Parent Name</th>
                <th>Parent SKU</th>
                <th>Usage Qty</th>
              </tr>
            </thead>
            <tbody>
              {parents.map((parent, idx) => (
                <tr key={idx}>
                  <td>
                    <span className={`category-badge badge-${parent.category?.toLowerCase()}`}>
                      {parent.category}
                    </span>
                  </td>
                  <td>{parent.name}</td>
                  <td>{parent.sku}</td>
                  <td><strong>{parent.usage_qty}</strong> per unit</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="no-data" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            This item is not currently used in any Bill of Materials.
          </div>
        )}
      </div>
    </div>
  );
};

export default WhereUsedView;
