// Ligas: lista completa, separacao total entre ligas (bau, lucro,
// historico, desfazer) e preco na liga ativa.
// Rodar: node tests/leagues.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { CURRENT_LEAGUE, LEAGUES, isSsfLeague, leagueDisplayName, leagueOptions, normalizeLeagueName, tradeLeagueFor } from '../src/leagues.mjs';
import { applyReading, latestReadingView, undoLastSnapshot } from '../src/stashLogic.mjs';
import { readingDiffs, summarizePeriod } from '../src/dashboardLogic.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Lista final: 5 opcoes por extenso, sem sigla e sem as permanentes
// duplicadas (Hardcore/Solo Self-Found/Hardcore Solo Self-Found).
assert.equal(CURRENT_LEAGUE, 'Conquerors of Wraeclast');
assert.deepEqual(LEAGUES, [
  'Conquerors of Wraeclast',
  'Hardcore Conquerors of Wraeclast',
  'Solo Self-Found Conquerors of Wraeclast',
  'Hardcore Solo Self-Found Conquerors of Wraeclast',
  'Standard',
]);
for (const league of LEAGUES) assert.doesNotMatch(league, /\b(HC|SSF)\b/);

// Nomes antigos com sigla mapeiam para o nome por extenso, sem
// duplicar opcao; liga removida com leitura salva continua extra.
assert.equal(normalizeLeagueName('HC Conquerors of Wraeclast'), 'Hardcore Conquerors of Wraeclast');
assert.equal(normalizeLeagueName('SSF Conquerors of Wraeclast'), 'Solo Self-Found Conquerors of Wraeclast');
assert.equal(normalizeLeagueName('HC SSF Conquerors of Wraeclast'), 'Hardcore Solo Self-Found Conquerors of Wraeclast');
assert.equal(normalizeLeagueName('Hardcore'), 'Hardcore');
assert.equal(leagueDisplayName('Hardcore SSF'), 'Hardcore Solo Self-Found');
assert.equal(leagueDisplayName('Conquerors of Wraeclast'), 'Conquistadores de Wraeclast');
assert.equal(leagueDisplayName('Standard'), 'Padrão');
assert.deepEqual(leagueOptions(['HC Conquerors of Wraeclast', 'Hardcore'], 'SSF Conquerors of Wraeclast'),
  [...LEAGUES, 'Hardcore']);
assert.deepEqual(leagueOptions(['Liga Antiga', 'Standard'], 'Outra Antiga'),
  [...LEAGUES, 'Liga Antiga', 'Outra Antiga']);

// Preco: Solo Self-Found usa a liga de troca da mesma familia (id da
// API com sigla); nome antigo tambem; desconhecida = null.
assert.equal(tradeLeagueFor('Conquerors of Wraeclast'), 'Conquerors of Wraeclast');
assert.equal(tradeLeagueFor('Hardcore Conquerors of Wraeclast'), 'HC Conquerors of Wraeclast');
assert.equal(tradeLeagueFor('Solo Self-Found Conquerors of Wraeclast'), 'Conquerors of Wraeclast');
assert.equal(tradeLeagueFor('Hardcore Solo Self-Found Conquerors of Wraeclast'), 'HC Conquerors of Wraeclast');
assert.equal(tradeLeagueFor('HC SSF Conquerors of Wraeclast'), 'HC Conquerors of Wraeclast');
assert.equal(tradeLeagueFor('Solo Self-Found'), 'Standard');
assert.equal(tradeLeagueFor('Hardcore Solo Self-Found'), 'Hardcore');
assert.equal(tradeLeagueFor('Liga X'), null);
assert.equal(isSsfLeague('Hardcore Solo Self-Found Conquerors of Wraeclast'), true);
assert.equal(isSsfLeague('HC SSF Conquerors of Wraeclast'), true);
assert.equal(isSsfLeague('Hardcore Conquerors of Wraeclast'), false);

// O verificador de preco (Electron) usa o mesmo mapeamento.
const preco = require(path.join(root, 'electron/preco.js'));
for (const league of [...LEAGUES, 'HC Conquerors of Wraeclast', 'HC SSF Conquerors of Wraeclast']) {
  assert.equal(preco.tradeLeagueFor(league), tradeLeagueFor(league), league);
  assert.equal(preco.isSsfLeague(league), isSsfLeague(league), league);
}
const precoSrc = fs.readFileSync(path.join(root, 'electron/preco.js'), 'utf8');
assert.match(precoSrc, /poe-stash\.json/); // le a liga ativa do estado
assert.doesNotMatch(precoSrc, /const LIGA = ''/); // nada de liga fixa/primeira

