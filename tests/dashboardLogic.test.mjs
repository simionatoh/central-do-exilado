import assert from 'node:assert/strict';
import {
  HEADLINE_CURRENCIES,
  balanceSeries,
  periodRange,
  readingDiffs,
  snapshotLeagues,
  snapshotsForLeague,
  summarizeAllPeriods,
  summarizePeriod,
} from '../src/dashboardLogic.mjs';

// Datas locais (o periodo e calculado no fuso local, como na tela).
const local = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
let seq = 0;
const snap = (timestamp, counts, league = 'Standard') => ({
  id: 's' + (++seq), timestamp, league, counts,
});

// 2026-12-24 e uma quinta-feira; a semana comeca no domingo 2026-12-20.
const NOW = new Date(2026, 11, 24, 15, 0);

assert.deepEqual(HEADLINE_CURRENCIES, ['Exalted Orb', 'Chaos Orb', 'Divine Orb']);
assert.equal(periodRange('day', NOW).start.getTime(), new Date(2026, 11, 24).getTime());
assert.equal(periodRange('day', NOW).end.getTime(), new Date(2026, 11, 25).getTime());
assert.equal(periodRange('week', NOW).start.getTime(), new Date(2026, 11, 20).getTime());
assert.equal(periodRange('week', NOW).end.getTime(), new Date(2026, 11, 27).getTime());
assert.equal(periodRange('month', NOW).start.getTime(), new Date(2026, 11, 1).getTime());
assert.equal(periodRange('month', NOW).end.getTime(), new Date(2027, 0, 1).getTime());

// Sem leitura nenhuma: resumo vazio, sem variacao.
assert.deepEqual(summarizePeriod([], 'Standard', 'day', NOW), {});
assert.deepEqual(readingDiffs([], 'Standard'), []);

// So a base: lucro zero, saldo da base, nenhuma variacao.
const onlyBase = [snap(local(2026, 12, 24, 9), { 'Exalted Orb': 70, 'Divine Orb': 11 })];
assert.deepEqual(readingDiffs(onlyBase, 'Standard'), []);
assert.deepEqual(summarizePeriod(onlyBase, 'Standard', 'day', NOW)['Exalted Orb'],
  { type: 'Exalted Orb', in: 0, out: 0, profit: 0, balance: 70 });

// Entrou e saiu no mesmo dia contam separados (bruto), lucro e o liquido.
const sameDay = [
  snap(local(2026, 12, 24, 8), { 'Exalted Orb': 70, 'Chaos Orb': 37, 'Divine Orb': 11 }),
  snap(local(2026, 12, 24, 11), { 'Exalted Orb': 85, 'Chaos Orb': 37, 'Divine Orb': 12 }),
  snap(local(2026, 12, 24, 14), { 'Exalted Orb': 80, 'Chaos Orb': 20, 'Divine Orb': 12 }),
];
const day = summarizePeriod(sameDay, 'Standard', 'day', NOW);
assert.deepEqual(day['Exalted Orb'], { type: 'Exalted Orb', in: 15, out: 5, profit: 10, balance: 80 });
assert.deepEqual(day['Chaos Orb'], { type: 'Chaos Orb', in: 0, out: 17, profit: -17, balance: 20 });
assert.deepEqual(day['Divine Orb'], { type: 'Divine Orb', in: 1, out: 0, profit: 1, balance: 12 });

// A variacao conta no periodo da leitura de destino: a de ontem 23:59
// nao entra em "hoje", mas entra na semana e no mes; a de hoje 00:00 entra.
const dayBoundary = [
  snap(local(2026, 12, 23, 20), { 'Exalted Orb': 50 }),
  snap(local(2026, 12, 23, 23, 59), { 'Exalted Orb': 60 }),
  snap(local(2026, 12, 24, 0, 0), { 'Exalted Orb': 63 }),
];
assert.equal(summarizePeriod(dayBoundary, 'Standard', 'day', NOW)['Exalted Orb'].profit, 3);
assert.equal(summarizePeriod(dayBoundary, 'Standard', 'week', NOW)['Exalted Orb'].profit, 13);
assert.equal(summarizePeriod(dayBoundary, 'Standard', 'month', NOW)['Exalted Orb'].profit, 13);

