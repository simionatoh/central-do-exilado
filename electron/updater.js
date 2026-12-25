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
// - NUNCA definir autoUpdater.channel. Com channel = 'latest' e
//   allowPrerelease, o GitHubProvider do electron-updater procura
//   release do canal 'latest', nao acha nenhuma beta na lista e
//   lanca ERR_UPDATER_NO_PUBLISHED_VERSIONS — foi o bug da
//   beta.4/beta.5 (a busca manual dizia "confira sua conexao" com
//   a Release publicada e certinha). Sem channel, ele usa o canal
//   da propria versao (beta), tenta beta.yml e cai para o
//   latest.yml publicado, que e o comportamento que funcionou
//   na beta.2 -> beta.3 -> beta.4.

// Classifica o erro real para a tela dizer a causa de verdade, em
// vez de culpar a conexao sempre. Retorna { errorKind, errorDetail }.
function classifyUpdateError(err) {
  const code = err && err.code ? String(err.code) : '';
  const message = err && err.message ? String(err.message) : '';
  const statusCode = err && typeof err.statusCode === 'number' ? err.statusCode : null;
  if ([
    'ERR_UPDATER_NO_PUBLISHED_VERSIONS',
    'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND',
    'ERR_UPDATER_LATEST_VERSION_NOT_FOUND',
    'ERR_UPDATER_INVALID_RELEASE_FEED',
  ].includes(code)) {
    return { errorKind: 'no-release', errorDetail: code };
  }
  if ([
    'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'ECONNRESET',
    'ECONNREFUSED', 'ERR_INTERNET_DISCONNECTED', 'ERR_NETWORK_CHANGED',
    'ERR_NAME_NOT_RESOLVED', 'ERR_CONNECTION_TIMED_OUT',
  ].includes(code) || /net::|getaddrinfo|socket hang up/i.test(message)) {
    return { errorKind: 'network', errorDetail: code || null };
  }
  if (statusCode) {
    return { errorKind: 'github', errorDetail: String(statusCode) };
  }
  return { errorKind: 'unknown', errorDetail: code || null };
}

function createUpdaterController({ autoUpdater, isPackaged, send, currentVersion }) {
  let manualCheck = false;
  let checking = false;
  let state = {
    status: 'idle', version: null, percent: null, currentVersion,
    errorKind: null, errorDetail: null,
  };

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
    // channel fica SEM definir de proposito (ver comentario no topo).

    autoUpdater.on('update-available', (info) => {
      checking = false;
      emit({
        status: 'available', version: (info && info.version) || null, percent: null,
        errorKind: null, errorDetail: null,
      });
    });
    autoUpdater.on('update-not-available', () => {
      checking = false;
      emit({
        status: 'uptodate', version: null, percent: null,
        errorKind: null, errorDetail: null,
      });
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
    autoUpdater.on('error', (err) => {
      checking = false;
      // Erro na verificacao automatica da abertura (sem internet, sem
      // release ainda): silencio. So quem clicou em "Procurar
      // atualizacao" recebe a resposta discreta na tela — com a
      // causa real classificada, sem culpar a conexao a toa.
      if (manualCheck) emit({ status: 'error', percent: null, ...classifyUpdateError(err) });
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
          return emit({ status: 'available', version, percent: null, errorKind: null, errorDetail: null });
        }
        return emit({ status: 'uptodate', version: null, percent: null, errorKind: null, errorDetail: null });
      }
      return state;
    } catch (e) {
      checking = false;
      if (manual) return emit({ status: 'error', percent: null, ...classifyUpdateError(e) });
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
      return emit({ status: 'error', percent: null, ...classifyUpdateError(e) });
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

module.exports = { createUpdaterController, registerUpdater, classifyUpdateError };
