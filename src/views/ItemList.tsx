import React, { useState, useEffect, useMemo } from 'react';
import { Item } from '../types';

interface ItemListProps {
  onEdit: (item: Item) => void;
  onAdjust: (item: Item) => void;
  onViewBOM: (item: Item) => void;
  onWhereUsed: (item: Item) => void;
}

const ItemList: React.FC<ItemListProps> = ({ onEdit, onAdjust, onViewBOM, onWhereUsed }) => {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');

  const fetchItems = async () => {
    try {
      const data = await window.electronAPI.getItems();
      setItems(data);
    } catch (error) {
      console.error('Failed to fetch items:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleDelete = async (id: number) => {
    if (confirm('Are you sure you want to delete this item?')) {
      const success = await window.electronAPI.deleteItem(id);
      if (success) {
        fetchItems();
      }
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const matchesSearch = (item.name?.toLowerCase().includes(searchTerm.toLowerCase())) || 
                            (item.sku?.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesCategory = filterCategory === 'All' || item.category === filterCategory;
      return matchesSearch && matchesCategory;
    });
  }, [items, searchTerm, filterCategory]);

  if (loading) return <div>Loading items...</div>;

  return (
    <div className="item-list-container">
      <div className="list-header" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '15px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
          <h2>Inventory Items</h2>
          <button className="btn btn-primary" onClick={() => fetchItems()}>Refresh</button>
        </div>
        <div style={{ display: 'flex', gap: '15px', width: '100%', alignItems: 'center', flexWrap: 'wrap', marginBottom: '15px' }}>
          <div className="form-group" style={{ flex: 1, minWidth: '250px', marginBottom: 0 }}>
            <input 
              type="text" 
              placeholder="Search by SKU or Name..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-color)' }}
            />
          </div>
          
          <div className="mini-tabs" style={{ display: 'flex', gap: '10px', background: '#f1f2f6', padding: '5px', borderRadius: '8px' }}>
            <button 
              className={`btn btn-small ${filterCategory === 'All' ? 'btn-primary' : ''}`} 
              onClick={() => setFilterCategory('All')}
              style={{ minWidth: '80px' }}
            >
              All
            </button>
            <button 
              className={`btn btn-small ${filterCategory === 'FG' ? 'btn-primary' : ''}`} 
              onClick={() => setFilterCategory('FG')}
              style={{ minWidth: '80px' }}
            >
              FG
            </button>
            <button 
              className={`btn btn-small ${filterCategory === 'SFG' ? 'btn-primary' : ''}`} 
              onClick={() => setFilterCategory('SFG')}
              style={{ minWidth: '80px' }}
            >
              SFG
            </button>
            <button 
              className={`btn btn-small ${filterCategory === 'RM' ? 'btn-primary' : ''}`} 
              onClick={() => setFilterCategory('RM')}
              style={{ minWidth: '80px' }}
            >
              RM
            </button>
          </div>

          <div style={{ fontWeight: 'bold', minWidth: '150px', textAlign: 'right', flex: 1 }}>
             Showing {filteredItems.length} items
          </div>
        </div>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>SKU</th>
            <th>Name</th>
            <th>Category</th>
            <th>Sub Category</th>
            <th>Qty</th>
            <th>Unit</th>
            <th>Source</th>
            <th>Price</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {filteredItems.map((item) => (
            <tr key={item.id} className={(item.quantity || 0) <= (item.min_stock || 0) ? 'low-stock' : ''}>
              <td>{item.sku}</td>
              <td>{item.name}</td>
              <td>{item.category}</td>
              <td>{item.sub_category || '-'}</td>
              <td>{item.quantity || 0}</td>
              <td>{item.unit}</td>
              <td>{item.source || 'Local'}</td>
              <td>৳{Number(item.price || 0).toFixed(2)}</td>
              <td>
                <button className="btn btn-small btn-primary" onClick={() => onAdjust(item)}>Stock</button>
                {(item.category === 'RM' || item.category === 'SFG') && (
                  <button className="btn btn-small" style={{ backgroundColor: '#9b59b6', color: 'white' }} onClick={() => onWhereUsed(item)}>Used In</button>
                )}
                {(item.category === 'FG' || item.category === 'SFG') && (
                  <button className="btn btn-small" style={{ backgroundColor: '#f39c12', color: 'white' }} onClick={() => onViewBOM(item)}>BOM</button>
                )}
                <button className="btn btn-small" onClick={() => onEdit(item)}>Edit</button>
                <button className="btn btn-small btn-danger" onClick={() => handleDelete(item.id!)}>Delete</button>
              </td>
            </tr>
          ))}
          {filteredItems.length === 0 && (
            <tr>
              <td colSpan={7} style={{ textAlign: 'center' }}>
                {items.length === 0 ? 'No items found.' : 'No items match your search/filter.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default ItemList;
