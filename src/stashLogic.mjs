// Logica pura da leitura da stash: diff entre snapshots, salvamento
// automatico, tabela da ultima leitura e migracao dos lancamentos
// legados. Sem dependencias, testavel em node (tests/stashLogic.test.mjs).
// A imagem da leitura nunca entra aqui: so quantidades e diagnostico em
// texto (estado do slot e confianca dos digitos).

import { matchesTranslated, t } from './i18n.mjs';

export function normalizeCounts(counts) {
  const out = {};
  if (!counts || typeof counts !== 'object') return out;
  for (const [name, value] of Object.entries(counts)) {
    const n = Math.floor(Number(value));
    out[name] = Number.isFinite(n) && n > 0 ? n : 0;
  }
  return out;
}

// Diff entre dois mapas de contagens. Retorna apenas o que mudou:
// [{ type, before, after, delta }] com delta != 0.
export function diffCounts(previous, current) {
  const prev = normalizeCounts(previous);
  const curr = normalizeCounts(current);
  const names = new Set([...Object.keys(prev), ...Object.keys(curr)]);
  const diff = [];
  for (const type of names) {
    const before = prev[type] || 0;
    const after = curr[type] || 0;
    if (after !== before) diff.push({ type, before, after, delta: after - before });
  }
  // Ganhos primeiro (maior delta), depois saidas.
  diff.sort((a, b) => b.delta - a.delta);
  return diff;
}

// Lancamentos a partir do diff (aplicados direto, sem fila de
// aprovacao). Primeira leitura (previous null/undefined) e so a base:
// nenhum lancamento.
export function entriesFromDiff(previous, current, timestamp, makeId) {
  if (previous === null || previous === undefined) return [];
  const id = makeId || (() => Date.now().toString() + Math.random().toString(36).slice(2));
  return diffCounts(previous, current).map((d) => ({
    id: id(),
    timestamp,
    type: d.type,
    delta: d.delta,
    kind: d.delta > 0 ? 'gain' : 'out',
  }));
}

// --- Leitura automatica (sem confirmacao manual) ---
//
// Regra: leitura limpa salva direto; leitura duvidosa fica pendente
// para revisao. Limpa = painel detectado, nenhum slot ilegivel de
// verdade (vazio nao conta) e pelo menos MIN_MATCHED_AUTO slots com
// numero. Abaixo disso pode ser tela errada ou bau quase vazio: quem
// decide e o usuario, na tabela de revisao.
export const MIN_MATCHED_AUTO = 3;

// Getters: o rotulo e lido na exibicao, entao trocar o idioma com a
// leitura pendente na tela traduz na hora (o estado guarda so o codigo
// do motivo: 'ilegivel' | 'fallback' | 'poucos-slots').
export const REVIEW_REASON_LABELS = {
  get ilegivel() {
    return t('slot(s) ilegível(is) — confira os destacados em azul',
      'unreadable slot(s) — check the ones highlighted in blue');
  },
  get fallback() {
    return t('painel do baú não foi localizado automaticamente',
      'the stash panel was not located automatically');
  },
  get 'poucos-slots'() {
    return t('poucos números lidos (baú aberto na aba Currency?)',
      'few numbers read (is the stash open on the Currency tab?)');
  },
};

// Avalia uma leitura: quantos slots com numero, quais ilegiveis de
// verdade (nao lidos que nao sao vazios) e os motivos para revisao.
export function assessReading(reading) {
  const counts = (reading && reading.counts) || {};
  const unread = (reading && reading.unread) || [];
  const empty = new Set((reading && reading.emptySlots) || []);
  const illegible = unread.filter((name) => !empty.has(name));
  const matched = Object.keys(counts).length - unread.length;
  const reasons = [];
  if (illegible.length) reasons.push('ilegivel');
  if (!reading || !reading.detection || !reading.detection.detected) reasons.push('fallback');
  if (matched < MIN_MATCHED_AUTO) reasons.push('poucos-slots');
  return { clean: reasons.length === 0, reasons, illegible, matched, empty: empty.size };
}

