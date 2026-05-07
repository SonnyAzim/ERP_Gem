export type ItemCategory = 'FG' | 'SFG' | 'RM';

export interface Item {
  id?: number;
  name: string;
  sku: string;
  category: ItemCategory;
  sub_category?: string;
  unit: string;
  quantity: number;
  min_stock: number;
  price: number;
  description: string;
  source: 'Local' | 'Import' | 'In-house';
  created_at?: string;
}

export interface BOMItem {
  id: number;
  parent_item_id: number;
  child_item_id: number;
  quantity: number;
  name: string;
  sku: string;
  unit: string;
}

export interface StockHistory {
  id: number;
  item_id: number;
  change_amount: number;
  type: string;
  notes: string;
  created_at: string;
}

export interface DashboardStats {
  totalItems: number;
  lowStock: number;
  totalValue: number;
  categoryStats: {
    category: string;
    count: number;
    value: number;
  }[];
  recentMovements: (StockHistory & { name: string; sku: string })[];
  topValuedItems: {
    name: string;
    sku: string;
    value: number;
  }[];
}

export interface BOMTreeItem extends Item {
  bom_id: number;
  bom_qty: number;
  stock_qty: number;
  total_cost?: number;
  children: BOMTreeItem[];
}

export interface PipelineItem {
  id: number;
  item_id: number;
  quantity: number;
  expected_date: string;
  notes: string;
  status: 'pending' | 'received' | 'cancelled';
  created_at: string;
  name: string; // From join
  sku: string;  // From join
  unit: string; // From join
}

export interface ElectronAPI {
  getItems: () => Promise<Item[]>;
  addItem: (item: Partial<Item>) => Promise<number>;
  updateItem: (item: Item) => Promise<boolean>;
  deleteItem: (id: number) => Promise<boolean>;
  getBom: (parentId: number) => Promise<BOMItem[]>;
  getBomTree: (parentId: number) => Promise<BOMTreeItem[]>;
  addBomItem: (data: { parentId: number; childId: number; quantity: number }) => Promise<number>;
  updateBomItem: (data: { id: number; quantity: number }) => Promise<boolean>;
  removeBomItem: (bomId: number) => Promise<boolean>;
  getWhereUsed: (childId: number) => Promise<(Partial<Item> & { usage_qty: number })[]>;
  adjustStock: (data: { itemId: number; amount: number; type: string; notes: string }) => Promise<boolean>;
  produceItem: (data: { parentId: number; quantity: number }) => Promise<{ success: boolean; error?: string }>;
  getDashboardStats: () => Promise<DashboardStats>;
  getStockHistory: (itemId: number) => Promise<StockHistory[]>;
  bulkAddItems: (items: Partial<Item>[]) => Promise<{ success: boolean; count: number; errors: string[] }>;
  bulkAddBom: (sheetsData: { parentSku: string; components: { childSku: string; quantity: number }[] }[]) => Promise<{ success: boolean; count: number; errors: string[] }>;
  // Pipeline
  getPipeline: () => Promise<PipelineItem[]>;
  addPipelineItem: (data: { itemId: number; quantity: number; expectedDate: string; notes: string }) => Promise<number>;
  receivePipelineItem: (data: { id: number; itemId: number; quantity: number }) => Promise<{ success: boolean; error?: string }>;
  deletePipelineItem: (id: number) => Promise<boolean>;
  // Forecasts
  getForecastData: () => Promise<any[]>;
  bulkAddForecasts: (data: { itemId: number; month: string; quantity: number }[]) => Promise<{ success: boolean; count: number; error?: string }>;
  // Production
  getProductionPlans: () => Promise<any[]>;
  bulkAddProductionPlans: (data: { itemId: number; month: string; quantity: number }[]) => Promise<{ success: boolean; count: number; error?: string }>;
  clearDatabase: (type: 'forecasts' | 'pipeline' | 'inventory' | 'all') => Promise<{ success: boolean; error?: string }>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
