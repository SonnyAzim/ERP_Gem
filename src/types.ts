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
  // Sourcing Tracking
  getSourcingTracking: () => Promise<SourcingTracking[]>;
  addSourcingTracking: (data: Partial<SourcingTracking>) => Promise<number>;
  updateSourcingTracking: (data: SourcingTracking) => Promise<boolean>;
  deleteSourcingTracking: (id: number) => Promise<boolean>;
  bulkAddSourcingTracking: (rows: Partial<SourcingTracking>[]) => Promise<{ success: boolean; count: number; error?: string }>;
}

export interface SourcingTracking {
  id?: number;
  item_id?: number;
  // Order Details
  order_release_mail_date?: string;
  product?: string;
  item_code?: string;
  item_name_model?: string;
  uom?: string;
  planner_order_qty?: number;
  need_by_date_ship_1?: string;
  need_by_date_ship_2?: string;
  standard_time_expt_cny?: string;
  required_time?: string;
  reason?: string;
  concern_sourcing?: string;
  concern_commercial?: string;
  // Negotiation
  actual_order_qty?: number;
  mail_for_pr_opening?: string;
  neg_standard_time?: number;
  neg_actual_time?: number;
  neg_delay_reason?: string;
  // PR Generation
  pr_no?: string;
  pr_approved_date?: string;
  pr_standard_time?: number;
  pr_actual_time?: number;
  pr_delay_reason?: string;
  // PO Generation
  sourcing_po_opening_mail_date?: string;
  po_no?: string;
  po_approved_date?: string;
  po_standard_time?: number;
  po_actual_time?: number;
  po_delay_reason?: string;
  // LC/TT Swift
  lc_tt_number?: string;
  lc_tt_swift_date?: string;
  lc_tt_standard_time?: number;
  lc_tt_actual_time?: number;
  lc_tt_delay_reason?: string;
  // RM Production
  goods_ready_for_psi?: string;
  prod_lead_time?: number;
  prod_actual_time?: number;
  prod_delay_reason?: string;
  // PSI
  psi_result?: string;
  psi_lead_time?: number;
  psi_actual_time?: number;
  psi_delay_reason?: string;
  // Shipment Partial 1
  ship1_clearance_mail_date?: string;
  ship1_quantity?: number;
  ship1_booking_number?: string;
  ship1_forwarder_selection_time?: string;
  ship1_etd?: string;
  ship1_tt_time?: string;
  ship1_eta?: string;
  ship1_customs_clearance_time?: string;
  ship1_total_time?: string;
  ship1_factory_receive_date?: string;
  ship1_actual_time?: number;
  ship1_delay_reason?: string;
  // Shipment Partial 2
  ship2_clearance_mail_date?: string;
  ship2_quantity?: number;
  ship2_booking_number?: string;
  ship2_forwarder_selection_time?: string;
  ship2_etd?: string;
  ship2_tt_time?: string;
  ship2_eta?: string;
  ship2_customs_clearance_time?: string;
  ship2_total_time?: string;
  ship2_factory_receive_date?: string;
  ship2_actual_time?: number;
  ship2_delay_reason?: string;
  
  created_at?: string;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
