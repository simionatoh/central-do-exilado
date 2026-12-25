// Traducao de exibicao pt-BR: dicionario, busca PT/EN, dados intactos,
// troca de liga sem recursao e ciclo Conquerors -> Hardcore -> volta.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tr, trLeague, translateText, matchesTranslated, PT_BR } from '../src/i18n.mjs';
import { leagueDisplayName, LEAGUES } from '../src/leagues.mjs';
import { matchesSearch } from '../src/stashLogic.mjs';
import { GEAR_SLOTS } from '../src/gearLogic.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Mecanicas, currencies, classes, slots, Atlas.
assert.equal(tr('Breach'), 'Fenda');
assert.equal(tr('Abyss'), 'Abismo');
assert.equal(tr('Delirium'), 'Delírio');
assert.equal(tr('Expedition'), 'Expedição');
assert.equal(tr("Atziri's Temple"), 'Templo de Atziri');
assert.equal(tr('Essence'), 'Essência');
assert.equal(tr('Strongbox'), 'Caixa-forte');
assert.equal(tr('Shrine'), 'Altar');
assert.equal(tr('Rogue Exiles'), 'Exilados Renegados');
assert.equal(tr('Exalted Orb'), 'Orbe Exaltado');
assert.equal(tr('Chaos Orb'), 'Orbe do Caos');
assert.equal(tr('Divine Orb'), 'Orbe Divino');
assert.equal(tr('Greater Exalted Orb'), 'Orbe Exaltado Maior');
assert.equal(tr('Perfect Chaos Orb'), 'Orbe do Caos Perfeito');
assert.equal(tr("Lesser Jeweller's Orb"), 'Orbe do Joalheiro Menor');
assert.equal(tr('Shaman'), 'Xamã');
assert.equal(tr('Druid'), 'Druida');
assert.equal(tr('Pathfinder'), 'Desbravadora');
assert.equal(tr('Waystone'), 'Pedra-guia');
assert.equal(tr('Breach Tablet'), 'Tábua da Fenda');
assert.equal(tr('Weapon Set 1'), 'Conjunto de Armas 1');
assert.equal(tr('Xesht'), 'Xesht', 'nome proprio fica');
assert.ok(Object.keys(PT_BR).length > 180, 'dicionario amplo');

// Ligas: exibicao traduzida, valor interno intacto.
assert.equal(leagueDisplayName('Conquerors of Wraeclast'), 'Conquistadores de Wraeclast');
assert.equal(leagueDisplayName('Hardcore Conquerors of Wraeclast'), 'Hardcore');
assert.equal(leagueDisplayName('Standard'), 'Padrão');
assert.equal(trLeague('Solo Self-Found Conquerors of Wraeclast'), 'Solo Self-Found');
assert.equal(trLeague('Hardcore Solo Self-Found Conquerors of Wraeclast'), 'Hardcore Solo Self-Found');
assert.deepEqual(LEAGUES, [
  'Conquerors of Wraeclast',
  'Hardcore Conquerors of Wraeclast',
  'Solo Self-Found Conquerors of Wraeclast',
  'Hardcore Solo Self-Found Conquerors of Wraeclast',
  'Standard',
], 'IDs internos das ligas nao mudam');

// Busca aceita portugues e ingles, com/sem acento.
for (const q of ['Fenda', 'Breach', 'fenda', 'BREACH']) {
  assert.equal(matchesTranslated('Breach', q), true, q);
}
assert.equal(matchesSearch('Exalted Orb', 'orbe exaltado'), true);
assert.equal(matchesSearch('Exalted Orb', 'exalted'), true);
assert.equal(matchesSearch('Chaos Orb', 'caos'), true);
assert.equal(matchesSearch('Chaos Orb', 'divino'), false);

// Texto corrido traduz nomes conhecidos sem tocar em nome proprio.
assert.equal(
  translateText('Farme Breach com Waystones e pegue Exalted Orb do Xesht'),
  'Farme Fenda com Pedras-guia e pegue Orbe Exaltado do Xesht',
);
// Missao da liga citada pelo usuario: forma oficial em portugues
// (Ordem dos Protetores da Chama nas notas da GGG; missao no PoE2DB pt).
assert.equal(tr('Keepers of the Flame'), 'Protetores da Chama');
assert.equal(
  translateText('Na quest Keepers of the Flame, vá ao Monastery of the Keepers'),
  'Na missão Protetores da Chama, vá ao Monastério dos Protetores',
);

// Slots exibidos em portugues; match interno continua em ingles.
const labels = Object.fromEntries(GEAR_SLOTS.map((d) => [d.id, d.label]));
assert.equal(labels.helmet, 'Elmo');
assert.equal(labels.body, 'Armadura de Corpo');
assert.equal(labels.charm1, 'Patuá 1');
assert.equal(labels.weapon1swap, 'Arma 1 (reserva)');

