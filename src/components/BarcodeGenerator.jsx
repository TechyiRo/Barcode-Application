import React, { useState, useRef, useEffect } from 'react';
import { Plus, Trash2, Download, Upload, FileText, FileArchive, Settings2, Barcode as BarcodeIcon, QrCode as QrIcon } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';
import { encodeBarcodeData } from '../utils/barcodeUtils';
import { toast } from 'react-hot-toast';
import Papa from 'papaparse';
import QRCode from 'qrcode';
import jsPDF from 'jspdf';
import JSZip from 'jszip';
import './BarcodeGenerator.css';

const BarcodeGenerator = () => {
  const [formData, setFormData] = useState({
    name: '',
    partCode: '',
    customFields: [
      { label: 'Batch No', value: '' }
    ],
    format: 'CODE128', // or 'QR'
    labelWidth: 60,
    labelHeight: 40
  });

  const [bulkData, setBulkData] = useState([]);
  const previewRef = useRef(null);

  const addCustomField = () => {
    if (formData.customFields.length >= 5) {
      toast.error('Maximum 5 custom fields allowed');
      return;
    }
    setFormData({
      ...formData,
      customFields: [...formData.customFields, { label: '', value: '' }]
    });
  };

  const removeCustomField = (index) => {
    const newFields = [...formData.customFields];
    newFields.splice(index, 1);
    setFormData({ ...formData, customFields: newFields });
  };

  const updateCustomField = (index, key, value) => {
    const newFields = [...formData.customFields];
    newFields[index][key] = value;
    setFormData({ ...formData, customFields: newFields });
  };

  const payload = encodeBarcodeData(formData);

  useEffect(() => {
    if (formData.format === 'CODE128' && previewRef.current) {
      try {
        JsBarcode(previewRef.current, payload, {
          format: "CODE128",
          width: 2,
          height: 60,
          displayValue: false,
          margin: 10
        });
      } catch (e) {
        console.error('JsBarcode error', e);
      }
    }
  }, [payload, formData.format]);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      complete: (results) => {
        if (results.data.length > 10000) {
          toast.error('Maximum 10,000 rows allowed');
          return;
        }
        setBulkData(results.data);
        toast.success(`Successfully loaded ${results.data.length} records`);
      },
      error: (err) => {
        toast.error('Failed to parse CSV');
        console.error(err);
      }
    });
  };

  const generatePDF = async () => {
    const items = bulkData.length > 0 ? bulkData : [formData];
    
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [formData.labelWidth, formData.labelHeight]
    });

    toast.loading(`Generating labels...`, { id: 'pdf-gen' });

    for (let i = 0; i < items.length; i++) {
      if (i > 0) doc.addPage([formData.labelWidth, formData.labelHeight]);
      
      const item = items[i];
      // Normalize item fields if from CSV
      const normalizedItem = {
        name: item.Name || item.name || 'N/A',
        partCode: item.PartCode || item.partCode || 'N/A',
        customFields: item.customFields || []
      };

      // Add other columns from CSV as custom fields if not Name/PartCode
      if (bulkData.length > 0) {
        const extraFields = Object.keys(item).filter(k => k !== 'Name' && k !== 'PartCode');
        extraFields.forEach(k => {
          normalizedItem.customFields.push({ label: k, value: item[k] });
        });
      }

      const itemPayload = encodeBarcodeData(normalizedItem);
      
      try {
        if (formData.format === 'CODE128') {
          const canvas = document.createElement('canvas');
          JsBarcode(canvas, itemPayload, { 
            format: "CODE128", 
            displayValue: false,
            height: 50,
            margin: 0
          });
          const imgData = canvas.toDataURL('image/png');
          doc.addImage(imgData, 'PNG', 5, 5, formData.labelWidth - 10, 12);
        } else {
          const qrDataUrl = await QRCode.toDataURL(itemPayload, { margin: 1 });
          const qrSize = Math.min(formData.labelWidth, formData.labelHeight) * 0.4;
          doc.addImage(qrDataUrl, 'PNG', (formData.labelWidth - qrSize) / 2, 2, qrSize, qrSize);
        }

        // Draw Text
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text(normalizedItem.name, formData.labelWidth / 2, 22, { align: 'center' });
        
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text(`Part: ${normalizedItem.partCode}`, formData.labelWidth / 2, 26, { align: 'center' });
        
        let y = 30;
        normalizedItem.customFields.slice(0, 3).forEach(f => {
          if (f.label && f.value) {
            doc.text(`${f.label}: ${f.value}`, formData.labelWidth / 2, y, { align: 'center' });
            y += 3.5;
          }
        });
      } catch (err) {
        console.error('Error generating label for item', i, err);
      }
    }

    doc.save(`labels_${Date.now()}.pdf`);
    toast.dismiss('pdf-gen');
    toast.success('PDF Downloaded');
  };

  const generateZIP = async () => {
    const items = bulkData.length > 0 ? bulkData : [formData];
    const zip = new JSZip();
    
    toast.loading('Preparing ZIP...', { id: 'zip-gen' });

    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const normalizedItem = {
          name: item.Name || item.name || `item-${i}`,
          partCode: item.PartCode || item.partCode || 'N/A',
          customFields: item.customFields || []
        };
        const itemPayload = encodeBarcodeData(normalizedItem);
        
        let imgData;
        if (formData.format === 'CODE128') {
          const canvas = document.createElement('canvas');
          JsBarcode(canvas, itemPayload, { format: "CODE128", displayValue: true });
          imgData = canvas.toDataURL('image/png').split(',')[1];
        } else {
          const qrDataUrl = await QRCode.toDataURL(itemPayload);
          imgData = qrDataUrl.split(',')[1];
        }
        
        zip.file(`${normalizedItem.name.replace(/[^a-z0-9]/gi, '_')}_${i}.png`, imgData, { base64: true });
    }

    const content = await zip.generateAsync({ type: "blob" });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = `barcodes_${Date.now()}.zip`;
    link.click();
    
    toast.dismiss('zip-gen');
    toast.success('ZIP Downloaded');
  };

  return (
    <div className="generator-grid">
      <div className="card glass animate-fade-in">
        <h2 className="card-title">
          <BarcodeIcon className="text-primary" />
          Generation Settings
        </h2>
        
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Product Name</label>
            <input 
              type="text" 
              className="input-field" 
              placeholder="e.g. Bolt M8"
              value={formData.name}
              onChange={(e) => setFormData({...formData, name: e.target.value})}
            />
          </div>
          
          <div className="form-group">
            <label className="form-label">Part Code</label>
            <input 
              type="text" 
              className="input-field" 
              placeholder="e.g. HW-1023"
              value={formData.partCode}
              onChange={(e) => setFormData({...formData, partCode: e.target.value})}
            />
          </div>
        </div>

        <div className="custom-fields-section">
          <div className="section-header-small">
            <label className="form-label">Custom Fields ({formData.customFields.length}/5)</label>
            <button className="btn-icon" onClick={addCustomField}>
              <Plus size={18} />
            </button>
          </div>
          
          {formData.customFields.map((field, index) => (
            <div key={index} className="custom-field-row animate-fade-in">
              <input 
                type="text" 
                placeholder="Label" 
                className="input-field"
                value={field.label}
                onChange={(e) => updateCustomField(index, 'label', e.target.value)}
              />
              <input 
                type="text" 
                placeholder="Value" 
                className="input-field"
                value={field.value}
                onChange={(e) => updateCustomField(index, 'value', e.target.value)}
              />
              <button className="btn-icon-danger" onClick={() => removeCustomField(index)}>
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>

        <div className="format-toggle">
          <label className="form-label">Barcode Format</label>
          <div className="toggle-group">
            <button 
              className={`toggle-btn ${formData.format === 'CODE128' ? 'active' : ''}`}
              onClick={() => setFormData({...formData, format: 'CODE128'})}
            >
              <BarcodeIcon size={18} /> Code 128
            </button>
            <button 
              className={`toggle-btn ${formData.format === 'QR' ? 'active' : ''}`}
              onClick={() => setFormData({...formData, format: 'QR'})}
            >
              <QrIcon size={18} /> QR Code
            </button>
          </div>
        </div>

        <div className="size-config">
          <div className="form-group">
            <label className="form-label">Width (mm)</label>
            <input 
              type="number" 
              className="input-field" 
              value={formData.labelWidth}
              onChange={(e) => setFormData({...formData, labelWidth: parseInt(e.target.value)})}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Height (mm)</label>
            <input 
              type="number" 
              className="input-field" 
              value={formData.labelHeight}
              onChange={(e) => setFormData({...formData, labelHeight: parseInt(e.target.value)})}
            />
          </div>
        </div>
      </div>

      <div className="preview-column">
        <div className="card glass preview-card animate-fade-in">
          <h2 className="card-title">Label Preview</h2>
          <div className="label-preview-container">
            <div 
              className="label-box" 
              style={{ 
                width: `${formData.labelWidth * 4}px`, 
                height: `${formData.labelHeight * 4}px` 
              }}
            >
              <div className="label-content">
                {formData.format === 'CODE128' ? (
                  <svg ref={previewRef}></svg>
                ) : (
                  <QRCodeSVG value={payload} size={80} />
                )}
                <div className="label-details">
                  <div className="detail-name">{formData.name || 'Product Name'}</div>
                  <div className="detail-part">Part: {formData.partCode || 'Part Code'}</div>
                  {formData.customFields.map((f, i) => f.label && (
                    <div key={i} className="detail-custom">{f.label}: {f.value}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          
          <div className="action-buttons">
            <button className="btn btn-primary" onClick={generatePDF}>
              <Download size={18} /> Download Labels (PDF)
            </button>
            <button className="btn btn-secondary" style={{ marginTop: '0.5rem' }} onClick={generateZIP}>
              <FileArchive size={18} /> Download Individual PNGs (ZIP)
            </button>
          </div>
        </div>

        <div className="card glass bulk-card animate-fade-in">
          <h2 className="card-title">Bulk Generation</h2>
          <p className="card-desc">Upload CSV with Name, PartCode columns</p>
          
          <div className="bulk-actions">
            <label className="btn btn-secondary upload-btn">
              <Upload size={18} /> Upload CSV
              <input type="file" accept=".csv" onChange={handleFileUpload} hidden />
            </label>
            
            {bulkData.length > 0 && (
              <div className="bulk-info animate-fade-in">
                <span className="badge">{bulkData.length} records loaded</span>
                <div className="bulk-btn-group">
                  <button className="btn btn-primary" onClick={generatePDF}>
                    <FileText size={18} /> PDF
                  </button>
                  <button className="btn btn-secondary" onClick={generateZIP}>
                    <FileArchive size={18} /> ZIP
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default BarcodeGenerator;
