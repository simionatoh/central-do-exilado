import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  ACTIVE_BUILD_GEAR_KEY, COMPARE_BUILD_KEY, MY_GEAR_STORAGE_KEY,
} from '../src/myGearLogic.mjs';
import {
  BUILD_TAB_STORAGE_KEY, SESSION_ONLY_STORAGE_KEYS, purgeSessionOnlyStorage,
} from '../src/sessionReset.mjs';
import { PENDING_CHARACTER_NAME_KEY } from '../src/importSources.mjs';

const require = createRequire(import.meta.url);
const {
  EXPIRY_MS, NEVER_DELETE, cleanupExpiredCaches, isExpired, touchCacheFile,
} = require('../electron/cacheCleanup.js');

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-24T12:00:00.000Z');

function writeAged(file, ageMs, content = 'x') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  const when = new Date(NOW - ageMs);
  fs.utimesSync(file, when, when);
}

test('cache parado ha mais de 3 dias apaga; com menos de 3 dias fica', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'central-limpeza-'));
  writeAged(path.join(dir, 'poe2-tree-cache.json'), 4 * DAY);
  writeAged(path.join(dir, 'poe2-tree-cache.meta.json'), 4 * DAY);
  writeAged(path.join(dir, 'poe2-gear-catalog.json'), 1 * DAY);
  writeAged(path.join(dir, 'poe2-class-art', 'background-druid.webp'), 5 * DAY);
  writeAged(path.join(dir, 'poe2-class-art', 'background-witch.webp'), 2 * DAY);
  writeAged(path.join(dir, 'poe2-gear-images', 'Art__Items__Ring.png'), 10 * DAY);
  writeAged(path.join(dir, 'poe2-gear-images', 'Art__Items__Belt.png'), 0);

  const removed = await cleanupExpiredCaches(dir, NOW);
  assert.equal(removed.length, 4);
  assert.equal(fs.existsSync(path.join(dir, 'poe2-tree-cache.json')), false);
  assert.equal(fs.existsSync(path.join(dir, 'poe2-gear-catalog.json')), true);
  assert.equal(fs.existsSync(path.join(dir, 'poe2-class-art', 'background-witch.webp')), true);
  assert.equal(fs.existsSync(path.join(dir, 'poe2-gear-images', 'Art__Items__Belt.png')), true);
});

test('bau, lucro e dados do usuario nunca sao apagados, nem velhos', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'central-limpeza-'));
  for (const name of NEVER_DELETE) writeAged(path.join(dir, name), 365 * DAY, '{"lucro":123}');
  writeAged(path.join(dir, 'qualquer-outro-arquivo.json'), 365 * DAY);
  const removed = await cleanupExpiredCaches(dir, NOW);
  assert.equal(removed.length, 0);
  for (const name of NEVER_DELETE) {
    assert.equal(fs.readFileSync(path.join(dir, name), 'utf-8'), '{"lucro":123}');
  }
  assert.equal(fs.existsSync(path.join(dir, 'qualquer-outro-arquivo.json')), true);
});

test('usar renova o prazo: touch tira o arquivo da expiracao', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'central-limpeza-'));
  const file = path.join(dir, 'poe2-gear-catalog.json');
  writeAged(file, 4 * DAY);
  assert.equal(isExpired(fs.statSync(file).mtimeMs, NOW), true);
  touchCacheFile(file);
  assert.equal(isExpired(fs.statSync(file).mtimeMs), false);
  const removed = await cleanupExpiredCaches(dir);
  assert.equal(removed.length, 0);
  assert.equal(fs.existsSync(file), true);
  assert.equal(EXPIRY_MS, 3 * DAY);
});

