/**
 * Barcode Data Format:
 * NAME:Product Name|PART:Part Code|Field1:Value1|Field2:Value2...
 */

export const encodeBarcodeData = (data) => {
  const parts = [];
  if (data.name) parts.push(`NAME:${data.name}`);
  if (data.partCode) parts.push(`PART:${data.partCode}`);
  
  if (data.customFields && Array.isArray(data.customFields)) {
    data.customFields.forEach(field => {
      if (field.label && field.value) {
        parts.push(`${field.label}:${field.value}`);
      }
    });
  }
  
  return parts.join('|');
};

export const decodeBarcodeData = (payload) => {
  if (!payload) return null;
  
  // If it's a simple string (no pipes), treat it as a Part Code
  if (!payload.includes('|') && !payload.includes(':')) {
    return {
      name: 'Direct Entry',
      partCode: payload,
      customFields: []
    };
  }

  const parts = payload.split('|');
  const result = {
    name: '',
    partCode: '',
    customFields: []
  };
  
  parts.forEach(part => {
    const colonIndex = part.indexOf(':');
    if (colonIndex === -1) {
      if (!result.partCode) result.partCode = part; // Fallback
      return;
    }
    
    const key = part.substring(0, colonIndex).trim();
    const value = part.substring(colonIndex + 1).trim();
    
    if (key === 'NAME') {
      result.name = value;
    } else if (key === 'PART') {
      result.partCode = value;
    } else {
      result.customFields.push({ label: key, value: value });
    }
  });
  
  return result;
};

export const generateId = () => Math.random().toString(36).substr(2, 9);

export const getCurrentTimestamp = () => {
  const now = new Date();
  return {
    date: now.toLocaleDateString(),
    time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  };
};

export const getApiBase = () => {
  const serverIp = localStorage.getItem('server_ip') || 'localhost';
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  return isLocal 
    ? (serverIp === 'localhost' ? `http://localhost:5000/api` : `http://${serverIp}:5000/api`)
    : `/api`;
};
