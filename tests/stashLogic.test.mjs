import assert from 'node:assert/strict';
import { applyReading, assessReading, diffCounts, entriesFromDiff, formatDiffSummary, lastSnapshotFor, latestReadingView, matchesSearch, migrateLegacyPendingEntries, normalizeCounts, normalizeSearchText, sortEntriesByValue, undoLastSnapshot } from '../src/stashLogic.mjs';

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

// --- Leitura automatica ---
const cleanReading = (counts, ts = TS, extra = {}) => ({
  timestamp: ts,
  league: 'Standard',
  counts,
  unread: extra.unread || [],
  emptySlots: extra.emptySlots || [],
  detection: extra.detection || { detected: true, scale: 1, offsetX: 0, offsetY: 0, score: 0.32 },
});
const baseCounts = { 'Exalted Orb': 70, 'Chaos Orb': 37, 'Divine Orb': 11, 'Mirror of Kalandra': 0 };

// Limpa: detectado, so lidos + vazios.
{
  const a = assessReading(cleanReading(baseCounts, TS, {
    unread: ['Mirror of Kalandra'], emptySlots: ['Mirror of Kalandra'],
  }));
  assert.equal(a.clean, true);
  assert.equal(a.matched, 3);
  assert.deepEqual(a.illegible, []);
}
// Ilegivel de verdade, fallback e poucos slots: pendente.
assert.deepEqual(
  assessReading(cleanReading(baseCounts, TS, { unread: ['Divine Orb'] })).reasons,
  ['ilegivel'],
);
assert.deepEqual(
  assessReading(cleanReading(baseCounts, TS, { detection: { detected: false } })).reasons,
  ['fallback'],
);
assert.ok(assessReading(cleanReading({ 'Divine Orb': 1 })).reasons.includes('poucos-slots'));

// Primeira leitura limpa vira base automatica, sem lancamentos.
let autoSeq = 0;
const autoId = () => 'auto-' + (++autoSeq);
const emptyState = { snapshots: [], pendingReading: null, lastReading: null, league: 'Standard' };
const first = applyReading(emptyState, cleanReading(baseCounts), { makeId: autoId });
assert.equal(first.outcome, 'base');
assert.equal(first.state.snapshots.length, 1);
assert.equal(first.state.snapshots[0].auto, true);
assert.deepEqual(first.entries, []);
assert.equal(first.state.pendingReading, null);
assert.equal(emptyState.snapshots.length, 0); // nao muta a entrada

// Segunda leitura limpa salva direto com lancamentos aplicados.
const second = applyReading(
  first.state,
  cleanReading({ ...baseCounts, 'Exalted Orb': 82, 'Chaos Orb': 34 }, '2026-12-24T15:00:00.000Z'),
  { makeId: autoId },
);
assert.equal(second.outcome, 'saved');
assert.equal(second.state.snapshots.length, 2);
assert.deepEqual(
  second.entries.map((e) => [e.type, e.delta, e.snapshotId === second.snapshot.id]),
  [['Exalted Orb', 12, true], ['Chaos Orb', -3, true]],
);
assert.equal(formatDiffSummary(second.diff), '+12 Exalted Orb, -3 Chaos Orb');
assert.equal(formatDiffSummary([]), 'sem variação');

// Leitura repetida sem variacao: nao duplica snapshot nem lancamento.
const again = applyReading(
  second.state,
  cleanReading({ ...baseCounts, 'Exalted Orb': 82, 'Chaos Orb': 34 }, '2026-12-24T16:00:00.000Z'),
  { makeId: autoId },
);
assert.equal(again.outcome, 'unchanged');
assert.equal(again.state.snapshots.length, 2);
assert.deepEqual(again.entries, []);
assert.equal(again.state.lastReading.timestamp, '2026-12-24T16:00:00.000Z');

// Leitura duvidosa nao salva: pendente com motivo, registros intactos.
const doubtful = applyReading(
  second.state,
  cleanReading(baseCounts, '2026-12-24T17:00:00.000Z', { unread: ['Divine Orb'] }),
  { makeId: autoId },
);
assert.equal(doubtful.outcome, 'pending');
assert.equal(doubtful.state.snapshots.length, 2);
assert.deepEqual(doubtful.state.pendingReading.reviewReasons, ['ilegivel']);

// Confirmar revisao (pendente antiga) salva com counts editados.
const confirmed = applyReading(
  doubtful.state,
  doubtful.state.pendingReading,
  { confirmed: true, editedCounts: { ...baseCounts, 'Exalted Orb': 82, 'Chaos Orb': 34, 'Divine Orb': 13 }, makeId: autoId },
);
assert.equal(confirmed.outcome, 'saved');
assert.equal(confirmed.state.pendingReading, null);
assert.equal(confirmed.state.snapshots.length, 3);
assert.equal(confirmed.snapshot.auto, false);
assert.deepEqual(confirmed.entries.map((e) => [e.type, e.delta]), [['Divine Orb', 2]]);

