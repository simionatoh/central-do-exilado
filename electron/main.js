const { app, BrowserWindow, Menu, globalShortcut, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_PATH = path.join(app.getPath('userData'), 'poe-currencies.json');

function createWindow() {
  const win = new BrowserWindow({
    title: 'Rastreador de Moedas do PoE',
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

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
  // Sem menu padrao do Electron (File/Edit/View/Window em ingles): o
  // app nao usa nenhum item dele.
  Menu.setApplicationMenu(null);
  mainWindow = createWindow();

  // Atalho global para registrar item. Alt+E fica com o verificador de preco (preco.js).
  globalShortcut.register('Alt+Shift+E', () => {
    if (mainWindow) {
      mainWindow.webContents.send('hotkey:add-currency');
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

ipcMain.handle('currency:read', () => readData());
ipcMain.handle('currency:write', (event, data) => {
  writeData(data);
  return { success: true };
});
require('./preco');
require('./stash').registerStash(ipcMain, () => mainWindow);
