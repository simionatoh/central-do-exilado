import assert from 'node:assert/strict';
import { diffCounts, entriesFromDiff, lastSnapshotFor, matchesSearch, normalizeCounts, normalizeSearchText, sortEntriesByValue } from '../src/stashLogic.mjs';

let seq = 0;
const makeId = () => 'id-' + (++seq);
const TS = '2026-12-24T13:00:00.000Z';

// Primeira leitura: so base, nenhum lancamento.
assert.deepEqual(entriesFromDiff(null, { 'Divine Orb': 4 }, TS, makeId), []);
assert.deepEqual(entriesFromDiff(undefined, { 'Divine Orb': 4 }, TS, makeId), []);

// Ganho.
assert.deepEqual(
  entriesFromDiff({ 'Divine Orb': 4 }, { 'Divine Orb': 7 }, TS, makeId),
  [{ id: 'id-1', timestamp: TS, type: 'Divine Orb', delta: 3, kind: 'gain' }],
);

// Saida.
assert.deepEqual(
  entriesFromDiff({ 'Chaos Orb': 120 }, { 'Chaos Orb': 100 }, TS, makeId),
  [{ id: 'id-2', timestamp: TS, type: 'Chaos Orb', delta: -20, kind: 'out' }],
);

// Sem mudanca.
assert.deepEqual(diffCounts({ 'Exalted Orb': 10 }, { 'Exalted Orb': 10 }), []);
assert.deepEqual(entriesFromDiff({ 'Exalted Orb': 10 }, { 'Exalted Orb': 10 }, TS, makeId), []);

// Currency nova e currency zerada.
assert.deepEqual(
  diffCounts({ 'Vaal Orb': 5 }, { 'Mirror of Kalandra': 1, 'Vaal Orb': 0 }),
  [
    { type: 'Mirror of Kalandra', before: 0, after: 1, delta: 1 },
    { type: 'Vaal Orb', before: 5, after: 0, delta: -5 },
  ],
);

// Normalizacao: negativos, fracionarios e lixo viram 0/inteiro.
assert.deepEqual(
  normalizeCounts({ A: -3, B: 2.9, C: 'x', D: '12' }),
  { A: 0, B: 2, C: 0, D: 12 },
);
assert.deepEqual(normalizeCounts(null), {});

// Ultimo snapshot da league.
const snaps = [
  { id: '1', league: 'Standard', counts: {} },
  { id: '2', league: 'Liga X', counts: {} },
  { id: '3', league: 'Standard', counts: {} },
];
assert.equal(lastSnapshotFor(snaps, 'Standard').id, '3');
assert.equal(lastSnapshotFor(snaps, 'Outra'), null);
assert.equal(lastSnapshotFor(null, 'Standard'), null);

// Ordenacao por valor: padrao decrescente, crescente opcional, empate
// pelo nome, sem mutar a entrada.
{
  const entries = [['Chaos Orb', 37], ['Divine Orb', 11], ['Exalted Orb', 70], ['Vaal Orb', 11]];
  assert.deepEqual(sortEntriesByValue(entries, 'desc').map((e) => e[0]),
    ['Exalted Orb', 'Chaos Orb', 'Divine Orb', 'Vaal Orb']);
  assert.deepEqual(sortEntriesByValue(entries, 'asc').map((e) => e[0]),
    ['Divine Orb', 'Vaal Orb', 'Chaos Orb', 'Exalted Orb']);
  assert.deepEqual(sortEntriesByValue(entries).map((e) => e[0]),
    ['Exalted Orb', 'Chaos Orb', 'Divine Orb', 'Vaal Orb']);
  assert.deepEqual(entries.map((e) => e[0]),
    ['Chaos Orb', 'Divine Orb', 'Exalted Orb', 'Vaal Orb']);
}

// Pesquisa por nome: parte do nome, maiusculas e acentos nao importam.
assert.equal(matchesSearch('Exalted Orb', 'exalt'), true);
assert.equal(matchesSearch('Exalted Orb', 'EXALTED'), true);
assert.equal(matchesSearch("Jeweller's Orb", 'jeweller'), true);
assert.equal(matchesSearch('Chaos Orb', ''), true);
assert.equal(matchesSearch('Chaos Orb', 'divine'), false);
assert.equal(normalizeSearchText('  Poção Ágil '), 'pocao agil');
assert.equal(matchesSearch('Poção Ágil', 'pocao'), true);

console.log('stashLogic: todos os testes passaram');
