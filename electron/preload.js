const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  readCurrencies: () => ipcRenderer.invoke('currency:read'),
  writeCurrencies: (data) => ipcRenderer.invoke('currency:write', data),
  onAddCurrency: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('hotkey:add-currency', listener);
    return () => ipcRenderer.removeListener('hotkey:add-currency', listener);
  },
});