test('reset ao abrir: Builds e Meu equipamento apagam historico antigo', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  // Historico guardado por versoes anteriores das duas abas.
  for (const key of SESSION_ONLY_STORAGE_KEYS) storage.setItem(key, '{"antigo":true}');
  // O que persiste: bau/lucro (arquivos), checklist, liga, idioma, config.
  storage.setItem('central-do-exilado:guia-campanha:v1', '{"ato1":true}');
  storage.setItem('central_liga_atual_conhecida', 'Conquerors of Wraeclast');
  storage.setItem('poe_league', 'Conquerors of Wraeclast');
  storage.setItem('central_idioma', 'pt');
  storage.setItem('central_bau_instrucao_oculta', '1');
  storage.setItem('poe_char', 'SimiHBruxa');

  const removed = purgeSessionOnlyStorage(storage);
  assert.equal(removed, SESSION_ONLY_STORAGE_KEYS.length);
  for (const key of SESSION_ONLY_STORAGE_KEYS) assert.equal(storage.getItem(key), null);
  assert.ok(SESSION_ONLY_STORAGE_KEYS.includes(BUILD_TAB_STORAGE_KEY));
  assert.ok(SESSION_ONLY_STORAGE_KEYS.includes(MY_GEAR_STORAGE_KEY));
  assert.ok(SESSION_ONLY_STORAGE_KEYS.includes(ACTIVE_BUILD_GEAR_KEY));
  assert.ok(SESSION_ONLY_STORAGE_KEYS.includes(COMPARE_BUILD_KEY));
  assert.ok(SESSION_ONLY_STORAGE_KEYS.includes(PENDING_CHARACTER_NAME_KEY));
  // Preservados intactos.
  assert.equal(storage.getItem('central-do-exilado:guia-campanha:v1'), '{"ato1":true}');
  assert.equal(storage.getItem('central_liga_atual_conhecida'), 'Conquerors of Wraeclast');
  assert.equal(storage.getItem('central_idioma'), 'pt');
  assert.equal(storage.getItem('central_bau_instrucao_oculta'), '1');
  assert.equal(storage.getItem('poe_char'), 'SimiHBruxa');
  // Segunda abertura: nada a apagar, sem erro.
  assert.equal(purgeSessionOnlyStorage(storage), 0);
  assert.equal(purgeSessionOnlyStorage(null), 0);
});

test('reset ao abrir: fiacao nas abas, sem escrita em localStorage', () => {
  const appSrc = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf-8');
  assert.match(appSrc, /resetSessionTabs\(localStorage\)/);
  assert.doesNotMatch(appSrc, /setItem\(MY_GEAR_STORAGE_KEY/);
  assert.doesNotMatch(appSrc, /loadMyGear\(localStorage/);
  const buildsSrc = fs.readFileSync(new URL('../src/BuildValidatorTab.jsx', import.meta.url), 'utf-8');
  assert.doesNotMatch(buildsSrc, /localStorage/);
  assert.match(buildsSrc, /buildTabSession\.current = \{/);
  assert.match(buildsSrc, /activeBuildGearSession\.current = \{/);
  const gearSrc = fs.readFileSync(new URL('../src/MyGearTab.jsx', import.meta.url), 'utf-8');
  assert.doesNotMatch(gearSrc, /localStorage\.setItem/);
  assert.match(gearSrc, /myGearTabSession\.current = \{/);
  // Checklist da campanha continua lido (persiste).
  assert.match(gearSrc, /guia-campanha/);
  // E a limpeza de arquivos baixados (3 dias) roda na abertura,
  // assincrona e silenciosa; uso renova o prazo via touch.
  const mainSrc = fs.readFileSync(new URL('../electron/main.js', import.meta.url), 'utf-8');
  assert.match(mainSrc, /setImmediate/);
  assert.match(mainSrc, /cleanupExpiredCaches/);
  const electronBuilds = fs.readFileSync(new URL('../electron/builds.js', import.meta.url), 'utf-8');
  assert.match(electronBuilds, /touchCacheFile\(cachePath\(\)\)/);
  assert.match(electronBuilds, /touchCacheFile\(gearCatalogPath\(\)\)/);
  assert.match(electronBuilds, /touchCacheFile\(file\)/);
});
