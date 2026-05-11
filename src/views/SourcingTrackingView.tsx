import React, { useState, useEffect } from 'react';
import { SourcingTracking } from '../types';

const SourcingTrackingView: React.FC = () => {
  const [data, setData] = useState<SourcingTracking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await window.electronAPI.getSourcingTracking();
      setData(result);
    } catch (err) {
      console.error('Failed to load sourcing data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddRow = async () => {
    const newRow: Partial<SourcingTracking> = {
      product: 'New Product',
      item_code: 'NEW-001',
    };
    try {
      const id = await window.electronAPI.addSourcingTracking(newRow);
      setData([{ ...newRow, id }, ...data]);
    } catch (err) {
      console.error('Failed to add row:', err);
    }
  };

  const handleUpdate = async (id: number, field: keyof SourcingTracking, value: any) => {
    const updatedData = data.map(row => row.id === id ? { ...row, [field]: value } : row);
    
    // Auto-calculations
    const calculateDays = (start?: string, end?: string) => {
      if (!start || !end) return undefined;
      const startDate = new Date(start);
      const endDate = new Date(end);
      const diffTime = endDate.getTime() - startDate.getTime();
      return Math.floor(diffTime / (1000 * 60 * 60 * 24));
    };

    const row = updatedData.find(r => r.id === id);
    if (row) {
      // Order Details: Required Time
      if (field === 'order_release_mail_date' || field === 'need_by_date_ship_1') {
        row.required_time = calculateDays(row.order_release_mail_date, row.need_by_date_ship_1)?.toString() || '';
      }
      // Negotiation: Actual Time
      if (field === 'order_release_mail_date' || field === 'mail_for_pr_opening') {
        row.neg_actual_time = calculateDays(row.order_release_mail_date, row.mail_for_pr_opening);
      }
      // PR: Actual Time
      if (field === 'mail_for_pr_opening' || field === 'pr_approved_date') {
        row.pr_actual_time = calculateDays(row.mail_for_pr_opening, row.pr_approved_date);
      }
      // PO: Actual Time
      if (field === 'sourcing_po_opening_mail_date' || field === 'po_approved_date') {
        row.po_actual_time = calculateDays(row.sourcing_po_opening_mail_date, row.po_approved_date);
      }
      // LC: Actual Time
      if (field === 'po_approved_date' || field === 'lc_tt_swift_date') {
        row.lc_tt_actual_time = calculateDays(row.po_approved_date, row.lc_tt_swift_date);
      }
      // Production: Actual Time
      if (field === 'lc_tt_swift_date' || field === 'goods_ready_for_psi') {
        row.prod_actual_time = calculateDays(row.lc_tt_swift_date, row.goods_ready_for_psi);
      }
      // PSI: Actual Time
      if (field === 'goods_ready_for_psi' || field === 'psi_result') {
        // Assuming PSI Result might be a date string for calculation
        row.psi_actual_time = calculateDays(row.goods_ready_for_psi, row.psi_result);
      }
      // Shipment 1: Total Time & Actual Time
      if (field === 'ship1_forwarder_selection_time' || field === 'ship1_tt_time' || field === 'ship1_customs_clearance_time') {
        const forwarder = parseFloat(row.ship1_forwarder_selection_time || '0') || 0;
        const tt = parseFloat(row.ship1_tt_time || '0') || 0;
        const customs = parseFloat(row.ship1_customs_clearance_time || '0') || 0;
        row.ship1_total_time = (forwarder + tt + customs).toString();
      }
      if (field === 'ship1_clearance_mail_date' || field === 'ship1_factory_receive_date') {
        row.ship1_actual_time = calculateDays(row.ship1_clearance_mail_date, row.ship1_factory_receive_date);
      }
      // Shipment 2: Total Time & Actual Time
      if (field === 'ship2_forwarder_selection_time' || field === 'ship2_tt_time' || field === 'ship2_customs_clearance_time') {
        const forwarder = parseFloat(row.ship2_forwarder_selection_time || '0') || 0;
        const tt = parseFloat(row.ship2_tt_time || '0') || 0;
        const customs = parseFloat(row.ship2_customs_clearance_time || '0') || 0;
        row.ship2_total_time = (forwarder + tt + customs).toString();
      }
      if (field === 'ship2_clearance_mail_date' || field === 'ship2_factory_receive_date') {
        row.ship2_actual_time = calculateDays(row.ship2_clearance_mail_date, row.ship2_factory_receive_date);
      }
    }

    setData(updatedData);

    const rowToUpdate = updatedData.find(r => r.id === id);
    if (rowToUpdate) {
      try {
        await window.electronAPI.updateSourcingTracking(rowToUpdate);
      } catch (err) {
        console.error('Failed to update row:', err);
      }
    }
  };

  const getDelayClass = (at?: number, threshold?: number) => {
    if (at === undefined || threshold === undefined) return '';
    return at > threshold ? 'text-danger fw-bold' : '';
  };

  if (loading) return <div className="p-4">Loading Sourcing Tracking...</div>;

  return (
    <div className="sourcing-tracking-container fade-in">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2>Sourcing Material Tracking</h2>
          <button className="btn btn-primary" onClick={handleAddRow}>+ Add New Tracking Row</button>
        </div>

        <div className="table-responsive" style={{ overflowX: 'auto', maxHeight: '75vh' }}>
          <table className="sourcing-table">
            <thead>
              <tr className="header-group-row">
                <th colSpan={13} className="bg-order-details">Order Details</th>
                <th colSpan={5} className="bg-negotiation">Negotiation</th>
                <th colSpan={5} className="bg-pr">PR Generation</th>
                <th colSpan={6} className="bg-po">PO Generation</th>
                <th colSpan={5} className="bg-lc">LC/TT Swift</th>
                <th colSpan={4} className="bg-prod">RM Production</th>
                <th colSpan={4} className="bg-psi">Pre Shipment Inspection (PSI)</th>
                <th colSpan={12} className="bg-ship1">Shipment Partial 1</th>
                <th colSpan={12} className="bg-ship2">Shipment Partial 2</th>
              </tr>
              <tr className="header-column-row">
                {/* Order Details */}
                <th>Planer Order Release Mail Date</th>
                <th>Product</th>
                <th>Item Code</th>
                <th>Item Name / Model (SKD)</th>
                <th>UOM</th>
                <th>Planner Order Qty.</th>
                <th>Need by Date Ship. 1</th>
                <th>Need by Date Ship. 2</th>
                <th>Standard Time (Expt. CNY)</th>
                <th>Required Time</th>
                <th>Reason</th>
                <th>Concern Sourcing</th>
                <th>Concern Commercial</th>
                
                {/* Negotiation */}
                <th>Actual Order Qty.</th>
                <th>Mail for PR Opening</th>
                <th>Standard Time</th>
                <th>Actual Time</th>
                <th>Delay Reason (AT&gt;14)</th>
                
                {/* PR Generation */}
                <th>PR No</th>
                <th>PR Approved Date</th>
                <th>Standard Time</th>
                <th>Actual Time</th>
                <th>Delay Reason (AT&gt;7)</th>
                
                {/* PO Generation */}
                <th>Sourcing PO Opening Mail Date</th>
                <th>PO No.</th>
                <th>PO Approved Date</th>
                <th>Standard Time</th>
                <th>Actual Time</th>
                <th>Delay Reason (AT&gt;18)</th>
                
                {/* LC/TT */}
                <th>LC/TT Number</th>
                <th>LC/TT Swift Date</th>
                <th>Standard Time</th>
                <th>Actual Time</th>
                <th>Delay Reason (AT&gt;3)</th>
                
                {/* Production */}
                <th>Goods Ready for PSI</th>
                <th>Lead Time</th>
                <th>Actual Time</th>
                <th>Delay Reason</th>
                
                {/* PSI */}
                <th>PSI Date/Result</th>
                <th>Lead Time</th>
                <th>Actual Time</th>
                <th>Delay Reason (AT&gt;15)</th>
                
                {/* Shipment 1 */}
                <th>Shipment Clearance Mail/ Goods Ready Date</th>
                <th>Quantity</th>
                <th>Booking Number</th>
                <th>Forwarder & Vessel Selection Time</th>
                <th>ETD</th>
                <th>TT Time</th>
                <th>ETA</th>
                <th>Customs Clearance Time & Delivery</th>
                <th>Total Time</th>
                <th>Factory Receive</th>
                <th>Actual Time</th>
                <th>Delay Reason</th>
                
                {/* Shipment 2 */}
                <th>Shipment Clearance Mail</th>
                <th>Quantity</th>
                <th>Booking Number</th>
                <th>Forwarder & Vessel Selection Time</th>
                <th>ETD</th>
                <th>TT Time</th>
                <th>ETA</th>
                <th>Customs Clearance Time & Delivery</th>
                <th>Total Time</th>
                <th>Factory Receive</th>
                <th>Actual Time</th>
                <th>Delay Reason</th>
              </tr>
            </thead>
            <tbody>
              {data.map(row => (
                <tr key={row.id}>
                  {/* Order Details */}
                  <td><input type="date" value={row.order_release_mail_date || ''} onChange={e => handleUpdate(row.id!, 'order_release_mail_date', e.target.value)} /></td>
                  <td><input type="text" value={row.product || ''} onChange={e => handleUpdate(row.id!, 'product', e.target.value)} /></td>
                  <td><input type="text" value={row.item_code || ''} onChange={e => handleUpdate(row.id!, 'item_code', e.target.value)} /></td>
                  <td><input type="text" value={row.item_name_model || ''} onChange={e => handleUpdate(row.id!, 'item_name_model', e.target.value)} /></td>
                  <td><input type="text" value={row.uom || ''} onChange={e => handleUpdate(row.id!, 'uom', e.target.value)} /></td>
                  <td><input type="number" value={row.planner_order_qty || ''} onChange={e => handleUpdate(row.id!, 'planner_order_qty', parseFloat(e.target.value))} /></td>
                  <td><input type="date" value={row.need_by_date_ship_1 || ''} onChange={e => handleUpdate(row.id!, 'need_by_date_ship_1', e.target.value)} /></td>
                  <td><input type="date" value={row.need_by_date_ship_2 || ''} onChange={e => handleUpdate(row.id!, 'need_by_date_ship_2', e.target.value)} /></td>
                  <td><input type="text" value={row.standard_time_expt_cny || ''} onChange={e => handleUpdate(row.id!, 'standard_time_expt_cny', e.target.value)} /></td>
                  <td><input type="text" value={row.required_time || ''} readOnly className="bg-light" /></td>
                  <td><input type="text" value={row.reason || ''} onChange={e => handleUpdate(row.id!, 'reason', e.target.value)} /></td>
                  <td><input type="text" value={row.concern_sourcing || ''} onChange={e => handleUpdate(row.id!, 'concern_sourcing', e.target.value)} /></td>
                  <td><input type="text" value={row.concern_commercial || ''} onChange={e => handleUpdate(row.id!, 'concern_commercial', e.target.value)} /></td>
                  
                  {/* Negotiation */}
                  <td><input type="number" value={row.actual_order_qty || ''} onChange={e => handleUpdate(row.id!, 'actual_order_qty', parseFloat(e.target.value))} /></td>
                  <td><input type="date" value={row.mail_for_pr_opening || ''} onChange={e => handleUpdate(row.id!, 'mail_for_pr_opening', e.target.value)} /></td>
                  <td><input type="number" value={14} readOnly /></td>
                  <td><input type="number" value={row.neg_actual_time ?? ''} readOnly className={getDelayClass(row.neg_actual_time, 14)} /></td>
                  <td><input type="text" value={row.neg_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'neg_delay_reason', e.target.value)} /></td>
                  
                  {/* PR */}
                  <td><input type="text" value={row.pr_no || ''} onChange={e => handleUpdate(row.id!, 'pr_no', e.target.value)} /></td>
                  <td><input type="date" value={row.pr_approved_date || ''} onChange={e => handleUpdate(row.id!, 'pr_approved_date', e.target.value)} /></td>
                  <td><input type="number" value={7} readOnly /></td>
                  <td><input type="number" value={row.pr_actual_time ?? ''} readOnly className={getDelayClass(row.pr_actual_time, 7)} /></td>
                  <td><input type="text" value={row.pr_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'pr_delay_reason', e.target.value)} /></td>
                  
                  {/* PO */}
                  <td><input type="date" value={row.sourcing_po_opening_mail_date || ''} onChange={e => handleUpdate(row.id!, 'sourcing_po_opening_mail_date', e.target.value)} /></td>
                  <td><input type="text" value={row.po_no || ''} onChange={e => handleUpdate(row.id!, 'po_no', e.target.value)} /></td>
                  <td><input type="date" value={row.po_approved_date || ''} onChange={e => handleUpdate(row.id!, 'po_approved_date', e.target.value)} /></td>
                  <td><input type="number" value={18} readOnly /></td>
                  <td><input type="number" value={row.po_actual_time ?? ''} readOnly className={getDelayClass(row.po_actual_time, 18)} /></td>
                  <td><input type="text" value={row.po_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'po_delay_reason', e.target.value)} /></td>
                  
                  {/* LC */}
                  <td><input type="text" value={row.lc_tt_number || ''} onChange={e => handleUpdate(row.id!, 'lc_tt_number', e.target.value)} /></td>
                  <td><input type="date" value={row.lc_tt_swift_date || ''} onChange={e => handleUpdate(row.id!, 'lc_tt_swift_date', e.target.value)} /></td>
                  <td><input type="number" value={3} readOnly /></td>
                  <td><input type="number" value={row.lc_tt_actual_time ?? ''} readOnly className={getDelayClass(row.lc_tt_actual_time, 3)} /></td>
                  <td><input type="text" value={row.lc_tt_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'lc_tt_delay_reason', e.target.value)} /></td>
                  
                  {/* Production */}
                  <td><input type="date" value={row.goods_ready_for_psi || ''} onChange={e => handleUpdate(row.id!, 'goods_ready_for_psi', e.target.value)} /></td>
                  <td><input type="number" value={row.prod_lead_time || ''} onChange={e => handleUpdate(row.id!, 'prod_lead_time', parseInt(e.target.value))} /></td>
                  <td><input type="number" value={row.prod_actual_time ?? ''} readOnly /></td>
                  <td><input type="text" value={row.prod_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'prod_delay_reason', e.target.value)} /></td>
                  
                  {/* PSI */}
                  <td><input type="date" value={row.psi_result || ''} onChange={e => handleUpdate(row.id!, 'psi_result', e.target.value)} /></td>
                  <td><input type="number" value={15} readOnly /></td>
                  <td><input type="number" value={row.psi_actual_time ?? ''} readOnly className={getDelayClass(row.psi_actual_time, 15)} /></td>
                  <td><input type="text" value={row.psi_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'psi_delay_reason', e.target.value)} /></td>
                  
                  {/* Ship 1 */}
                  <td><input type="date" value={row.ship1_clearance_mail_date || ''} onChange={e => handleUpdate(row.id!, 'ship1_clearance_mail_date', e.target.value)} /></td>
                  <td><input type="number" value={row.ship1_quantity || ''} onChange={e => handleUpdate(row.id!, 'ship1_quantity', parseFloat(e.target.value))} /></td>
                  <td><input type="text" value={row.ship1_booking_number || ''} onChange={e => handleUpdate(row.id!, 'ship1_booking_number', e.target.value)} /></td>
                  <td><input type="number" value={row.ship1_forwarder_selection_time || ''} onChange={e => handleUpdate(row.id!, 'ship1_forwarder_selection_time', e.target.value)} /></td>
                  <td><input type="date" value={row.ship1_etd || ''} onChange={e => handleUpdate(row.id!, 'ship1_etd', e.target.value)} /></td>
                  <td><input type="number" value={row.ship1_tt_time || ''} onChange={e => handleUpdate(row.id!, 'ship1_tt_time', e.target.value)} /></td>
                  <td><input type="date" value={row.ship1_eta || ''} onChange={e => handleUpdate(row.id!, 'ship1_eta', e.target.value)} /></td>
                  <td><input type="number" value={row.ship1_customs_clearance_time || ''} onChange={e => handleUpdate(row.id!, 'ship1_customs_clearance_time', e.target.value)} /></td>
                  <td><input type="number" value={row.ship1_total_time || ''} readOnly className="bg-light" /></td>
                  <td><input type="date" value={row.ship1_factory_receive_date || ''} onChange={e => handleUpdate(row.id!, 'ship1_factory_receive_date', e.target.value)} /></td>
                  <td><input type="number" value={row.ship1_actual_time ?? ''} readOnly /></td>
                  <td><input type="text" value={row.ship1_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'ship1_delay_reason', e.target.value)} /></td>

                  {/* Ship 2 */}
                  <td><input type="date" value={row.ship2_clearance_mail_date || ''} onChange={e => handleUpdate(row.id!, 'ship2_clearance_mail_date', e.target.value)} /></td>
                  <td><input type="number" value={row.ship2_quantity || ''} onChange={e => handleUpdate(row.id!, 'ship2_quantity', parseFloat(e.target.value))} /></td>
                  <td><input type="text" value={row.ship2_booking_number || ''} onChange={e => handleUpdate(row.id!, 'ship2_booking_number', e.target.value)} /></td>
                  <td><input type="number" value={row.ship2_forwarder_selection_time || ''} onChange={e => handleUpdate(row.id!, 'ship2_forwarder_selection_time', e.target.value)} /></td>
                  <td><input type="date" value={row.ship2_etd || ''} onChange={e => handleUpdate(row.id!, 'ship2_etd', e.target.value)} /></td>
                  <td><input type="number" value={row.ship2_tt_time || ''} onChange={e => handleUpdate(row.id!, 'ship2_tt_time', e.target.value)} /></td>
                  <td><input type="date" value={row.ship2_eta || ''} onChange={e => handleUpdate(row.id!, 'ship2_eta', e.target.value)} /></td>
                  <td><input type="number" value={row.ship2_customs_clearance_time || ''} onChange={e => handleUpdate(row.id!, 'ship2_customs_clearance_time', e.target.value)} /></td>
                  <td><input type="number" value={row.ship2_total_time || ''} readOnly className="bg-light" /></td>
                  <td><input type="date" value={row.ship2_factory_receive_date || ''} onChange={e => handleUpdate(row.id!, 'ship2_factory_receive_date', e.target.value)} /></td>
                  <td><input type="number" value={row.ship2_actual_time ?? ''} readOnly /></td>
                  <td><input type="text" value={row.ship2_delay_reason || ''} onChange={e => handleUpdate(row.id!, 'ship2_delay_reason', e.target.value)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SourcingTrackingView;
