// Importacao de builds por origem: deteccao de link/codigo e resolucao
// direta dos links de compartilhamento PoB (pobb.in, Maxroll, poe.ninja)
// com fetch simulado — sem rede no teste. Guia (Mobalytics/Maxroll/
// poe.ninja) nunca e buscado: vira fluxo guiado.
// Rodar: node tests/importSources.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  IMPORT_SOURCES,
  clearPendingCharacterName,
  detectImportSource,
  pendingCharacterName,
  rememberPendingCharacterName,
  unsupportedLinkMessage,
} from '../src/importSources.mjs';

const require = createRequire(import.meta.url);
const { shareLinkRawUrls, fetchPobLink } = require('../electron/builds.js');

test('lista de origens cobre PoB, pobb.in, Maxroll, poe.ninja e Mobalytics', () => {
  assert.deepEqual(
    IMPORT_SOURCES.map((s) => s.id),
    ['pob', 'pobb', 'maxroll', 'poeninja', 'mobalytics', 'arquivo'],
  );
});

test('codigo e XML do PoB sao reconhecidos como codigo', () => {
  assert.equal(detectImportSource('eNrtPV13m8iSz6NfwfGeuy9xErr5zmbuHvkznrFjx3KSO_Myp4FGYozAAWRHc8').kind, 'code');
  assert.equal(detectImportSource('<PathOfBuilding>...</PathOfBuilding>').kind, 'xml');
  assert.equal(detectImportSource('   ').kind, 'empty');
});

test('links de compartilhamento PoB importam direto', () => {
  const cases = [
    ['https://pobb.in/AGt6suQIfmrN', 'pobb'],
    ['pobb.in/AGt6suQIfmrN', 'pobb'],
    ['https://www.pobb.in/u/alguem/abc123?x=1', 'pobb'],
    ['https://maxroll.gg/poe2/pob/s1ady102', 'maxroll'],
    ['maxroll.gg/poe2/pob/s1ady102', 'maxroll'],
    ['https://poe.ninja/poe2/pob/1f91e', 'poeninja'],
    ['https://poe2.ninja/pob/23b', 'poeninja'],
    ['https://www.poe.ninja/poe2/pob/1f91e?foo=bar', 'poeninja'],
  ];
  for (const [link, site] of cases) {
    const detected = detectImportSource(link);
    assert.equal(detected.kind, 'link', link);
    assert.equal(detected.site, site, link);
    assert.equal(detected.direct, true, link);
  }
});

test('links de guia/planner/personagem viram fluxo guiado com instrucoes', () => {
  const cases = [
    ['https://mobalytics.gg/poe-2/builds/plant-oracle-druid-leveling-build-guide?weaponSet=set1', 'mobalytics'],
    ['https://mobalytics.gg/poe-2/profile/alguem/builds/88c637cd-73ed-4163-9d82-a25f73c66484', 'mobalytics'],
    ['https://maxroll.gg/poe2/build-guides/walking-calamity-shaman', 'maxroll'],
    ['https://maxroll.gg/poe2/planner/8v6xw0li', 'maxroll'],
    ['https://poe.ninja/poe2/profile/alguem-1234/character/MeuPersonagem', 'poeninja'],
    ['https://poe.ninja/poe2/builds/conquerors', 'poeninja'],
  ];
  for (const [link, site] of cases) {
    const detected = detectImportSource(link);
    assert.equal(detected.kind, 'link', link);
    assert.equal(detected.site, site, link);
    assert.equal(detected.direct, false, link);
    assert.ok(Array.isArray(detected.instructions) && detected.instructions.length >= 3, link);
    assert.match(detected.instructions.join(' '), /cole/i, link);
  }
  // Mobalytics: instrucao aponta a caixa Build Planner Export / Copy Code.
  const moba = detectImportSource('https://mobalytics.gg/poe-2/builds/x');
  assert.match(moba.instructions.join(' '), /Build Planner Export/);
  assert.match(moba.instructions.join(' '), /Copy Code/);
  // Guia sem Copy Code: instrucao cobre o Export Planner + arquivo.
  assert.match(moba.instructions.join(' '), /Export Planner/);
  assert.match(moba.instructions.join(' '), /Importar arquivo baixado/);
  // poe.ninja personagem: instrucao aponta Copy PoB Code.
  const ninja = detectImportSource('https://poe.ninja/poe2/profile/a/character/b');
  assert.match(ninja.instructions.join(' '), /Copy PoB Code/);
  assert.equal(ninja.characterName, 'b');
  assert.equal(
    detectImportSource('https://poe.ninja/poe2/profile/alguem-1234/character/MeuPersonagem').characterName,
    'MeuPersonagem',
  );
});

