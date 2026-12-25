// Validacao da liga atual na abertura: derivacao da resposta do
// trade2, fallback offline, abrir na liga atual, virada com aviso e
// confirmacao (nada apaga sem confirmar), e tooltip da combo so no
// hover/foco por teclado, cabendo na janela. Sem rede: fixtures.
// Rodar: node --test tests/currentLeague.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  CURRENT_LEAGUE, applyLeagueTurnover, countLeagueData, deriveCurrentLeague,
  leagueOptions, leagueTurnoverPlan, leaguesForCurrent, planLeagueStartup,
  tradeLeagueFor,
} from '../src/leagues.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Resposta real do endpoint (conferida ao vivo em 2026-12-24).
const TRADE2_LEAGUES = {
  result: [
    { id: 'Conquerors of Wraeclast', realm: 'poe2', text: 'Conquerors of Wraeclast' },
    { id: 'HC Conquerors of Wraeclast', realm: 'poe2', text: 'HC Conquerors of Wraeclast' },
    { id: 'Standard', realm: 'poe2', text: 'Standard' },
    { id: 'Hardcore', realm: 'poe2', text: 'Hardcore' },
  ],
};

test('derivacao: liga atual da resposta do trade2, variantes excluidas', () => {
  assert.equal(deriveCurrentLeague(TRADE2_LEAGUES), 'Conquerors of Wraeclast');
  assert.equal(deriveCurrentLeague({ result: [
    { id: 'Standard' }, { id: 'Hardcore' }, { id: 'HC Nova Liga' }, { id: 'Nova Liga' },
  ] }), 'Nova Liga');
  // Sem liga de desafio ou resposta invalida: null -> fallback.
  assert.equal(deriveCurrentLeague({ result: [{ id: 'Standard' }, { id: 'Hardcore' }] }), null);
  assert.equal(deriveCurrentLeague(null), null);
  assert.equal(deriveCurrentLeague({}), null);
  assert.equal(deriveCurrentLeague({ result: [{ id: 42 }, {}] }), null);
  // O Electron deriva igual (mesma regra, processo principal).
  const electronLeague = require(path.join(root, 'electron/currentLeague.js'));
  assert.equal(electronLeague.deriveCurrentLeague(TRADE2_LEAGUES), 'Conquerors of Wraeclast');
  assert.match(electronLeague.LEAGUES_URL, /br\.pathofexile\.com\/api\/trade2\/data\/leagues/);
});

test('5 opcoes por extenso a partir da liga validada; antiga com dados continua extra', () => {
  assert.deepEqual(leaguesForCurrent('Nova Liga'), [
    'Nova Liga', 'Hardcore Nova Liga', 'Solo Self-Found Nova Liga',
    'Hardcore Solo Self-Found Nova Liga', 'Standard',
  ]);
  assert.deepEqual(
    leagueOptions(['Conquerors of Wraeclast'], 'Standard', 'Nova Liga'),
    [...leaguesForCurrent('Nova Liga'), 'Conquerors of Wraeclast'],
  );
  // Preco acompanha a liga validada; SSF usa a liga de troca.
  assert.equal(tradeLeagueFor('Hardcore Nova Liga', 'Nova Liga'), 'HC Nova Liga');
  assert.equal(tradeLeagueFor('Solo Self-Found Nova Liga', 'Nova Liga'), 'Nova Liga');
  assert.equal(tradeLeagueFor('Conquerors of Wraeclast', 'Nova Liga'), null);
  const preco = require(path.join(root, 'electron/preco.js'));
  assert.equal(preco.tradeLeagueFor('Hardcore Nova Liga'), 'HC Nova Liga');
  assert.equal(preco.tradeLeagueFor('Hardcore Solo Self-Found Nova Liga'), 'HC Nova Liga');
});

