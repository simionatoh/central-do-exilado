// Mover dados de uma liga para outra (manual, em Configuracoes) e
// tooltip da combo de liga sumindo com a lista aberta.
// Rodar: node tests/moveLeague.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { CURRENT_LEAGUE, countLeagueData, moveLeagueData } from '../src/leagues.mjs';
import { latestReadingView } from '../src/stashLogic.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const snap = (id, league, ts, exalted) => ({
  id, league, timestamp: ts, counts: { 'Exalted Orb': exalted },
  unread: [], emptySlots: [], diagnostics: {}, detection: { detected: true, score: 0.32 },
});

function sampleData() {
  return {
    stashState: {
      league: 'Standard',
      calibration: { dx: 0, dy: 0, scale: 1 },
      snapshots: [
        snap('s1', 'Standard', '2026-12-24T10:00:00Z', 70),
        snap('s2', 'Standard', '2026-12-24T12:00:00Z', 82),
        snap('h1', 'Hardcore', '2026-12-24T11:00:00Z', 5),
      ],
      pendingReading: {
        league: 'Standard', timestamp: '2026-12-24T13:00:00Z',
        counts: { 'Exalted Orb': 90 }, unread: [], emptySlots: [],
      },
      lastReading: {
        league: 'Standard', timestamp: '2026-12-24T12:00:00Z',
        counts: { 'Exalted Orb': 82 }, unread: [], emptySlots: [],
        diagnostics: {}, detection: null, snapshotId: 's2',
      },
    },
    currencies: [
      { id: 'r1', type: 'Exalted Orb', amount: 12, timestamp: '2026-12-24T12:00:00Z', league: 'Standard', snapshotId: 's2' },
      { id: 'r2', type: 'Chaos Orb', amount: 3, timestamp: '2026-12-24T11:00:00Z', league: 'Hardcore' },
      { id: 'r3', type: 'Divine Orb', amount: 1, timestamp: '2026-12-24T09:00:00Z' }, // sem liga = Standard
    ],
    myGear: {
      Standard: {
        items: { helmet: { name: 'Grim Visage' }, ring1: { name: 'Anel A' } },
        jewels: [{ name: 'Joia A' }], updatedAt: '2026-12-24T12:30:00Z', source: 'captura',
      },
      Hardcore: {
        items: { helmet: { name: 'Capacete HC' } },
        jewels: [], updatedAt: '2026-12-24T11:30:00Z', source: 'captura',
      },
    },
  };
}

test('mover Standard -> Conquerors com destino vazio: tudo passa, origem vazia', () => {
  const data = sampleData();
  const result = moveLeagueData(data, 'Standard', CURRENT_LEAGUE);
  assert.equal(result.ok, true);
  assert.equal(result.activeLeague, CURRENT_LEAGUE);
  assert.equal(result.stashState.league, CURRENT_LEAGUE);
  assert.equal(result.destinationHadData, false);
  assert.deepEqual(result.moved, { snapshots: 2, records: 2, gearItems: 3, pending: 1 });

  const moved = { stashState: result.stashState, currencies: result.currencies, myGear: result.myGear };
  assert.equal(countLeagueData(moved, 'Standard').total, 0);
  assert.equal(countLeagueData(moved, CURRENT_LEAGUE).total, 2 + 2 + 3 + 1);
  // Pendente e ultima leitura acompanham.
  assert.equal(result.stashState.pendingReading.league, CURRENT_LEAGUE);
  assert.equal(result.stashState.lastReading.league, CURRENT_LEAGUE);
  // Tabela do Bau mostra a leitura na liga nova; Standard nao mostra nada.
  assert.equal(latestReadingView(result.stashState, CURRENT_LEAGUE).league, CURRENT_LEAGUE);
  assert.equal(latestReadingView(result.stashState, 'Standard'), null);
  // Equipamento inteiro no destino, origem sem chave.
  assert.equal(result.myGear[CURRENT_LEAGUE].items.helmet.name, 'Grim Visage');
  assert.equal(result.myGear.Standard, undefined);
  // Outra liga intacta e entrada nao mutada.
  assert.equal(result.myGear.Hardcore.items.helmet.name, 'Capacete HC');
  assert.equal(result.currencies.find((c) => c.id === 'r2').league, 'Hardcore');
  assert.equal(data.stashState.snapshots[0].league, 'Standard');
  assert.equal(data.myGear.Standard.items.helmet.name, 'Grim Visage');
});

