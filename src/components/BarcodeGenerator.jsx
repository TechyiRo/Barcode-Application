import React, { useState, useRef, useEffect } from 'react';
import { Plus, Trash2, Download, Upload, FileText, FileArchive, Settings2, Barcode as BarcodeIcon, QrCode as QrIcon, Printer } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';
import { encodeBarcodeData, getApiBase, getCurrentTimestamp } from '../utils/barcodeUtils';
import { toast } from 'react-hot-toast';
import Papa from 'papaparse';
import QRCode from 'qrcode';
import jsPDF from 'jspdf';
import JSZip from 'jszip';
import './BarcodeGenerator.css';

const BarcodeGenerator = () => {
  const [items, setItems] = useState([
    { id: '1', name: '', partCode: '', batch: '', status: 'pending' }
  ]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [settings, setSettings] = useState({
    format: 'CODE128',
    labelWidth: 60,
    labelHeight: 40
  });

  const previewRef = useRef(null);
  const currentItem = items[selectedIdx] || items[0];
  const payload = encodeBarcodeData({
    name: currentItem.name,
    partCode: currentItem.partCode,
    customFields: [{ label: 'Batch', value: currentItem.batch }]
  });
  
  const compactPayload = currentItem.partCode || '';
  const activePayload = settings.format === 'CODE128' ? compactPayload : payload;

  useEffect(() => {
    if (settings.format === 'CODE128' && previewRef.current) {
      try {
        JsBarcode(previewRef.current, activePayload, {
          format: "CODE128",
          width: 2.5,
          height: 60,
          displayValue: false,
          margin: 10
        });
      } catch (e) {}
    }
  }, [activePayload, settings.format, selectedIdx]);

  const addRow = () => {
    setItems([...items, { id: Date.now().toString(), name: '', partCode: '', batch: '', status: 'pending' }]);
    setSelectedIdx(items.length);
  };

  const updateItem = (id, field, value) => {
    setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const removeItem = (id) => {
    if (items.length <= 1) return;
    const newItems = items.filter(item => item.id !== id);
    setItems(newItems);
    if (selectedIdx >= newItems.length) setSelectedIdx(newItems.length - 1);
  };

  const handleBulkPaste = (e) => {
    e.preventDefault();
    const data = e.clipboardData.getData('text');
    const rows = data.split('\n').filter(r => r.trim());
    
    const newItems = rows.map(row => {
      const cols = row.split('\t'); // Tab separated (Excel)
      const name = cols[0] || '';
      const part = cols[1] || '';
      const batch = cols[2] || '';
      
      return {
        id: Math.random().toString(),
        name,
        partCode: part,
        batch,
        status: 'pending'
      };
    });

    if (newItems.length > 0) {
      setItems([...items.filter(i => i.name || i.partCode), ...newItems]);
      toast.success(`Imported ${newItems.length} rows from clipboard`);
    }
  };

  const handleSaveAndPrint = async () => {
    const validItems = items.filter(i => i.name && i.partCode);
    if (validItems.length === 0) {
      toast.error('Please fill at least one row with Name and Part Code');
      return;
    }

    const t = toast.loading(`Processing ${validItems.length} labels...`);
    const { date, time } = getCurrentTimestamp();

    try {
      for (const item of validItems) {
        await fetch(`${getApiBase()}/scans`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: item.name,
            partCode: item.partCode,
            customFields: [{ label: 'Batch', value: item.batch }],
            scanDate: date,
            scanTime: time,
            type: 'generated'
          })
        });
      }
      toast.success('Batch saved and ready to print!', { id: t });
      setTimeout(() => window.print(), 500);
    } catch (err) {
      toast.error('Offline Mode: Printing only', { id: t });
      setTimeout(() => window.print(), 500);
    }
  };

  const getBarcodeURL = (text) => {
    const canvas = document.createElement('canvas');
    try {
      JsBarcode(canvas, text, { format: "CODE128", width: 2, height: 40, displayValue: true, fontSize: 12 });
      return canvas.toDataURL();
    } catch (e) { return ''; }
  };



  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      complete: (results) => {
        const newItems = results.data
          .filter(row => row.Name || row.PartCode)
          .map(row => ({
            id: Math.random().toString(),
            name: row.Name || row.name || 'N/A',
            partCode: row.PartCode || row.partCode || 'N/A',
            batch: row.Batch || row.batch || '',
            status: 'pending'
          }));
        
        setItems([...items.filter(i => i.name || i.partCode), ...newItems]);
        toast.success(`Loaded ${newItems.length} records into batch editor`);
      }
    });
  };

  return (
    <div className="workbench-container">
      <div className="workbench-main">
        <div className="card glass bench-card">
          <div className="bench-header">
            <div>
              <h2 className="card-title">✨ Batch Editor</h2>
              <p className="card-desc">Rapid inventory labeling workbench. Paste data or type below. 🚀</p>
            </div>
            <div className="bench-actions">
              <button className="btn-premium" onClick={() => document.getElementById('bulk-upload').click()}>
                <span className="config-emoji">📂</span>
                <span style={{ fontSize: '0.7rem', fontWeight: '800' }}>IMPORT CSV</span>
                <input type="file" id="bulk-upload" accept=".csv" onChange={handleFileUpload} hidden />
              </button>
              <button className="btn-premium" onClick={addRow}>
                <span className="config-emoji">➕</span>
                <span style={{ fontSize: '0.7rem', fontWeight: '800' }}>ADD ROW</span>
              </button>
              <button className="btn-premium active-pulsar" onClick={handleSaveAndPrint}>
                <span className="config-emoji">🖨️</span>
                <span style={{ fontSize: '0.7rem', fontWeight: '800' }}>SAVE & PRINT</span>
              </button>
            </div>
          </div>

          <div className="table-viewport" onPaste={handleBulkPaste}>
            <table className="bench-table">
              <thead>
                <tr>
                  <th width="50">NO.</th>
                  <th>📦 PRODUCT NAME</th>
                  <th>🏷️ PART/SKU CODE</th>
                  <th>🔢 BATCH/SERIAL</th>
                  <th width="60">DEL</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={item.id} className={idx === selectedIdx ? 'selected' : ''} onClick={() => setSelectedIdx(idx)}>
                    <td style={{ paddingLeft: '1.5rem', fontWeight: '800', opacity: 0.5 }}>{idx + 1}</td>
                    <td><input type="text" value={item.name} onChange={(e) => updateItem(item.id, 'name', e.target.value)} placeholder="Entry product name..." className="cell-input" /></td>
                    <td><input type="text" value={item.partCode} onChange={(e) => updateItem(item.id, 'partCode', e.target.value)} placeholder="Enter unique code..." className="cell-input" /></td>
                    <td><input type="text" value={item.batch} onChange={(e) => updateItem(item.id, 'batch', e.target.value)} placeholder="Batch number..." className="cell-input" /></td>
                    <td className="text-center">
                      <button className="btn-icon-danger" onClick={(e) => { e.stopPropagation(); removeItem(item.id); }}>
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="workbench-sidebar">
        <div className="card glass side-config">
          <h3 className="section-title"><span className="config-emoji">⚙️</span> CONFIGURATION</h3>
          <div className="setting-item">
            <label>Output Format</label>
            <div className="luxury-toggle">
              <button className={`lux-btn ${settings.format === 'CODE128' ? 'active' : ''}`} onClick={() => setSettings({...settings, format: 'CODE128'})}>1D BARCODE</button>
              <button className={`lux-btn ${settings.format === 'QR' ? 'active' : ''}`} onClick={() => setSettings({...settings, format: 'QR'})}>2D QR CODE</button>
            </div>
          </div>
          <div className="setting-grid">
            <div className="setting-item">
              <label>Width (mm)</label>
              <input type="number" className="input-field" value={settings.labelWidth} onChange={(e) => setSettings({...settings, labelWidth: parseInt(e.target.value)})} />
            </div>
            <div className="setting-item">
              <label>Height (mm)</label>
              <input type="number" className="input-field" value={settings.labelHeight} onChange={(e) => setSettings({...settings, labelHeight: parseInt(e.target.value)})} />
            </div>
          </div>
        </div>

        <div className="card glass side-preview">
          <h3 className="section-title"><span className="config-emoji">👁️</span> LIVE PREVIEW</h3>
          <div className="preview-mini-glass">
            <div className="label-box-premium" style={{ width: `${settings.labelWidth * 3}px`, height: `${settings.labelHeight * 3}px` }}>
                 <div className="label-content">
                    {settings.format === 'CODE128' ? (
                      <svg ref={previewRef} style={{ maxWidth: '100%' }}></svg>
                    ) : (
                      <QRCodeSVG value={activePayload} size={50} />
                    )}
                    <div className="label-details" style={{ marginTop: '5px' }}>
                      <div className="detail-name" style={{ fontSize: '10px', fontWeight: '900' }}>{currentItem.name || 'UNNAMED PRODUCT'}</div>
                      <div className="detail-part" style={{ fontSize: '8px' }}>{currentItem.partCode || 'NO-CODE'}</div>
                    </div>
                 </div>
            </div>
            <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.6, letterSpacing: '0.1em' }}>
              CURRENT SELECTION: ROW #{selectedIdx + 1}
            </p>
          </div>
        </div>
      </div>

      {/* Hidden printing grid */}
      <div className="print-only-area">
        <div className="print-grid">
          {items.filter(i => i.name && i.partCode).map((item, idx) => (
            <div key={idx} className="print-label-grid-item">
              <div className="print-label-content">
                <img src={getBarcodeURL(item.partCode)} alt="bc" className="print-barcode-img" />
                <div className="print-details-compact">
                  <div className="print-name-small">{item.name}</div>
                  <div className="print-part-small">{item.partCode}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default BarcodeGenerator;