test('abertura: sempre na liga atual, mesmo consultando Standard na sessao anterior', () => {
  // Validada igual a conhecida: abre nela, sem aviso.
  assert.deepEqual(
    planLeagueStartup({ validatedLeague: CURRENT_LEAGUE, lastKnownLeague: CURRENT_LEAGUE }),
    { currentLeague: CURRENT_LEAGUE, openLeague: CURRENT_LEAGUE, validated: true, isTurnover: false, endedLeague: null, newLeague: null },
  );
  // Primeira vez (sem conhecida): referencia e o fallback embutido.
  assert.equal(planLeagueStartup({ validatedLeague: CURRENT_LEAGUE }).isTurnover, false);
  // Offline/erro: abre na ultima conhecida, sem virada e sem tocar dados.
  const offline = planLeagueStartup({ validatedLeague: null, lastKnownLeague: CURRENT_LEAGUE });
  assert.equal(offline.openLeague, CURRENT_LEAGUE);
  assert.equal(offline.isTurnover, false);
  assert.equal(planLeagueStartup({}).openLeague, CURRENT_LEAGUE); // fallback embutido
  // A interface nao abre mais na liga salva da sessao anterior.
  const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  assert.doesNotMatch(app, /useState\(normalizeLeagueName\(localStorage\.getItem\('poe_league'\)\)/);
  assert.match(app, /loadKnownCurrentLeague\(localStorage\) \|\| CURRENT_LEAGUE/);
  assert.match(app, /getCurrentLeague/);
  assert.match(app, /planLeagueStartup/);
});

const snap = (id, league, ts, exalted) => ({
  id, league, timestamp: ts, counts: { 'Exalted Orb': exalted },
  unread: [], emptySlots: [], diagnostics: {}, detection: { detected: true, score: 0.32 },
});

function turnoverData() {
  return {
    stashState: {
      league: 'Conquerors of Wraeclast',
      calibration: { dx: 0, dy: 0, scale: 1 },
      snapshots: [
        snap('old-std', 'Standard', '2026-09-01T10:00:00Z', 10),
        snap('c1', 'Conquerors of Wraeclast', '2026-12-24T10:00:00Z', 70),
        snap('c2', 'Conquerors of Wraeclast', '2026-12-24T12:00:00Z', 82),
        snap('hc1', 'Hardcore Conquerors of Wraeclast', '2026-12-24T11:00:00Z', 5),
      ],
      pendingReading: null,
      lastReading: {
        league: 'Conquerors of Wraeclast', timestamp: '2026-12-24T12:00:00Z',
        counts: { 'Exalted Orb': 82 }, unread: [], emptySlots: [],
        diagnostics: {}, detection: null, snapshotId: 'c2',
      },
    },
    currencies: [
      { id: 'r-old', type: 'Exalted Orb', amount: 1, timestamp: '2026-09-01T10:00:00Z', league: 'Standard' },
      { id: 'r1', type: 'Exalted Orb', amount: 12, timestamp: '2026-12-24T12:00:00Z', league: 'Conquerors of Wraeclast', snapshotId: 'c2' },
    ],
    myGear: {
      Standard: { items: { helmet: { name: 'Antigo' } }, jewels: [], updatedAt: '2026-09-01T10:00:00Z', source: 'captura' },
      'Conquerors of Wraeclast': { items: { helmet: { name: 'Grim Visage' } }, jewels: [], updatedAt: '2026-12-24T12:00:00Z', source: 'captura' },
    },
  };
}

test('virada detectada: plano explica mover e substituir antes de confirmar', () => {
  const plan = planLeagueStartup({ validatedLeague: 'Nova Liga', lastKnownLeague: 'Conquerors of Wraeclast' });
  assert.equal(plan.isTurnover, true);
  assert.equal(plan.endedLeague, 'Conquerors of Wraeclast');
  assert.equal(plan.openLeague, 'Nova Liga');

  const data = turnoverData();
  const turnover = leagueTurnoverPlan(data, 'Conquerors of Wraeclast');
  assert.ok(turnover.movingTotal > 0);
  assert.ok(turnover.replacingTotal > 0); // Standard antigo seria substituido
  // So planejar nao mexe em nada: recusar mantem tudo como esta.
  assert.equal(countLeagueData(data, 'Standard').snapshots, 1);
  assert.equal(countLeagueData(data, 'Conquerors of Wraeclast').snapshots, 2);
});

test('virada confirmada: encerrada vai para Standard substituindo o antigo; ativa = nova', () => {
  const data = turnoverData();
  const result = applyLeagueTurnover(data, 'Conquerors of Wraeclast', 'Nova Liga');
  assert.equal(result.activeLeague, 'Nova Liga');
  assert.equal(result.stashState.league, 'Nova Liga');
  // Standard fica so com o que veio da liga encerrada.
  const stdSnaps = result.stashState.snapshots.filter((s) => s.league === 'Standard');
  assert.deepEqual(stdSnaps.map((s) => s.id), ['c1', 'c2']);
  assert.equal(result.currencies.some((c) => c.id === 'r-old'), false);
  assert.equal(result.currencies.find((c) => c.id === 'r1').league, 'Standard');
  assert.equal(result.myGear.Standard.items.helmet.name, 'Grim Visage');
  assert.equal(result.stashState.lastReading.league, 'Standard');
  // Variante Hardcore da encerrada vai para Hardcore permanente.
  assert.equal(result.stashState.snapshots.find((s) => s.id === 'hc1').league, 'Hardcore');
  // Liga encerrada vazia; entrada nao mutada.
  assert.equal(countLeagueData(result, 'Conquerors of Wraeclast').total, 0);
  assert.equal(data.stashState.snapshots.length, 4);
});

test('virada sem dados da encerrada: Standard antigo nunca e apagado', () => {
  const data = turnoverData();
  data.stashState.snapshots = data.stashState.snapshots.filter((s) => s.league === 'Standard');
  data.currencies = data.currencies.filter((c) => c.league === 'Standard');
  delete data.myGear['Conquerors of Wraeclast'];
  data.stashState.lastReading = null;
  const result = applyLeagueTurnover(data, 'Conquerors of Wraeclast', 'Nova Liga');
  assert.equal(result.plan.movingTotal, 0);
  assert.equal(countLeagueData(result, 'Standard').snapshots, 1);
  assert.equal(result.myGear.Standard.items.helmet.name, 'Antigo');
});

// --- interface: aviso de virada + tooltip da combo ---

let server;
let LeagueSelect;
let LeagueTurnoverNotice;
let clampTooltipLeft;

before(async () => {
  server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  const app = await server.ssrLoadModule('/src/App.jsx');
  LeagueSelect = app.LeagueSelect;
  LeagueTurnoverNotice = app.LeagueTurnoverNotice;
  clampTooltipLeft = app.clampTooltipLeft;
});

after(async () => { await server.close(); });

test('aviso de virada: discreto, nomeia ligas e pede confirmacao', () => {
  const data = turnoverData();
  const html = renderToString(React.createElement(LeagueTurnoverNotice, {
    endedLeague: 'Conquerors of Wraeclast',
    newLeague: 'Nova Liga',
    plan: leagueTurnoverPlan(data, 'Conquerors of Wraeclast'),
    onConfirm: () => {}, onKeep: () => {},
  })).replace(/<!-- -->/g, '');
  assert.match(html, /Nova liga: Nova Liga/);
  assert.match(html, /Conquistadores de Wraeclast acabou/);
  assert.match(html, /substituindo o histórico antigo da liga Padrão/);
  assert.match(html, /Mover para a liga Padrão e continuar/);
  assert.match(html, /Manter como está/);
});

test('tooltip: oculto apos selecionar com mouse fora, visivel so no hover/teclado', async () => {
  const html = renderToString(React.createElement(LeagueSelect, {
    leagues: [], value: 'Nova Liga', onChange: () => {}, currentLeague: 'Nova Liga',
    hint: 'Tudo que você ler do baú é salvo nesta liga.',
  }));
  assert.match(html, /Nova Liga/);
  assert.match(html, /Hardcore Nova Liga/);
  assert.doesNotMatch(html, /league-tip/, 'em repouso o tooltip nem renderiza');

  const app = await server.ssrLoadModule('/src/App.jsx');
  const { leagueTipReducer, leagueTipVisible, LEAGUE_TIP_INITIAL } = app;
  let state = LEAGUE_TIP_INITIAL;
  assert.equal(leagueTipVisible(state), false);
  state = leagueTipReducer(state, 'mouseenter');
  assert.equal(leagueTipVisible(state), true, 'hover mostra');
  state = leagueTipReducer(state, 'mouseleave');
  assert.equal(leagueTipVisible(state), false, 'tirar o mouse some');
  state = leagueTipReducer(state, 'mouseenter');
  state = leagueTipReducer(state, 'open');
  assert.equal(leagueTipVisible(state), false, 'abrir a lista some');
  state = leagueTipReducer(state, 'change');
  state = leagueTipReducer(state, 'mouseleave');
  assert.equal(leagueTipVisible(state), false, 'selecionar e tirar o mouse nao reabre');
  state = leagueTipReducer(state, 'focus-keyboard');
  assert.equal(leagueTipVisible(state), true, 'foco por teclado mostra');
  state = leagueTipReducer(state, 'escape');
  assert.equal(leagueTipVisible(state), false, 'Esc some');
  state = leagueTipReducer(state, 'blur');
  state = leagueTipReducer(state, 'focus-pointer');
  assert.equal(leagueTipVisible(state), false, 'foco por mouse nao mostra');
  state = leagueTipReducer(state, 'mouseenter');
  state = leagueTipReducer(state, 'window-blur');
  assert.equal(leagueTipVisible(state), false, 'perder foco da janela some');

  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  assert.match(css, /\.league-select-wrap\.tip-visible \.league-tip/);
  assert.doesNotMatch(css, /\.league-select-wrap:hover \.league-tip/);
  assert.doesNotMatch(css, /has\(select:focus-visible\) \.league-tip/);
  const jsx = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  assert.match(jsx, /leagueTipReducer/);
  assert.match(jsx, /onMouseLeave=\{\(\) => tipEvent\('mouseleave'\)\}/);
});

test('tooltip: largura e posicao limitadas ao viewport (janela menor nao corta)', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  assert.match(css, /\.league-tip \{[^}]*max-width: min\(280px, calc\(100vw - 24px\)\)/);
  assert.match(css, /max-width: min\(240px, calc\(100vw - 24px\)\)/); // icones bau/arvore
  // Com espaco: alinhado a esquerda da combo.
  assert.equal(clampTooltipLeft({ wrapLeft: 20, tipWidth: 280, viewportWidth: 1200 }), 0);
  // Combo perto da borda direita em janela estreita: anda p/ esquerda.
  const left = clampTooltipLeft({ wrapLeft: 320, tipWidth: 280, viewportWidth: 480 });
  assert.equal(320 + left + 280, 480 - 8); // termina dentro da janela
  // Janela bem estreita: nunca passa da margem esquerda.
  const narrow = clampTooltipLeft({ wrapLeft: 200, tipWidth: 256, viewportWidth: 280 });
  assert.ok(200 + narrow >= 8 && 200 + narrow + 256 <= 280 - 8);
});

