import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { SourcingTracking } from '../types';

interface SourcingImportViewProps {
  onComplete: () => void;
  onCancel: () => void;
}

const SourcingImportView: React.FC<SourcingImportViewProps> = ({ onComplete, onCancel }) => {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [columns, setColumns] = useState<string[]>([]);
  const [importError, setImportError] = useState<string | null>(null);

  const sourcingFields = [
    'order_release_mail_date', 'product', 'item_code', 'item_name_model', 'uom', 'planner_order_qty',
    'need_by_date_ship_1', 'need_by_date_ship_2', 'standard_time_expt_cny',
    'reason', 'concern_sourcing', 'concern_commercial', 'actual_order_qty', 'mail_for_pr_opening',
    'pr_no', 'pr_approved_date', 'sourcing_po_opening_mail_date',
    'po_no', 'po_approved_date', 'lc_tt_number', 'lc_tt_swift_date',
    'goods_ready_for_psi', 'prod_lead_time', 'psi_result',
    'ship1_clearance_mail_date', 'ship1_quantity', 'ship1_booking_number',
    'ship1_forwarder_selection_time', 'ship1_etd', 'ship1_tt_time', 'ship1_eta',
    'ship1_customs_clearance_time', 'ship1_factory_receive_date', 'ship1_delay_reason',
    'ship2_clearance_mail_date', 'ship2_quantity', 'ship2_booking_number',
    'ship2_forwarder_selection_time', 'ship2_etd', 'ship2_tt_time', 'ship2_eta',
    'ship2_customs_clearance_time', 'ship2_factory_receive_date', 'ship2_delay_reason'
  ];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      parseFile(selectedFile);
    }
  };

  const parseFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
        
        // Use 2nd row (index 1) as headers if it exists
        const headers = (json[1] as string[]) || (json[0] as string[]) || [];
        setColumns(headers.map(h => String(h || '').trim()));
        autoMap(headers);
      } catch (err: any) { setImportError(`Parse failed: ${err.message}`); }
    };
    reader.readAsArrayBuffer(file);
  };

  const autoMap = (headers: string[]) => {
    const newMapping: Record<string, string> = {};
    sourcingFields.forEach(field => {
      const match = headers.find(h => {
        const lowerH = String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const lowerF = field.toLowerCase().replace(/[^a-z0-9]/g, '');
        return lowerH === lowerF || lowerH.includes(lowerF) || lowerF.includes(lowerH);
      });
      if (match) newMapping[field] = match;
    });
    setMapping(newMapping);
  };

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);

    const calculateDays = (start?: string, end?: string) => {
      if (!start || !end) return undefined;
      const startDate = new Date(start);
      const endDate = new Date(end);
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return undefined;
      const diffTime = endDate.getTime() - startDate.getTime();
      return Math.floor(diffTime / (1000 * 60 * 60 * 24));
    };

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
      
      const headers = (json[1] as string[]) || (json[0] as string[]) || [];
      const dataRows = json.slice(2);

      const rowsToInsert = dataRows.map(rowArray => {
        const item: any = {};
        sourcingFields.forEach(field => {
          const mappedColName = mapping[field];
          const colIndex = headers.indexOf(mappedColName);
          let val = colIndex !== -1 ? rowArray[colIndex] : undefined;
          
          if (['planner_order_qty', 'actual_order_qty', 'prod_lead_time', 'ship1_quantity', 'ship2_quantity'].includes(field)) {
            val = parseFloat(val) || 0;
          }
          item[field] = val;
        });

        // Auto-generate calculated fields
        item.required_time = calculateDays(item.order_release_mail_date, item.need_by_date_ship_1)?.toString() || '';
        item.neg_actual_time = calculateDays(item.order_release_mail_date, item.mail_for_pr_opening);
        item.pr_actual_time = calculateDays(item.mail_for_pr_opening, item.pr_approved_date);
        item.po_actual_time = calculateDays(item.sourcing_po_opening_mail_date, item.po_approved_date);
        item.lc_tt_actual_time = calculateDays(item.po_approved_date, item.lc_tt_swift_date);
        item.prod_actual_time = calculateDays(item.lc_tt_swift_date, item.goods_ready_for_psi);
        item.psi_actual_time = calculateDays(item.goods_ready_for_psi, item.psi_result);
        
        // Ship 1 Sums
        const s1f = parseFloat(item.ship1_forwarder_selection_time || '0') || 0;
        const s1t = parseFloat(item.ship1_tt_time || '0') || 0;
        const s1c = parseFloat(item.ship1_customs_clearance_time || '0') || 0;
        item.ship1_total_time = (s1f + s1t + s1c).toString();
        item.ship1_actual_time = calculateDays(item.ship1_clearance_mail_date, item.ship1_factory_receive_date);

        // Ship 2 Sums
        const s2f = parseFloat(item.ship2_forwarder_selection_time || '0') || 0;
        const s2t = parseFloat(item.ship2_tt_time || '0') || 0;
        const s2c = parseFloat(item.ship2_customs_clearance_time || '0') || 0;
        item.ship2_total_time = (s2f + s2t + s2c).toString();
        item.ship2_actual_time = calculateDays(item.ship2_clearance_mail_date, item.ship2_factory_receive_date);

        // Standard Times (Defaults)
        item.neg_standard_time = 14;
        item.pr_standard_time = 7;
        item.po_standard_time = 18;
        item.lc_tt_standard_time = 3;
        item.psi_lead_time = 15;

        return item;
      });
      
      const result = await window.electronAPI.bulkAddSourcingTracking(rowsToInsert);
      if (result.success) {
        alert(`Imported ${result.count} tracking rows.`);
        onComplete();
      } else {
        setImportError(result.error || 'Import failed');
      }
    } catch (err: any) {
      setImportError(`Import failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="import-container fade-in">
      <div className="card">
        <h2>Bulk Import Sourcing Tracking</h2>
        <p>Upload an Excel file with columns matching the sourcing tracking headers.</p>

        {importError && <div className="alert alert-error">{importError}</div>}

        <div className="form-group">
          <label>Choose Excel File</label>
          <input type="file" accept=".xlsx, .xls, .csv" onChange={handleFileChange} />
        </div>

        {columns.length > 0 && (
          <div style={{ marginTop: '2rem' }}>
            <h3>Column Mapping</h3>
            <div style={{ maxHeight: '400px', overflowY: 'auto', border: '1px solid #ddd', padding: '1rem', borderRadius: '8px' }}>
              <table className="data-table">
                <thead><tr><th>Field</th><th>Excel Column</th></tr></thead>
                <tbody>
                  {sourcingFields.map(field => (
                    <tr key={field}>
                      <td><strong>{field.replace(/_/g, ' ')}</strong></td>
                      <td>
                        <select 
                          value={mapping[field] || ''} 
                          onChange={(e) => setMapping({...mapping, [field]: e.target.value})}
                          style={{ width: '100%' }}
                        >
                          <option value="">-- Ignore --</option>
                          {columns.map(col => <option key={col} value={col}>{col}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="form-actions" style={{ marginTop: '2rem' }}>
              <button className="btn" onClick={onCancel}>Cancel</button>
              <button className="btn btn-primary" onClick={handleImport} disabled={loading}>
                {loading ? 'Importing...' : '🚀 Start Import'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SourcingImportView;
