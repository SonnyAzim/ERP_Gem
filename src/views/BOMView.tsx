import React, { useState, useEffect, useMemo } from 'react';
import { Item, BOMItem } from '../types';

interface BOMViewProps {
  selectedId: number | '';
  onIdChange: (id: number | '') => void;
  onViewTree: () => void;
}

const BOMView: React.FC<BOMViewProps> = ({ selectedId, onIdChange, onViewTree }) => {
  const [items, setItems] = useState<Item[]>([]);
  const [bom, setBom] = useState<BOMItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [sidebarTab, setSidebarTab] = useState<'FG' | 'SFG'>('FG');
  
  const [newComponentId, setNewComponentId] = useState<number | ''>('');
  const [newQuantity, setNewQuantity] = useState<number>(1);

  const [editingBomId, setEditingBomId] = useState<number | null>(null);
  const [editingQuantity, setEditingQuantity] = useState<number>(0);

  useEffect(() => {
    fetchItems();
  }, []);

  useEffect(() => {
    if (selectedId !== '') {
      fetchBom(selectedId);
    } else {
      setBom([]);
    }
  }, [selectedId]);

  const fetchItems = async () => {
    const data = await window.electronAPI.getItems();
    setItems(data);
  };

  const fetchBom = async (parentId: number) => {
    setLoading(true);
    try {
      const data = await window.electronAPI.getBom(parentId);
      setBom(data);
    } catch (error) {
      console.error('Failed to fetch BOM:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedId === '' || newComponentId === '') return;

    try {
      await window.electronAPI.addBomItem({
        parentId: selectedId as number,
        childId: newComponentId as number,
        quantity: newQuantity
      });
      fetchBom(selectedId as number);
      setNewComponentId('');
      setNewQuantity(1);
    } catch (error) {
      console.error('Failed to add BOM item:', error);
      alert('Error adding component. It might already be in the list.');
    }
  };

  const handleUpdateComponent = async (id: number) => {
    try {
      await window.electronAPI.updateBomItem({ id, quantity: editingQuantity });
      setEditingBomId(null);
      if (selectedId !== '') fetchBom(selectedId as number);
    } catch (error) {
      console.error('Failed to update BOM item:', error);
      alert('Error updating component quantity.');
    }
  };

  const startEditing = (component: BOMItem) => {
    setEditingBomId(component.id);
    setEditingQuantity(component.quantity);
  };

  const handleRemoveComponent = async (bomId: number) => {
    if (confirm('Remove this component from the BOM?')) {
      const success = await window.electronAPI.removeBomItem(bomId);
      if (success && selectedId !== '') {
        fetchBom(selectedId as number);
      }
    }
  };

  const filteredItems = useMemo(() => {
    return items
      .filter(i => i.category === sidebarTab)
      .filter(i => 
        i.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        i.sku.toLowerCase().includes(searchTerm.toLowerCase())
      );
  }, [items, searchTerm, sidebarTab]);

  const selectedParent = items.find(i => i.id === selectedId);

  return (
    <div className="bom-management-layout fade-in">
      <div className="bom-sidebar">
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)' }}>
          <h3 style={{ margin: '0 0 1rem 0' }}>BOM Management</h3>
          
          <div className="mini-tabs" style={{ display: 'flex', gap: '5px', marginBottom: '1rem', background: '#f1f2f6', padding: '3px', borderRadius: '8px' }}>
            <button 
              onClick={() => setSidebarTab('FG')}
              style={{
                flex: 1,
                padding: '0.4rem',
                border: 'none',
                borderRadius: '6px',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: sidebarTab === 'FG' ? 'white' : 'transparent',
                boxShadow: sidebarTab === 'FG' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              FG
            </button>
            <button 
              onClick={() => setSidebarTab('SFG')}
              style={{
                flex: 1,
                padding: '0.4rem',
                border: 'none',
                borderRadius: '6px',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: sidebarTab === 'SFG' ? 'white' : 'transparent',
                boxShadow: sidebarTab === 'SFG' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              SFG
            </button>
          </div>

          <div className="search-bar">
            <input 
              type="text" 
              placeholder={`Search ${sidebarTab}...`} 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.9rem' }}
            />
          </div>
        </div>
        <div className="item-selection-list">
          {filteredItems.map(item => (
            <div 
              key={item.id} 
              className={`selection-item ${selectedId === item.id ? 'active' : ''}`}
              onClick={() => onIdChange(item.id!)}
            >
              <div style={{ fontWeight: 600 }}>{item.name}</div>
              <div style={{ fontSize: '0.8rem', opacity: 0.8 }}>{item.sku}</div>
            </div>
          ))}
          {filteredItems.length === 0 && (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              No {sidebarTab} items found.
            </div>
          )}
        </div>
      </div>

      <div className="bom-main-content">
        {selectedId === '' ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: '4rem', marginBottom: '1.5rem', opacity: 0.5 }}>📋</div>
              <h2 style={{ color: 'var(--primary-color)' }}>BOM Selection</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>Please select a product from the left to view and manage its components.</p>
            </div>
          </div>
        ) : (
          <div className="fade-in">
            <div className="flex-between" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <h2 style={{ margin: 0 }}>Structure: {selectedParent?.name} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 400 }}>({selectedParent?.sku})</span></h2>
              <button className="btn btn-primary" onClick={onViewTree}>Visual Tree View</button>
            </div>
            
            <div className="card" style={{ marginBottom: '2rem' }}>
              <h3>Current Components</h3>
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Component</th>
                      <th>SKU</th>
                      <th>Qty Required</th>
                      <th>Unit</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bom.map(component => (
                      <tr key={component.id}>
                        <td style={{ fontWeight: 500 }}>{component.name}</td>
                        <td>{component.sku}</td>
                        <td>
                          {editingBomId === component.id ? (
                            <input 
                              type="number" 
                              step="0.001" 
                              value={editingQuantity} 
                              onChange={(e) => setEditingQuantity(parseFloat(e.target.value))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleUpdateComponent(component.id);
                                if (e.key === 'Escape') setEditingBomId(null);
                              }}
                              style={{ width: '80px', padding: '0.3rem' }}
                              autoFocus
                            />
                          ) : (
                            <strong>{component.quantity}</strong>
                          )}
                        </td>
                        <td>{component.unit}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {editingBomId === component.id ? (
                              <>
                                <button type="button" className="btn btn-small btn-primary" onClick={() => handleUpdateComponent(component.id)}>Save</button>
                                <button type="button" className="btn btn-small btn-secondary" onClick={() => setEditingBomId(null)}>Cancel</button>
                              </>
                            ) : (
                              <>
                                <button type="button" className="btn btn-small btn-secondary" onClick={() => startEditing(component)}>Edit</button>
                                <button type="button" className="btn btn-small btn-danger" onClick={() => handleRemoveComponent(component.id)}>Remove</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {bom.length === 0 && !loading && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No components defined for this product.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3>Add New Component</h3>
              <form onSubmit={handleAddComponent} className="form-row inline-form" style={{ marginTop: '1.5rem' }}>
                <div className="form-group" style={{ flex: 3 }}>
                  <label>Component Item</label>
                  <select 
                    value={newComponentId} 
                    onChange={(e) => setNewComponentId(e.target.value === '' ? '' : parseInt(e.target.value))} 
                    required
                  >
                    <option value="">-- Choose an Item --</option>
                    {items
                      .filter(i => i.id !== selectedId) 
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map(item => (
                        <option key={item.id} value={item.id}>{item.name} ({item.sku}) [{item.category}]</option>
                      ))}
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Quantity</label>
                  <input 
                    type="number" 
                    step="0.001" 
                    value={newQuantity} 
                    onChange={(e) => setNewQuantity(parseFloat(e.target.value))} 
                    placeholder="Qty" 
                    required 
                  />
                </div>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.8rem 2rem' }}>Add Component</button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BOMView;
