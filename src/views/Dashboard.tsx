import React, { useState, useEffect } from 'react';
import { DashboardStats } from '../types';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
} from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  Title
);

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      const data = await window.electronAPI.getDashboardStats();
      setStats(data);
    };
    fetchStats();
  }, []);

  if (!stats) return <div className="loading">Loading statistics...</div>;

  // Chart Colors
  const colors = [
    'rgba(74, 144, 226, 0.7)',  // Blue
    'rgba(80, 227, 194, 0.7)',  // Teal
    'rgba(245, 166, 35, 0.7)',  // Orange
    'rgba(208, 2, 27, 0.7)',    // Red
    'rgba(189, 16, 224, 0.7)',  // Purple
  ];

  const borderColors = [
    'rgba(74, 144, 226, 1)',
    'rgba(80, 227, 194, 1)',
    'rgba(245, 166, 35, 1)',
    'rgba(208, 2, 27, 1)',
    'rgba(189, 16, 224, 1)',
  ];

  // Pie Chart Data: Value by Category
  const pieData = {
    labels: stats.categoryStats.map(s => s.category),
    datasets: [{
      data: stats.categoryStats.map(s => s.value),
      backgroundColor: colors,
      borderColor: borderColors,
      borderWidth: 1,
    }],
  };

  // Bar Chart Data: Top 5 Items by Value
  const barData = {
    labels: stats.topValuedItems.map(i => i.sku),
    datasets: [{
      label: 'Value (৳)',
      data: stats.topValuedItems.map(i => i.value),
      backgroundColor: 'rgba(74, 144, 226, 0.5)',
      borderColor: 'rgba(74, 144, 226, 1)',
      borderWidth: 1,
    }],
  };

  return (
    <div className="dashboard fade-in">
      <div className="stats-grid">
        <div className="stat-card">
          <h3>Total Items</h3>
          <div className="stat-value">{stats.totalItems}</div>
          <p className="stat-label">Unique Products</p>
        </div>
        
        <div className={`stat-card ${stats.lowStock > 0 ? 'low-stock-stat' : ''}`}>
          <h3>Low Stock Alerts</h3>
          <div className="stat-value">{stats.lowStock}</div>
          <p className="stat-label">Items below minimum</p>
        </div>

        <div className="stat-card">
          <h3>Total Inventory Value</h3>
          <div className="stat-value">৳{stats.totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <p className="stat-label">Current assets on hand</p>
        </div>
      </div>

      <div className="dashboard-charts">
        <div className="card chart-card">
          <h3>Inventory Value by Category</h3>
          <div className="chart-container">
            <Pie 
              data={pieData} 
              options={{ 
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } }
              }} 
            />
          </div>
        </div>

        <div className="card chart-card">
          <h3>Top 5 Items by Valuation</h3>
          <div className="chart-container">
            <Bar 
              data={barData} 
              options={{ 
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true } }
              }} 
            />
          </div>
        </div>
      </div>

      <div className="dashboard-details">
        <div className="card table-card">
          <h3>Recent Stock Movements</h3>
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {stats.recentMovements.map(move => (
                <tr key={move.id}>
                  <td>
                    <div>{move.name}</div>
                    <small className="text-muted">{move.sku}</small>
                  </td>
                  <td><span className={`badge badge-${move.type.includes('in') ? 'success' : 'danger'}`}>{move.type}</span></td>
                  <td className={move.change_amount > 0 ? 'text-success' : 'text-danger'}>
                    {move.change_amount > 0 ? '+' : ''}{move.change_amount}
                  </td>
                  <td>{new Date(move.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {stats.recentMovements.length === 0 && (
                <tr><td colSpan={4} className="text-center">No recent movements recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="card info-card">
          <h3>Category Summary</h3>
          <div className="category-summary-list">
            {stats.categoryStats.map(cat => (
              <div key={cat.category} className="category-summary-item">
                <div className="cat-header">
                  <strong>{cat.category}</strong>
                  <span>{cat.count} items</span>
                </div>
                <div className="cat-value">৳{cat.value.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                <div className="progress-bar-bg">
                  <div 
                    className="progress-bar-fill" 
                    style={{ 
                      width: `${(cat.value / stats.totalValue) * 100}%`,
                      background: cat.category === 'FG' ? '#4a90e2' : cat.category === 'SFG' ? '#50e3c2' : '#f5a623'
                    }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
