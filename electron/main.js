const { app, BrowserWindow, Menu, globalShortcut, ipcMain, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');

// Nome novo do app, mas a pasta de dados continua a antiga
// (poe-currency-tracker) para nao perder baú, leituras e cache
// de quem ja usava o app com o nome anterior.
app.setPath('userData', path.join(app.getPath('appData'), 'poe-currency-tracker'));
app.setName('Central do Exilado');

const DATA_PATH = path.join(app.getPath('userData'), 'poe-currencies.json');

function createWindow() {
  const win = new BrowserWindow({
    title: 'Central do Exilado',
    // Acompanha o tema do computador: fundo da janela igual ao tema
    // (a tela em si usa prefers-color-scheme nos tokens de cor).
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#121212' : '#f2f3f5',
    icon: path.join(__dirname, '../build/icon.png'),
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  require('./controle').menu(win);
  nativeTheme.on('updated', () => {
    if (!win.isDestroyed()) {
      win.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#121212' : '#f2f3f5');
    }
  });

  // Print da janela liberado: o usuario pode tirar screenshot do app
  // focado/selecionado. Nada de protecao de conteudo bloqueando captura.
  win.setContentProtection(false);

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  return win;
}

function readData() {
  try {
    if (!fs.existsSync(DATA_PATH)) return [];
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));
  } catch (e) {
    return [];
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
}

let mainWindow = null;

app.whenReady().then(() => {
  // Limpeza dos 3 dias: apaga cache baixado parado ha mais de 3 dias
  // (arvore, arte, catalogo, imagens), silencioso e sem travar a
  // abertura. Bau/lucro e dados do usuario nunca entram nisso.
  setImmediate(() => {
    try {
      require('./cacheCleanup')
        .cleanupExpiredCaches(app.getPath('userData'))
        .catch(() => {});
    } catch (e) { /* limpeza nunca impede abrir o app */ }
  });
  // Sem menu padrao do Electron (File/Edit/View/Window em ingles): o
  // app nao usa nenhum item dele.
  Menu.setApplicationMenu(null);
  mainWindow = createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

// Idioma ativo da interface, avisado pelo preload a partir do
// localStorage da tela (ver preload.js). Os modulos do processo
// principal (preco, stash, builds) leem daqui para gerar overlay e
// mensagens no idioma escolhido; padrao portugues.
global.__centralLanguage = 'pt';
ipcMain.on('i18n:set-language', (event, lang) => {
  global.__centralLanguage = lang === 'en' ? 'en' : 'pt';
});

ipcMain.handle('currency:read', () => readData());
ipcMain.handle('currency:write', (event, data) => {
  writeData(data);
  return { success: true };
});
require('./preco').registrarCapturaEquipamento(() => mainWindow, ipcMain);
require('./stash').registerStash(ipcMain, () => mainWindow);
require('./builds').registerBuilds(ipcMain);
require('./currentLeague').registerCurrentLeague(ipcMain);
require('./downloadsWatch').registerDownloadsWatch(ipcMain, () => mainWindow, app);
// Atualizacao automatica pelo GitHub Releases: so no app instalado,
// verifica ao abrir em segundo plano e so baixa/instala com o clique
// da pessoa no pop-up. Em desenvolvimento nao faz nada.
require('./updater').registerUpdater(ipcMain, () => mainWindow, app);
