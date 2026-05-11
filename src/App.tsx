import React, { useState } from 'react';
import ItemList from './views/ItemList';
import ItemForm from './views/ItemForm';
import BOMView from './views/BOMView';
import Dashboard from './views/Dashboard';
import ProductionView from './views/ProductionView';
import StockAdjustment from './views/StockAdjustment';
import ForecastingView from './views/ForecastingView';
import PipelineView from './views/PipelineView';
import MRPView from './views/MRPView';
import MRPEngineMRP from './views/MRPEngineMRP';
import ImportView from './views/ImportView';
import BOMTreeView from './views/BOMTreeView';
import WhereUsedView from './views/WhereUsedView';
import SourcingTrackingView from './views/SourcingTrackingView';
import SourcingImportView from './views/SourcingImportView';
import { Item } from './types';

function App() {
  const [currentView, setCurrentView] = useState<'dashboard' | 'items' | 'add-item' | 'edit-item' | 'bom' | 'bom-tree' | 'production' | 'adjust-stock' | 'forecasting' | 'pipeline' | 'mrp' | 'mrp-engine-mrp' | 'import' | 'where-used' | 'sourcing-tracking' | 'sourcing-import'>('dashboard');
  const [editingItem, setEditingItem] = useState<Item | undefined>(undefined);
  const [selectedBOMItemId, setSelectedBOMItemId] = useState<number | ''>('');

  const handleEditItem = (item: Item) => {
    setEditingItem(item);
    setCurrentView('edit-item');
  };

  const handleAdjustStock = (item: Item) => {
    setEditingItem(item);
    setCurrentView('adjust-stock');
  };

  const handleViewBOM = (item: Item) => {
    setSelectedBOMItemId(item.id!);
    setCurrentView('bom');
  };

  const handleWhereUsed = (item: Item) => {
    setEditingItem(item);
    setCurrentView('where-used');
  };

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard />;
      case 'items':
        return (
          <div className="view-container">
            <div className="view-actions">
              <button className="btn btn-primary" onClick={() => setCurrentView('add-item')}>+ Add New Item</button>
              <button className="btn" style={{ marginLeft: '10px' }} onClick={() => setCurrentView('import')}>↑ Bulk Import</button>
            </div>
            <ItemList onEdit={handleEditItem} onAdjust={handleAdjustStock} onViewBOM={handleViewBOM} onWhereUsed={handleWhereUsed} />
          </div>
        );
      case 'add-item':
        return (
          <ItemForm 
            onSave={() => setCurrentView('items')} 
            onCancel={() => setCurrentView('items')} 
          />
        );
      case 'edit-item':
        return (
          <ItemForm 
            item={editingItem}
            onSave={() => setCurrentView('items')} 
            onCancel={() => setCurrentView('items')} 
          />
        );
      case 'adjust-stock':
        return (
          <StockAdjustment 
            item={editingItem!} 
            onSave={() => setCurrentView('items')} 
            onCancel={() => setCurrentView('items')} 
          />
        );
      case 'where-used':
        return (
          <WhereUsedView 
            item={editingItem!} 
            onBack={() => setCurrentView('items')} 
          />
        );
      case 'bom':
        return <BOMView 
                 selectedId={selectedBOMItemId} 
                 onIdChange={setSelectedBOMItemId} 
                 onViewTree={() => setCurrentView('bom-tree')} 
               />;
      case 'bom-tree':
        return <BOMTreeView 
                 selectedId={selectedBOMItemId} 
                 onIdChange={setSelectedBOMItemId} 
               />;
      case 'production':
        return <ProductionView />;
      case 'forecasting':
        return <ForecastingView />;
      case 'pipeline':
        return <PipelineView />;
      case 'mrp':
        return <MRPView />;
      case 'mrp-engine-mrp':
        return <MRPEngineMRP />;
      case 'import':
        return (
          <ImportView 
            onComplete={() => setCurrentView('items')} 
            onCancel={() => setCurrentView('items')} 
          />
        );
      case 'sourcing-tracking':
        return (
          <div className="view-container">
            <div className="view-actions" style={{ marginBottom: '10px' }}>
              <button className="btn" onClick={() => setCurrentView('sourcing-import')}>↑ Bulk Import Sourcing</button>
            </div>
            <SourcingTrackingView />
          </div>
        );
      case 'sourcing-import':
        return (
          <SourcingImportView 
            onComplete={() => setCurrentView('sourcing-tracking')} 
            onCancel={() => setCurrentView('sourcing-tracking')} 
          />
        );
      default:
        return <div>View not found</div>;
    }
  };

  return (
    <div className="app-container">
      <nav className="app-sidebar">
        <div className="sidebar-header">
          <h2>MRP System</h2>
        </div>
        <ul className="sidebar-menu">
          <li className={currentView === 'dashboard' ? 'active' : ''} onClick={() => setCurrentView('dashboard')}>Dashboard</li>
          <li className={currentView === 'items' || currentView === 'add-item' || currentView === 'edit-item' || currentView === 'adjust-stock' || currentView === 'import' ? 'active' : ''} onClick={() => setCurrentView('items')}>Inventory</li>
          <li className={currentView === 'bom' || currentView === 'bom-tree' ? 'active' : ''}>
            <div onClick={() => setCurrentView('bom')}>Bill of Materials</div>
            <ul className="submenu">
              <li className={currentView === 'bom' ? 'active' : ''} onClick={() => setCurrentView('bom')}>Manage BOM</li>
              <li className={currentView === 'bom-tree' ? 'active' : ''} onClick={() => setCurrentView('bom-tree')}>Tree View</li>
            </ul>
          </li>
          <li className={currentView === 'production' ? 'active' : ''} onClick={() => setCurrentView('production')}>Production</li>
          
          <li className={['forecasting', 'pipeline', 'mrp', 'mrp-engine-mrp'].includes(currentView) ? 'active' : ''}>
            <div onClick={() => setCurrentView('mrp')}>Planning & MRP</div>
            <ul className="submenu">
              <li className={currentView === 'forecasting' ? 'active' : ''} onClick={() => setCurrentView('forecasting')}>Demand Forecast</li>
              <li className={currentView === 'pipeline' ? 'active' : ''} onClick={() => setCurrentView('pipeline')}>Pipeline Material</li>
              <li className={currentView === 'mrp' ? 'active' : ''} onClick={() => setCurrentView('mrp')}>MRP Engine</li>
              <li className={currentView === 'mrp-engine-mrp' ? 'active' : ''} onClick={() => setCurrentView('mrp-engine-mrp')}>MRP Engine (MRP)</li>
            </ul>
          </li>
          <li className={currentView === 'sourcing-tracking' ? 'active' : ''} onClick={() => setCurrentView('sourcing-tracking')}>Sourcing Tracking</li>
        </ul>
      </nav>
      <div className="main-layout">
        <header className="app-topbar">
          <h1>{currentView.charAt(0).toUpperCase() + currentView.slice(1).replace('-', ' ')}</h1>
        </header>
        <main className="app-content">
          {renderView()}
        </main>
      </div>
    </div>
  );
}

export default App;