// Resumo curto da variacao para a mensagem de sucesso, ex.:
// "+12 Exalted Orb, -3 Chaos Orb". Sem mudanca: "sem variação".
export function formatDiffSummary(diff, limit = 4) {
  if (!diff || !diff.length) return t('sem variação', 'no change');
  const parts = diff.slice(0, limit).map((d) => (d.delta > 0 ? '+' : '') + d.delta + ' ' + d.type);
  if (diff.length > limit) {
    const rest = diff.length - limit;
    parts.push(t('e mais ' + rest + ' moeda(s)',
      'and ' + rest + (rest === 1 ? ' more currency' : ' more currencies')));
  }
  return parts.join(', ');
}

const defaultId = () => Date.now().toString() + Math.random().toString(36).slice(2);

// Metadados em texto de uma leitura, para a tabela de consulta continuar
// mostrando estado/diagnostico depois de salvar e ao reabrir o app.
// Nunca inclui imagem.
function readingMeta(reading, counts, snapshotId) {
  return {
    timestamp: reading.timestamp,
    league: reading.league,
    counts: normalizeCounts(counts || reading.counts),
    unread: [...(reading.unread || [])],
    emptySlots: [...(reading.emptySlots || [])],
    diagnostics: reading.diagnostics || {},
    detection: reading.detection || null,
    snapshotId: snapshotId || null,
  };
}

function snapshotAsReading(snapshot) {
  if (!snapshot) return null;
  return {
    timestamp: snapshot.timestamp,
    league: snapshot.league,
    counts: normalizeCounts(snapshot.counts),
    unread: [...(snapshot.unread || [])],
    emptySlots: [...(snapshot.emptySlots || [])],
    diagnostics: snapshot.diagnostics || {},
    detection: snapshot.detection || null,
    snapshotId: snapshot.id,
    // Snapshots antigos nao guardavam diagnostico: a tabela marca as
    // linhas como "salvo" em vez de fingir que sabe o estado do slot.
    hasDiagnostics: Array.isArray(snapshot.unread),
  };
}

// Migracao unica da fila legada de lancamentos pendentes (fluxo antigo
// de aprovar/rejeitar, removido da interface): cada lancamento vira um
// registro de moeda aplicado automaticamente, com o mesmo id (rodar de
// novo nao duplica), e a fila some do estado. Nada e descartado: o
// snapshot que gerou o lancamento ja contava no lucro; o registro e o
// que faltava na aba Moedas. Retorna { state, records, migrated }.
export function migrateLegacyPendingEntries(state, existingRecords = []) {
  const base = { snapshots: [], pendingReading: null, ...(state || {}) };
  const legacy = Array.isArray(base.pendingEntries) ? base.pendingEntries : [];
  const { pendingEntries, autoSaveReading, lastReadingAt, ...rest } = base;
  const cleanState = { ...rest, lastReading: base.lastReading || null };
  if (!legacy.length) return { state: cleanState, records: [], migrated: 0 };
  const knownIds = new Set((existingRecords || []).map((r) => r && r.id));
  const records = [];
  for (const entry of legacy) {
    if (!entry || entry.id == null || knownIds.has(entry.id)) continue;
    const delta = Number.isFinite(Number(entry.delta))
      ? Number(entry.delta)
      : (entry.kind === 'out' ? -1 : 1) * Math.abs(Number(entry.amount) || 0);
    if (!entry.type || !delta) continue;
    records.push({
      id: entry.id,
      type: entry.type,
      amount: delta,
      timestamp: entry.timestamp,
      league: entry.league || base.league || 'Standard',
      char: entry.char || '',
      source: 'bau-legado',
      snapshotId: entry.snapshotId || null,
    });
    knownIds.add(entry.id);
  }
  return { state: cleanState, records, migrated: legacy.length };
}

