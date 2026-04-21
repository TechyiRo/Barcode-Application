import React, { useEffect, useState, useRef } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Camera, Keyboard, AlertCircle, RefreshCw } from 'lucide-react';
import { decodeBarcodeData, getCurrentTimestamp } from '../utils/barcodeUtils';
import { toast } from 'react-hot-toast';
import './BarcodeScanner.css';

const BarcodeScanner = ({ onScanSuccess }) => {
  const [scannerMode, setScannerMode] = useState('camera'); 
  const [lastScanned, setLastScanned] = useState(null);
  const [isScanning, setIsScanning] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginData, setLoginData] = useState({ username: '', password: '' });
  const manualInputRef = useRef(null);
  const scannerRef = useRef(null);

  const handleLogin = (e) => {
    e.preventDefault();
    if (loginData.username === 'scanme' && loginData.password === 'SC12!') {
      setIsAuthenticated(true);
      toast.success('Access Granted');
    } else {
      toast.error('Invalid Credentials');
    }
  };

  useEffect(() => {
    if (isAuthenticated && scannerMode === 'camera') {
      const scanner = new Html5QrcodeScanner(
        "barcode-reader",
        { 
          fps: 10, 
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0
        },
        /* verbose= */ false
      );

      scanner.render((decodedText) => {
        handleScan(decodedText);
      }, (error) => {
        // Just ignore errors
      });

      scannerRef.current = scanner;

      return () => {
        scanner.clear().catch(error => {
          console.error("Failed to clear scanner", error);
        });
      };
    } else if (isAuthenticated) {
      if (manualInputRef.current) manualInputRef.current.focus();
    }
  }, [scannerMode, isAuthenticated]);

  const lastProcessedCode = useRef(null);
  const lastProcessedTime = useRef(0);

  const handleScan = (decodedText) => {
    const now = Date.now();
    
    // जर आपण नुकताच हाच बारकोड स्कॅन केला असेल (३ सेकंदाच्या आत), तर तो पुन्हा स्कॅन करू नका.
    if (decodedText === lastProcessedCode.current && (now - lastProcessedTime.current) < 3000) {
      return;
    }

    lastProcessedCode.current = decodedText;
    lastProcessedTime.current = now;

    const data = decodeBarcodeData(decodedText);
    if (data) {
      const { date, time } = getCurrentTimestamp();
      const record = {
        ...data,
        scanDate: date,
        scanTime: time
      };
      
      onScanSuccess(record);
      setLastScanned(record);
      
      // Visual feedback: brief overlay or something to show "Scanned"
      toast.success(`Success: ${data.name}`, { id: 'scan-success', duration: 1000 });
    }
  };

  const handleManualInput = (e) => {
    if (e.key === 'Enter') {
      handleScan(e.target.value);
      e.target.value = '';
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="scanner-container-login">
        <div className="scanner-card card glass animate-fade-in login-gate">
          <div className="login-header text-center">
            <h2 className="card-title justify-center">🔐 Secure Scan Access</h2>
            <p className="text-muted">Authorize to enable camera scanning</p>
          </div>
          <form className="login-form" onSubmit={handleLogin}>
            <div className="form-group">
              <label className="form-label">Username</label>
              <input 
                type="text" 
                className="input-field" 
                placeholder="scanme"
                value={loginData.username}
                onChange={(e) => setLoginData({...loginData, username: e.target.value})}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Password</label>
              <input 
                type="password" 
                className="input-field" 
                placeholder="••••••"
                value={loginData.password}
                onChange={(e) => setLoginData({...loginData, password: e.target.value})}
              />
            </div>
            <button className="btn btn-primary" style={{width: '100%'}} type="submit">Unlock Scanner</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="scanner-container">
      <div className="scanner-card card glass animate-fade-in">
        <div className="scanner-header">
          <h2 className="card-title">
            {scannerMode === 'camera' ? <Camera className="text-secondary" /> : <Keyboard className="text-primary" />}
            {scannerMode === 'camera' ? 'Camera Scanner' : 'Keyboard Scanner'}
          </h2>
          
          <div className="mode-switch">
            <button 
              className={`mode-btn ${scannerMode === 'camera' ? 'active' : ''}`}
              onClick={() => setScannerMode('camera')}
            >
              Camera
            </button>
            <button 
              className={`mode-btn ${scannerMode === 'manual' ? 'active' : ''}`}
              onClick={() => setScannerMode('manual')}
            >
              USB/Scan
            </button>
          </div>
        </div>

        <div className="scanner-viewport">
          {scannerMode === 'camera' ? (
            <div id="barcode-reader" style={{ width: '100%', maxWidth: '500px' }}></div>
          ) : (
            <div className="manual-scan-box animate-fade-in">
              <div className="pulse-icon">
                <Keyboard size={48} />
              </div>
              <p>Ready for external scanner input...</p>
              <input 
                ref={manualInputRef}
                type="text" 
                className="input-field scanner-input" 
                placeholder="Scan here..."
                onKeyDown={handleManualInput}
                autoFocus
              />
              <div className="hint-text">
                <AlertCircle size={14} />
                USB scanners automatically send "Enter" after reading
              </div>
            </div>
          )}
        </div>

        {lastScanned && (
          <div className="last-scanned-alert animate-fade-in">
            <div className="scanned-info">
              <strong>Last Scanned:</strong> {lastScanned.name} ({lastScanned.partCode})
            </div>
            <div className="scanned-time">{lastScanned.scanTime}</div>
          </div>
        )}
      </div>

      <div className="scanner-guide card glass animate-fade-in">
        <h3 className="card-title"><RefreshCw size={20} /> Tips for Scanning</h3>
        <ul className="guide-list">
          <li>Hold the barcode steady about 5-10cm from the camera.</li>
          <li>For HTTP access, please use Chrome flags to allow camera.</li>
          <li>For USB scanners, ensure this window is focused.</li>
        </ul>
      </div>
    </div>
  );
};

export default BarcodeScanner;
