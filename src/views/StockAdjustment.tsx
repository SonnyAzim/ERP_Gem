import React, { useState } from 'react';
import { Item } from '../types';

interface StockAdjustmentProps {
  item: Item;
  onSave: () => void;
  onCancel: () => void;
}

const StockAdjustment: React.FC<StockAdjustmentProps> = ({ item, onSave, onCancel }) => {
  const [amount, setAmount] = useState<number>(0);
  const [type, setType] = useState<string>('adjustment');
  const [notes, setNotes] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount === 0) return;

    setLoading(true);
    try {
      await window.electronAPI.adjustStock({
        itemId: item.id!,
        amount: amount,
        type: type,
        notes: notes
      });
      onSave();
    } catch (error) {
      console.error('Failed to adjust stock:', error);
      alert('Error adjusting stock.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-container fade-in">
      <h2>Adjust Stock: {item.name}</h2>
      <p>Current Stock: <strong>{item.quantity} {item.unit}</strong></p>
      
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Adjustment Amount (Positive to add, Negative to remove)</label>
          <input 
            type="number" 
            step="0.001" 
            value={amount} 
            onChange={(e) => setAmount(parseFloat(e.target.value))} 
            required 
            autoFocus
          />
        </div>

        <div className="form-group">
          <label>Reason / Type</label>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="adjustment">General Adjustment</option>
            <option value="purchase">New Purchase / Receipt</option>
            <option value="sale">Sale / Dispatch</option>
            <option value="spoilage">Damage / Spoilage</option>
          </select>
        </div>

        <div className="form-group">
          <label>Notes</label>
          <textarea 
            value={notes} 
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Received from supplier X"
          ></textarea>
        </div>

        <div className="form-actions">
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={loading || amount === 0}>
            {loading ? 'Processing...' : 'Update Stock'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default StockAdjustment;
