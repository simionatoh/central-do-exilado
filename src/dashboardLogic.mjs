// Logica pura da Visao Geral: entrou/saiu/lucro por moeda a partir dos
// snapshots confirmados das leituras do bau. Sem precos nem conversao:
// a conta e nas proprias moedas. Testavel em node
// (tests/dashboardLogic.test.mjs).

import { diffCounts, normalizeCounts } from './stashLogic.mjs';

// Moedas em destaque na tela principal (lucro separado por moeda).
export const HEADLINE_CURRENCIES = ['Exalted Orb', 'Chaos Orb', 'Divine Orb'];

export const PERIODS = ['day', 'week', 'month'];

// Intervalo [inicio, fim) do periodo no fuso local. Semana comeca no
// domingo, como a Visao Geral antiga ja fazia.
export function periodRange(period, now = new Date()) {
  const ref = now instanceof Date ? now : new Date(now);
  if (period === 'week') {
    const start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - ref.getDay());
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
    return { start, end };
  }
  if (period === 'month') {
    const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
    const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 1);
    return { start, end };
  }
  const start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const end = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 1);
  return { start, end };
}

// Ligas que tem pelo menos um snapshot confirmado (ordem de aparicao).
export function snapshotLeagues(snapshots) {
  const leagues = [];
  for (const s of snapshots || []) {
    if (s && s.league && !leagues.includes(s.league)) leagues.push(s.league);
  }
  return leagues;
}

// Snapshots confirmados de uma liga, em ordem cronologica. Leitura
// pendente nao entra aqui (nem existe neste formato), e snapshots de
// outra liga nunca se misturam na conta.
export function snapshotsForLeague(snapshots, league) {
  return (snapshots || [])
    .filter((s) => s && s.league === league && Number.isFinite(Date.parse(s.timestamp)))
    .map((s) => ({ ...s, counts: normalizeCounts(s.counts) }))
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}

// Variacoes entre leituras consecutivas da mesma liga. A primeira
// leitura e so a base e nao gera variacao. Cada variacao carrega a
// data/hora da leitura de destino: e ela que decide o periodo.
export function readingDiffs(snapshots, league) {
  const ordered = snapshotsForLeague(snapshots, league);
  const diffs = [];
  for (let i = 1; i < ordered.length; i++) {
    diffs.push({
      id: ordered[i].id,
      timestamp: ordered[i].timestamp,
      previousTimestamp: ordered[i - 1].timestamp,
      league,
      changes: diffCounts(ordered[i - 1].counts, ordered[i].counts),
    });
  }
  return diffs;
}

// Resumo de um periodo: para cada moeda ja vista nos snapshots da liga,
// quanto entrou (soma das altas), quanto saiu (soma das baixas, em
// modulo) e o lucro (entrou - saiu), so das variacoes cuja leitura de
// destino cai no periodo. balance e o saldo na ultima leitura da liga.
export function summarizePeriod(snapshots, league, period, now = new Date()) {
  const ordered = snapshotsForLeague(snapshots, league);
  const { start, end } = periodRange(period, now);
  const rows = {};
  const ensure = (type) => {
    if (!rows[type]) rows[type] = { type, in: 0, out: 0, profit: 0, balance: 0 };
    return rows[type];
  };
  for (const s of ordered) {
    for (const type of Object.keys(s.counts)) ensure(type);
  }
  for (const diff of readingDiffs(ordered, league)) {
    const at = Date.parse(diff.timestamp);
    if (at < start.getTime() || at >= end.getTime()) continue;
    for (const change of diff.changes) {
      const row = ensure(change.type);
      if (change.delta > 0) row.in += change.delta;
      else row.out += -change.delta;
    }
  }
  const last = ordered.length ? ordered[ordered.length - 1] : null;
  for (const row of Object.values(rows)) {
    row.profit = row.in - row.out;
    row.balance = last ? last.counts[row.type] || 0 : 0;
  }
  return rows;
}

// Resumo dos tres periodos de uma vez: { day, week, month }.
export function summarizeAllPeriods(snapshots, league, now = new Date()) {
  const out = {};
  for (const period of PERIODS) out[period] = summarizePeriod(snapshots, league, period, now);
  return out;
}

// Serie de saldos das moedas pedidas ao longo das leituras da liga,
// para o grafico de evolucao do relatorio detalhado.
export function balanceSeries(snapshots, league, currencies = HEADLINE_CURRENCIES) {
  return snapshotsForLeague(snapshots, league).map((s) => {
    const counts = {};
    for (const type of currencies) counts[type] = s.counts[type] || 0;
    return { id: s.id, timestamp: s.timestamp, counts };
  });
}