// --- arvore: tamanho dos nos por zoom + legenda de leigo ---

test('nos acompanham o zoom: zoom out pequenininhos, zoom in grandes e nitidos', async () => {
  const tab = await server.ssrLoadModule('/src/BuildValidatorTab.jsx');
  const regular = {};
  const notable = { isNotable: true };
  const keystone = { isKeystone: true };
  // Zoom out (arvore toda, escala ~0.04): bem menores que antes
  // (regular era 2.08px, notable 3.5px, anel +2.5 com 2.2 de espessura).
  assert.ok(tab.nodeRadius(regular, 0.04) < 1.5, 'regular no zoom out');
  assert.ok(tab.nodeRadius(notable, 0.04) < 2.4, 'notable no zoom out');
  assert.ok(tab.nodeRadius(keystone, 0.04) < 3.4, 'keystone no zoom out');
  assert.ok(tab.ringOffset(0.04) < 1.5);
  assert.ok(tab.ringWidthScreen(2.2, 0.04) < 1.5);
  assert.ok(tab.haloOffset(0.04) < 3);
  // Cresce monotonicamente com o zoom, com piso e teto.
  assert.ok(tab.nodeRadius(regular, 0.04) < tab.nodeRadius(regular, 0.12));
  assert.ok(tab.nodeRadius(regular, 0.12) < tab.nodeRadius(regular, 0.3));
  assert.ok(tab.nodeRadius(notable, 0.3) > tab.nodeRadius(regular, 0.3));
  // Cluster denso no zoom fechado: raio maximo contido, sem fusao —
  // comum <= 6px e notable <= 9px de raio em tela.
  assert.ok(tab.nodeRadius(regular, 0.3) <= 6);
  assert.ok(tab.nodeRadius(notable, 0.3) <= 9);
  assert.ok(tab.nodeRadius(keystone, 0.3) <= 11);
  assert.equal(tab.nodeRadius(regular, 5), 6); // teto
  assert.ok(tab.nodeRadius(regular, 0.001) >= 0.75); // piso: nao some
  // Anti-fusao: raio limitado a 42% da distancia ao vizinho (px de tela),
  // entao dois vizinhos nunca se fundem; mastery e marcador pequenininho.
  assert.ok(tab.nodeRadius(regular, 0.3, 20) <= 0.42 * 20 * 0.3 + 1e-9);
  assert.ok(tab.nodeRadius(notable, 0.3, 20) <= 0.42 * 20 * 0.3 + 1e-9);
  assert.ok(tab.nodeRadius({ isMastery: true }, 0.3) <= 2.2);
  assert.ok(tab.nodeRadius({ isMastery: true }, 0.04) <= 1.2);
  assert.equal(tab.ringOffset(5), 2.5);
  assert.equal(tab.ringWidthScreen(2.2, 5), 2.2);
});

