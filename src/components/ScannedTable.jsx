import React, { useState, useMemo } from 'react';
import { 
  Search, 
  ArrowUpDown, 
  Trash2, 
  FileDown, 
  Table, 
  FileSpreadsheet, 
  FileText, 
  FileJson,
  Filter,
  X
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import './ScannedTable.css';

const ScannedTable = ({ data, onDelete, onClear }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'id', direction: 'desc' });

  // Filter and sort logic
  const processedData = useMemo(() => {
    let filtered = data.filter(item => {
      const searchStr = `${item.name} ${item.partCode} ${item.scanDate} ${item.scanTime}`.toLowerCase();
      const customFieldsStr = (item.customFields || []).map(f => `${f.label} ${f.value}`).join(' ').toLowerCase();
      return searchStr.includes(searchTerm.toLowerCase()) || customFieldsStr.includes(searchTerm.toLowerCase());
    });

    if (sortConfig.key) {
      filtered.sort((a, b) => {
        let aVal = a[sortConfig.key];
        let bVal = b[sortConfig.key];

        // Handle custom fields sorting if needed (complex)
        if (typeof aVal === 'string') aVal = aVal.toLowerCase();
        if (typeof bVal === 'string') bVal = bVal.toLowerCase();

        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return filtered;
  }, [data, searchTerm, sortConfig]);

  const requestSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  // Get unique custom field labels across all data
  const customFieldLabels = useMemo(() => {
    const labels = new Set();
    data.forEach(item => {
      (item.customFields || []).forEach(f => labels.add(f.label));
    });
    return Array.from(labels);
  }, [data]);

  // Export functions
  const exportToExcel = () => {
    const exportData = processedData.map(item => {
      const obj = {
        'Sr No': item.srNo,
        'Name': item.name,
        'Part Code': item.partCode,
      };
      customFieldLabels.forEach(label => {
        const field = item.customFields.find(f => f.label === label);
        obj[label] = field ? field.value : '-';
      });
      obj['Scan Date'] = item.scanDate;
      obj['Scan Time'] = item.scanTime;
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Scanned Data");
    
    // Auto-fit columns
    const colWidths = Object.keys(exportData[0] || {}).map(key => ({
      wch: Math.max(key.length, ...exportData.map(row => String(row[key] || '').length)) + 2
    }));
    ws['!cols'] = colWidths;

    XLSX.writeFile(wb, `scanned_data_${Date.now()}.xlsx`);
  };

  const exportToCSV = () => {
    const headers = ['Sr No', 'Name', 'Part Code', ...customFieldLabels, 'Scan Date', 'Scan Time'];
    const rows = processedData.map(item => {
      const values = [item.srNo, item.name, item.partCode];
      customFieldLabels.forEach(label => {
        const field = item.customFields.find(f => f.label === label);
        values.push(field ? field.value : '-');
      });
      values.push(item.scanDate, item.scanTime);
      return values.join(',');
    });
    
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `scanned_data_${Date.now()}.csv`;
    link.click();
  };

  const exportToPDF = () => {
    const doc = new jsPDF('l', 'mm', 'a4');
    
    // Header
    doc.setFontSize(20);
    doc.setTextColor(99, 102, 241);
    doc.text('Scanned Data Report', 14, 22);
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Total Records: ${processedData.length}`, 14, 30);
    doc.text(`Report Generated: ${new Date().toLocaleString()}`, 14, 35);

    const headers = [['Sr No', 'Name', 'Part Code', ...customFieldLabels, 'Date', 'Time']];
    const rows = processedData.map(item => {
      const values = [item.srNo, item.name, item.partCode];
      customFieldLabels.forEach(label => {
        const field = item.customFields.find(f => f.label === label);
        values.push(field ? field.value : '-');
      });
      values.push(item.scanDate, item.scanTime);
      return values;
    });

    doc.autoTable({
      head: headers,
      body: rows,
      startY: 45,
      theme: 'striped',
      headStyles: { 
        fillColor: [99, 102, 241],
        textColor: 255,
        fontSize: 10,
        fontStyle: 'bold'
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { top: 40 },
      didDrawPage: (data) => {
        doc.setFontSize(8);
        doc.text(`Page ${data.pageNumber}`, doc.internal.pageSize.width - 20, doc.internal.pageSize.height - 10);
      }
    });

    doc.save(`scanned_report_${Date.now()}.pdf`);
  };

  const exportToJSON = () => {
    const dataStr = JSON.stringify(processedData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `scanned_data_${Date.now()}.json`;
    link.click();
  };

  const getCustomFieldColor = (index) => {
    const colors = ['#f59e0b', '#14b8a6', '#f43f5e']; // amber, teal, coral
    return colors[index % colors.length];
  };

  return (
    <div className="table-container animate-fade-in">
      <div className="table-actions-header card glass">
        <div className="search-bar">
          <Search size={20} className="search-icon" />
          <input 
            type="text" 
            placeholder="Search records..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && <X size={18} className="clear-search" onClick={() => setSearchTerm('')} />}
        </div>
        
        <div className="export-options">
          <button className="export-btn pdf" onClick={exportToPDF} title="Export PDF">
            <FileText size={18} />
          </button>
          <button className="export-btn excel" onClick={exportToExcel} title="Export Excel">
            <FileSpreadsheet size={18} />
          </button>
          <button className="export-btn csv" onClick={exportToCSV} title="Export CSV">
            <FileDown size={18} />
          </button>
          <button className="export-btn json" onClick={exportToJSON} title="Export JSON">
            <FileJson size={18} />
          </button>
          <div className="divider"></div>
          <button className="btn-clear" onClick={onClear} title="Clear All">
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      <div className="table-stats">
        <span className="count-badge">Total Records: <strong>{processedData.length}</strong></span>
        {searchTerm && <span className="filtered-badge">Filtered: <strong>{processedData.length} of {data.length}</strong></span>}
      </div>

      <div className="table-wrapper card glass">
        <table className="data-table">
          <thead>
            <tr>
              <th className="th-sr" onClick={() => requestSort('srNo')}>
                Sr No <ArrowUpDown size={14} />
              </th>
              <th className="th-name" onClick={() => requestSort('name')}>
                Name <ArrowUpDown size={14} />
              </th>
              <th className="th-part" onClick={() => requestSort('partCode')}>
                Part Code <ArrowUpDown size={14} />
              </th>
              {customFieldLabels.map((label, idx) => (
                <th 
                  key={label} 
                  style={{ '--col-color': getCustomFieldColor(idx) }}
                  className="th-custom"
                >
                  {label}
                </th>
              ))}
              <th className="th-date" onClick={() => requestSort('scanDate')}>
                Date <ArrowUpDown size={14} />
              </th>
              <th className="th-time" onClick={() => requestSort('scanTime')}>
                Time <ArrowUpDown size={14} />
              </th>
              <th className="th-action">Type</th>
              <th className="th-action">Action</th>
            </tr>
          </thead>
          <tbody>
            {processedData.length > 0 ? (
              processedData.map((item) => (
                <tr key={item.id} className="table-row">
                  <td className="td-sr" data-label="Sr No">{item.srNo}</td>
                  <td className="td-name" data-label="Name">{item.name}</td>
                  <td className="td-part" data-label="Part Code">{item.partCode}</td>
                  {customFieldLabels.map((label, idx) => {
                    const field = (item.customFields || []).find(f => f.label === label);
                    return (
                      <td 
                        key={label} 
                        className="td-custom" 
                        data-label={label}
                        style={{ '--col-color': getCustomFieldColor(idx) }}
                      >
                        {field ? field.value : '-'}
                      </td>
                    );
                  })}
                  <td className="td-date" data-label="Date">{item.scanDate}</td>
                  <td className="td-time" data-label="Time">{item.scanTime}</td>
                  <td className="td-action">
                    <span className={`type-badge ${item.type || 'scanned'}`}>
                      {item.type || 'scanned'}
                    </span>
                  </td>
                  <td className="td-action">
                    <button className="delete-row-btn" onClick={() => onDelete(item.id)}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6 + customFieldLabels.length} className="no-data">
                  <div className="empty-state">
                    <Table size={48} />
                    <p>No records found matching your search.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ScannedTable;
