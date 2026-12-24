// Logica pura da leitura da stash: diff entre snapshots e geracao de
// lancamentos pendentes. Sem dependencias, testavel em node
// (tests/stashLogic.test.mjs).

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

// Lancamentos pendentes a partir do diff. Primeira leitura (previous
// null/undefined) e so a base: nenhum lancamento.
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
  const q = normalizeSearchText(query);
  if (!q) return true;
  return normalizeSearchText(name).includes(q);
}
