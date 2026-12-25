const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  readCurrencies: () => ipcRenderer.invoke('currency:read'),
  writeCurrencies: (data) => ipcRenderer.invoke('currency:write', data),
  onAddCurrency: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('hotkey:add-currency', listener);
    return () => ipcRenderer.removeListener('hotkey:add-currency', listener);
  },
  getBuildTree: () => ipcRenderer.invoke('builds:get-tree'),
  fetchPobbCode: (url) => ipcRenderer.invoke('builds:fetch-pobb', url),
  fetchBuildLink: (url) => ipcRenderer.invoke('builds:fetch-build-link', url),
  fetchCharacter: (account, character) => ipcRenderer.invoke('builds:fetch-character', account, character),
  getClassArt: (className) => ipcRenderer.invoke('builds:get-class-art', className),
  getGearCatalog: () => ipcRenderer.invoke('builds:get-gear-catalog'),
  getGearImage: (iconPath) => ipcRenderer.invoke('builds:get-gear-image', iconPath),
  onGearCapture: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('gear:capture-item', listener);
    return () => ipcRenderer.removeListener('gear:capture-item', listener);
  },
  gearCaptureFeedback: (linhas) => ipcRenderer.invoke('gear:capture-feedback', linhas),
  getCurrentLeague: () => ipcRenderer.invoke('leagues:current'),
  setDownloadsWatch: (enabled) => ipcRenderer.invoke('downloads:set-watch', !!enabled),
  onBuildDownload: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('downloads:build-file', listener);
    return () => ipcRenderer.removeListener('downloads:build-file', listener);
  },
  readStashState: () => ipcRenderer.invoke('stash:read-state'),
  writeStashState: (state) => ipcRenderer.invoke('stash:write-state', state),
  captureStash: (league) => ipcRenderer.invoke('stash:capture', league),
  onStashCaptureResult: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('stash:capture-result', listener);
    return () => ipcRenderer.removeListener('stash:capture-result', listener);
  },
  checkForUpdate: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  restartToUpdate: () => ipcRenderer.invoke('updater:restart'),
  getUpdateState: () => ipcRenderer.invoke('updater:state'),
  onUpdateStatus: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});