// Leitura salva exatamente na liga selecionada, e a conta de uma
// liga nunca mistura com a de outra.
let seq = 0;
const makeId = () => 'id-' + (++seq);
const reading = (league, counts, ts) => ({
  timestamp: ts, league, counts, unread: [], emptySlots: [],
  diagnostics: {}, detection: { detected: true, score: 0.32 },
});
let state = { snapshots: [], pendingReading: null, lastReading: null, league: 'Standard' };
state = applyReading(state, reading('Standard', { 'Exalted Orb': 70, 'Chaos Orb': 37, 'Divine Orb': 11 }, '2026-12-24T10:00:00Z'), { makeId }).state;
state = applyReading(state, reading('Hardcore', { 'Exalted Orb': 5, 'Chaos Orb': 3, 'Divine Orb': 1 }, '2026-12-24T11:00:00Z'), { makeId }).state;
const hcGain = applyReading(state, reading('Hardcore', { 'Exalted Orb': 9, 'Chaos Orb': 3, 'Divine Orb': 1 }, '2026-12-24T12:00:00Z'), { makeId });
state = hcGain.state;
assert.equal(hcGain.entries.length, 1);
assert.equal(hcGain.entries[0].league, 'Hardcore');
assert.equal(hcGain.entries[0].delta, 4);
assert.equal(state.league, 'Hardcore'); // estado carrega a liga da leitura

const now = new Date(2026, 11, 24, 15, 0);
assert.equal(summarizePeriod(state.snapshots, 'Hardcore', 'day', now)['Exalted Orb'].profit, 4);
assert.equal(summarizePeriod(state.snapshots, 'Standard', 'day', now)['Exalted Orb'].profit, 0);
assert.equal(summarizePeriod(state.snapshots, 'Standard', 'day', now)['Exalted Orb'].balance, 70);
assert.deepEqual(readingDiffs(state.snapshots, 'Standard'), []);
assert.equal(readingDiffs(state.snapshots, 'Hardcore').length, 1);

// Tabela do bau: so a leitura da liga ativa; liga sem leitura = vazio.
assert.equal(latestReadingView(state, 'Hardcore').rows.find((r) => r.name === 'Exalted Orb').count, 9);
assert.equal(latestReadingView(state, 'Standard').rows.find((r) => r.name === 'Exalted Orb').count, 70);
assert.equal(latestReadingView(state, 'Solo Self-Found Conquerors of Wraeclast'), null);
// Pendente de outra liga nao aparece na liga ativa.
const withPending = {
  ...state,
  pendingReading: { ...reading('Standard', { 'Exalted Orb': 71 }, '2026-12-24T13:00:00Z'), reviewReasons: ['ilegivel'] },
};
assert.equal(latestReadingView(withPending, 'Hardcore').editable, false);
assert.equal(latestReadingView(withPending, 'Standard').editable, true);

// Desfazer so mexe na liga ativa, mesmo se a leitura mais recente
// do app inteiro for de outra liga.
const undoneStd = undoLastSnapshot(state, 'Standard');
assert.equal(undoneStd.removed.league, 'Standard');
assert.equal(undoneStd.state.snapshots.filter((s) => s.league === 'Hardcore').length, 2);
assert.equal(undoLastSnapshot(state, 'Solo Self-Found').removed, null);

// Fiacao da interface: uma liga ativa so, combo em todas as telas,
// titulos rotulados com a liga e F7 salvando nela (estado do bau).
const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
assert.match(app, /leagueOptions\(leagues, value, currentLeague\)/);
assert.doesNotMatch(app, /leagueSel/); // sem liga local dessincronizada
assert.doesNotMatch(app, /<h2>Visão Geral<\/h2>/); // sem titulo duplicado: o nome ja esta na aba
assert.match(app, /Relatório detalhado do baú — \$\{leagueDisplayName\(league\)\}/);
assert.doesNotMatch(app, /<h2>Baú —/); // titulo do Bau removido: a aba ja esta evidenciada
assert.match(app, /Histórico de moedas — \$\{leagueDisplayName\(league\)\}/);
assert.match(app, /Leituras salvas — \$\{leagueDisplayName\(league\)\}/);
assert.match(app, /Ainda não há leitura nesta liga/);
assert.match(app, /captureStash\(activeLeague\)/);
assert.match(app, /undoLastSnapshot\(stashState, activeLeague\)/);
assert.match(app, /latestReadingView\(stashState, league\)/);
assert.match(app, /localStorage\.setItem\('poe_league', league\)/);
assert.match(app, /persistStash\(\{ \.\.\.state, league \}\)/);
assert.match(app, /Tudo que você ler do baú é salvo nesta liga/);
// CSV do relatorio e de moedas levam a liga no nome do arquivo.
assert.match(app, /central-do-exilado-relatorio-bau-' \+ league\.replace/);
assert.match(app, /central-do-exilado-moedas-' \+ league\.replace/);

console.log('leagues.test.mjs OK');
