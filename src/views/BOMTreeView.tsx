import React, { useState, useEffect } from 'react';
import { Item, BOMTreeItem } from '../types';

interface TreeNodeProps {
  node: BOMTreeItem;
  level: number;
}

const TreeNode: React.FC<TreeNodeProps & { searchTerm?: string }> = ({ node, level, searchTerm }) => {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children && node.children.length > 0;

  // Check if this node or any of its children match the search term
  const matchesSearch = (text: string) => {
    if (!searchTerm) return true;
    const lowerSearch = searchTerm.toLowerCase();
    return text.toLowerCase().includes(lowerSearch);
  };

  const nodeMatches = matchesSearch(node.name) || matchesSearch(node.sku);

  // If a child matches, we should probably be expanded
  useEffect(() => {
    if (searchTerm) setExpanded(true);
  }, [searchTerm]);

  const reqQty = node.bom_qty || 0;
  const displayPrice = node.total_cost && node.total_cost > 0 ? node.total_cost : (node.price || 0);

  const formatValue = (val: number) => {
    return Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const fullValue = (val: number) => val.toString();

  return (
    <div className={`tree-node ${nodeMatches && searchTerm ? 'highlight' : ''}`}>
      <div className="node-content">
        {hasChildren ? (
          <span className="toggle-icon" onClick={() => setExpanded(!expanded)}>
            {expanded ? '▼' : '▶'}
          </span>
        ) : (
          <span className="toggle-spacer"></span>
        )}
        <span className={`category-badge badge-${node.category.toLowerCase()}`}>{node.category}</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span className="node-name">{node.name}</span>
          <span className="node-sku">{node.sku}</span>
        </div>
        
        <div className="node-details">
          <div className="node-detail-item" title={`Exact Requirement: ${fullValue(reqQty)}`}>
            <span className="label">Requirement</span>
            <span className="value">{formatValue(reqQty)}</span>
          </div>
          <div className="node-detail-item" title={`Exact Stock: ${fullValue(node.stock_qty || 0)}`}>
            <span className="label">On Hand</span>
            <span className="value" style={{ color: (node.stock_qty || 0) < reqQty ? 'var(--danger-color)' : 'inherit' }}>
              {formatValue(node.stock_qty || 0)}
            </span>
          </div>
          <div className="node-detail-item" title={`Exact Price: ${fullValue(displayPrice)}`}>
            <span className="label">Unit Price</span>
            <span className="value">৳{formatValue(displayPrice)}</span>
          </div>
          <div className="node-detail-item" title={`Exact Total Value: ${fullValue(displayPrice * reqQty)}`}>
            <span className="label">Total Value</span>
            <span className="value">৳{formatValue(displayPrice * reqQty)}</span>
          </div>
        </div>
      </div>
      
      {expanded && hasChildren && (
        <div className="node-children">
          {node.children.map(child => (
            <TreeNode key={child.bom_id} node={child} level={level + 1} searchTerm={searchTerm} />
          ))}
        </div>
      )}
    </div>
  );
};

interface BOMTreeViewProps {
  selectedId: number | '';
  onIdChange: (id: number | '') => void;
}

const BOMTreeView: React.FC<BOMTreeViewProps> = ({ selectedId, onIdChange }) => {
  const [items, setItems] = useState<Item[]>([]);
  const [tree, setTree] = useState<BOMTreeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    fetchItems();
  }, []);

  useEffect(() => {
    if (selectedId !== '') {
      loadTree(selectedId);
    } else {
      setTree([]);
    }
  }, [selectedId]);

  const fetchItems = async () => {
    const allItems = await window.electronAPI.getItems();
    // Only FG and SFG can be parents
    setItems(allItems.filter(i => i.category === 'FG' || i.category === 'SFG'));
  };

  // Filter items based on search term for the suggestion list
  const filteredProducts = items.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.sku.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const calculateCost = (node: BOMTreeItem): number => {
    if (!node.children || node.children.length === 0) {
      node.total_cost = node.price || 0;
      return node.total_cost;
    }

    const componentCost = node.children.reduce((acc, child) => {
      return acc + (calculateCost(child) * (child.bom_qty || 0));
    }, 0);

    node.total_cost = componentCost > 0 ? componentCost : (node.price || 0);
    return node.total_cost;
  };

  const loadTree = async (id: number) => {
    setLoading(true);
    try {
      const allItems = await window.electronAPI.getItems();
      const rootItem = allItems.find(i => i.id === id);
      const treeData = await window.electronAPI.getBomTree(id);
      
      if (rootItem) {
        const rootNode: BOMTreeItem = {
          ...rootItem,
          bom_id: 0,
          bom_qty: 1, // Root requirement is 1
          stock_qty: rootItem.quantity || 0,
          children: treeData
        };
        
        calculateCost(rootNode);
        setTree([rootNode]);
      } else {
        setTree([]);
      }
    } catch (error) {
      console.error('Failed to load BOM tree:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectProduct = (item: Item) => {
    onIdChange(item.id!);
    setShowSuggestions(false);
    // Optional: clear search term or keep it to filter tree?
    // Let's keep it to filter tree, but the user might want to see the whole tree first.
    // Actually, common UX is to show the full tree of the selected item.
    // So let's clear it.
    setSearchTerm(''); 
  };

  const selectedItem = items.find(i => i.id === selectedId);

  return (
    <div className="bom-tree-container fade-in" onClick={() => setShowSuggestions(false)}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2>Visual BOM Tree View</h2>
          {selectedId && (
            <button className="btn btn-small" onClick={() => { onIdChange(''); setSearchTerm(''); }}>✕ Clear Selection</button>
          )}
        </div>
        <p>Search for a product (FG or SFG) and explore its multi-level structure.</p>
        
        <div className="searchable-select-container" style={{ position: 'relative', marginTop: '1.5rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }} onClick={(e) => e.stopPropagation()}>
            <label>Search Product or Component</label>
            <input 
              type="text" 
              placeholder="Start typing to find a product..." 
              value={searchTerm} 
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              style={{ width: '100%', height: '50px', fontSize: '1.1rem', padding: '0 1.5rem', borderRadius: '10px' }}
            />
          </div>

          {showSuggestions && (searchTerm.length > 0 || !selectedId) && (
            <div className="suggestions-list shadow" style={{ 
              position: 'absolute', top: '100%', left: 0, right: 0, 
              zIndex: 100, background: 'white', border: '1px solid #ddd', 
              borderRadius: '0 0 10px 10px', maxHeight: '300px', overflowY: 'auto',
              marginTop: '5px'
            }} onClick={(e) => e.stopPropagation()}>
              {filteredProducts.length > 0 ? (
                filteredProducts.map(item => (
                  <div 
                    key={item.id} 
                    className="suggestion-item" 
                    style={{ padding: '12px 20px', cursor: 'pointer', borderBottom: '1px solid #f0f0f0' }}
                    onClick={() => handleSelectProduct(item)}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#f8f9fa'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{item.name}</strong>
                      <span className={`category-badge badge-${item.category.toLowerCase()}`} style={{ fontSize: '0.65rem' }}>{item.category}</span>
                    </div>
                    <small style={{ color: '#888' }}>SKU: {item.sku}</small>
                  </div>
                ))
              ) : (
                <div style={{ padding: '20px', textAlign: 'center', color: '#888' }}>No matching products found.</div>
              )}
            </div>
          )}
        </div>

        {selectedId && !showSuggestions && (
          <div style={{ marginTop: '10px', fontSize: '0.9rem', color: 'var(--accent-color)', fontWeight: 600 }}>
            Visualizing: {selectedItem?.name} ({selectedItem?.sku})
          </div>
        )}
      </div>

      {selectedId !== '' && (
        <div className="card tree-card fade-in">
          {loading ? (
            <div className="loading" style={{ padding: '2rem', textAlign: 'center' }}>
              <div className="spinner"></div>
              <p>Analyzing BOM hierarchy...</p>
            </div>
          ) : tree.length > 0 ? (
            <div className="tree-root">
              {tree.map(node => (
                <TreeNode key={node.bom_id} node={node} level={0} searchTerm={searchTerm} />
              ))}
            </div>
          ) : (
            <div className="no-data" style={{ padding: '3rem', textAlign: 'center', color: '#999' }}>
              No components defined for this structure.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BOMTreeView;
