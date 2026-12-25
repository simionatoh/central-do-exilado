// Bau limpo: sem aba Moedas; historico, leituras salvas e ajuste fino
// atras de icones com tooltip, um painel por vez, Esc fecha.
// Rodar: node tests/stashPanels.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');

// Navegacao sem Moedas e sem render da aba removida.
assert.doesNotMatch(app, /label="Moedas"/);
assert.doesNotMatch(app, /tab === 'currency'/);
assert.doesNotMatch(app, /CurrencyTab/);

// Icones com tooltip/aria-label no mesmo padrao da arvore.
assert.match(app, /tooltip=\{t\('Histórico — registros e movimentações das moedas'/);
assert.match(app, /tooltip=\{t\('Leituras salvas — leituras anteriores do baú'/);
assert.match(app, /tooltip=\{t\('Ajuste fino — só se a leitura vier errada'/);
assert.match(app, /aria-label=\{label\}/);
assert.match(app, /aria-pressed=\{pressed\}/);
assert.match(app, /className="build-tree-tool"/);

// Um painel por vez, clicar de novo fecha, Esc fecha, nao persiste.
assert.match(app, /const \[panel, setPanel\] = useState\(null\)/);
assert.match(app, /cur === name \? null : name/);
assert.match(app, /e\.key === 'Escape'\) setPanel\(null\)/);
assert.doesNotMatch(app, /localStorage[^\n]*panel/);

// Paineis condicionais; historico respeita a liga ativa.
assert.match(app, /panel === 'historico' && \(/);
assert.match(app, /panel === 'leituras' && \(/);
assert.match(app, /panel === 'ajuste' && \(/);
assert.match(app, /\(c\.league \|\| 'Standard'\) === league && matchesSearch/);
assert.match(app, /Desfazer última leitura/);

let server; let StashTab; let helpHelpers;
before(async () => {
  server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' });
  const mod = await server.ssrLoadModule('/src/App.jsx');
  StashTab = mod.StashTab;
  helpHelpers = mod;
});
after(async () => { await server.close(); });

test('tela do Bau em repouso: so liga, ler, tabela e icones', () => {
  const stashState = {
    snapshots: [{ id: 's1', league: 'Standard', timestamp: Date.now(), counts: { 'Chaos Orb': 10 } }],
    pendingReading: null, calibration: { dx: 0, dy: 0, scale: 1 }, league: 'Standard',
  };
  const html = renderToString(React.createElement(StashTab, {
    stashState, league: 'Standard', leagues: ['Standard'], onLeagueChange: () => {},
    message: '', capturing: false, onCapture: () => {}, onConfirmReading: () => {},
    onSaveCalibration: () => {}, onUndoLast: () => {},
    currencies: [{ id: 'c1', type: 'Chaos Orb', amount: 5, league: 'Standard', timestamp: Date.now() }],
    onAdd: () => {}, onDelete: () => {},
  }));
  assert.doesNotMatch(html, /<h2>Baú/); // sem titulo duplicado: a aba ja esta evidenciada
  assert.match(html, /stash-topbar/);
  assert.match(html, /Desfazer última leitura/); // visivel no topo, ao lado do Ler
  assert.match(html, /aria-label="Como ler o baú"/);
  assert.match(html, /Ocultar/); // faixa de instrucao ocultavel
  assert.match(html, /Ler o baú agora/);
  assert.doesNotMatch(html, /Última leitura do baú/); // sem titulo laranja duplicado
  assert.match(html, /last-reading-footer/); // uma so, cinza, no rodape
  assert.doesNotMatch(html, /league-tip/); // tooltip so com hover/foco, nunca preso em repouso
  assert.doesNotMatch(html, /league-hint/);
  assert.match(html, /aria-label="Histórico"/);
  assert.match(html, /aria-label="Leituras salvas"/);
  assert.match(html, /aria-label="Ajuste fino"/);
  // Escondidos em repouso: conteudo dos paineis nao aparece.
  assert.doesNotMatch(html, /Histórico de moedas/);
  assert.doesNotMatch(html, /<h3>Leituras salvas/);
  assert.doesNotMatch(html, /Ajuste fino da leitura/);
  });

const stashProps = (snapshots) => ({
  stashState: { snapshots, pendingReading: null, calibration: { dx: 0, dy: 0, scale: 1 }, league: 'Standard' },
  league: 'Standard', leagues: ['Standard'], onLeagueChange: () => {},
  message: '', capturing: false, onCapture: () => {}, onConfirmReading: () => {},
  onSaveCalibration: () => {}, onUndoLast: () => {}, currencies: [], onAdd: () => {}, onDelete: () => {},
});

test('instrucao oculta persiste e o icone de ajuda reabre', () => {
  const store = new Map();
  const fake = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  assert.equal(helpHelpers.loadStashHelpHidden(fake), false);
  helpHelpers.saveStashHelpHidden(fake, true);
  assert.equal(helpHelpers.loadStashHelpHidden(fake), true);
  // Com a preferencia salva, a faixa nao aparece ao reabrir; o "?" fica.
  globalThis.localStorage = fake;
  try {
    const html = renderToString(React.createElement(StashTab, stashProps([])));
    assert.doesNotMatch(html, /stash-help-text/);
    assert.match(html, /aria-label="Como ler o baú"/);
    assert.match(html, /mostrar a instrução do F7/);
  } finally { delete globalThis.localStorage; }
  helpHelpers.saveStashHelpHidden(fake, false);
  assert.equal(helpHelpers.loadStashHelpHidden(fake), false);
});

test('desfazer desabilitado sem leitura na liga, com explicacao', () => {
  const html = renderToString(React.createElement(StashTab, stashProps([])));
  assert.match(html, /disabled=""[^>]*title="Ainda não há leitura salva nesta liga para desfazer"/);
  const comLeitura = renderToString(React.createElement(StashTab, stashProps([
    { id: 's1', league: 'Standard', timestamp: Date.now(), counts: { 'Chaos Orb': 1 } },
  ])));
  assert.doesNotMatch(comLeitura, /title="Ainda não há leitura salva nesta liga para desfazer"/);
});
