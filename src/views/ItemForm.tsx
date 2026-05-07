import React, { useState, useEffect } from 'react';
import { Item, ItemCategory } from '../types';

interface ItemFormProps {
  item?: Item;
  onSave: () => void;
  onCancel: () => void;
}

const ItemForm: React.FC<ItemFormProps> = ({ item, onSave, onCancel }) => {
  const [formData, setFormData] = useState<Partial<Item>>({
    name: '',
    sku: '',
    category: 'RM',
    sub_category: '',
    unit: 'pcs',
    min_stock: 0,
    price: 0,
    description: '',
    source: 'Local',
  });

  useEffect(() => {
    if (item) {
      setFormData({
        ...item,
        sub_category: item.sub_category || ''
      });
    }
  }, [item]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'min_stock' || name === 'price' ? parseFloat(value) : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (item?.id) {
        await window.electronAPI.updateItem(formData as Item);
      } else {
        await window.electronAPI.addItem(formData);
      }
      onSave();
    } catch (error) {
      console.error('Failed to save item:', error);
      alert('Error saving item. Check console for details.');
    }
  };

  return (
    <div className="form-container">
      <h2>{item?.id ? 'Edit Item' : 'Add New Item'}</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Item Name</label>
          <input name="name" value={formData.name} onChange={handleChange} required />
        </div>
        <div className="form-group">
          <label>SKU</label>
          <input name="sku" value={formData.sku} onChange={handleChange} required />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Category</label>
            <select name="category" value={formData.category} onChange={handleChange} required>
              <option value="FG">Finished Good (FG)</option>
              <option value="SFG">Semi-Finished Good (SFG)</option>
              <option value="RM">Raw Material (RM)</option>
            </select>
          </div>
          <div className="form-group">
            <label>Sub Category</label>
            <input name="sub_category" value={formData.sub_category} onChange={handleChange} placeholder="e.g., Electronics, Packaging" />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Unit</label>
            <input name="unit" value={formData.unit} onChange={handleChange} placeholder="e.g., pcs, kg" />
          </div>
          <div className="form-group">
            <label>Source</label>
            <select name="source" value={formData.source} onChange={handleChange}>
              <option value="Local">Local</option>
              <option value="Import">Import</option>
              <option value="In-house">In-house</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Min Stock Alert</label>
            <input type="number" name="min_stock" value={formData.min_stock} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label>Unit Price (৳)</label>
            <input type="number" step="0.01" name="price" value={formData.price} onChange={handleChange} />
          </div>
        </div>
        <div className="form-group">
          <label>Description</label>
          <textarea name="description" value={formData.description} onChange={handleChange}></textarea>
        </div>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Item</button>
        </div>
      </form>
    </div>
  );
};

export default ItemForm;
