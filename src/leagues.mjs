// Lista unica de ligas do app. A liga atual e validada na abertura
// contra o endpoint publico de ligas do trade2 da GGG (ver
// electron/currentLeague.js); CURRENT_LEAGUE aqui e so o fallback
// offline/embutido, atualizado a cada temporada. Quando a validacao
// responde, e ela que manda: seletores, bau, Visao Geral, relatorio
// e verificador de preco passam a usar a liga validada.
//
// Sao 5 opcoes, escritas por extenso (sem sigla) para quem le
// entender: a liga atual nas variantes normal, Hardcore,
// Solo Self-Found e Hardcore Solo Self-Found, mais o Standard.
// Cada uma e separada: a stash de uma nao tem nada a ver com a de
// outra, e o app nunca soma nem mistura numeros entre elas.
import { trLeague, trLeagueFull } from './i18n.mjs';

export const CURRENT_LEAGUE = 'Conquerors of Wraeclast';

// As 5 opcoes a partir de uma liga atual qualquer (a validada na
// abertura, ou o fallback embutido quando nao ha rede).
export function leaguesForCurrent(currentLeague = CURRENT_LEAGUE) {
  const current = currentLeague || CURRENT_LEAGUE;
  return [
    current,
    'Hardcore ' + current,
    'Solo Self-Found ' + current,
    'Hardcore Solo Self-Found ' + current,
    'Standard',
  ];
}

export const LEAGUES = leaguesForCurrent(CURRENT_LEAGUE);

export const DEFAULT_LEAGUE = 'Standard';

// Nomes antigos (com sigla) ja salvos nos dados de quem usou a lista
// anterior: mapeiam para o nome por extenso sem perder dado nenhum.
// Ligas removidas da lista (Hardcore, Solo Self-Found e
// Hardcore Solo Self-Found permanentes) nao tem apelido: se tiverem
// leitura salva, continuam aparecendo como opcao extra.
export function normalizeLeagueName(league) {
  if (!league || typeof league !== 'string') return league;
  return league
    .replace(/^HC SSF /, 'Hardcore Solo Self-Found ')
    .replace(/^Hardcore SSF /, 'Hardcore Solo Self-Found ')
    .replace(/^HC /, 'Hardcore ')
    .replace(/^SSF /, 'Solo Self-Found ');
}

// Nome curto para mostrar na tela (combo e rotulos): sem repetir o
// nome da liga em todas as opcoes.
export function leagueDisplayName(league) {
  return trLeague(String(normalizeLeagueName(league) || '')
    .replace(/^HC SSF /, 'Hardcore Solo Self-Found ')
    .replace(/^HC /, 'Hardcore ')
    .replace(/^SSF /, 'Solo Self-Found ')
    .replace(/ SSF$/, ' Solo Self-Found'));
}

// Opções do seletor: as 5 ligas sempre, mais qualquer liga antiga já
// salva nos dados (ex.: permanente removida da lista, ou nome digitado
// à mão numa versão anterior) para nenhum dado sumir da tela. Nomes
// antigos com sigla viram o nome por extenso, sem duplicar.
export function leagueOptions(extraLeagues = [], activeLeague = null, currentLeague = CURRENT_LEAGUE) {
  const options = leaguesForCurrent(currentLeague);
  for (const league of [...(extraLeagues || []), activeLeague]) {
    const normalized = normalizeLeagueName(league);
    if (normalized && !options.includes(normalized)) options.push(normalized);
  }
  return options;
}

export function isSsfLeague(league) {
  const normalized = normalizeLeagueName(league) || '';
  return normalized === 'Solo Self-Found'
    || normalized === 'Hardcore Solo Self-Found'
    || normalized.startsWith('Solo Self-Found ')
    || normalized.startsWith('Hardcore Solo Self-Found ');
}

