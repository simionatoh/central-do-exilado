// Atualizacao automatica pelo GitHub Releases: so no app instalado,
// nunca baixa/instala sem clique, silencio na abertura sem internet
// ou sem release, e pre-release (beta) enxergada.
// Rodar: node tests/updater.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);
const { createUpdaterController } = require('../electron/updater.js');
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');

function fakeAutoUpdater({ availableVersion = null, failCheck = false } = {}) {
  const au = new EventEmitter();
  au.checkForUpdates = async () => {
    if (failCheck) throw new Error('sem internet');
    if (availableVersion) {
      au.emit('update-available', { version: availableVersion });
      return { updateInfo: { version: availableVersion } };
    }
    au.emit('update-not-available', { version: '0.1.0-beta.2' });
    return { updateInfo: { version: '0.1.0-beta.2' } };
  };
  au.downloadUpdate = async () => {
    au.emit('download-progress', { percent: 42.6 });
    au.emit('update-downloaded', { version: availableVersion });
    return [];
  };
  au.quitAndInstall = (...args) => { au.quitArgs = args; };
  return au;
}

test('configuracao: nunca baixa sozinho e enxerga pre-release (beta)', () => {
  const au = fakeAutoUpdater();
  createUpdaterController({ autoUpdater: au, isPackaged: true, send: () => {}, currentVersion: '0.1.0-beta.2' });
  assert.equal(au.autoDownload, false);
  assert.equal(au.autoInstallOnAppQuit, false);
  assert.equal(au.allowPrerelease, true);
});

test('desenvolvimento: nao tenta atualizar nem quebra', async () => {
  const sent = [];
  const controller = createUpdaterController({
    autoUpdater: null, isPackaged: false, send: (s) => sent.push(s), currentVersion: '0.1.0-beta.2',
  });
  assert.equal((await controller.check({ manual: true })).status, 'dev');
  assert.equal((await controller.download()).status, 'dev');
  assert.equal(controller.restart().status, 'dev');
  assert.equal(sent.length, 0);
});

test('abertura sem internet: silencio total, nenhum estado de erro', async () => {
  const sent = [];
  const au = fakeAutoUpdater({ failCheck: true });
  const controller = createUpdaterController({
    autoUpdater: au, isPackaged: true, send: (s) => sent.push(s), currentVersion: '0.1.0-beta.2',
  });
  const result = await controller.check({ manual: false });
  assert.equal(result.status, 'idle');
  assert.equal(sent.filter((s) => s.status === 'error').length, 0);
  // Erro assincrono do electron-updater na abertura tambem cala.
  au.emit('error', new Error('offline'));
  assert.equal(sent.filter((s) => s.status === 'error').length, 0);
});

test('procura manual sem versao nova: ja esta na mais nova', async () => {
  const controller = createUpdaterController({
    autoUpdater: fakeAutoUpdater(), isPackaged: true, send: () => {}, currentVersion: '0.1.0-beta.2',
  });
  const result = await controller.check({ manual: true });
  assert.equal(result.status, 'uptodate');
  assert.equal(result.currentVersion, '0.1.0-beta.2');
});

test('procura manual com erro: resposta discreta de erro', async () => {
  const controller = createUpdaterController({
    autoUpdater: fakeAutoUpdater({ failCheck: true }), isPackaged: true,
    send: () => {}, currentVersion: '0.1.0-beta.2',
  });
  assert.equal((await controller.check({ manual: true })).status, 'error');
});

test('versao nova: avisa, espera clique, baixa com progresso e reinicia', async () => {
  const sent = [];
  const au = fakeAutoUpdater({ availableVersion: '0.1.0-beta.3' });
  const controller = createUpdaterController({
    autoUpdater: au, isPackaged: true, send: (s) => sent.push(s), currentVersion: '0.1.0-beta.2',
  });
  const found = await controller.check({ manual: false });
  assert.equal(found.status, 'available');
  assert.equal(found.version, '0.1.0-beta.3');
  // Sem clique, nada baixou: nenhum estado de download ainda.
  assert.equal(sent.filter((s) => s.status === 'downloading').length, 0);
  // Reiniciar antes de baixar nao faz nada.
  controller.restart();
  assert.equal(au.quitArgs, undefined);

  const done = await controller.download();
  assert.equal(done.status, 'downloaded');
  assert.equal(done.version, '0.1.0-beta.3');
  assert.ok(sent.some((s) => s.status === 'downloading' && s.percent === 43));

  controller.restart();
  assert.deepEqual(au.quitArgs, [true, true]);
});

test('publish aponta para SimionatoH/central-do-exilado, sem placeholder', () => {
  const yml = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  assert.match(yml, /provider: github/);
  assert.match(yml, /owner: SimionatoH/);
  assert.match(yml, /repo: central-do-exilado/);
  assert.doesNotMatch(yml, /SEU-USUARIO/);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies['electron-updater'], 'electron-updater precisa estar nas dependencias');
});

test('busca manual com atualizacao ja achada reemite o aviso (pop-up)', async () => {
  const sent = [];
  const au = fakeAutoUpdater({ availableVersion: '0.1.0-beta.4' });
  const controller = createUpdaterController({
    autoUpdater: au, isPackaged: true, send: (s) => sent.push(s), currentVersion: '0.1.0-beta.3',
  });
  await controller.check({ manual: false });
  const before = sent.length;
  const result = await controller.check({ manual: true });
  assert.equal(result.status, 'available');
  assert.ok(sent.length > before, 'manual reemite available para a tela mostrar o pop-up');
  assert.equal(sent[sent.length - 1].status, 'available');
  assert.equal(au.channel, 'latest');
});

test('tela busca estado ao montar e aviso e overlay fixo visivel', () => {
  const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  assert.match(app, /getUpdateState\(\)/);
  assert.match(css, /\.update-notice \{\s*\n\s*position: fixed;/);
  assert.match(css, /\.settings-char-label \{[^}]*gap: 14px/);
});
