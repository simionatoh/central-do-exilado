const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  readCurrencies: () => ipcRenderer.invoke('currency:read'),
  writeCurrencies: (data) => ipcRenderer.invoke('currency:write', data),
  onAddCurrency: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('hotkey:add-currency', listener);
    return () => ipcRenderer.removeListener('hotkey:add-currency', listener);
  },
  readStashState: () => ipcRenderer.invoke('stash:read-state'),
  writeStashState: (state) => ipcRenderer.invoke('stash:write-state', state),
  captureStash: (league) => ipcRenderer.invoke('stash:capture', league),
  onStashCaptureResult: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('stash:capture-result', listener);
    return () => ipcRenderer.removeListener('stash:capture-result', listener);
  },
});