// Troca de liga: causa raiz era setActiveLeague chamando a si mesma.
// Garante que chama o setter de estado e que troca manual nao e
// sobrescrita pela validacao tardia de abertura.
const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
assert.match(app, /const setActiveLeague = \(league\) => \{\s*activeLeagueRef\.current = league;\s*setActiveLeagueState\(league\);/);
assert.doesNotMatch(app, /const setActiveLeague = \(league\) => \{[^}]*setActiveLeague\(league\)/);
assert.match(app, /manualLeagueRef\.current = true;\s*setActiveLeague\(league\);/);
assert.match(app, /if \(manualLeagueRef\.current\) return;/);
assert.match(app, /if \(manualLeagueRef\.current\) \{/);

// Ciclo completo de separacao: dados da liga com informacao somem na
// liga vazia e voltam ao retornar (logica usada por Bau/Visao Geral/
// Meu equipamento/Configuracoes).
const { applyReading, latestReadingView } = await import('../src/stashLogic.mjs');
const { summarizePeriod } = await import('../src/dashboardLogic.mjs');
const { leagueGear, saveCapturedItem, parseGameItemText } = await import('../src/myGearLogic.mjs');
let seq = 0;
const reading = (league, counts, ts) => ({
  timestamp: ts, league, counts, unread: [], emptySlots: [],
  diagnostics: {}, detection: { detected: true, score: 0.32 },
});
let state = { snapshots: [], pendingReading: null, lastReading: null, league: 'Conquerors of Wraeclast' };
state = applyReading(state, reading('Conquerors of Wraeclast', { 'Exalted Orb': 70, 'Chaos Orb': 37, 'Divine Orb': 11 }, '2026-12-24T10:00:00Z'), { makeId: () => `id-${++seq}` }).state;
state = applyReading(state, reading('Conquerors of Wraeclast', { 'Exalted Orb': 82, 'Chaos Orb': 37, 'Divine Orb': 11 }, '2026-12-24T12:00:00Z'), { makeId: () => `id-${++seq}` }).state;
const now = new Date(2026, 11, 24, 15, 0);
assert.equal(latestReadingView(state, 'Conquerors of Wraeclast').rows.find((r) => r.name === 'Exalted Orb').count, 82);
assert.equal(summarizePeriod(state.snapshots, 'Conquerors of Wraeclast', 'day', now)['Exalted Orb'].profit, 12);
// Trocou para Hardcore (sem informacao): vazio, sem dado da anterior.
assert.equal(latestReadingView(state, 'Hardcore Conquerors of Wraeclast'), null);
assert.deepEqual(summarizePeriod(state.snapshots, 'Hardcore Conquerors of Wraeclast', 'day', now), {});
assert.equal(leagueGear({}, 'Hardcore Conquerors of Wraeclast').items.helmet, undefined);
// Voltou: tudo de volta.
assert.equal(latestReadingView(state, 'Conquerors of Wraeclast').rows.find((r) => r.name === 'Exalted Orb').count, 82);
assert.equal(summarizePeriod(state.snapshots, 'Conquerors of Wraeclast', 'day', now)['Exalted Orb'].balance, 82);

console.log('i18n.test.mjs OK');

// Auditoria Meu equipamento: Dark Consequence vira Consequência Sombria.
assert.equal(tr('Dark Consequence'), 'Consequência Sombria');
assert.equal(translateText('Witch · Infernalist · Dark Consequence'),
  'Bruxa · Infernalista · Consequência Sombria');
assert.equal(translateText('Dark Consequences'), 'Consequências Sombrias');

// Notavel do print: Spirit of the Bear vira Espirito do Urso (PoE2DB pt).
assert.equal(tr('Spirit of the Bear'), 'Espírito do Urso');
assert.equal(translateText('Próximo ponto notável: Spirit of the Bear'),
  'Próximo ponto notável: Espírito do Urso');
assert.ok(matchesTranslated('Spirit of the Bear', 'urso'));
assert.ok(matchesTranslated('Spirit of the Bear', 'spirit'));

// Nos, gemas e itens do jogo inteiro (dicionario gerado do PoE2DB pt).
assert.equal(tr('Heat of the Forge'), 'Calor da Forja');
assert.equal(tr('Sacred Flow'), 'Fluxo Sagrado');
assert.equal(tr('Comet'), 'Cometa');
assert.equal(tr('Magnified Area II'), 'Área Amplificada II');
assert.equal(tr('Overwhelming Presence'), 'Presença Sobrepujante');
assert.equal(translateText('+40 to maximum Life'), '+40 de vida máxima');
assert.equal(translateText('Armour: 245'), 'Armadura: 245');
assert.equal(translateText('Requires Level 65'), 'Requer Nível 65');
assert.equal(translateText('+1 to Level of all Attack Skills'), '+1 de Nível de todas as Habilidades de Ataque');
assert.equal(matchesTranslated('Spirit of the Bear', 'Espírito do Urso'), true);
assert.equal(matchesTranslated('Spirit of the Bear', 'Spirit'), true);

// Idioma: portugues e o padrao; English so apos selecionar.
import { getLanguage, setLanguage, t } from '../src/i18n.mjs';
assert.equal(getLanguage(), 'pt');
setLanguage('en');
assert.equal(getLanguage(), 'en');
assert.equal(tr('Breach'), 'Breach');
assert.equal(trLeague('Conquerors of Wraeclast'), 'Conquerors of Wraeclast');
assert.equal(trLeague('Hardcore Conquerors of Wraeclast'), 'Hardcore');
assert.equal(trLeague('Standard'), 'Standard');
assert.equal(t('Baú', 'Stash'), 'Stash');
assert.equal(matchesTranslated('Breach', 'Fenda'), true, 'busca PT funciona em English');
setLanguage('pt');
assert.equal(tr('Breach'), 'Fenda');
assert.equal(t('Baú', 'Stash'), 'Baú');

// Combo de idioma em Configuracoes, na linha da liga.
const appJsx = fs.readFileSync(path.join(root, 'src', 'App.jsx'), 'utf8');
assert.match(appJsx, /className="language-select"/);
assert.match(appJsx, /🇧🇷 Português/);
assert.match(appJsx, /🇺🇸 English/);
console.log('i18n: ok');
