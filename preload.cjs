// Preload script for Electron
// Expose any necessary APIs to the renderer process here
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  version: process.versions.electron
});