test('host desconhecido e subdominio falso nao sao aceitos', () => {
  for (const link of [
    'https://exemplo.com/build/123',
    'https://maxroll.gg.evil.com/poe2/pob/abc',
    'https://evil-maxroll.gg/poe2/pob/abc',
    'https://poe.ninja.evil.com/poe2/pob/abc',
    'https://mobalytics.gg.evil.com/poe-2/builds/x',
    'https://pobb.in.evil.com/abc',
  ]) {
    assert.equal(detectImportSource(link).kind, 'unsupported', link);
  }
  assert.match(unsupportedLinkMessage(), /Mobalytics/);
});

test('rotas cruas publicas de Maxroll e poe.ninja', () => {
  assert.deepEqual(
    shareLinkRawUrls('https://maxroll.gg/poe2/pob/s1ady102').urls,
    ['https://maxroll.gg/poe2/api/pob/s1ady102'],
  );
  assert.deepEqual(
    shareLinkRawUrls('https://poe.ninja/poe2/pob/1f91e').urls,
    ['https://poe.ninja/poe2/pob/raw/1f91e'],
  );
  assert.deepEqual(
    shareLinkRawUrls('https://poe2.ninja/pob/23b').urls,
    ['https://poe.ninja/poe2/pob/raw/23b'],
  );
  // Guia/personagem nao tem rota crua: nunca buscado.
  assert.equal(shareLinkRawUrls('https://maxroll.gg/poe2/planner/8v6xw0li'), null);
  assert.equal(shareLinkRawUrls('https://poe.ninja/poe2/profile/a/character/b'), null);
  assert.equal(shareLinkRawUrls('https://mobalytics.gg/poe-2/builds/x'), null);
  assert.equal(shareLinkRawUrls('http://maxroll.gg/poe2/pob/s1ady102'), null);
});