// Liga de comércio correspondente, para o verificador de preço:
// Solo Self-Found não tem mercado, então o preço de referência vem
// da liga de troca da mesma família. Os valores são os ids que a API
// de comércio espera (com sigla), diferentes do nome da tela.
// Liga desconhecida retorna null (quem chama cai para a primeira
// liga da lista do trade).
export function tradeLeagueFor(league, currentLeague = CURRENT_LEAGUE) {
  const normalized = normalizeLeagueName(league);
  if (!normalized) return null;
  if (normalized === 'Standard') return 'Standard';
  if (normalized === 'Hardcore') return 'Hardcore';
  if (normalized === 'Solo Self-Found') return 'Standard';
  if (normalized === 'Hardcore Solo Self-Found') return 'Hardcore';
  const current = currentLeague || CURRENT_LEAGUE;
  if (normalized === current) return current;
  if (normalized === 'Hardcore ' + current) return 'HC ' + current;
  if (normalized === 'Solo Self-Found ' + current) return current;
  if (normalized === 'Hardcore Solo Self-Found ' + current) return 'HC ' + current;
  return null;
}

// ---------- mover dados de uma liga para outra ----------
//
// Para quem leu o bau na liga errada (ex.: tudo salvo em Standard,
// mas a pessoa joga na liga atual): leituras, leitura pendente,
// registros/historico e Meu equipamento da origem passam para o
// destino, e a liga ativa vira o destino. NUNCA automatico: quem
// joga Standard de verdade nao pode perder a separacao entre ligas;
// e uma acao manual em Configuracoes, com confirmacao.
//
// Se o destino ja tiver dados, mescla sem perder nada: snapshots em
// ordem cronologica, registros todos mantidos, e no equipamento a
// peca que ja esta no destino prevalece em conflito de slot (a da
// origem completa os slots vazios; joias somam). Origem fica vazia.
// Dados de outras ligas nao sao tocados. Nao muta a entrada.

function effectiveLeague(league) {
  return normalizeLeagueName(league || DEFAULT_LEAGUE);
}

function gearItemCount(gear) {
  if (!gear || typeof gear !== 'object') return 0;
  return Object.keys(gear.items || {}).length
    + (Array.isArray(gear.jewels) ? gear.jewels.length : 0);
}

// Quantos dados uma liga tem, para a tela explicar a mescla antes
// de confirmar.
export function countLeagueData(data, league) {
  const target = effectiveLeague(league);
  const stashState = (data && data.stashState) || {};
  const snapshots = (stashState.snapshots || [])
    .filter((snap) => snap && effectiveLeague(snap.league) === target).length;
  const records = ((data && data.currencies) || [])
    .filter((c) => c && effectiveLeague(c.league) === target).length;
  const gearItems = gearItemCount(data && data.myGear ? data.myGear[target] : null);
  const pending = stashState.pendingReading
    && effectiveLeague(stashState.pendingReading.league) === target ? 1 : 0;
  return { snapshots, records, gearItems, pending, total: snapshots + records + gearItems + pending };
}

