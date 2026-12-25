// Fontes/referencias atras de botao discreto: nada de lista de links
// jogada na tela em repouso, mas o credito continua a um clique.
// Rodar: node tests/sourcesToggle.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let server;
let CampaignGuideTab;
let SourcesToggle;

before(async () => {
  server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  CampaignGuideTab = (await server.ssrLoadModule('/src/CampaignGuideTab.jsx')).default;
  SourcesToggle = (await server.ssrLoadModule('/src/SourcesToggle.jsx')).default;
});

after(async () => { await server.close(); });

test('botao de fontes comeca fechado e nao renderiza a lista', () => {
  const html = renderToString(React.createElement(
    SourcesToggle, null, React.createElement('p', null, 'CREDITO-SECRETO'),
  ));
  assert.match(html, /Fontes/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Fontes e referências/);
  assert.doesNotMatch(html, /CREDITO-SECRETO/);
});

test('guia da campanha em repouso nao mostra links de fontes', () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const html = renderToString(React.createElement(CampaignGuideTab));
  assert.match(html, /Fontes/);
  assert.doesNotMatch(html, /campaign-sources/);
  assert.doesNotMatch(html, /poe2wiki|pathofexile\.com\/forum/);
});

test('atribuicoes continuam no codigo, dentro do painel de fontes', () => {
  const read = (file) => fs.readFileSync(path.join(root, 'src', file), 'utf8');
  for (const [file, credit] of [
    ['CampaignGuideTab.jsx', /não afiliado à Grinding Gear Games/],
    ['BuildValidatorTab.jsx', /Grinding Gear Games \(poe2-skilltree-export\)/],
    ['GearPanel.jsx', /catálogo público RePoE/],
    ['MyGearTab.jsx', /catálogo público RePoE/],
  ]) {
    const jsx = read(file);
    assert.match(jsx, /SourcesToggle/, file);
    assert.match(jsx, credit, file);
    assert.ok(jsx.indexOf('<SourcesToggle') < jsx.search(credit), `${file}: credito fora do painel`);
  }
  // Lista de builds de referencia do Validador tambem atras do botao.
  assert.match(read('BuildValidatorTab.jsx'), /SourcesToggle label=\{t\(`Builds de referência usadas/);
});

test('limpeza fina: hint da liga e tooltip, ultima leitura so no rodape', () => {
  const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  assert.match(app, /build-tree-tool-tip league-tip/);
  assert.doesNotMatch(app, /league-hint/);
  assert.match(css, /\.league-select-wrap\.tip-visible \.league-tip/);
  assert.doesNotMatch(css, /\.league-select-wrap:hover \.league-tip/);
  assert.doesNotMatch(app, /Última leitura do baú/);
  assert.doesNotMatch(app, /Lucro do baú na liga/);
  // Uma linha de ultima leitura no Bau e uma na Visao Geral, ambas rodape.
  assert.equal((app.match(/last-reading-footer/g) || []).length, 2);
});

test('card/painel da build sugerida sem fonte jogada, so botao Fontes', () => {
  const jsx = fs.readFileSync(path.join(root, 'src', 'BuildValidatorTab.jsx'), 'utf8');
  // Nenhuma linha "Fonte: ..." em laranja no card nem no painel.
  assert.doesNotMatch(jsx, /Fonte: \{/);
  assert.doesNotMatch(jsx, /> Fonte: </);
  // Card de sugestao e painel aplicado: fonte atras do SourcesToggle.
  const card = jsx.slice(jsx.indexOf('const suggestionCard'), jsx.indexOf('const detectedInput'));
  assert.match(card, /<SourcesToggle>/);
  assert.match(card, /referenceItem\(ref\)/);
  const panel = jsx.slice(jsx.indexOf('Build sugerida aplicada'), jsx.indexOf('Seu próximo passo'));
  assert.match(panel, /<SourcesToggle>/);
  assert.match(panel, /referenceItem\(selectedReference\)/);
  // Credito completo atras do botao: autor, link, codigo publico, patch.
  assert.match(jsx, /Código PoB público:/);
  assert.match(jsx, /ref\.pobUrl/);
  assert.match(jsx, /Build selecionada/);
});