test('fetchPobLink resolve Maxroll e poe.ninja com fixture (sem rede)', async () => {
  const code = 'eNrt' + 'A'.repeat(200);
  const seen = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    seen.push({ url: String(url), ua: options.headers['User-Agent'] });
    return {
      ok: true,
      status: 200,
      url: String(url),
      text: async () => code,
      body: null,
      arrayBuffer: async () => new TextEncoder().encode(code).buffer,
    };
  };
  try {
    assert.deepEqual(await fetchPobLink('https://maxroll.gg/poe2/pob/s1ady102'), { code });
    assert.deepEqual(await fetchPobLink('https://poe.ninja/poe2/pob/1f91e'), { code });
    assert.deepEqual(seen.map((s) => s.url), [
      'https://maxroll.gg/poe2/api/pob/s1ady102',
      'https://poe.ninja/poe2/pob/raw/1f91e',
    ]);
    assert.match(seen[0].ua, /central-do-exilado/);
    // Link de guia nao dispara busca nenhuma.
    const guide = await fetchPobLink('https://mobalytics.gg/poe-2/builds/x');
    assert.match(guide.error, /Link inválido/);
    assert.equal(seen.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchPobLink recusa redirect para host fora da allowlist', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    url: 'https://evil.example/code',
    text: async () => 'eNrt' + 'A'.repeat(200),
    body: null,
    arrayBuffer: async () => new TextEncoder().encode('eNrt' + 'A'.repeat(200)).buffer,
  });
  try {
    const res = await fetchPobLink('https://maxroll.gg/poe2/pob/s1ady102');
    assert.match(res.error, /Maxroll/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('colar no passo do guia: codigo/link direto importa, guia/desconhecido explica', async () => {
  const { pastedImportAction } = await import('../src/importSources.mjs');
  // Codigo e links diretos: colar ja importa, sem segundo clique.
  assert.equal(pastedImportAction('eNrtPV13m8iSz6NfwfGeuy9xErr5zmbuHvkznrFjx3KSO_Myp4FGYozAAWRHc8').action, 'import');
  assert.equal(pastedImportAction('https://pobb.in/82WBM5QeBk6J').action, 'import');
  assert.equal(pastedImportAction('https://maxroll.gg/poe2/pob/s1ady102').action, 'import');
  assert.equal(pastedImportAction('https://poe.ninja/poe2/pob/1f91e').action, 'import');
  // Pagina do guia nao e lida pelo app: passo explica o que copiar.
  const guide = pastedImportAction('https://mobalytics.gg/poe-2/builds/plant-oracle');
  assert.equal(guide.action, 'guide-link');
  assert.equal(guide.detected.label, 'Mobalytics');
  assert.equal(pastedImportAction('https://maxroll.gg/poe2/build-guides/x').action, 'guide-link');
  // Desconhecido e vazio nao importam.
  assert.equal(pastedImportAction('https://exemplo.com/build/1').action, 'unsupported');
  assert.equal(pastedImportAction('   ').action, 'empty');
});

test('nome do link do poe.ninja sobrevive ate o codigo entrar', () => {
  const detected = detectImportSource(
    'https://poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa',
  );
  assert.equal(detected.characterName, 'SimiHBruxa');
  assert.equal(rememberPendingCharacterName(detected), 'SimiHBruxa');
  // Codigo colado em seguida nao traz nome: o pendente preenche.
  assert.equal(pendingCharacterName(), 'SimiHBruxa');
  clearPendingCharacterName();
  assert.equal(pendingCharacterName(), null);
  // Link sem nome nao guarda nada.
  assert.equal(rememberPendingCharacterName(detectImportSource('https://poe.ninja/poe2/pob/abc')), null);
});

test('nome do personagem nos dois formatos reais de link do poe.ninja', () => {
  // profile/<conta>/character/<nome> e profile/<conta>/<liga>/character/<nome>
  assert.equal(
    detectImportSource('https://poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa').characterName,
    'SimiHBruxa',
  );
  assert.equal(
    detectImportSource('https://poe.ninja/poe2/profile/ArkHadraniel-1759/conquerors/character/SimiHBruxa').characterName,
    'SimiHBruxa',
  );
  // builds/<liga>/character/<conta>/<nome>: apos "character" vem a
  // conta; o nome e o segmento seguinte (era o furo do nome nao vir).
  assert.equal(
    detectImportSource('https://poe.ninja/poe2/builds/conquerors/character/ArkHadraniel-1759/SimiHBruxa').characterName,
    'SimiHBruxa',
  );
  // Fluxo inteiro: colar o link builds guarda o nome; codigo sem nome
  // colado em seguida usa o pendente.
  const detected = detectImportSource(
    'https://poe.ninja/poe2/builds/conquerors/character/ArkHadraniel-1759/SimiHBruxa',
  );
  assert.equal(rememberPendingCharacterName(detected), 'SimiHBruxa');
  assert.equal(pendingCharacterName(), 'SimiHBruxa');
});

test('nome do link sobrevive a variacoes reais de colagem', () => {
  const variants = [
    'https://www.poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa/',
    'http://poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa?tab=items',
    'poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa#items',
    'https://poe.ninja/poe2/profile/ArkHadraniel#1759/character/SimiHBruxa',
    'https://poe.ninja/poe2/builds/conquerors-of-wraeclast/character/ArkHadraniel-1759/SimiHBruxa?x=1',
    'olha minha bruxa https://poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa.',
  ];
  for (const variant of variants) {
    assert.equal(detectImportSource(variant).characterName, 'SimiHBruxa', variant);
  }
});