// Aplica uma leitura ao estado do bau. Nao muta o estado recebido;
// retorna { state, outcome, snapshot, entries, diff, assessment }.
//
// outcome:
// - 'pending':   leitura duvidosa: fica para revisao na propria tabela,
//                nada e salvo como registro ainda.
// - 'base':      primeira leitura da liga: salva como base, sem
//                lancamentos.
// - 'saved':     snapshot salvo e lancamentos ja aplicados (entries
//                com snapshotId, para o desfazer reverter).
// - 'unchanged': nada mudou vs ultimo registro da liga: nao cria
//                snapshot nem lancamento (sem lucro duplicado); a
//                tabela passa a mostrar esta leitura (state.lastReading)
//                com a variacao do ultimo snapshot salvo.
//
// options: { confirmed (usuario conferiu a leitura duvidosa na tabela:
// salva mesmo assim), editedCounts, makeId }. Leitura limpa SEMPRE
// salva sozinha, sem confirmacao. Leitura nova limpa substitui uma
// duvidosa antiga ainda nao revisada (obsoleta).
export function applyReading(state, reading, options = {}) {
  const confirmed = options.confirmed === true;
  const makeId = options.makeId || defaultId;
  const assessment = assessReading(reading);
  // Nao mexe numa eventual fila legada: quem a migra (aplicando os
  // registros) e migrateLegacyPendingEntries, chamado na abertura.
  const { autoSaveReading, lastReadingAt, ...incoming } = state || {};
  const base = {
    snapshots: [],
    pendingReading: null,
    calibration: { dx: 0, dy: 0, scale: 1 },
    league: 'Standard',
    lastReading: null,
    ...incoming,
  };

  if (!confirmed && !assessment.clean) {
    const reasons = assessment.reasons;
    return {
      state: {
        ...base,
        league: reading.league || base.league,
        pendingReading: { ...reading, reviewReasons: reasons },
      },
      outcome: 'pending',
      snapshot: null,
      entries: [],
      diff: [],
      assessment: { ...assessment, reasons },
    };
  }

  const counts = normalizeCounts(options.editedCounts || reading.counts);
  const league = reading.league || base.league;
  const last = lastSnapshotFor(base.snapshots, league);
  const diff = last ? diffCounts(last.counts, counts) : [];

  if (last && diff.length === 0) {
    return {
      state: {
        ...base,
        league,
        pendingReading: null,
        lastReading: readingMeta(reading, counts, last.id),
      },
      outcome: 'unchanged',
      snapshot: null,
      entries: [],
      diff,
      assessment,
    };
  }

  const snapshot = {
    id: makeId(),
    timestamp: reading.timestamp,
    league,
    counts,
    auto: !confirmed,
    unread: [...(reading.unread || [])],
    emptySlots: [...(reading.emptySlots || [])],
    diagnostics: reading.diagnostics || {},
    detection: reading.detection || null,
  };
  const entries = entriesFromDiff(last ? last.counts : null, counts, reading.timestamp, makeId)
    .map((e) => ({ ...e, league, snapshotId: snapshot.id }));
  snapshot.entryIds = entries.map((e) => e.id);

  return {
    state: {
      ...base,
      league,
      snapshots: [...base.snapshots, snapshot],
      pendingReading: null,
      lastReading: readingMeta(reading, counts, snapshot.id),
    },
    outcome: last ? 'saved' : 'base',
    snapshot,
    entries,
    diff,
    assessment,
  };
}

// Desfaz a ultima leitura salva: remove o snapshot mais recente e
// volta a tabela de consulta para o registro anterior. Retorna tambem
// o snapshot removido para a interface apagar os registros ja
// aplicados dele (records com snapshotId). Sem snapshot, removed e null.
export function undoLastSnapshot(state, league = null) {
  const { autoSaveReading, lastReadingAt, ...incoming } = state || {};
  const base = { snapshots: [], pendingReading: null, lastReading: null, ...incoming };
  // Com liga informada, desfaz só a última leitura DAQUELA liga: a
  // stash de uma liga não tem nada a ver com a de outra.
  let idx = base.snapshots.length - 1;
  if (league) {
    idx = -1;
    for (let i = base.snapshots.length - 1; i >= 0; i--) {
      if (base.snapshots[i] && base.snapshots[i].league === league) { idx = i; break; }
    }
  }
  if (idx < 0) return { state: base, removed: null };
  const removed = base.snapshots[idx];
  const snapshots = base.snapshots.filter((_, i) => i !== idx);
  const previous = lastSnapshotFor(snapshots, removed.league);
  // A tabela de consulta só muda se ela mostrava a leitura removida;
  // leitura duvidosa em revisao e leitura de outra liga nao sao afetadas.
  const showingRemoved = !base.pendingReading
    && (!base.lastReading || base.lastReading.snapshotId === removed.id
      || base.lastReading.league === removed.league);
  return {
    state: {
      ...base,
      snapshots,
      lastReading: showingRemoved ? snapshotAsReading(previous) : base.lastReading,
    },
    removed,
  };
}

