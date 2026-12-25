const { contextBridge, ipcRenderer } = require('electron');

// Idioma da interface para o processo principal: a escolha mora no
// localStorage da tela (chave central_idioma, src/i18n.mjs) e o
// Electron nao le localStorage direto. O preload (que roda junto da
// pagina) avisa o main na abertura e a cada troca, para overlay do
// Alt+E/F8 e mensagens de erro do processo principal sairem no idioma
// ativo. Sem aviso (ou qualquer falha), o main assume portugues.
(function reportLanguage() {
  let last = null;
  const send = () => {
    try {
      const lang = window.localStorage.getItem('central_idioma') === 'en' ? 'en' : 'pt';
      if (lang !== last) {
        last = lang;
        ipcRenderer.send('i18n:set-language', lang);
      }
    } catch (e) { /* sem storage: portugues, o padrao do main */ }
  };
  send();
  try { window.addEventListener('central-idioma-mudou', send); } catch (e) { /* polling cobre */ }
  // Rede de seguranca: confere de tempos em tempos (troca feita por
  // qualquer caminho, inclusive antes do listener existir).
  setInterval(send, 500);
})();


contextBridge.exposeInMainWorld('electronAPI', {
  readCurrencies: () => ipcRenderer.invoke('currency:read'),
  writeCurrencies: (data) => ipcRenderer.invoke('currency:write', data),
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
  onWeaponDps: (callback) => {
    const listener = (_, arg) => callback(arg);
    ipcRenderer.on('weapon:dps-item', listener);
    return () => ipcRenderer.removeListener('weapon:dps-item', listener);
  },
  weaponDpsFeedback: (dados) => ipcRenderer.invoke('weapon:dps-feedback', dados),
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