test('legenda simples: so alocado, proximo notavel e weapon sets', async () => {
  const tab = await server.ssrLoadModule('/src/BuildValidatorTab.jsx');
  const html = renderToString(React.createElement(tab.TreeLegend, {
    allocated: true, weapon1: true, weapon2: true, nextNotableName: 'Primal Spirit',
  }));
  assert.match(html, /Ponto já pego na sua build/);
  assert.match(html, /Próximo ponto notável: Primal Spirit/);
  assert.match(html, /Conjunto de Armas 1/);
  assert.match(html, /Conjunto de Armas 2/);
  assert.doesNotMatch(html, /futuro|notable\)|keystone|sem referência|Popular|Anel vermelho|Anel verde|Anel amarelo/i);
  // Cores pedidas: weapon1 vermelho, weapon2 verde, proximo laranja-marrom.
  assert.equal(tab.COLORS.weapon1, '#ef5350');
  assert.equal(tab.COLORS.weapon2, '#66bb6a');
  assert.equal(tab.COLORS.nextNotable, '#c46a1b');
  assert.equal(tab.COLORS.missing, undefined);
  assert.equal(tab.COLORS.future, undefined);
  assert.equal(tab.COLORS.unreferenced, undefined);
  // Sem proximo notavel/weapon sets: legenda nao inventa item.
  const bare = renderToString(React.createElement(tab.TreeLegend, {
    allocated: true, weapon1: false, weapon2: false, nextNotableName: null,
  }));
  assert.doesNotMatch(bare, /Conjunto de Armas|Próximo ponto/);
  // Legenda vem antes do canvas no JSX (visivel junto da arvore) e os
  // destaques removidos nao sao mais desenhados.
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  assert.ok(jsx.indexOf('<TreeLegend') < jsx.indexOf('build-canvas-grid'));
  assert.doesNotMatch(jsx, /COLORS\.(missing|future|unreferenced|next)\b/);
  assert.doesNotMatch(jsx, /Nós populares que faltam|Nós de etapas futuras|Nós seus sem referência/);
  assert.match(jsx, /nextNotableId=\{nextNotable \? nextNotable\.nodeId : null\}/);
});