// Visao da tabela de consulta da aba Bau: a leitura duvidosa em revisao
// (editavel) ou a ultima leitura salva (so consulta), sempre com todas
// as moedas, quantidade atual, leitura anterior, variacao, estado do
// slot (lido/vazio/ilegivel) e diagnostico. E o que fica visivel ao
// abrir o app e logo depois do F7. Retorna null se nunca houve leitura.
export function latestReadingView(state, league = null) {
  const base = { snapshots: [], pendingReading: null, lastReading: null, ...(state || {}) };
  const snapshots = Array.isArray(base.snapshots) ? base.snapshots : [];
  // Com liga informada, a tabela mostra só leitura daquela liga:
  // pendente ou última leitura de outra liga nunca aparecem aqui.
  const pending = base.pendingReading
    && (!league || base.pendingReading.league === league)
    ? base.pendingReading : null;
  let reading = null;
  let previous = null;
  let editable = false;

  if (pending) {
    reading = { ...pending, hasDiagnostics: true };
    previous = lastSnapshotFor(snapshots, pending.league);
    editable = true;
  } else if (base.lastReading && (!league || base.lastReading.league === league)) {
    reading = { ...base.lastReading, hasDiagnostics: true };
    // Variacao vs o snapshot anterior ao que esta leitura salvou (ou ao
    // ultimo, se ela nao mudou nada): e a variacao que a leitura gerou.
    let idx = snapshots.findIndex((snap) => snap && snap.id === reading.snapshotId);
    if (idx < 0) {
      const last = lastSnapshotFor(snapshots, reading.league);
      idx = last ? snapshots.indexOf(last) : -1;
    }
    for (let i = idx - 1; i >= 0; i--) {
      if (snapshots[i] && snapshots[i].league === reading.league) { previous = snapshots[i]; break; }
    }
  } else if (snapshots.length) {
    const last = league
      ? lastSnapshotFor(snapshots, league)
      : snapshots[snapshots.length - 1];
    if (!last) return null;
    reading = snapshotAsReading(last);
    for (let i = snapshots.length - 2; i >= 0; i--) {
      if (snapshots[i] && snapshots[i].league === last.league) { previous = snapshots[i]; break; }
    }
  }
  if (!reading) return null;

  const counts = normalizeCounts(reading.counts);
  const previousCounts = previous ? normalizeCounts(previous.counts) : {};
  const unread = new Set(reading.unread || []);
  const empty = new Set(reading.emptySlots || []);
  const names = new Set([...Object.keys(counts), ...Object.keys(previousCounts)]);
  const rows = [...names].map((name) => {
    const count = counts[name] || 0;
    const before = previous ? (previousCounts[name] || 0) : null;
    const status = unread.has(name)
      ? (empty.has(name) ? 'vazio' : 'ilegível')
      : (reading.hasDiagnostics ? 'lido' : 'salvo');
    return {
      name,
      count,
      previous: before,
      delta: before == null ? null : count - before,
      status,
      diagnostic: (reading.diagnostics || {})[name] || null,
    };
  });
  return {
    timestamp: reading.timestamp,
    league: reading.league,
    editable,
    reviewReasons: pending ? (pending.reviewReasons || []) : [],
    detection: reading.detection || null,
    previousTimestamp: previous ? previous.timestamp : null,
    rows,
  };
}

// Ultimo snapshot confirmado da mesma league (ou null).
export function lastSnapshotFor(snapshots, league) {
  if (!Array.isArray(snapshots)) return null;
  for (let i = snapshots.length - 1; i >= 0; i--) {
    if (snapshots[i] && snapshots[i].league === league) return snapshots[i];
  }
  return null;
}

// Ordena entradas [nome, quantidade] por valor (so exibicao; nao altera
// os dados). order 'desc' (padrao, maior primeiro) ou 'asc'; empate
// desempata pelo nome, para a ordem ser estavel.
export function sortEntriesByValue(entries, order) {
  const direction = order === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    const byValue = (Number(a[1]) || 0) - (Number(b[1]) || 0);
    if (byValue !== 0) return byValue * direction;
    return String(a[0]).localeCompare(String(b[0]));
  });
}

// Pesquisa por texto: insensivel a maiusculas e acentos, para achar a
// currency digitando parte do nome (ex.: "exalt", "jeweller", "orb de"
// nao casa, pois os nomes ficam como no jogo, em ingles).
export function normalizeSearchText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function matchesSearch(name, query) {
  return matchesTranslated(name, query);
}