export function moveLeagueData(data, fromLeague, toLeague) {
  const from = effectiveLeague(fromLeague);
  const to = effectiveLeague(toLeague);
  const stashState = (data && data.stashState) || {};
  const currencies = (data && data.currencies) || [];
  const myGear = (data && data.myGear) || {};
  if (!from || !to || from === to) {
    return {
      ok: false, reason: 'same-league', from, to,
      stashState, currencies, myGear, activeLeague: from,
      moved: { snapshots: 0, records: 0, gearItems: 0, pending: 0 },
      destinationHadData: false,
    };
  }

  const destinationHadData = countLeagueData(data, to).total > 0;

  let movedSnapshots = 0;
  const snapshots = (stashState.snapshots || []).map((snap) => {
    if (!snap || effectiveLeague(snap.league) !== from) return snap;
    movedSnapshots += 1;
    return { ...snap, league: to };
  }).sort((a, b) => {
    const ta = Date.parse(a && a.timestamp) || 0;
    const tb = Date.parse(b && b.timestamp) || 0;
    return ta - tb;
  });

  let movedPending = 0;
  let pendingReading = stashState.pendingReading || null;
  if (pendingReading && effectiveLeague(pendingReading.league) === from) {
    pendingReading = { ...pendingReading, league: to };
    movedPending = 1;
  }

  // Ultima leitura: a da origem passa para o destino; se o destino
  // ja tinha uma leitura salva mais nova, a tabela mostra essa.
  let lastReading = stashState.lastReading || null;
  if (lastReading && effectiveLeague(lastReading.league) === from) {
    lastReading = { ...lastReading, league: to };
  }
  if (lastReading && effectiveLeague(lastReading.league) === to) {
    const latestDest = [...snapshots].reverse()
      .find((snap) => snap && effectiveLeague(snap.league) === to);
    if (latestDest
      && (Date.parse(latestDest.timestamp) || 0) > (Date.parse(lastReading.timestamp) || 0)) {
      lastReading = {
        timestamp: latestDest.timestamp,
        league: to,
        counts: { ...(latestDest.counts || {}) },
        unread: [...(latestDest.unread || [])],
        emptySlots: [...(latestDest.emptySlots || [])],
        diagnostics: latestDest.diagnostics || {},
        detection: latestDest.detection || null,
        snapshotId: latestDest.id || null,
      };
    }
  }

  let movedRecords = 0;
  const nextCurrencies = currencies.map((c) => {
    if (!c || effectiveLeague(c.league) !== from) return c;
    movedRecords += 1;
    return { ...c, league: to };
  });

  const originGear = myGear[from] || null;
  const destGear = myGear[to] || null;
  const movedGearItems = gearItemCount(originGear);
  const nextMyGear = { ...myGear };
  delete nextMyGear[from];
  if (originGear && (movedGearItems > 0 || !destGear)) {
    const merged = {
      items: { ...(originGear.items || {}), ...((destGear && destGear.items) || {}) },
      jewels: [
        ...((destGear && destGear.jewels) || []),
        ...(originGear.jewels || []),
      ],
      updatedAt: [destGear && destGear.updatedAt, originGear.updatedAt]
        .filter(Boolean).sort().pop() || null,
      source: (destGear && destGear.source) || originGear.source || null,
      level: (destGear && destGear.level) ?? originGear.level ?? null,
      specNodes: (destGear && destGear.specNodes?.length)
        ? destGear.specNodes : (originGear.specNodes || []),
      campaignResistances: (destGear && destGear.campaignResistances)
        || originGear.campaignResistances || null,
      playerResistances: (destGear && destGear.playerResistances)
        || originGear.playerResistances || null,
    };
    if (gearItemCount(merged) > 0) nextMyGear[to] = merged;
    else delete nextMyGear[to];
  }

  return {
    ok: true, reason: null, from, to,
    stashState: { ...stashState, snapshots, pendingReading, lastReading, league: to },
    currencies: nextCurrencies,
    myGear: nextMyGear,
    activeLeague: to,
    moved: {
      snapshots: movedSnapshots, records: movedRecords,
      gearItems: movedGearItems, pending: movedPending,
    },
    destinationHadData,
  };
}

// ---------- validacao da liga atual na abertura ----------
//
// O Electron consulta o endpoint publico de ligas do trade2
// (br.pathofexile.com/api/trade2/data/leagues, o mesmo que o
// verificador de preco usa) e devolve a lista; aqui fica a logica
// pura: derivar a liga de desafio atual, decidir em qual liga o app
// abre e detectar a virada de liga. Sem rede nos testes: a resposta
// entra como fixture.

// Da resposta do trade2, a liga atual e a primeira que nao e
// permanente (Standard/Hardcore) nem variante (HC/SSF). Ex. real:
// [Conquerors of Wraeclast, HC Conquerors of Wraeclast, Standard,
// Hardcore] -> Conquerors of Wraeclast. Resposta invalida/sem liga
// de desafio -> null (quem chama usa o fallback, nada muda).
export function deriveCurrentLeague(payload) {
  const result = payload && Array.isArray(payload.result) ? payload.result : null;
  if (!result) return null;
  for (const entry of result) {
    const id = entry && typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!id || id.length > 80) continue;
    if (id === 'Standard' || id === 'Hardcore') continue;
    if (/^(HC|SSF|Hardcore|Solo Self-Found)\b/.test(id)) continue;
    return id;
  }
  return null;
}

// Plano de abertura: o app sempre abre na liga atual. Com validacao
// online, a liga validada manda; sem ela (offline/erro), abre na
// ultima liga atual conhecida (ou no fallback embutido) e nenhum
// dado e tocado. Virada = liga validada diferente da ultima
// conhecida (na primeira vez, a referencia e o fallback embutido).
export function planLeagueStartup({ validatedLeague = null, lastKnownLeague = null } = {}) {
  const known = normalizeLeagueName(lastKnownLeague) || CURRENT_LEAGUE;
  if (!validatedLeague) {
    return {
      currentLeague: known, openLeague: known, validated: false,
      isTurnover: false, endedLeague: null, newLeague: null,
    };
  }
  const current = normalizeLeagueName(validatedLeague);
  const isTurnover = current !== known;
  return {
    currentLeague: current, openLeague: current, validated: true,
    isTurnover,
    endedLeague: isTurnover ? known : null,
    newLeague: isTurnover ? current : null,
  };
}

