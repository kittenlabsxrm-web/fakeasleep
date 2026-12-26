const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fakeAsleepDesktop', {
  isElectron: true,
  hasEnvApiKey: () => ipcRenderer.invoke('fakeasleep:hasEnvApiKey'),
  getCameraCount: () => ipcRenderer.invoke('fakeasleep:getCameraCount'),
  startLocalSdk: (options) => ipcRenderer.invoke('fakeasleep:startLocalSdk', options || {}),
  stopSdk: () => ipcRenderer.invoke('fakeasleep:stopSdk'),
  startLanBridge: (options) => ipcRenderer.invoke('fakeasleep:startLanBridge', options || {}),
  stopLanBridge: () => ipcRenderer.invoke('fakeasleep:stopLanBridge'),
  onMetrics: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('fakeasleep:metrics', listener);
    return () => ipcRenderer.removeListener('fakeasleep:metrics', listener);
  },
  onStatus: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('fakeasleep:status', listener);
    return () => ipcRenderer.removeListener('fakeasleep:status', listener);
  },
  onLanStatus: (cb) => {
    const listener = (_event, payload) => cb(payload);
    ipcRenderer.on('fakeasleep:lanStatus', listener);
    return () => ipcRenderer.removeListener('fakeasleep:lanStatus', listener);
  },
});
