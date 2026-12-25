// Vigia de Downloads (consentimento em Configuracoes, desligado por
// padrao): so reconhece o padrao do Export Planner, ignora parcial e
// arquivo que ja existia, e avisa sem importar sozinho.
// Rodar: node tests/downloadsWatch.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isBuildDownloadName, createDownloadsWatcher } = require('../electron/downloadsWatch.js');

test('padrao reconhecido: .build e zip de build/guia, nada alem', () => {
  assert.equal(isBuildDownloadName('Act 1 - Plant Oracle.build'), true);
  assert.equal(isBuildDownloadName('Raxx_s_1.0_Plant_Oracle_Druid_Leveling_Build_Guide.zip'), true);
  assert.equal(isBuildDownloadName('minha-build-planner.zip'), true);
  assert.equal(isBuildDownloadName('fotos-da-familia.zip'), false);
  assert.equal(isBuildDownloadName('documento.pdf'), false);
  assert.equal(isBuildDownloadName('build.zip.crdownload'), false);
  assert.equal(isBuildDownloadName('.build'), false);
});

test('vigia avisa arquivo novo do padrao e ignora o resto', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'central-downloads-'));
  try {
    fs.writeFileSync(path.join(dir, 'antiga-build.zip'), 'velha');
    const detected = [];
    const watcher = createDownloadsWatcher({
      dir, delayMs: 10, onDetected: (file) => detected.push(file),
    });
    assert.equal(watcher.start(), true);
    // Ja existia antes de ligar: nao avisa.
    await watcher.check('antiga-build.zip');
    // Fora do padrao: nem le.
    fs.writeFileSync(path.join(dir, 'notas.txt'), 'oi');
    await watcher.check('notas.txt');
    // Novo, no padrao: avisa uma vez, com os bytes.
    fs.writeFileSync(path.join(dir, 'Plant_Build_Guide.zip'), 'conteudo');
    await watcher.check('Plant_Build_Guide.zip');
    await watcher.check('Plant_Build_Guide.zip');
    assert.equal(detected.length, 1);
    assert.equal(detected[0].name, 'Plant_Build_Guide.zip');
    assert.equal(Buffer.from(detected[0].data).toString(), 'conteudo');
    watcher.stop();
    assert.equal(watcher.isWatching(), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
