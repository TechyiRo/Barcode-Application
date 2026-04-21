import React, { useState, useEffect } from 'react';
import { Toaster, toast } from 'react-hot-toast';
import { Layout, QrCode, ScanLine, History, Settings, ExternalLink } from 'lucide-react';
import BarcodeGenerator from './components/BarcodeGenerator';
import BarcodeScanner from './components/BarcodeScanner';
import ScannedTable from './components/ScannedTable';
import './App.css';

function App() {
  const [activeTab, setActiveTab] = useState('generator');
  const [scannedData, setScannedData] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncQueue, setSyncQueue] = useState([]);
  const [serverIp, setServerIp] = useState(localStorage.getItem('server_ip') || (window.location.hostname === 'localhost' ? 'localhost' : window.location.hostname));

  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const API_BASE = isLocal 
    ? (serverIp === 'localhost' ? `http://localhost:5000/api` : `http://${serverIp}:5000/api`)
    : `/api`;

  // Monitor network status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fetch initial data from server
  useEffect(() => {
    fetchData();
  }, []);

  // Sync queue when coming back online
  useEffect(() => {
    if (isOnline && syncQueue.length > 0) {
      processSyncQueue();
    }
  }, [isOnline, syncQueue]);

  const fetchData = async () => {
    try {
      const response = await fetch(`${API_BASE}/scans`);
      if (response.ok) {
        const data = await response.json();
        setScannedData(data.map((item, idx) => ({ ...item, id: item._id, srNo: data.length - idx })));
      }
    } catch (err) {
      console.warn('Server offline, using cached data');
      const cached = localStorage.getItem('barcode_app_data');
      if (cached) setScannedData(JSON.parse(cached));
    }
  };

  const processSyncQueue = async () => {
    toast.loading(`Syncing ${syncQueue.length} records...`, { id: 'sync' });
    const localQueue = [...syncQueue];
    setSyncQueue([]); // Clear queue immediately to prevent loops

    for (const record of localQueue) {
      try {
        await fetch(`${API_BASE}/scans`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record)
        });
      } catch (err) {
        setSyncQueue(prev => [...prev, record]); // Re-add on failure
      }
    }
    toast.success('Sync complete', { id: 'sync' });
    fetchData();
  };

  const addScanRecord = async (record) => {
    const isDuplicate = scannedData.some(item => 
      item.name === record.name && 
      item.partCode === record.partCode && 
      JSON.stringify(item.customFields) === JSON.stringify(record.customFields)
    );

    if (isDuplicate) {
      if (!window.confirm('Duplicate detected. Add anyway?')) return;
    }

    if (isOnline) {
      try {
        const response = await fetch(`${API_BASE}/scans`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record)
        });
        if (response.ok) {
          fetchData();
        }
      } catch (err) {
        saveLocally(record);
      }
    } else {
      saveLocally(record);
    }

    toast.success(`Scanned: ${record.name}`);
    playBeep();
  };

  const saveLocally = (record) => {
    setSyncQueue(prev => [...prev, record]);
    setScannedData(prev => [{ ...record, id: Date.now(), srNo: prev.length + 1, pending: true }, ...prev]);
    toast.loading('Saved offline (will sync later)', { duration: 2000 });
  };

  const playBeep = () => {
    try {
      new Audio('https://assets.mixkit.co/active_storage/sfx/221/221-preview.mp3').play();
    } catch (e) {}
  };

  const deleteRecord = async (id) => {
    if (isOnline) {
      await fetch(`${API_BASE}/scans/${id}`, { method: 'DELETE' });
      fetchData();
    } else {
      setScannedData(prev => prev.filter(item => item.id !== id));
    }
    toast.error('Record deleted');
  };

  const clearAllData = async () => {
    if (window.confirm('Clear ALL server and local data?')) {
      if (isOnline) await fetch(`${API_BASE}/scans`, { method: 'DELETE' });
      setScannedData([]);
      setSyncQueue([]);
      toast.success('Data cleared');
    }
  };

  return (
    <div className="app-container">
      <Toaster position="top-right" />
      
      <header className="app-header glass">
        <div className="logo-container">
          <div className="logo-icon">
            <QrCode size={28} />
          </div>
          <div className="logo-text">
            <h1>ScanMaster <span className="version">v1.2</span></h1>
            <div className={`status-badge ${isOnline ? 'online' : 'offline'}`}>
              <div className="dot"></div>
              {isOnline ? 'Network Connected' : 'Working Offline'}
            </div>
          </div>
        </div>
        
        <nav className="desktop-nav">
          <button 
            className={`nav-item ${activeTab === 'generator' ? 'active' : ''}`}
            onClick={() => setActiveTab('generator')}
          >
            <ScanLine size={20} />
            Generator
          </button>
          <button 
            className={`nav-item ${activeTab === 'scanner' ? 'active' : ''}`}
            onClick={() => setActiveTab('scanner')}
          >
            <QrCode size={20} />
            Scanner
          </button>
          <button 
            className={`nav-item ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            <History size={20} />
            History ({scannedData.length})
          </button>
          <button 
            className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <Settings size={20} />
            Settings
          </button>
        </nav>
      </header>

      <main className="app-main">
        <div className="tab-content animate-fade-in">
          {activeTab === 'generator' && <BarcodeGenerator />}
          {activeTab === 'scanner' && <BarcodeScanner onScanSuccess={addScanRecord} />}
          {activeTab === 'history' && (
            <ScannedTable 
              data={scannedData} 
              onDelete={deleteRecord} 
              onClear={clearAllData}
            />
          )}
          {activeTab === 'settings' && (
            <div className="card glass animate-fade-in">
              <h2 className="card-title"><Settings className="text-primary" /> App Settings</h2>
              <div className="form-group">
                <label className="form-label">Server IP Address</label>
                <input 
                  type="text" 
                  className="input-field" 
                  value={serverIp}
                  placeholder="e.g. 192.168.1.5"
                  onChange={(e) => {
                    setServerIp(e.target.value);
                    localStorage.setItem('server_ip', e.target.value);
                  }}
                />
                <p className="hint-text" style={{ marginTop: '0.5rem' }}>
                  Enter your computer's IP address to sync data from your mobile device.
                </p>
              </div>
              <div className="status-box" style={{ marginTop: '2rem', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: 'var(--radius-md)' }}>
                <p>Current API: <code style={{ color: 'var(--primary-light)' }}>{API_BASE}</code></p>
              </div>
            </div>
          )}
        </div>
      </main>

      <nav className="mobile-nav glass">
        <button 
          className={`nav-item ${activeTab === 'generator' ? 'active' : ''}`}
          onClick={() => setActiveTab('generator')}
        >
          <ScanLine size={24} />
          <span>Generate</span>
        </button>
        <button 
          className={`nav-item ${activeTab === 'scanner' ? 'active' : ''}`}
          onClick={() => setActiveTab('scanner')}
        >
          <QrCode size={24} />
          <span>Scan</span>
        </button>
        <button 
          className={`nav-item ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          <History size={24} />
          <span>History</span>
        </button>
        <button 
          className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <Settings size={24} />
          <span>Settings</span>
        </button>
      </nav>

      <footer className="app-footer">
        <p>&copy; 2026 ScanMaster Pro • Offline Support Enabled</p>
      </footer>
    </div>
  );
}

export default App;