// Desfazer remove o ultimo snapshot e a tabela volta ao registro
// anterior, sem tocar nos snapshots anteriores.
{
  const undone = undoLastSnapshot(confirmed.state);
  assert.equal(undone.removed.id, confirmed.snapshot.id);
  assert.equal(undone.state.snapshots.length, 2);
  assert.equal(undone.state.lastReading.snapshotId, second.snapshot.id);
  assert.equal(undoLastSnapshot({ snapshots: [] }).removed, null);
}

// --- Tabela de consulta sempre visivel + migracao legada ---

// Apos F7 automatico (saved), a tabela mostra a leitura que acabou de
// salvar: todas as moedas, quantidade, anterior, variacao e estado.
{
  const view = latestReadingView(second.state);
  assert.equal(view.editable, false);
  assert.equal(view.timestamp, '2026-12-24T15:00:00.000Z');
  assert.deepEqual(
    view.rows.map((r) => [r.name, r.count, r.previous, r.delta, r.status]).sort(),
    [
      ['Chaos Orb', 34, 37, -3, 'lido'],
      ['Divine Orb', 11, 11, 0, 'lido'],
      ['Exalted Orb', 82, 70, 12, 'lido'],
      ['Mirror of Kalandra', 0, 0, 0, 'lido'],
    ].sort(),
  );
}

// Ao reabrir o app sem lastReading (estado antigo), a tabela mostra o
// ultimo snapshot salvo com a variacao contra o anterior.
{
  const legacyState = { snapshots: second.state.snapshots, pendingReading: null };
  const view = latestReadingView(legacyState);
  assert.equal(view.timestamp, '2026-12-24T15:00:00.000Z');
  assert.equal(view.rows.find((r) => r.name === 'Exalted Orb').delta, 12);
  assert.equal(view.rows.find((r) => r.name === 'Exalted Orb').status, 'lido');
}

// Leitura sem variacao: tabela mostra a leitura nova, mantendo a
// variacao do ultimo snapshot salvo (nada duplicado).
{
  const view = latestReadingView(again.state);
  assert.equal(view.timestamp, '2026-12-24T16:00:00.000Z');
  assert.equal(view.rows.find((r) => r.name === 'Exalted Orb').delta, 12);
}

// Leitura duvidosa: tabela editavel com estado ilegivel/vazio e
// diagnostico; leitura salva guarda o diagnostico no snapshot.
{
  const withDiag = applyReading(second.state, {
    ...cleanReading({ ...baseCounts, 'Exalted Orb': 90, 'Vaal Orb': 5 }, '2026-12-24T18:00:00.000Z', {
      unread: ['Divine Orb', 'Mirror of Kalandra'],
      emptySlots: ['Mirror of Kalandra'],
    }),
    diagnostics: { 'Divine Orb': { text: '1', scores: [0.4], ambiguous: true } },
  }, { makeId: autoId });
  assert.equal(withDiag.outcome, 'pending');
  const view = latestReadingView(withDiag.state);
  assert.equal(view.editable, true);
  assert.deepEqual(view.reviewReasons, ['ilegivel']);
  const divine = view.rows.find((r) => r.name === 'Divine Orb');
  assert.equal(divine.status, 'ilegível');
  assert.equal(divine.diagnostic.ambiguous, true);
  assert.equal(view.rows.find((r) => r.name === 'Mirror of Kalandra').status, 'vazio');

  const saved = applyReading(withDiag.state, withDiag.state.pendingReading, {
    confirmed: true,
    editedCounts: { ...baseCounts, 'Exalted Orb': 90, 'Vaal Orb': 5 },
    makeId: autoId,
  });
  const savedView = latestReadingView(saved.state);
  assert.equal(savedView.editable, false);
  assert.equal(savedView.rows.find((r) => r.name === 'Divine Orb').diagnostic.text, '1');
}

// Sem nenhuma leitura: sem tabela.
assert.equal(latestReadingView({ snapshots: [], pendingReading: null, lastReading: null }), null);

// Fila legada aprovar/rejeitar: migra sozinha para registros, some do
// estado, nao duplica se rodar de novo e nao perde lancamento.
{
  const legacyState = {
    snapshots: second.state.snapshots,
    pendingReading: null,
    autoSaveReading: false,
    pendingEntries: [
      { id: 'leg-1', timestamp: TS, type: 'Exalted Orb', delta: 12, kind: 'gain', league: 'Standard', snapshotId: 's1' },
      { id: 'leg-2', timestamp: TS, type: 'Chaos Orb', delta: -3, kind: 'out', league: 'Standard', snapshotId: 's1' },
    ],
  };
  const migrated = migrateLegacyPendingEntries(legacyState, []);
  assert.equal(migrated.migrated, 2);
  assert.deepEqual(migrated.records.map((r) => [r.id, r.type, r.amount, r.source]),
    [['leg-1', 'Exalted Orb', 12, 'bau-legado'], ['leg-2', 'Chaos Orb', -3, 'bau-legado']]);
  assert.equal('pendingEntries' in migrated.state, false);
  assert.equal('autoSaveReading' in migrated.state, false);
  const againMig = migrateLegacyPendingEntries(legacyState, migrated.records);
  assert.deepEqual(againMig.records, []); // ids ja aplicados: nao duplica
  assert.equal(againMig.migrated, 2);
}

console.log('stashLogic: todos os testes passaram');
