// Atualizacao automatica pelo GitHub Releases
// (SimionatoH/central-do-exilado), via electron-updater.
//
// Regras combinadas com o usuario:
// - So no app instalado (empacotado). Em desenvolvimento, nada tenta
//   atualizar e nada quebra.
// - Ao abrir, verifica em segundo plano, sem travar a abertura. Sem
//   internet ou sem release nova: silencio total, nenhum erro na tela.
// - Achou versao nova: avisa a tela (pop-up discreto) e espera o
//   clique em "Atualizar agora". Nunca baixa nem instala sozinho.
// - Clicou: baixa mostrando progresso; terminou, a pessoa clica em
//   reiniciar e o app conclui sozinho. Dados do usuario (bau, lucro,
//   configuracoes) moram fora do programa e nao sao tocados.
// - As versoes do beta sao pre-releases no GitHub, entao
//   allowPrerelease precisa ficar ligado, senao o app nunca enxerga
//   uma beta nova.

function createUpdaterController({ autoUpdater, isPackaged, send, currentVersion }) {
  let manualCheck = false;
  let checking = false;
  let state = { status: 'idle', version: null, percent: null, currentVersion };

  const emit = (next) => {
    state = { ...state, ...next, currentVersion };
    try { send(state); } catch (e) { /* janela fechando */ }
    return state;
  };

  if (autoUpdater) {
    // Nunca baixar/instalar sem o clique da pessoa.
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.allowPrerelease = true;
    // Canal fixo 'latest': sem isso, versao beta procura beta.yml
    // (que nao publicamos) em vez do latest.yml da Release.
    try { autoUpdater.channel = 'latest'; } catch (e) { /* canal ja definido */ }

    autoUpdater.on('update-available', (info) => {
      checking = false;
      emit({ status: 'available', version: (info && info.version) || null, percent: null });
    });
    autoUpdater.on('update-not-available', () => {
      checking = false;
      emit({ status: 'uptodate', version: null, percent: null });
    });
    autoUpdater.on('download-progress', (progress) => {
      const percent = progress && typeof progress.percent === 'number'
        ? Math.max(0, Math.min(100, Math.round(progress.percent)))
        : null;
      emit({ status: 'downloading', percent });
    });
    autoUpdater.on('update-downloaded', (info) => {
      emit({
        status: 'downloaded',
        version: (info && info.version) || state.version,
        percent: 100,
      });
    });
    autoUpdater.on('error', () => {
      checking = false;
      // Erro na verificacao automatica da abertura (sem internet, sem
      // release ainda): silencio. So quem clicou em "Procurar
      // atualizacao" recebe a resposta discreta na tela.
      if (manualCheck) emit({ status: 'error', percent: null });
      manualCheck = false;
    });
  }

  async function check({ manual = false } = {}) {
    if (!isPackaged || !autoUpdater) {
      return { status: 'dev', version: null, currentVersion };
    }
    if (state.status === 'available' || state.status === 'downloading' || state.status === 'downloaded') {
      // Reemite: quem clicou em "Procurar atualizacao" (ou uma tela
      // que perdeu o evento da abertura) precisa ver o pop-up.
      return emit({});
    }
    if (checking) return { status: 'checking', version: null, currentVersion };
    checking = true;
    manualCheck = !!manual;
    try {
      const result = await autoUpdater.checkForUpdates();
      checking = false;
      const version = result && result.updateInfo && result.updateInfo.version;
      // O evento update-available/not-available ja atualizou o estado;
      // se por algum motivo ele nao veio, responde pelo retorno.
      if (state.status === 'idle' || state.status === 'uptodate' || state.status === 'error') {
        if (version && version !== currentVersion) {
          return emit({ status: 'available', version, percent: null });
        }
        return emit({ status: 'uptodate', version: null, percent: null });
      }
      return state;
    } catch (e) {
      checking = false;
      if (manual) return emit({ status: 'error', percent: null });
      return { status: 'idle', version: null, currentVersion };
    } finally {
      manualCheck = false;
    }
  }

  async function download() {
    if (!isPackaged || !autoUpdater) return { status: 'dev', currentVersion };
    if (state.status !== 'available') return state;
    emit({ status: 'downloading', percent: 0 });
    try {
      await autoUpdater.downloadUpdate();
      return state;
    } catch (e) {
      return emit({ status: 'error', percent: null });
    }
  }

  function restart() {
    if (!isPackaged || !autoUpdater) return { status: 'dev', currentVersion };
    if (state.status !== 'downloaded') return state;
    // Fecha e instala a versao baixada em silencio, reabrindo o app
    // em seguida: a pessoa clicou em reiniciar e nao faz mais nada.
    autoUpdater.quitAndInstall(true, true);
    return state;
  }

  return {
    check,
    download,
    restart,
    getState: () => state,
  };
}

function registerUpdater(ipcMain, getWindow, app) {
  const isPackaged = !!(app && app.isPackaged);
  let autoUpdater = null;
  if (isPackaged) {
    try {
      ({ autoUpdater } = require('electron-updater'));
    } catch (e) {
      autoUpdater = null;
    }
  }
  const controller = createUpdaterController({
    autoUpdater,
    isPackaged,
    currentVersion: app && typeof app.getVersion === 'function' ? app.getVersion() : null,
    send: (state) => {
      const win = typeof getWindow === 'function' ? getWindow() : null;
      if (win && !win.isDestroyed()) win.webContents.send('updater:status', state);
    },
  });

  ipcMain.handle('updater:check', () => controller.check({ manual: true }));
  ipcMain.handle('updater:download', () => controller.download());
  ipcMain.handle('updater:restart', () => controller.restart());
  ipcMain.handle('updater:state', () => controller.getState());

  // Verificacao da abertura: em segundo plano, alguns segundos depois
  // de abrir, sem travar nada e sem erro na tela se nao der.
  if (isPackaged && autoUpdater) {
    const timer = setTimeout(() => {
      controller.check({ manual: false }).catch(() => {});
    }, 4000);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  return controller;
}

module.exports = { createUpdaterController, registerUpdater };
