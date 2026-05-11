const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getItems: () => ipcRenderer.invoke('get-items'),
  addItem: (item) => ipcRenderer.invoke('add-item', item),
  updateItem: (item) => ipcRenderer.invoke('update-item', item),
  deleteItem: (id) => ipcRenderer.invoke('delete-item', id),
  getBom: (parentId) => ipcRenderer.invoke('get-bom', parentId),
  getBomTree: (parentId) => ipcRenderer.invoke('get-bom-tree', parentId),
  addBomItem: (data) => ipcRenderer.invoke('add-bom-item', data),
  updateBomItem: (data) => ipcRenderer.invoke('update-bom-item', data),
  removeBomItem: (bomId) => ipcRenderer.invoke('remove-bom-item', bomId),
  getWhereUsed: (childId) => ipcRenderer.invoke('get-where-used', childId),
  adjustStock: (data) => ipcRenderer.invoke('adjust-stock', data),
  produceItem: (data) => ipcRenderer.invoke('produce-item', data),
  getDashboardStats: () => ipcRenderer.invoke('get-dashboard-stats'),
  getStockHistory: (itemId) => ipcRenderer.invoke('get-stock-history', itemId),
  bulkAddItems: (items) => ipcRenderer.invoke('bulk-add-items', items),
  bulkAddBom: (sheetsData) => ipcRenderer.invoke('bulk-add-bom', sheetsData),
  // Pipeline
  getPipeline: () => ipcRenderer.invoke('get-pipeline'),
  addPipelineItem: (data) => ipcRenderer.invoke('add-pipeline-item', data),
  receivePipelineItem: (data) => ipcRenderer.invoke('receive-pipeline-item', data),
  deletePipelineItem: (id) => ipcRenderer.invoke('delete-pipeline-item', id),
  bulkAddPipeline: (entries) => ipcRenderer.invoke('bulk-add-pipeline', entries),
  // Forecasts
  getForecastData: () => ipcRenderer.invoke('get-forecast-data'),
  bulkAddForecasts: (data) => ipcRenderer.invoke('bulk-add-forecasts', data),
  // Production Plans
  getProductionPlans: () => ipcRenderer.invoke('get-production-plans'),
  bulkAddProductionPlans: (data) => ipcRenderer.invoke('bulk-add-production-plans', data),
  // Cleanup
  clearDatabase: (type) => ipcRenderer.invoke('clear-database', type),
  onImportProgress: (callback) => ipcRenderer.on('import-progress', (event, data) => callback(data)),
  // Sourcing Tracking
  getSourcingTracking: () => ipcRenderer.invoke('get-sourcing-tracking'),
  addSourcingTracking: (data) => ipcRenderer.invoke('add-sourcing-tracking', data),
  updateSourcingTracking: (data) => ipcRenderer.invoke('update-sourcing-tracking', data),
  deleteSourcingTracking: (id) => ipcRenderer.invoke('delete-sourcing-tracking', id),
  bulkAddSourcingTracking: (rows) => ipcRenderer.invoke('bulk-add-sourcing-tracking', rows),
});