// Virada de semana: sabado 19/12 fora da semana (mas dentro do mes),
// domingo 20/12 dentro da semana.
const weekBoundary = [
  snap(local(2026, 12, 18), { 'Chaos Orb': 100 }),
  snap(local(2026, 12, 19, 23, 59), { 'Chaos Orb': 110 }),
  snap(local(2026, 12, 20, 0, 0), { 'Chaos Orb': 115 }),
];
assert.equal(summarizePeriod(weekBoundary, 'Standard', 'week', NOW)['Chaos Orb'].profit, 5);
assert.equal(summarizePeriod(weekBoundary, 'Standard', 'month', NOW)['Chaos Orb'].profit, 15);
assert.equal(summarizePeriod(weekBoundary, 'Standard', 'day', NOW)['Chaos Orb'].profit, 0);

// Virada de mes: 30/11 fora do mes, 01/12 dentro.
const monthBoundary = [
  snap(local(2026, 11, 29), { 'Divine Orb': 5 }),
  snap(local(2026, 11, 30, 23, 59), { 'Divine Orb': 8 }),
  snap(local(2026, 12, 1, 0, 0), { 'Divine Orb': 10 }),
];
assert.equal(summarizePeriod(monthBoundary, 'Standard', 'month', NOW)['Divine Orb'].profit, 2);
assert.equal(summarizePeriod(monthBoundary, 'Standard', 'week', NOW)['Divine Orb'].profit, 0);

// Liga diferente nao mistura: diff so entre leituras da mesma liga,
// mesmo intercaladas no tempo.
const twoLeagues = [
  snap(local(2026, 12, 24, 8), { 'Exalted Orb': 70 }, 'Standard'),
  snap(local(2026, 12, 24, 9), { 'Exalted Orb': 5 }, 'Conquerors of Wraeclast'),
  snap(local(2026, 12, 24, 10), { 'Exalted Orb': 75 }, 'Standard'),
  snap(local(2026, 12, 24, 11), { 'Exalted Orb': 9 }, 'Conquerors of Wraeclast'),
];
assert.deepEqual(snapshotLeagues(twoLeagues), ['Standard', 'Conquerors of Wraeclast']);
assert.equal(summarizePeriod(twoLeagues, 'Standard', 'day', NOW)['Exalted Orb'].profit, 5);
assert.equal(summarizePeriod(twoLeagues, 'Conquerors of Wraeclast', 'day', NOW)['Exalted Orb'].profit, 4);
assert.equal(readingDiffs(twoLeagues, 'Standard').length, 1);

// Moeda que zera e moeda nova: saida integral e entrada integral.
const zeroed = [
  snap(local(2026, 12, 24, 8), { 'Chaos Orb': 37 }),
  snap(local(2026, 12, 24, 12), { 'Mirror of Kalandra': 1 }),
];
const zeroedDay = summarizePeriod(zeroed, 'Standard', 'day', NOW);
assert.deepEqual(zeroedDay['Chaos Orb'], { type: 'Chaos Orb', in: 0, out: 37, profit: -37, balance: 0 });
assert.deepEqual(zeroedDay['Mirror of Kalandra'],
  { type: 'Mirror of Kalandra', in: 1, out: 0, profit: 1, balance: 1 });

// Snapshots fora de ordem sao ordenados; invalidos sao ignorados.
const shuffled = [sameDay[2], sameDay[0], { id: 'x', timestamp: 'lixo', league: 'Standard', counts: {} }, sameDay[1]];
assert.deepEqual(snapshotsForLeague(shuffled, 'Standard').map((s) => s.id),
  [sameDay[0].id, sameDay[1].id, sameDay[2].id]);
assert.equal(summarizePeriod(shuffled, 'Standard', 'day', NOW)['Exalted Orb'].profit, 10);

// Serie de saldos para o grafico, na ordem das leituras.
assert.deepEqual(balanceSeries(sameDay, 'Standard'), [
  { id: sameDay[0].id, timestamp: sameDay[0].timestamp, counts: { 'Exalted Orb': 70, 'Chaos Orb': 37, 'Divine Orb': 11 } },
  { id: sameDay[1].id, timestamp: sameDay[1].timestamp, counts: { 'Exalted Orb': 85, 'Chaos Orb': 37, 'Divine Orb': 12 } },
  { id: sameDay[2].id, timestamp: sameDay[2].timestamp, counts: { 'Exalted Orb': 80, 'Chaos Orb': 20, 'Divine Orb': 12 } },
]);

// Os tres periodos de uma vez batem com as chamadas separadas.
const all = summarizeAllPeriods(dayBoundary, 'Standard', NOW);
assert.equal(all.day['Exalted Orb'].profit, 3);
assert.equal(all.week['Exalted Orb'].profit, 13);
assert.equal(all.month['Exalted Orb'].profit, 13);

console.log('dashboardLogic: todos os testes passaram');