// Familia da liga que acabou -> permanentes correspondentes, como no
// jogo: a liga normal vai para Standard, Hardcore X para Hardcore,
// Solo Self-Found X para Solo Self-Found e Hardcore Solo Self-Found X
// para Hardcore Solo Self-Found.
export function leagueTurnoverMoves(endedLeague) {
  const ended = normalizeLeagueName(endedLeague);
  if (!ended || ended === 'Standard') return [];
  return [
    [ended, 'Standard'],
    ['Hardcore ' + ended, 'Hardcore'],
    ['Solo Self-Found ' + ended, 'Solo Self-Found'],
    ['Hardcore Solo Self-Found ' + ended, 'Hardcore Solo Self-Found'],
  ];
}

// O que a virada faria, para o aviso explicar antes de confirmar:
// quantos dados da liga encerrada iriam para Standard (e variantes)
// e quantos dados antigos de Standard seriam substituidos. So ha
// substituicao onde a liga encerrada tem dados: Standard antigo sem
// nada vindo da liga encerrada nunca e apagado.
export function leagueTurnoverPlan(data, endedLeague) {
  const moves = leagueTurnoverMoves(endedLeague).map(([from, to]) => ({
    from, to,
    moving: countLeagueData(data, from),
    replacing: countLeagueData(data, to),
  })).filter((m) => m.moving.total > 0);
  return {
    moves,
    movingTotal: moves.reduce((sum, m) => sum + m.moving.total, 0),
    replacingTotal: moves.reduce((sum, m) => sum + m.replacing.total, 0),
  };
}

function stripLeagueData(data, league) {
  const target = effectiveLeague(league);
  const stashState = (data && data.stashState) || {};
  const myGear = { ...((data && data.myGear) || {}) };
  delete myGear[target];
  return {
    stashState: {
      ...stashState,
      snapshots: (stashState.snapshots || [])
        .filter((snap) => !snap || effectiveLeague(snap.league) !== target),
      pendingReading: stashState.pendingReading
        && effectiveLeague(stashState.pendingReading.league) === target
        ? null : (stashState.pendingReading || null),
      lastReading: stashState.lastReading
        && effectiveLeague(stashState.lastReading.league) === target
        ? null : (stashState.lastReading || null),
    },
    currencies: ((data && data.currencies) || [])
      .filter((c) => !c || effectiveLeague(c.league) !== target),
    myGear,
  };
}

// Virada confirmada pela pessoa: os dados da liga que acabou vao
// para Standard (e variantes para as permanentes), substituindo o
// historico antigo de cada destino, e a liga ativa vira a nova liga.
// So roda apos confirmacao explicita; recusar nao chama isto e os
// dados da liga antiga continuam acessiveis pela combo. Nao muta a
// entrada.
export function applyLeagueTurnover(data, endedLeague, newLeague) {
  const plan = leagueTurnoverPlan(data, endedLeague);
  let current = {
    stashState: (data && data.stashState) || {},
    currencies: (data && data.currencies) || [],
    myGear: (data && data.myGear) || {},
  };
  for (const move of plan.moves) {
    current = stripLeagueData(current, move.to);
    const result = moveLeagueData(current, move.from, move.to);
    current = {
      stashState: result.stashState,
      currencies: result.currencies,
      myGear: result.myGear,
    };
  }
  const activeLeague = normalizeLeagueName(newLeague) || CURRENT_LEAGUE;
  return {
    ok: true,
    plan,
    stashState: { ...current.stashState, league: activeLeague },
    currencies: current.currencies,
    myGear: current.myGear,
    activeLeague,
  };
}

// Nome completo da liga, para confirmacoes onde encurtar poderia
// confundir (mover dados, limpar, virada de liga).
export function leagueFullDisplayName(league) {
  return trLeagueFull(String(normalizeLeagueName(league) || '')
    .replace(/^HC SSF /, 'Hardcore Solo Self-Found ')
    .replace(/^HC /, 'Hardcore ')
    .replace(/^SSF /, 'Solo Self-Found ')
    .replace(/ SSF$/, ' Solo Self-Found'));
}
