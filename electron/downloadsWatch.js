// Vigia opcional da pasta Downloads: reconhece build recem-baixada.
//
// So liga com consentimento explicito (interruptor em Configuracoes,
// desligado por padrao — quem decide e a tela; aqui so executa).
// Reconhece SO o padrao que o "Export Planner" dos guias gera:
// arquivo .build solto, ou .zip com nome de build/guia/planner
// (ex.: Raxx_s_1.0_Plant_Oracle_Druid_Leveling_Build_Guide.zip).
// Nenhum outro arquivo e lido: nome fora do padrao nem abre.
// Arquivo parcial de download (.crdownload/.part) e ignorado, e o
// aviso so sai depois que o tamanho para de crescer (download
// terminou). Nada e importado aqui: o processo principal so avisa
// a tela, que mostra um clique para importar — nunca substitui a
// build que a pessoa esta vendo sem ela confirmar.
const fs = require('fs');
const path = require('path');

const MAX_BYTES = 16 * 1024 * 1024;

function isBuildDownloadName(name) {
  const base = path.basename(String(name || ''));
  if (!base || base.startsWith('.')) return false;
  if (/\.(crdownload|part|partial|tmp)$/i.test(base)) return false;
  if (/\.build$/i.test(base)) return true;
  if (/\.zip$/i.test(base)) return /(build|guide|planner)/i.test(base);
  return false;
}

// Espera o arquivo parar de crescer (download concluido) antes de
// ler: tamanho igual em duas leituras seguidas.
async function readWhenStable(filePath, fsImpl = fs, delayMs = 400) {
  let lastSize = -1;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    let stat;
    try { stat = fsImpl.statSync(filePath); } catch (e) { return null; }
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_BYTES) return null;
    if (stat.size === lastSize) {
      try { return fsImpl.readFileSync(filePath); } catch (e) { return null; }
    }
    lastSize = stat.size;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return null;
}

function createDownloadsWatcher({ dir, onDetected, fsImpl = fs, delayMs = 400 }) {
  let watcher = null;
  const seen = new Map(); // nome -> mtimeMs ja conhecido/avisa­do
  const pending = new Set();

  function snapshotExisting() {
    try {
      for (const name of fsImpl.readdirSync(dir)) {
        try { seen.set(name, fsImpl.statSync(path.join(dir, name)).mtimeMs); } catch (e) { /* some */ }
      }
    } catch (e) { /* pasta inexistente: vigia falha em silencio */ }
  }

  async function check(name) {
    if (!name || !isBuildDownloadName(name) || pending.has(name)) return;
    const filePath = path.join(dir, name);
    let stat;
    try { stat = fsImpl.statSync(filePath); } catch (e) { return; }
    if (!stat.isFile()) return;
    if (seen.get(name) === stat.mtimeMs) return; // ja existia / ja avisado
    pending.add(name);
    try {
      const data = await readWhenStable(filePath, fsImpl, delayMs);
      if (!data) return;
      try { seen.set(name, fsImpl.statSync(filePath).mtimeMs); } catch (e) { seen.set(name, stat.mtimeMs); }
      onDetected({ name, data: new Uint8Array(data) });
    } finally {
      pending.delete(name);
    }
  }

  return {
    start() {
      if (watcher) return true;
      snapshotExisting();
      try {
        watcher = fsImpl.watch(dir, (eventType, filename) => {
          if (filename) check(String(filename));
        });
      } catch (e) {
        watcher = null;
        return false;
      }
      if (watcher && typeof watcher.on === 'function') watcher.on('error', () => {});
      return true;
    },
    stop() {
      if (watcher) { try { watcher.close(); } catch (e) { /* ja fechado */ } }
      watcher = null;
    },
    isWatching: () => !!watcher,
    // Para teste: mesmo caminho do evento do fs.watch.
    check,
  };
}

function registerDownloadsWatch(ipcMain, getWindow, app) {
  let watcher = null;
  ipcMain.handle('downloads:set-watch', (event, enabled) => {
    if (!enabled) {
      if (watcher) watcher.stop();
      watcher = null;
      return { watching: false };
    }
    if (watcher && watcher.isWatching()) return { watching: true };
    let dir = null;
    try { dir = app.getPath('downloads'); } catch (e) { dir = null; }
    if (!dir) return { watching: false };
    watcher = createDownloadsWatcher({
      dir,
      onDetected: ({ name, data }) => {
        const win = getWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send('downloads:build-file', { name, data });
        }
      },
    });
    return { watching: watcher.start() };
  });
}

module.exports = { isBuildDownloadName, readWhenStable, createDownloadsWatcher, registerDownloadsWatch };