test('mesclar com destino ocupado: nada se perde, peca do destino prevalece', () => {
  const data = sampleData();
  data.stashState.snapshots.push(snap('c1', CURRENT_LEAGUE, '2026-12-24T11:30:00Z', 40));
  data.currencies.push({ id: 'r4', type: 'Exalted Orb', amount: 2, timestamp: '2026-12-24T11:30:00Z', league: CURRENT_LEAGUE });
  data.myGear[CURRENT_LEAGUE] = {
    items: { helmet: { name: 'Capacete da Conquerors' } },
    jewels: [{ name: 'Joia B' }], updatedAt: '2026-12-24T11:45:00Z', source: 'pob',
  };
  const result = moveLeagueData(data, 'Standard', CURRENT_LEAGUE);
  assert.equal(result.ok, true);
  assert.equal(result.destinationHadData, true);
  // Snapshots do destino em ordem cronologica (s1 10h, c1 11h30, s2 12h).
  const destSnaps = result.stashState.snapshots.filter((s) => s.league === CURRENT_LEAGUE);
  assert.deepEqual(destSnaps.map((s) => s.id), ['s1', 'c1', 's2']);
  assert.equal(result.currencies.filter((c) => c.league === CURRENT_LEAGUE).length, 3);
  // Conflito de slot: fica o do destino; slot vazio completa com o da origem.
  assert.equal(result.myGear[CURRENT_LEAGUE].items.helmet.name, 'Capacete da Conquerors');
  assert.equal(result.myGear[CURRENT_LEAGUE].items.ring1.name, 'Anel A');
  assert.deepEqual(result.myGear[CURRENT_LEAGUE].jewels.map((j) => j.name), ['Joia B', 'Joia A']);
  assert.equal(countLeagueData(
    { stashState: result.stashState, currencies: result.currencies, myGear: result.myGear },
    'Standard',
  ).total, 0);
});

test('origem igual ao destino e bloqueado sem mexer em nada', () => {
  const data = sampleData();
  const result = moveLeagueData(data, 'Standard', 'Standard');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'same-league');
  assert.equal(result.stashState, data.stashState);
  assert.equal(result.currencies, data.currencies);
  assert.equal(result.myGear, data.myGear);
});

test('ultima leitura mais nova do destino continua sendo a mostrada', () => {
  const data = sampleData();
  data.stashState.pendingReading = null;
  data.stashState.snapshots.push(snap('c9', CURRENT_LEAGUE, '2026-12-24T15:00:00Z', 99));
  const result = moveLeagueData(data, 'Standard', CURRENT_LEAGUE);
  assert.equal(result.stashState.lastReading.league, CURRENT_LEAGUE);
  assert.equal(result.stashState.lastReading.snapshotId, 'c9');
  assert.equal(result.stashState.lastReading.counts['Exalted Orb'], 99);
});

// --- interface: tooltip da combo + secao em Configuracoes ---

let server;
let LeagueSelect;
let SettingsTab;

before(async () => {
  server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  const app = await server.ssrLoadModule('/src/App.jsx');
  LeagueSelect = app.LeagueSelect;
  SettingsTab = app.SettingsTab;
});

after(async () => { await server.close(); });

test('tooltip da combo: estado React, some ao abrir/selecionar/sair', async () => {
  const html = renderToString(React.createElement(LeagueSelect, {
    leagues: [], value: 'Standard', onChange: () => {},
    hint: 'Tudo que você ler do baú é salvo nesta liga.',
  }));
  assert.match(html, /Padrão/, 'Standard exibido em portugues');
  assert.doesNotMatch(html, /league-tip/, 'em repouso nao renderiza preso');
  const app = await server.ssrLoadModule('/src/App.jsx');
  let state = app.LEAGUE_TIP_INITIAL;
  state = app.leagueTipReducer(state, 'mouseenter');
  assert.equal(app.leagueTipVisible(state), true);
  state = app.leagueTipReducer(state, 'open');
  assert.equal(app.leagueTipVisible(state), false);
  state = app.leagueTipReducer(state, 'change');
  state = app.leagueTipReducer(state, 'mouseleave');
  assert.equal(app.leagueTipVisible(state), false);
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  assert.match(css, /\.league-select-wrap\.tip-visible \.league-tip/);
  assert.doesNotMatch(css, /\.league-select-wrap:hover \.league-tip/);
});

test('Configuracoes: secao de mover com padroes Standard -> liga atual', () => {
  const data = sampleData();
  const html = renderToString(React.createElement(SettingsTab, {
    currencies: data.currencies,
    league: 'Standard',
    leagues: ['Standard'],
    setLeague: () => {},
    char: '',
    setChar: () => {},
    onClear: () => {},
    stashState: data.stashState,
    myGear: data.myGear,
    onMoveLeague: async () => ({ ok: true }),
  }));
  assert.match(html, /Mover dados de uma liga para outra/);
  assert.match(html, /leu o baú na liga errada/);
  assert.match(html, /Mover dados/);
  // Origem padrao = liga ativa; destino padrao = liga atual.
  assert.match(html, /aria-label="Liga de origem"/);
  assert.match(html, /aria-label="Liga de destino"/);
  assert.match(html.replace(/<!-- -->/g, ''), /Em Padrão: 2 leitura\(s\) do baú, 2 registro\(s\) e 3 peça\(s\) de equipamento\./);
  assert.doesNotMatch(html, /Escolha ligas diferentes/);
});
