// Padrao de layout das abas: sem titulo duplicado (o nome ja esta no
// botao laranja da navegacao), descricao de cada aba so no tooltip do
// botao (incluindo Dicas de Farm, desde que o assunto entrou), combo da liga sempre
// primeiro no canto superior esquerdo onde existe e descricao da aba
// em linha cinza discreta.
// Rodar: node tests/layoutTabs.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let server;
let AppModule;
let CampaignGuideTab;
let MyGearTab;

before(async () => {
  server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  AppModule = await server.ssrLoadModule('/src/App.jsx');
  CampaignGuideTab = (await server.ssrLoadModule('/src/CampaignGuideTab.jsx')).default;
  MyGearTab = (await server.ssrLoadModule('/src/MyGearTab.jsx')).default;
});

after(async () => { await server.close(); });

test('nenhuma aba repete o titulo grande dentro da pagina', () => {
  const sources = {
    'src/App.jsx': read('src/App.jsx'),
    'src/BuildValidatorTab.jsx': read('src/BuildValidatorTab.jsx'),
    'src/CampaignGuideTab.jsx': read('src/CampaignGuideTab.jsx'),
    'src/MyGearTab.jsx': read('src/MyGearTab.jsx'),
  };
  for (const [file, src] of Object.entries(sources)) {
    assert.doesNotMatch(src, /<h2>(Visão Geral|Baú|Builds|Guia da Campanha|Dicas de Farm|Configurações)/, file);
    assert.doesNotMatch(src, /<h2>Meu equipamento/, file);
  }
  const campaign = renderToString(React.createElement(CampaignGuideTab));
  assert.doesNotMatch(campaign, /<h2>/);
  assert.match(campaign, /class="tab-description"/);
});

test('tooltip descreve cada aba, incluindo Dicas de Farm', () => {
  const { TAB_DESCRIPTIONS, TabButton } = AppModule;
  assert.deepEqual(
    Object.keys(TAB_DESCRIPTIONS).sort(),
    ['build', 'campaign', 'dashboard', 'farm', 'items', 'settings', 'stash'],
  );
  assert.match(TAB_DESCRIPTIONS.farm, /farms da liga atual/);
  const withTip = renderToString(React.createElement(TabButton, {
    active: true, label: 'Baú', description: TAB_DESCRIPTIONS.stash, onClick: () => {},
  }));
  assert.match(withTip, /role="tooltip"/);
  assert.match(withTip, /Leia seu baú com F7/);
  const farm = renderToString(React.createElement(TabButton, {
    active: false, label: 'Dicas de Farm', description: TAB_DESCRIPTIONS.farm, onClick: () => {},
  }));
  assert.match(farm, /role="tooltip"/);
  const app = read('src/App.jsx');
  assert.match(app, /label=\{t\('Dicas de Farm', 'Farm Tips'\)\}/);
});

test('combo da liga e o primeiro elemento do topo onde existe', () => {
  const app = read('src/App.jsx');
  // Visao Geral, relatorio, Bau e Configuracoes: tab-topbar/stash-topbar
  // abre com LeagueSelect, antes de qualquer botao da aba.
  const topbars = app.match(/<div className="(?:tab-topbar|stash-topbar)">\s*<LeagueSelect/g) || [];
  assert.equal(topbars.length, 4);
  // Visao Geral minimalista: combo + Relatorio detalhado no mesmo
  // padrao verde do botao Ler o bau agora, na mesma barra.
  assert.match(app, /<button className="btn-add stash-top-btn" onClick=\{\(\) => setView\('relatorio'\)\}>\s*\{t\('Relatório detalhado', 'Detailed report'\)\}/);
  assert.doesNotMatch(app, /dashboard-report-btn/);
  // Meu equipamento: combo primeiro; Guia e Builds sem combo.
  const gear = read('src/MyGearTab.jsx');
  assert.match(gear, /<div className="tab-topbar">\{leaguePicker\}<\/div>/);
  assert.doesNotMatch(read('src/CampaignGuideTab.jsx'), /LeagueSelect/);
  assert.doesNotMatch(read('src/BuildValidatorTab.jsx'), /LeagueSelect/);
});

test('descricao de Builds e das outras abas em cinza discreto', () => {
  const build = read('src/BuildValidatorTab.jsx');
  assert.match(build, /<p className="tab-description">/);
  assert.doesNotMatch(build, /build-intro/);
  const css = read('src/styles.css');
  assert.match(css, /\.tab-description \{[^}]*color: var\(--muted\); font-size: 12\.5px;/);
  assert.match(css, /\.tab-tip \{[^}]*max-width: min\(260px, calc\(100vw - 24px\)\)/);
  assert.match(css, /\.tab-btn-wrap:hover \.tab-tip/);
  assert.match(css, /\.tab-btn-wrap:has\(\.tab-btn:focus-visible\) \.tab-tip/);
});

