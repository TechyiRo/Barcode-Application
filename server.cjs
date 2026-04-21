const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const https = require('https');
const fs = require('fs');
const mongoose = require('mongoose');
const Datastore = require('nedb-promises');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Cloud Database Configuration (MongoDB Atlas)
const MONGODB_URI = process.env.MONGODB_URI;
let dbType = 'local';
let Scan;

if (MONGODB_URI) {
  mongoose.connect(MONGODB_URI)
    .then(() => {
      console.log('✅ Connected to Cloud Database (MongoDB)');
      dbType = 'cloud';
    })
    .catch(err => {
      console.error('❌ Cloud Connection Error, falling back to local:', err);
    });
}

// Cloud Schema
const scanSchema = new mongoose.Schema({
  name: String,
  partCode: String,
  customFields: [Object],
  timestamp: { type: Number, default: Date.now },
  scanDate: String,
  scanTime: String,
  srNo: Number,
  type: { type: String, default: 'scanned' } // 'scanned' or 'generated'
});
const CloudScan = mongoose.model('Scan', scanSchema);

// Local Database initialization (Fallback)
const saveFolderPath = process.platform === 'win32' 
  ? "D:/IntiGravity/App for Logic/Barcode Application/save data"
  : path.join(__dirname, 'save_data');

if (!fs.existsSync(saveFolderPath)) {
  fs.mkdirSync(saveFolderPath, { recursive: true });
}
const localDb = Datastore.create({ filename: path.join(saveFolderPath, 'scans.db'), autoload: true });

app.use(cors());
app.use(bodyParser.json());

// Serve static files from the React app
app.use(express.static(path.join(__dirname, 'dist')));

// API Endpoints
app.get('/api/scans', async (req, res) => {
  try {
    const scans = dbType === 'cloud' 
      ? await CloudScan.find().sort({ timestamp: -1 })
      : await localDb.find({}).sort({ timestamp: -1 });
    res.json(scans);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/scans', async (req, res) => {
  try {
    const scanData = { ...req.body, timestamp: Date.now() };
    const saved = dbType === 'cloud'
      ? await new CloudScan(scanData).save()
      : await localDb.insert(scanData);
    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/scans/:id', async (req, res) => {
  try {
    if (dbType === 'cloud') {
      await CloudScan.findByIdAndDelete(req.params.id);
    } else {
      await localDb.remove({ _id: req.params.id });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/scans', async (req, res) => {
  try {
    if (dbType === 'cloud') {
      await CloudScan.deleteMany({});
    } else {
      await localDb.remove({}, { multi: true });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Final catch-all: serve index.html for any other request
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// Check if we have SSL certificates
const options = {
  key: fs.existsSync('key.pem') ? fs.readFileSync('key.pem') : null,
  cert: fs.existsSync('cert.pem') ? fs.readFileSync('cert.pem') : null
};

if (options.key && options.cert) {
  https.createServer(options, app).listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 ScanMaster PRO is LIVE on HTTPS!`);
    console.log(`🌐 Network: https://YOUR_IP_ADDRESS:${PORT}`);
  });
} else {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 ScanMaster PRO is LIVE!`);
    console.log(`⚠️ (Running on HTTP - Mobile Camera might need HTTPS)`);
    console.log(`🌐 Network: http://YOUR_IP_ADDRESS:${PORT}`);
  });
}