test('progresso por clique: proximo notavel clicavel e desfazer', () => {
  const build = read('src/BuildValidatorTab.jsx');
  // Clique na arvore no proximo notavel avanca; notavel do guia a
  // frente avanca seguindo o guia; outros nos so detalhes.
  assert.match(build, /progressToGuideNode\(filled, nodeId\)/);
  assert.match(build, /takeGuideNode\(node\.skill\)/);
  assert.match(build, /String\(node\.skill\) === String\(nextNotable\.nodeId\)/);
  assert.match(build, /takeNextNotable\(\)/);
  // Legenda e painel tambem clicaveis, com dica discreta e desfazer.
  assert.match(build, /onNextNotableClick=\{nextNotable \? takeNextNotable : null\}/);
  assert.match(build, /Pegou no jogo\? Clique no ponto/);
  assert.match(build, /Desfazer último ponto/);
  // Importada entra no mesmo padrao: proximo notavel da progressao
  // do guia; so-guia (sem arvore) continua sem destaque.
  assert.match(build, /const nextNotable = importedActive/);
  assert.match(build, /importedNextNotable/);
  // Estado persistido junto do resto da aba.
  assert.match(build, /bonusPoints, progressStack,/);
});

test('ordem das abas e Configuracoes como engrenagem', () => {
  const app = read('src/App.jsx');
  const labels = [...app.matchAll(/<TabButton[^>]*label=\{t\('([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(labels, [
    'Visão Geral', 'Baú', 'Dicas de Farm', 'Builds',
    'Meu equipamento', 'Guia da Campanha',
  ]);
  // Sem botao grande de Configuracoes: engrenagem ao lado da legenda
  // de atalhos, com tooltip, aria-label e estado ativo.
  assert.doesNotMatch(app, /<TabButton[^>]*label="Configurações"/);
  assert.match(app, /className="app-header-side">[\s\S]*?hotkey-hint[\s\S]*?settings-gear/);
  assert.match(app, /aria-label=\{t\('Configurações', 'Settings'\)\}/);
  assert.match(app, /build-tree-tool-tip" role="tooltip">\{t\('Configurações', 'Settings'\)\}/);
  assert.match(app, /tab === 'settings' \? 'active' : ''/);
  assert.match(app, /onClick=\{\(\) => setTab\('settings'\)\}/);
  const css = read('src/styles.css');
  assert.match(css, /\.settings-gear\.active \{[^}]*background: var\(--accent-strong\)/);
});

test('aba Builds: nome novo nas referencias visiveis', () => {
  const app = read('src/App.jsx');
  assert.match(app, /label=\{t\('Builds', 'Builds'\)\}/);
  assert.doesNotMatch(app, /Validador de Builds/);
  const gear = read('src/MyGearTab.jsx');
  assert.match(gear, /build selecionada em Builds/);
  assert.match(gear, /Comparar com a build da aba Builds/);
  assert.match(gear, /Análise da sua build/);
  assert.doesNotMatch(gear, /Validador de Builds|selecionada no Validador|comparar com a build do Validador|informado no Validador|mexer no Validador/);
});

test('barrinha de nivel embaixo da arvore, sem duplicar', () => {
  const build = read('src/BuildValidatorTab.jsx');
  // Uma barrinha so na tela (nivel na referencia, progressao na
  // importada): duas variantes da mesma variavel, um unico lugar.
  assert.equal([...build.matchAll(/build-level-slider/g)].length, 2);
  assert.equal([...build.matchAll(/arraste para ver a árvore preencher/g)].length, 1);
  // So junto da arvore: renderiza logo depois do canvas (embaixo do
  // mapa, fora dele, mesma janela — vale na tela cheia, que e a mesma
  // secao). Sem arvore na tela (formulario inicial, so-guia), nada de
  // barrinha: fica so o campo de nivel do formulario.
  assert.match(build, /const showTreeSection = !!\(treeData && hasTreeContent\)/);
  assert.doesNotMatch(build, /\{!showTreeSection && levelSlider\}/);
  assert.equal([...build.matchAll(/\{levelSlider\}/g)].length, 1);
  assert.match(build, /<\/div>\s*\{levelSlider\}\s*\{selectedNode && \(/);
  // Mesmo comportamento de antes: arrastar muda o nivel, zera o ajuste
  // de progresso e volta ao modo manual (re-preenche na hora).
  assert.match(build, /onChange=\{\(e\) => \{ setLevel\(Number\(e\.target\.value\)\); resetProgress\(\); setMode\('manual'\); \}\}/);
  // Importada ganha barrinha de progressao (mesmo padrao manipulavel
  // das referencias), nao foto estatica da build completa.
  assert.match(build, /const levelSlider = importedActive && progression \? \(/);
  assert.match(build, /arraste para ir e voltar pela progressão da build/);
  assert.match(build, /progressionNextNotable\(progression, progressionStep, treeIndex\)/);
  assert.match(build, /undoImportedProgress/);
  const css = read('src/styles.css');
  assert.match(css, /\.build-level-slider \{[^}]*flex: none/);
});
