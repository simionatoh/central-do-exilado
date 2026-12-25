// "Meu equipamento": importar as pecas do proprio personagem e analisar
// a propria build por padrao. Comparar com outra build so acontece
// quando a pessoa pede explicitamente na tela.
//
// Como importa (sem API de conta, sem cookie, sem scraping):
// - F8 no jogo com o mouse sobre o item: o Electron copia o texto do
//   item (mesmo mecanismo do verificador de preco) e manda para ca.
// - Colar o texto copiado com Ctrl+C no jogo.
// - Codigo/link de PoB como "meu equipamento" (importador existente).
// O texto do jogo comeca com "Item Class:"/"Classe do Item:" e e ele
// que diz em qual slot a peca encaixa. Persistencia por liga ativa:
// equipamento do Hardcore nao mistura com o do Standard.

import {
  cleanGameText, gearView, GEAR_SLOTS,
  RESISTANCE_KEYS, emptyResistances, sumResistanceLines, addResistances,
} from './gearLogic.mjs';
import { normalizeLeagueName } from './leagues.mjs';
import { tr, t } from './i18n.mjs';

// Chaves antigas de versoes que guardavam Meu equipamento/builds:
// nao sao mais escritas (as abas resetam a cada abertura); continuam
// conhecidas so para a limpeza de abertura apagar o historico antigo.
export const MY_GEAR_STORAGE_KEY = 'central-do-exilado:my-gear:v1';
export const ACTIVE_BUILD_GEAR_KEY = 'central-do-exilado:active-build-gear:v1';
export const COMPARE_BUILD_KEY = 'central-do-exilado:compare-build:v1';
export const ACTIVE_BUILD_USED_KEY = 'central-do-exilado:active-build-gear-used:v1';
export const MY_GEAR_HOTKEY = 'F8';

// Slots principais da grade (sem swap). charm3 e bonus: cabe na grade,
// mas o progresso conta as 14 pecas principais.
export const MY_GEAR_SLOTS = GEAR_SLOTS.filter((def) => !def.id.endsWith('swap'));
export const MY_GEAR_CORE_SLOTS = MY_GEAR_SLOTS.filter((def) => def.id !== 'charm3');
export const SLOT_LABELS = Object.fromEntries(MY_GEAR_SLOTS.map((def) => [def.id, def.label]));

// Rotulo de exibicao do slot pelo id, nos dois idiomas. O label da
// grade (gearLogic) e o valor guardado em item.slot continuam como
// estao (dado interno); so a exibicao passa por aqui, para trocar de
// idioma na hora sem depender do texto guardado.
const SLOT_LABEL_PAIRS = {
  weapon1: ['Arma 1', 'Weapon 1'],
  helmet: ['Elmo', 'Helmet'],
  amulet: ['Amuleto', 'Amulet'],
  weapon2: ['Arma 2', 'Weapon 2'],
  body: ['Armadura de Corpo', 'Body Armour'],
  ring1: ['Anel 1', 'Ring 1'],
  gloves: ['Luvas', 'Gloves'],
  ring2: ['Anel 2', 'Ring 2'],
  boots: ['Botas', 'Boots'],
  belt: ['Cinto', 'Belt'],
  charm1: ['Patuá 1', 'Charm 1'],
  charm2: ['Patuá 2', 'Charm 2'],
  charm3: ['Patuá 3', 'Charm 3'],
  flask1: ['Frasco 1', 'Flask 1'],
  flask2: ['Frasco 2', 'Flask 2'],
  weapon1swap: ['Arma 1 (reserva)', 'Weapon 1 Swap'],
  weapon2swap: ['Arma 2 (reserva)', 'Weapon 2 Swap'],
  jewel: ['Joia', 'Jewel'],
};
export function slotLabel(slotId) {
  const pair = SLOT_LABEL_PAIRS[slotId];
  return pair ? t(pair[0], pair[1]) : slotId;
}

// Mapa de rotulos que reavalia o idioma a cada acesso (getter): quem
// le RESISTANCE_LABELS.fire no render recebe o idioma atual, mesmo
// trocando de idioma sem reimportar o modulo.
function i18nLabels(pairs) {
  const out = {};
  for (const [key, [pt, en]] of Object.entries(pairs)) {
    Object.defineProperty(out, key, { enumerable: true, get: () => t(pt, en) });
  }
  return out;
}

// Classe do item (ingles e portugues do cliente) -> slots candidatos,
// em ordem de preferencia. Anel/charme/frasco preenchem o primeiro
// vazio; arma de uma mao vai para Arma 1 e escudo/foco/aljava para
// Arma 2 (a mao secundaria).
// Classes de equipamento do PoE2 (1.0) em ingles e no portugues do
// cliente (PoE2DB pt): Elmos, Peitorais, Bastões (quarterstaff),
// Cajados, Armadilhas, Broquéis, Tarjas, Escudos-brasão e Escudos
// Torreões sao as tags reais — "capacete"/"armadura" sozinhos nao
// bastam. Singular e plural, com e sem acento (normalizeKey tira).
const WEAPON_CLASSES = [
  'bows', 'crossbows', 'wands', 'sceptres', 'staves', 'talismans',
  'quarterstaves', 'spears', 'maces', 'axes', 'swords', 'daggers',
  'claws', 'flails', 'traps', 'one hand maces', 'two hand maces',
  'one hand axes', 'two hand axes', 'one hand swords',
  'two hand swords',
  'arcos', 'bestas', 'varinhas', 'cetros', 'bastoes', 'bordoes',
  'cajados', 'talismas', 'lancas', 'macas', 'machados', 'espadas',
  'adagas', 'garras', 'manguais', 'armadilhas',
  'macas de uma mao', 'macas de duas maos', 'machados de uma mao',
  'machados de duas maos', 'espadas de uma mao', 'espadas de duas maos',
];
const OFFHAND_CLASSES = [
  'shields', 'tower shields', 'crest shields', 'targes', 'bucklers',
  'foci', 'quivers',
  'escudos', 'escudos torreoes', 'escudos torres', 'escudos-brasao',
  'escudos brasao', 'tarjas', 'broqueis', 'focos', 'aljavas',
];
const CLASS_TO_SLOTS = new Map([
  ['helmets', ['helmet']], ['elmos', ['helmet']], ['capacetes', ['helmet']],
  ['body armours', ['body']], ['peitorais', ['body']],
  ['armaduras corporais', ['body']], ['armaduras do corpo', ['body']],
  ['armaduras', ['body']],
  ['gloves', ['gloves']], ['luvas', ['gloves']],
  ['boots', ['boots']], ['botas', ['boots']],
  ['belts', ['belt']], ['cintos', ['belt']],
  ['amulets', ['amulet']], ['amuletos', ['amulet']],
  ['rings', ['ring1', 'ring2']], ['aneis', ['ring1', 'ring2']],
  ['charms', ['charm1', 'charm2', 'charm3']], ['patuas', ['charm1', 'charm2', 'charm3']],
  ['amuletos de charme', ['charm1', 'charm2', 'charm3']],
  ['life flasks', ['flask1', 'flask2']], ['mana flasks', ['flask1', 'flask2']],
  ['flasks', ['flask1', 'flask2']],
  ['frascos de vida', ['flask1', 'flask2']], ['frascos de mana', ['flask1', 'flask2']],
  ['frascos', ['flask1', 'flask2']],
  ['jewels', ['jewel']], ['joias', ['jewel']],
  ...WEAPON_CLASSES.map((c) => [c, ['weapon1']]),
  ...OFFHAND_CLASSES.map((c) => [c, ['weapon2']]),
]);

const normalizeKey = (text) => String(text ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

export function slotCandidatesForClass(itemClass) {
  const key = normalizeKey(itemClass).replace(/-/g, ' ');
  return CLASS_TO_SLOTS.get(key)
    || CLASS_TO_SLOTS.get(`${key}s`)
    || CLASS_TO_SLOTS.get(`${key}es`)
    || null;
}

const RARITY_PT = {
  raro: 'rare', rara: 'rare', magico: 'magic', magica: 'magic',
  unico: 'unique', unica: 'unique', normal: 'normal',
  gema: 'gem', moeda: 'currency',
};
const normalizeRarity = (raw) => {
  const key = normalizeKey(raw);
  return RARITY_PT[key] || key || 'normal';
};

const PROPERTY_LINE = /^(Quality|Qualidade|Sockets|Encaixes|Rune|Runa|Item Level|Nivel do Item|Nível do Item|Armour|Armadura|Evasion Rating|Evasao|Evasão|Energy Shield|Escudo de Energia|Ward|Block|Bloqueio|Spirit|Espirito|Espírito|Physical Damage|Dano Fisico|Dano Físico|Elemental Damage|Dano Elemental|Chaos Damage|Dano de Caos|Critical Hit Chance|Chance de Acerto Critico|Attacks per Second|Ataques por Segundo|Weapon Range|Alcance|Reload Time|Tempo de Recarga|Charges|Cargas|Duration|Duracao|Duração|Life Recovered|Vida Recuperada|Mana Recovered|Mana Recuperada|Stack Size|Tamanho da Pilha|Corrupted|Corrompido|Mirrored|Espelhado|Split|Fractured Item|Item Fraturado|Synthesised Item)\b/i;

// Interpreta o texto de um item copiado no jogo (Ctrl+C / F8):
//   Item Class: Helmets / Rarity: Rare / Nome / Base / -------- /
//   propriedades / -------- / Requirements / -------- / Item Level /
//   -------- / { Implicit Modifier ... } mods / { Prefix Modifier ... }
// Devolve { ok, item, slotCandidates } no mesmo formato de
// parseItemText (name, baseType, rarity, properties, requirements,
// implicits, mods, text), ou { ok:false, error } em linguagem simples.
// `knownBases` (nomes de base do catalogo) ajuda a achar a base de item
// magico, cujo nome no jogo ja vem com prefixo/sufixo grudados.
export function parseGameItemText(text, knownBases = []) {
  const raw = String(text ?? '');
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const classLine = lines.find((l) => /^(Item Class|Classe do Item):/i.test(l));
  if (!classLine) {
    const errorI18n = {
      pt: 'Isso não parece o texto de um item do jogo. No jogo, passe o mouse '
        + 'sobre o item e aperte Ctrl+C (ou F8), depois cole aqui.',
      en: 'This does not look like item text from the game. In game, hover '
        + 'over the item and press Ctrl+C (or F8), then paste it here.',
    };
    return { ok: false, error: t(errorI18n.pt, errorI18n.en), errorI18n };
  }
  const itemClass = classLine.replace(/^[^:]+:\s*/, '').trim();
  const slotCandidates = slotCandidatesForClass(itemClass);
  if (!slotCandidates) {
    const errorI18n = {
      pt: `Não sei em qual slot encaixar um item da classe "${itemClass}". `
        + 'Capture uma peça equipável (arma, capacete, anel, frasco…).',
      en: `I don't know which slot an item of class "${itemClass}" fits in. `
        + 'Capture an equippable piece (weapon, helmet, ring, flask…).',
    };
    return { ok: false, error: t(errorI18n.pt, errorI18n.en), errorI18n };
  }
  const rarityLine = lines.find((l) => /^(Rarity|Raridade):/i.test(l));
  const rarity = rarityLine ? normalizeRarity(rarityLine.replace(/^[^:]+:\s*/, '')) : 'normal';

  // Nome/base: linhas logo depois da raridade, ate o primeiro separador.
  const rarityIndex = rarityLine ? lines.indexOf(rarityLine) : lines.indexOf(classLine);
  const header = [];
  for (let i = rarityIndex + 1; i < lines.length; i += 1) {
    if (lines[i].startsWith('--------')) break;
    header.push(lines[i]);
  }
  const name = header[0] || '';
  if (!name) {
    const errorI18n = {
      pt: 'Não encontrei o nome do item no texto copiado.',
      en: 'I could not find the item name in the copied text.',
    };
    return { ok: false, error: t(errorI18n.pt, errorI18n.en), errorI18n };
  }
  let baseType = header[1] || name;
  if (rarity === 'normal') baseType = name;
  if (rarity === 'magic' && !header[1] && knownBases.length) {
    const found = [...knownBases]
      .filter((base) => base && name.includes(base))
      .sort((a, b) => b.length - a.length)[0];
    if (found) baseType = found;
  }

  const properties = [];
  const requirements = [];
  const implicits = [];
  const runeMods = [];
  const mods = [];
  let section = 'mods'; // anotacao { ... Modifier } troca para implicit/rune/mods
  let inRequirements = false;
  const bodyStart = rarityIndex + 1 + header.length;
  for (let i = bodyStart; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith('--------')) { inRequirements = false; continue; }
    const annotation = line.match(/^\{\s*(.*?)\s*\}$/);
    if (annotation) {
      section = /rune|runa/i.test(annotation[1]) ? 'runeMods'
        : /implicit|impl[ií]cit/i.test(annotation[1]) ? 'implicits' : 'mods';
      continue;
    }
    const reqLine = line.match(/^(?:Requirements|Requisitos):\s*(.*)$/i);
    if (reqLine) {
      inRequirements = true;
      if (reqLine[1]) requirements.push(cleanGameText(line));
      continue;
    }
    if (/^(Requires|Requer)\b/i.test(line)) { requirements.push(cleanGameText(line)); continue; }
    if (inRequirements) { requirements.push(cleanGameText(line)); continue; }
    if (PROPERTY_LINE.test(line)) { properties.push(cleanGameText(line)); continue; }
    if (/^(Note|Nota|League|Liga):/i.test(line)) continue;
    const clean = cleanGameText(line.replace(/\s*\((?:implicit|enchant|crafted|fractured|desecrated|rune)\)\s*$/i, ''));
    if (!clean) continue;
    if (section === 'runeMods' || /\(rune\)\s*$/i.test(line)) runeMods.push(clean);
    else if (section === 'implicits' || /\(implicit\)\s*$/i.test(line)) implicits.push(clean);
    else mods.push(clean);
  }

  return {
    ok: true,
    slotCandidates,
    item: {
      slot: '', name, baseType, rarity, itemClass,
      properties, requirements, implicits, runeMods, mods, text: raw,
    },
  };
}

// ---------- estado por liga ----------

export function emptyLeagueGear() {
  return {
    items: {}, jewels: [], updatedAt: null, source: null,
    level: null, specNodes: [], campaignResistances: null,
    playerResistances: null, character: null,
  };
}

// Identidade do setup: de quem sao os quadrados. Importado por codigo
// guarda classe/ascendencia/nivel (e nome, se o codigo trouxer);
// capturado peca a peca no jogo nao tem personagem vinculado.
export function sanitizeCharacter(raw, fallbackSource = null) {
  const source = raw?.source === 'importado' || raw?.source === 'capturado'
    ? raw.source : fallbackSource;
  if (!source) return null;
  const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    source,
    name: text(raw?.name),
    className: text(raw?.className),
    ascendancyName: text(raw?.ascendancyName),
    level: sanitizeLevel(raw?.level),
  };
}

export function characterLabel(gear, includeName = false) {
  const character = gear?.character;
  if (!character) return null;
  if (character.source === 'capturado') return t('capturado no jogo, peça a peça', 'captured in game, piece by piece');
  // Nome ja vai no titulo; aqui classe/ascendencia/nivel discretos.
  const parts = [includeName ? character.name : null, character.className, character.ascendancyName].filter(Boolean);
  const who = parts.length ? parts.join(' · ')
    : (character.name || t('personagem importado por código', 'character imported by code'));
  return character.level ? t(`${who} · nível ${character.level}`, `${who} · level ${character.level}`) : who;
}

// Titulo da janela: nome do personagem manda; sem nome, classe e
// ascendencia; sem nada, rotulo honesto. Nunca inventa nome.
export function gearTitle(gear) {
  const character = gear?.character;
  if (character?.name) return t(`Equipamentos de ${character.name}`, `${character.name}'s gear`);
  const parts = [character?.className, character?.ascendancyName].filter(Boolean)
    .map((part) => tr(part));
  if (parts.length) return t(`Equipamentos de ${parts.join(' · ')}`, `Gear for ${parts.join(' · ')}`);
  return t('Equipamentos do seu personagem', "Your character's gear");
}

export function gearHasPieces(gear) {
  return Object.keys(gear?.items || {}).length > 0 || (gear?.jewels || []).length > 0;
}

// Capturar por cima de setup vinculado a personagem importado exige
// confirmacao: sem o sim, nada e substituido.
export function needsReplaceConfirmation(gear) {
  return gear?.character?.source === 'importado' && gearHasPieces(gear);
}

function sanitizeLevel(raw) {
  const level = Number(raw);
  return Number.isFinite(level) && level > 1 ? Math.min(100, Math.round(level)) : null;
}

function sanitizeSpecNodes(raw) {
  return Array.isArray(raw)
    ? raw.map(Number).filter((n) => Number.isFinite(n)) : [];
}

function sanitizeItem(item) {
  if (!item || typeof item !== 'object' || typeof item.name !== 'string' || !item.name) return null;
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  return {
    slot: typeof item.slot === 'string' ? item.slot : '',
    name: item.name,
    baseType: typeof item.baseType === 'string' && item.baseType ? item.baseType : item.name,
    rarity: typeof item.rarity === 'string' ? item.rarity : 'normal',
    itemClass: typeof item.itemClass === 'string' ? item.itemClass : '',
    properties: list(item.properties),
    requirements: list(item.requirements),
    implicits: list(item.implicits),
    runeMods: list(item.runeMods),
    mods: list(item.mods),
    text: typeof item.text === 'string' ? item.text : '',
    // Icone resolvido na captura (caminho do catalogo): a peca ja
    // nasce com imagem e continua com ela mesmo offline depois.
    iconPath: typeof item.iconPath === 'string' && /^Art\/[\w./-]+\.png$/i.test(item.iconPath)
      ? item.iconPath : null,
  };
}

// Le o estado salvo (objeto ou JSON) tolerando formato antigo/corrompido:
// o que nao presta e descartado, nunca quebra a tela.
export function loadMyGear(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
  }
  const state = {};
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return state;
  for (const [league, gear] of Object.entries(parsed)) {
    if (!gear || typeof gear !== 'object') continue;
    const items = {};
    for (const def of MY_GEAR_SLOTS) {
      const item = sanitizeItem(gear.items?.[def.id]);
      if (item) items[def.id] = item;
    }
    // Nome antigo com sigla vira o nome por extenso, sem perder peca:
    // se os dois existirem, o ja migrado manda e o antigo completa.
    const key = normalizeLeagueName(league);
    const previous = state[key];
    state[key] = {
      items: { ...items, ...(previous?.items || {}) },
      jewels: [...(previous?.jewels || []),
        ...(Array.isArray(gear.jewels) ? gear.jewels : []).map(sanitizeItem).filter(Boolean)],
      updatedAt: previous?.updatedAt || (typeof gear.updatedAt === 'string' ? gear.updatedAt : null),
      source: previous?.source || (typeof gear.source === 'string' ? gear.source : null),
      level: previous?.level ?? sanitizeLevel(gear.level),
      specNodes: previous?.specNodes?.length ? previous.specNodes : sanitizeSpecNodes(gear.specNodes),
      campaignResistances: previous?.campaignResistances || sanitizeResistances(gear.campaignResistances),
      playerResistances: previous?.playerResistances || sanitizePlayerResistances(gear.playerResistances),
      // Setup antigo sem identidade: quem veio de codigo ('pob') e
      // tratado como personagem importado (protegido pelo pop-up);
      // quem veio de captura continua capturado no jogo.
      character: previous?.character || sanitizeCharacter(gear.character,
        gear.source === 'pob' ? 'importado' : gear.source === 'captura' ? 'capturado' : null),
    };
  }
  return state;
}

export function leagueGear(state, league) {
  return (state && state[league]) || emptyLeagueGear();
}

// Encaixa a peca capturada/colada no slot certo da liga ativa: primeiro
// candidato vazio; todos cheios, substitui o primeiro (anel 1 etc.) e
// avisa qual foi trocado. Joia vai para a fileira de joias.
export function saveCapturedItem(state, league, parsed, now = new Date().toISOString(), options = {}) {
  const current = leagueGear(state, league);
  const item = sanitizeItem(parsed?.item);
  if (!item || !parsed?.slotCandidates?.length) return { state, slotId: null, replaced: null };
  // Setup vinculado a personagem importado: capturar nao substitui
  // em silencio. Sem confirmacao, devolve needsConfirmation e o
  // estado intacto; confirmando, o setup inteiro e limpo e entra
  // so o item capturado, como novo setup capturado no jogo.
  if (needsReplaceConfirmation(current) && !options.replaceSetup) {
    return { state, slotId: null, replaced: null, needsConfirmation: true };
  }
  const base = options.replaceSetup && needsReplaceConfirmation(current)
    ? { ...emptyLeagueGear(), character: { source: 'capturado', name: null, className: null, ascendancyName: null, level: null } }
    : { ...current, character: current.character || { source: 'capturado', name: null, className: null, ascendancyName: null, level: null } };
  if (parsed.slotCandidates[0] === 'jewel') {
    const next = {
      ...state,
      [league]: { ...base, jewels: [...base.jewels, item], updatedAt: now, source: 'captura' },
    };
    return { state: next, slotId: 'jewel', replaced: null };
  }
  const slotId = parsed.slotCandidates.find((id) => !base.items[id])
    || parsed.slotCandidates[0];
  const replaced = base.items[slotId] || null;
  const next = {
    ...state,
    [league]: {
      ...base,
      items: { ...base.items, [slotId]: { ...item, slot: SLOT_LABELS[slotId] || slotId } },
      updatedAt: now,
      source: 'captura',
    },
  };
  return { state: next, slotId, replaced };
}

// Importa o equipamento inteiro de uma build (codigo PoB/link) como
// "meu equipamento" da liga: slots da grade + joias, sem perder extras
// (extras viram joias/fileira para nao sumir peca nenhuma).
export function gearFromBuildItems(buildItems, meta = {}, now = new Date().toISOString()) {
  // Compatibilidade com chamada antiga gearFromBuildItems(items, iso).
  if (typeof meta === 'string') { now = meta; meta = {}; }
  const { slots, jewels, extras } = gearView(buildItems || []);
  const items = {};
  for (const def of slots) {
    if (def.id.endsWith('swap') || !def.item) continue;
    const item = sanitizeItem(def.item);
    if (item) items[def.id] = item;
  }
  return {
    items,
    jewels: [...jewels, ...extras].map(sanitizeItem).filter(Boolean),
    updatedAt: now,
    source: 'pob',
    level: sanitizeLevel(meta?.level),
    specNodes: sanitizeSpecNodes(meta?.specNodes),
    campaignResistances: sanitizeResistances(meta?.campaignResistances),
    playerResistances: sanitizePlayerResistances(meta?.playerResistances),
    character: sanitizeCharacter({
      source: 'importado',
      name: meta?.characterName || meta?.name || null,
      className: meta?.className || null,
      ascendancyName: meta?.ascendancyName || null,
      level: meta?.level,
    }, 'importado'),
  };
}

export function removeGearSlot(state, league, slotId) {
  const current = leagueGear(state, league);
  if (slotId === 'jewel') return state;
  const items = { ...current.items };
  delete items[slotId];
  return { ...state, [league]: { ...current, items, updatedAt: new Date().toISOString() } };
}

export function removeGearJewel(state, league, index) {
  const current = leagueGear(state, league);
  return {
    ...state,
    [league]: {
      ...current,
      jewels: current.jewels.filter((_, i) => i !== index),
      updatedAt: new Date().toISOString(),
    },
  };
}

// Aplica o nome vindo do link da pagina do personagem ao setup que
// ja esta importado, sem precisar reimportar o codigo: e o gesto de
// quem importou o codigo primeiro e colou o link depois. So nomeia
// setup existente; nao cria equipamento do nada.
export function setGearCharacterName(state, league, name) {
  const clean = typeof name === 'string' && name.trim() ? name.trim().slice(0, 64) : null;
  if (!clean) return state;
  const current = leagueGear(state, league);
  if (!gearHasPieces(current) && !current.character) return state;
  const character = sanitizeCharacter({
    ...(current.character || {}),
    source: current.character?.source || 'importado',
    name: clean,
  }, 'importado');
  return {
    ...state,
    [league]: { ...current, character, updatedAt: new Date().toISOString() },
  };
}

export function clearLeagueGear(state, league) {
  const next = { ...state };
  delete next[league];
  return next;
}

export function gearProgress(gear) {
  const filled = MY_GEAR_CORE_SLOTS.filter((def) => gear?.items?.[def.id]).length;
  return { filled, total: MY_GEAR_CORE_SLOTS.length };
}

// Nivel informado/importado do proprio personagem, guardado junto do
// equipamento da liga para a analise propria nao depender da aba Builds.
export function setGearLevel(state, league, level) {
  const current = leagueGear(state, league);
  const clean = Number(level) === 1 ? 1 : sanitizeLevel(level);
  return { ...state, [league]: { ...current, level: clean } };
}

// ---------- comparacao com a build ----------

const normalizeBase = (item) => normalizeKey(item?.baseType || item?.name || '');

// Mod comparavel: texto com numeros virando #, mais os numeros achados.
// "+78 to maximum Life" -> { key: '+# to maximum life', values: [78] }
export function modSignature(line) {
  const values = (String(line).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const key = normalizeKey(String(line).replace(/-?\d+(?:\.\d+)?/g, '#'));
  return { key, values };
}

function compareMods(mine, build) {
  const mineMods = [...(mine?.implicits || []), ...(mine?.runeMods || []), ...(mine?.mods || [])]
    .map((line) => ({ line, ...modSignature(line) }));
  const buildMods = [...(build?.implicits || []), ...(build?.runeMods || []), ...(build?.mods || [])]
    .map((line) => ({ line, ...modSignature(line) }));
  const missingMods = [];
  const valuePairs = [];
  const comparablePairs = [];
  for (const sig of buildMods) {
    const found = mineMods.find((m) => m.key === sig.key);
    if (!found) { missingMods.push(sig.line); continue; }
    if (sig.values.length) {
      comparablePairs.push({
        buildLine: sig.line, mineLine: found.line,
        mineValues: found.values, buildValues: sig.values,
      });
      if (found.values.join(',') !== sig.values.join(',')) {
        valuePairs.push(comparablePairs[comparablePairs.length - 1]);
      }
    }
  }
  const buildKeys = new Set(buildMods.map((m) => m.key));
  const extraMods = mineMods.filter((m) => !buildKeys.has(m.key)).map((m) => m.line);
  return { missingMods, valuePairs, comparablePairs, extraMods, buildModCount: buildMods.length };
}

// Numero maior e melhor? So julgamos direcao onde e obvio (+mod,
// increased/more, dano/vida/resistencia...). Mod de custo/reducao fica
// fora da conta de "numeros menores/maiores" para nao inventar veredito.
function higherIsBetter(line) {
  const text = normalizeKey(line);
  if (/\b(reduced|less|cost|requirements?|requer|reduzido|menor custo)\b/.test(text)) return false;
  return /^\+/.test(String(line).trim())
    || /\b(increased|more|aumentado|mais)\b/.test(text)
    || /\b(damage|life|mana|spirit|armour|evasion|energy shield|resistance|dano|vida|espirito|armadura|evasao|resistencia)\b/.test(text);
}

function numericRatio(valuePairs) {
  const ratios = [];
  for (const pair of valuePairs) {
    if (!higherIsBetter(pair.buildLine)) continue;
    const mine = pair.mineValues.reduce((a, b) => a + b, 0);
    const build = pair.buildValues.reduce((a, b) => a + b, 0);
    if (build > 0 && mine >= 0) ratios.push(mine / build);
  }
  if (!ratios.length) return null;
  return ratios.reduce((a, b) => a + b, 0) / ratios.length;
}

// Nivel exigido pela peca da build, quando o codigo/texto traz.
export function requiredLevel(item) {
  for (const line of item?.requirements || []) {
    const match = String(line).match(/(?:level|n[ií]vel)\s*:?\s*(\d{1,3})/i);
    if (match) return Number(match[1]);
  }
  return null;
}

// Mods cuja ausencia pesa de verdade (regra transparente, lista curta):
// velocidade de movimento, +niveis de habilidade e espirito.
const ESSENTIAL_MOD = /(movement speed|velocidade de movimento|to level of|n[ií]veis? de (todas|habilidade)|maximum spirit|to spirit|de esp[ií]rito)/i;

export const ASSESSMENT_LABELS = i18nLabels({
  equal: ['Igual à build', 'Same as the build'],
  better: ['Melhor que o da build', "Better than the build's"],
  similar: ['Parecido, números menores', 'Similar, lower numbers'],
  similarBase: ['Parecido com o da build', "Similar to the build's"],
  below: ['Abaixo da build', 'Below the build'],
  farBelow: ['Bem abaixo da build', 'Well below the build'],
  missing: ['Faltando', 'Missing'],
});

// Veredito leigo por peca, so com evidencia: mesma base/nome, mods
// presentes/faltando e valores numericos comparaveis. Sem nota de
// poder inventada: "melhor" so quando os numeros comparaveis estao
// acima e nao falta mod da build.
function assessRow({ mine, build, sameBase, sameName, missingMods, valuePairs, comparablePairs, buildModCount, level }) {
  const reqLevel = requiredLevel(build);
  const future = level != null && reqLevel != null && reqLevel > level + 5;
  const leveling = level != null && level < 65;
  if (!mine) {
    return {
      kind: 'missing', label: ASSESSMENT_LABELS.missing,
      explanation: t('A build usa uma peça aqui e você ainda não tem nada nesse espaço.', 'The build uses a piece here and you have nothing in this slot yet.'),
      priority: future ? 25 : 100,
      future, reqLevel,
    };
  }
  const ratio = numericRatio(comparablePairs || valuePairs);
  const missingRatio = buildModCount ? missingMods.length / buildModCount : 0;
  const essentialMissing = missingMods.some((line) => ESSENTIAL_MOD.test(line));
  let kind;
  if (missingMods.length === 0 && (ratio == null || ratio >= 0.95) && ratio != null && ratio > 1.05) kind = 'better';
  else if (missingMods.length === 0 && (ratio == null || ratio >= 0.95) && (sameBase || sameName)) kind = 'equal';
  else if (missingRatio >= 0.5 || (ratio != null && ratio < 0.5)) kind = 'farBelow';
  else if (missingRatio > 0.34 || (ratio != null && ratio < 0.75)) kind = 'below';
  else kind = sameBase ? 'similar' : 'similarBase';

  const firstPair = valuePairs.find((pair) => higherIsBetter(pair.buildLine));
  const pairText = firstPair
    ? t(` Exemplo: o seu tem "${firstPair.mineLine}" e o da build tem "${firstPair.buildLine}".`,
      ` Example: yours has "${firstPair.mineLine}" and the build's has "${firstPair.buildLine}".`)
    : '';
  const missingText = missingMods.length
    ? t(` Faltam ${missingMods.length} de ${buildModCount} modificadores da build nessa peça.`,
      ` ${missingMods.length} of the build's ${buildModCount} modifiers are missing on this piece.`)
    : '';
  const explanations = {
    equal: t('Mesma base e números iguais aos da build nos modificadores comparáveis.',
      "Same base and numbers equal to the build's on the comparable modifiers."),
    better: t(`Seus números estão acima dos da build nos modificadores comparáveis.${pairText}`,
      `Your numbers are above the build's on the comparable modifiers.${pairText}`),
    similar: t(`É a mesma base, mas seus números estão mais baixos; os da build são mais altos.${pairText}${missingText}`,
      `Same base, but your numbers are lower; the build's are higher.${pairText}${missingText}`),
    similarBase: t(`Base diferente da build, mas os modificadores estão parecidos.${pairText}${missingText}`,
      `Different base from the build, but the modifiers are similar.${pairText}${missingText}`),
    below: t(`Sua peça está abaixo da da build.${pairText}${missingText}`,
      `Your piece is below the build's.${pairText}${missingText}`),
    farBelow: t(`Sua peça está bem abaixo da da build.${pairText}${missingText}`,
      `Your piece is well below the build's.${pairText}${missingText}`),
  };
  let priority = { equal: 0, better: 0, similar: leveling ? 30 : 50, similarBase: 45, below: 60, farBelow: 80 }[kind];
  if (essentialMissing && priority > 0) priority += 15;
  if (future && priority > 0) priority = Math.min(priority, 25);
  let explanation = explanations[kind];
  if (essentialMissing && kind !== 'equal' && kind !== 'better') {
    explanation += t(' Falta um modificador importante da build (velocidade, +níveis ou espírito).', ' An important modifier from the build is missing (movement speed, +levels or spirit).');
  }
  if (future) {
    explanation += t(` A peça da build pede nível ${reqLevel} e você está no ${level}: não precisa se preocupar com isso agora, deixa para depois.`, ` The build's piece requires level ${reqLevel} and you are at ${level}: no need to worry about this now, leave it for later.`);
  } else if (leveling && (kind === 'similar' || kind === 'similarBase')) {
    explanation += t(' Você ainda está subindo de nível: pode deixar assim por enquanto e corrigir primeiro o que está pior.', ' You are still leveling up: you can leave it like this for now and fix whatever is worse first.');
  } else if (level != null && level >= 65 && kind === 'farBelow') {
    explanation += t(' No seu nível isso já pesa: vale corrigir logo.', ' At your level this already hurts: worth fixing soon.');
  }
  return { kind, label: ASSESSMENT_LABELS[kind], explanation, priority, future, reqLevel, ratio, essentialMissing };
}

export function priorityLabel(priority) {
  if (priority >= 75) return t('Corrigir primeiro', 'Fix first');
  if (priority >= 45) return t('Corrigir em seguida', 'Fix next');
  if (priority > 0) return t('Pode esperar por enquanto', 'Can wait for now');
  return t('Não precisa mexer', 'No need to touch it');
}

// ---------- resistencias: conta completa, parcela a parcela ----------
// Causa do grafico errado: a soma antiga era SO do equipamento, entao
// quem estava capado no jogo (arvore + campanha + runas fechando a
// conta) aparecia como se estivesse com resistencia baixa. Agora a
// conta lista cada parcela: equipamento, joias, runas, arvore da
// build selecionada e campanha. Parcela sem dado entra como
// "nao informada" (null), nunca como zero inventado, e o total e
// rotulado como parcial nesse caso.

export const RESISTANCE_CAP = 75;

// Soma simples (compatibilidade): implicits + runas + mods dos itens.
export function sumResistances(items) {
  const lines = [];
  for (const item of items || []) {
    if (!item) continue;
    lines.push(...(item.implicits || []), ...(item.runeMods || []), ...(item.mods || []));
  }
  const { totals, found } = sumResistanceLines(lines);
  return found ? totals : null;
}

// Parcelas vindas dos itens: equipamento (implicits+mods das pecas),
// joias da arvore e runas encaixadas (linhas {rune} do codigo ou
// secao de runa do texto do jogo). Item antigo salvo sem runeMods
// separado: as linhas de runa estao dentro de implicits/mods e
// entram na parcela do equipamento — o total nao muda.
export function itemResistanceParts(items, jewels) {
  const part = (list, pick) => {
    const lines = [];
    for (const item of list || []) if (item) lines.push(...pick(item));
    return sumResistanceLines(lines).totals;
  };
  return {
    equipment: part(items, (i) => [...(i.implicits || []), ...(i.mods || [])]),
    jewels: part(jewels, (i) => [...(i.implicits || []), ...(i.runeMods || []), ...(i.mods || [])]),
    runes: part(items, (i) => i.runeMods || []),
  };
}

// Parcela da arvore: estatisticas de resistencia dos nos alocados
// (principal + ascendencia). Sem nos/arvore: null (nao informada).
export function treeResistances(nodes) {
  if (!Array.isArray(nodes) || !nodes.length) return null;
  const lines = [];
  for (const node of nodes) lines.push(...(node?.stats || []));
  return sumResistanceLines(lines).totals;
}

// Recompensas permanentes de resistencia da campanha conforme o
// checklist do Guia da Campanha marcado pela pessoa. So recompensa
// fixa entra (Beira +10 gelo, Garukhan +10 raio, Blackjaw +10 fogo,
// Blind Beast +10 raio); escolha (testes de Halls of the Dead) nao
// entra porque o checklist nao guarda qual opcao foi escolhida —
// volta listada em choicesPending para a tela avisar. Sem nada
// marcado: null (parcela nao informada).
const CAMPAIGN_FIXED_RESISTANCE = {
  'a1-beira': { cold: 10 },
  'a2-garukhan': { lightning: 10 },
  'a3-blackjaw': { fire: 10 },
  'a4-blind-beast': { lightning: 10 },
};
const CAMPAIGN_CHOICE_RESISTANCE = ['a4-tawhoa', 'a4-tasalio', 'a4-ngamahu'];
export function campaignChecklistResistances(checked) {
  if (!checked || typeof checked !== 'object') return null;
  const counted = Object.keys(CAMPAIGN_FIXED_RESISTANCE).filter((id) => checked[id]);
  const choicesPending = CAMPAIGN_CHOICE_RESISTANCE.filter((id) => checked[id]);
  const anyChecked = Object.values(checked).some(Boolean);
  if (!anyChecked) return null;
  const totals = emptyResistances();
  for (const id of counted) {
    for (const [key, value] of Object.entries(CAMPAIGN_FIXED_RESISTANCE[id])) totals[key] += value;
  }
  return { totals, counted, choicesPending };
}

// Parcela de campanha honesta: so entra o que o codigo importado
// traz (configuracao de quest) ou o checklist marcado. Sem dado,
// null = nao informada, com alerta na tela. NUNCA assumir campanha
// completa nem inventar base.
export function resolveCampaignResistances({ code = null, checklist = null } = {}) {
  const codeTotals = sanitizeResistances(code);
  if (codeTotals) return { totals: codeTotals, source: 'codigo' };
  const checklistTotals = sanitizeResistances(checklist);
  if (checklistTotals) return { totals: checklistTotals, source: 'checklist' };
  return { totals: null, source: null };
}

export const RESISTANCE_LABELS = i18nLabels({
  fire: ['Fogo', 'Fire'], cold: ['Gelo', 'Cold'],
  lightning: ['Raio', 'Lightning'], chaos: ['Caos', 'Chaos'],
});

export const RESISTANCE_PART_LABELS = i18nLabels({
  equipment: ['Equipamento', 'Equipment'],
  jewels: ['Joias', 'Jewels'],
  runes: ['Runas', 'Runes'],
  tree: ['Árvore', 'Tree'],
  campaign: ['Campanha', 'Campaign'],
});

// Resistencias finais calculadas que o codigo importado traz
// (<PlayerStat> do PoB): { fire: {effective,total,overCap}, ... }.
// Aceita tambem numero puro por chave. Sem dado valido: null.
export function sanitizePlayerResistances(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const key of RESISTANCE_KEYS) {
    const entry = raw[key];
    const total = Number(typeof entry === 'object' && entry !== null ? entry.total : entry);
    if (!Number.isFinite(total)) continue;
    const overCap = Number(entry?.overCap);
    out[key] = {
      total,
      overCap: Number.isFinite(overCap) ? overCap : Math.max(0, total - RESISTANCE_CAP),
      effective: Math.min(total, RESISTANCE_CAP),
    };
  }
  return Object.keys(out).length ? out : null;
}

// Monta a conta de um lado (meu personagem ou build): parcelas,
// total, efetivo ate o teto e o que passa dele. Parcela null =
// nao informada: fora da soma e total marcado como parcial.
// Quando o codigo traz as resistencias finais calculadas
// (options.finalResistances), ELAS sao o total exibido — e o numero
// do personagem (igual poe.ninja/PoB); as parcelas viram explicacao
// e a divergencia entre soma das parcelas e final e dita, nunca
// escondida. Era o bug: final lido e guardado, mas a tela somava so
// as parcelas e mostrava 15% de raio num personagem capado.
export function resistanceAccount(parts, options = {}) {
  const known = {};
  const missing = [];
  for (const key of Object.keys(RESISTANCE_PART_LABELS)) {
    if (parts && parts[key]) known[key] = parts[key];
    else missing.push(key);
  }
  const partsTotal = addResistances(...Object.values(known));
  const finalResistances = sanitizePlayerResistances(options.finalResistances);
  const total = { ...partsTotal };
  const divergence = {};
  if (finalResistances) {
    for (const key of Object.keys(finalResistances)) {
      total[key] = finalResistances[key].total;
      divergence[key] = finalResistances[key].total - partsTotal[key];
    }
  }
  const finalComplete = !!finalResistances
    && RESISTANCE_KEYS.every((key) => finalResistances[key]);
  const effective = {};
  const overCap = {};
  for (const key of RESISTANCE_KEYS) {
    effective[key] = Math.min(total[key], RESISTANCE_CAP);
    overCap[key] = Math.max(0, total[key] - RESISTANCE_CAP);
  }
  return {
    campaignSource: options.campaignSource || null,
    parts: known,
    partsTotal,
    finalResistances,
    finalComplete,
    divergence,
    missing,
    partial: missing.length > 0 && !finalComplete,
    total,
    effective,
    overCap,
    cap: RESISTANCE_CAP,
    capped: ['fire', 'cold', 'lightning'].every((key) => total[key] >= RESISTANCE_CAP),
  };
}

// Frase leiga sobre as resistencias, com distancia ate o cap (75).
// Conta parcial nao vira veredito fechado: diz o que falta saber.
export function resistanceAdvice(account, level) {
  if (!account) return null;
  const { total, partial, missing } = account;
  const elemental = ['fire', 'cold', 'lightning'];
  const lowest = Math.min(...elemental.map((key) => total[key]));
  const leveling = level != null && level < 65;
  if (account.capped) {
    return {
      status: 'capped',
      text: t('Suas resistências de fogo, gelo e raio estão capadas (75 ou mais). Isso está resolvido.', 'Your fire, cold and lightning resistances are capped (75 or more). That is sorted.'),
      priority: 0,
    };
  }
  if (partial) {
    const missingLabels = missing.map((key) => RESISTANCE_PART_LABELS[key].toLowerCase()).join(t(' e ', ' and '));
    return {
      status: 'partial',
      text: t(`Na conta que dá para fazer aqui, a menor resistência soma ${lowest} (o teto é 75), `
        + `mas falta a parcela de ${missingLabels} — o total do personagem pode estar maior. `
        + 'Confira o número final na tela do personagem no jogo.',
      `In the account we can build here, your lowest resistance adds up to ${lowest} (the cap is 75), `
        + `but the ${missingLabels} part is missing — your character's total may be higher. `
        + 'Check the final number on your character screen in game.'),
      priority: leveling ? 35 : 55,
    };
  }
  if (lowest < 40) {
    return {
      status: 'veryLow',
      text: leveling
        ? t(`Suas resistências estão baixas (a menor soma ${lowest}; o teto é 75). Subindo de nível dá para ir corrigindo, mas no endgame precisa capar resistência: sem isso o dano elemental te apaga.`,
          `Your resistances are low (the lowest adds up to ${lowest}; the cap is 75). While leveling you can fix them gradually, but in the endgame resistances must be capped: without that, elemental damage deletes you.`)
        : t(`Suas resistências estão muito baixas (a menor soma ${lowest}; o teto é 75). No endgame precisa capar resistência: isso é prioridade, porque dano elemental sem resistência te apaga.`,
          `Your resistances are very low (the lowest adds up to ${lowest}; the cap is 75). In the endgame resistances must be capped: this is a priority, because elemental damage without resistance deletes you.`),
      priority: leveling ? 55 : 90,
    };
  }
  if (lowest < 60) {
    return {
      status: 'low',
      text: t(`Suas resistências estão no caminho, mas ainda longe do teto (a menor soma ${lowest}; o teto é 75). Faltam ${RESISTANCE_CAP - lowest} pontos na menor para capar.`, `Your resistances are on their way, but still far from the cap (the lowest adds up to ${lowest}; the cap is 75). The lowest needs ${RESISTANCE_CAP - lowest} more points to cap.`),
      priority: leveling ? 35 : 60,
    };
  }
  return {
    status: 'close',
    text: t(`Quase lá: a menor resistência soma ${lowest} e o teto é 75. Faltam só ${RESISTANCE_CAP - lowest} pontos para capar.`, `Almost there: your lowest resistance adds up to ${lowest} and the cap is 75. Only ${RESISTANCE_CAP - lowest} points to go to cap it.`),
    priority: 40,
  };
}

// Compara meu equipamento com os itens da build ativa, slot a slot.
// Vereditos factuais (sem nota de poder inventada): 'same' mesma base,
// 'different' base diferente, 'missing' a build tem e eu nao tenho.
// Cada linha ganha tambem `assessment` (veredito leigo + prioridade) e
// a comparacao devolve resistencias somadas e a escadinha ordenada.
// `options.level`: nivel do jogador informado/importado (opcional).
// Slots que a build nao usa nao entram na conta.
export function compareGear(myGear, buildItems, options = {}) {
  const level = Number.isFinite(Number(options.level)) && Number(options.level) > 0
    ? Number(options.level) : null;
  const { slots, jewels } = gearView(buildItems || []);
  const rows = [];
  for (const def of slots) {
    if (def.id.endsWith('swap') || !def.item) continue;
    const mine = myGear?.items?.[def.id] || null;
    const build = def.item;
    if (!mine) {
      const assessment = assessRow({
        mine: null, build, sameBase: false, sameName: false,
        missingMods: [], valuePairs: [], comparablePairs: [], buildModCount: 0, level,
      });
      rows.push({
        slotId: def.id, label: def.label, verdict: 'missing', mine: null, build,
        missingMods: [], valuePairs: [], extraMods: [], assessment,
      });
      continue;
    }
    const sameBase = normalizeBase(mine) === normalizeBase(build);
    const sameName = normalizeKey(mine.name) === normalizeKey(build.name);
    const { missingMods, valuePairs, comparablePairs, extraMods, buildModCount } = compareMods(mine, build);
    const assessment = assessRow({
      mine, build, sameBase, sameName, missingMods, valuePairs, comparablePairs, buildModCount, level,
    });
    rows.push({
      slotId: def.id,
      label: def.label,
      verdict: sameBase ? 'same' : 'different',
      sameName,
      mine,
      build,
      missingMods,
      valuePairs: valuePairs.map(({ buildLine, mineLine }) => ({ buildLine, mineLine })),
      extraMods,
      assessment,
    });
  }
  const summary = {
    total: rows.length,
    same: rows.filter((r) => r.verdict === 'same').length,
    different: rows.filter((r) => r.verdict === 'different').length,
    missing: rows.filter((r) => r.verdict === 'missing').length,
    equalOrBetter: rows.filter((r) => ['equal', 'better'].includes(r.assessment.kind)).length,
    similar: rows.filter((r) => ['similar', 'similarBase'].includes(r.assessment.kind)).length,
    below: rows.filter((r) => ['below', 'farBelow'].includes(r.assessment.kind)).length,
  };
  // Escadinha: o que corrigir primeiro vem primeiro.
  const upgrades = rows
    .filter((r) => r.assessment.priority > 0)
    .sort((a, b) => b.assessment.priority - a.assessment.priority);
  const mySlotItems = Object.values(myGear?.items || {});
  const buildSlotItems = slots.filter((d) => !d.id.endsWith('swap') && d.item).map((d) => d.item);
  // Conta completa, parcela a parcela. options.tree: resistencias da
  // arvore da build selecionada (mesma arvore dos dois lados: e a que
  // a pessoa esta seguindo). options.campaignMine: parcela do
  // checklist do Guia da Campanha. options.campaignBuild: parcela
  // guardada no codigo PoB da build. Parcela ausente = nao informada.
  const mineCampaign = resolveCampaignResistances({
    code: myGear?.campaignResistances || null,
    checklist: options.campaignMine || null,
  });
  const buildCampaign = resolveCampaignResistances({
    code: options.campaignBuild || null,
  });
  const mineAccount = resistanceAccount({
    ...itemResistanceParts(mySlotItems, myGear?.jewels || []),
    tree: options.tree || null,
    campaign: mineCampaign.totals,
  }, {
    campaignSource: mineCampaign.source,
    finalResistances: myGear?.playerResistances || null,
  });
  const buildAccount = resistanceAccount({
    ...itemResistanceParts(buildSlotItems, jewels),
    tree: options.tree || null,
    campaign: buildCampaign.totals,
  }, {
    campaignSource: buildCampaign.source,
    finalResistances: options.playerResistances || null,
  });
  const resistances = {
    mine: mineAccount.total,
    build: buildAccount.total,
    mineAccount,
    buildAccount,
    playerResistances: options.playerResistances || null,
    minePlayerResistances: myGear?.playerResistances || null,
    cap: RESISTANCE_CAP,
  };
  resistances.advice = resistanceAdvice(mineAccount, level);
  return { rows, summary, upgrades, resistances, level };
}

// Tabelinha das proximas melhorias: o que resolver, como resolver e
// prioridade (criticidade). Padrao: mais critica primeiro; 'asc'
// inverte. Resistencia muito baixa entra como linha quando e
// prioridade, com o como resolver.
export function priorityTableRows(comparison, order = 'desc') {
  if (!comparison) return [];
  const rows = [];
  const advice = comparison.resistances?.advice;
  if (advice && advice.priority >= 55) {
    const mine = comparison.resistances.mine;
    const cap = comparison.resistances.cap;
    const low = ['fire', 'cold', 'lightning']
      .filter((key) => mine[key] < cap)
      .map((key) => t(`${RESISTANCE_LABELS[key].toLowerCase()} (faltam ${cap - mine[key]})`, `${RESISTANCE_LABELS[key].toLowerCase()} (${cap - mine[key]} short)`));
    rows.push({
      id: 'resistencias',
      problem: t('Resistências baixas', 'Low resistances'),
      solution: t(`Buscar peças com resistência ao fogo, gelo e raio até somar ${cap} em cada uma`
        + (low.length ? ` — hoje falta: ${low.join(', ')}.` : '.'),
      `Look for pieces with fire, cold and lightning resistance until each one adds up to ${cap}`
        + (low.length ? ` — currently short: ${low.join(', ')}.` : '.')),
      priority: advice.priority,
    });
  }
  for (const row of comparison.upgrades || []) {
    const { assessment } = row;
    const base = row.build.baseType || row.build.name;
    const missing = (row.missingMods || []).slice(0, 2);
    const missingText = missing.length
      ? t(`, com ${missing.join(' e ')}`, `, with ${missing.join(' and ')}`)
      : '';
    let solution;
    if (assessment.future) {
      solution = t(`Esperar chegar perto do nível ${assessment.reqLevel}; aí buscar ${base}${missingText}. Por enquanto, não gastar com isso.`, `Wait until you get close to level ${assessment.reqLevel}; then look for ${base}${missingText}. For now, don't spend on this.`);
    } else if (assessment.kind === 'missing') {
      solution = t(`Equipar uma peça neste espaço, mirando em ${base} como a da build${missingText}.`, `Equip a piece in this slot, aiming for ${base} like the build's${missingText}.`);
    } else if (assessment.kind === 'similar' || assessment.kind === 'similarBase') {
      solution = t(`Quando der, trocar por ${base} com números maiores${missingText}. Não é urgente.`, `When you can, swap to ${base} with higher numbers${missingText}. Not urgent.`);
    } else {
      solution = t(`Trocar por uma peça mais forte, mirando em ${base}${missingText}.`, `Swap to a stronger piece, aiming for ${base}${missingText}.`);
    }
    rows.push({
      id: row.slotId,
      problem: t(`${slotLabel(row.slotId)}: ${assessment.label.toLowerCase()}`
        + (row.mine ? ` (a sua: ${row.mine.baseType}; a build usa ${base})` : ` (a build usa ${base})`),
      `${slotLabel(row.slotId)}: ${assessment.label.toLowerCase()}`
        + (row.mine ? ` (yours: ${row.mine.baseType}; the build uses ${base})` : ` (the build uses ${base})`)),
      solution,
      priority: assessment.priority,
    });
  }
  const sorted = [...rows].sort((a, b) => b.priority - a.priority);
  return order === 'asc' ? sorted.reverse() : sorted;
}

export const VERDICT_LABELS = i18nLabels({
  same: ['Mesma base da build', 'Same base as the build'],
  different: ['Base diferente da build', 'Different base from the build'],
  missing: ['Faltando: a build usa e você ainda não tem', "Missing: the build uses one and you don't have it yet"],
});

// ---------- analise da propria build (padrao) ----------
// Referencia do app por faixa de nivel, propositalmente larga: nao e
// media de meta nem promessa de desempenho. Serve para apontar buraco
// evidente nos itens importados (resistencia, vida/Escudo de Energia,
// dano de feitico/fisico, slot vazio, peca velha para o nivel). Arvore,
// gemas, base do personagem e escolhas de campanha so entram quando ha
// dado importado/marcado; sem dado, a analise diz que esta parcial.
export const SELF_ANALYSIS_BANDS = [
  { min: 1, max: 19, get label() { return t('começo da campanha', 'early campaign'); }, resistanceFloor: 0, poolFloor: 0, damageFloor: 0, weaponFloor: 0, manaFloor: 0 },
  { min: 20, max: 39, get label() { return t('subindo de nível', 'leveling up'); }, resistanceFloor: 30, poolFloor: 120, damageFloor: 20, weaponFloor: 20, manaFloor: 20 },
  { min: 40, max: 64, get label() { return t('final da campanha', 'late campaign'); }, resistanceFloor: 50, poolFloor: 300, damageFloor: 40, weaponFloor: 45, manaFloor: 40 },
  { min: 65, max: 79, get label() { return t('começo do endgame', 'early endgame'); }, resistanceFloor: 75, poolFloor: 500, damageFloor: 80, weaponFloor: 80, manaFloor: 80 },
  { min: 80, max: 100, get label() { return t('endgame', 'endgame'); }, resistanceFloor: 75, poolFloor: 700, damageFloor: 100, weaponFloor: 110, manaFloor: 120 },
];

export function selfAnalysisBand(level) {
  const clean = Number(level);
  if (!Number.isFinite(clean) || clean < 1 || clean > 100) return null;
  return SELF_ANALYSIS_BANDS.find((band) => clean >= band.min && clean <= band.max) || null;
}

const itemLines = (item) => [
  ...(item?.implicits || []), ...(item?.runeMods || []), ...(item?.mods || []),
];

function sumLinePattern(lines, patterns) {
  let total = 0;
  let found = false;
  for (const line of lines) {
    const text = normalizeKey(line);
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) { total += Number(match[1]); found = true; break; }
    }
  }
  return { total, found };
}

function propertyTotal(items, labels) {
  let total = 0;
  let found = false;
  for (const item of items) {
    for (const line of item?.properties || []) {
      const text = normalizeKey(line);
      if (!labels.some((label) => text.startsWith(label))) continue;
      const match = text.match(/:\s*\+?(\d+(?:\.\d+)?)/);
      if (match) { total += Number(match[1]); found = true; }
    }
  }
  return { total, found };
}

function flatDamageAverage(lines, kind) {
  let total = 0;
  let found = false;
  const patterns = kind === 'physical'
    ? [/adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) physical damage/,
      /adiciona (\d+(?:\.\d+)?) a (\d+(?:\.\d+)?) de dano fisico/]
    : [/adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (?:fire|cold|lightning|chaos)? ?damage to spells/,
      /adiciona (\d+(?:\.\d+)?) a (\d+(?:\.\d+)?) de dano .*a feiticos/];
  for (const line of lines) {
    const text = normalizeKey(line);
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) { total += (Number(match[1]) + Number(match[2])) / 2; found = true; break; }
    }
  }
  return { total, found };
}

function weaponPhysicalAverage(item) {
  for (const line of item?.properties || []) {
    const match = normalizeKey(line)
      .match(/^(?:physical damage|dano fisico):\s*(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)/);
    if (match) return (Number(match[1]) + Number(match[2])) / 2;
  }
  return null;
}

function itemLevelOf(item) {
  for (const line of item?.properties || []) {
    const match = normalizeKey(line).match(/^(?:item level|nivel do item):\s*(\d+)/);
    if (match) return Number(match[1]);
  }
  return null;
}

// Analisa somente o equipamento da pessoa. Nao recebe nem consulta a
// build da aba Builds: comparacao e um modo separado, acionado na tela.
export function analyzeOwnGear(gear, options = {}) {
  const level = Number(options.level ?? gear?.level);
  const cleanLevel = Number.isFinite(level) && level >= 1 && level <= 100
    ? Math.round(level) : null;
  const band = selfAnalysisBand(cleanLevel);
  const slotItems = Object.values(gear?.items || {}).filter(Boolean);
  const jewels = (gear?.jewels || []).filter(Boolean);
  const items = [...slotItems, ...jewels];
  const lines = items.flatMap(itemLines);
  const progress = gearProgress(gear);

  const life = sumLinePattern(lines, [
    /\+(\d+(?:\.\d+)?) to maximum life/, /\+(\d+(?:\.\d+)?) de vida maxima/,
  ]);
  const esMods = sumLinePattern(lines, [
    /\+(\d+(?:\.\d+)?) to maximum energy shield/,
    /\+(\d+(?:\.\d+)?) de escudo de energia maximo/,
  ]);
  const esProperty = propertyTotal(slotItems, ['energy shield:', 'escudo de energia:']);
  const energyShield = esMods.total + esProperty.total;
  const mana = sumLinePattern(lines, [
    /\+(\d+(?:\.\d+)?) to maximum mana/, /\+(\d+(?:\.\d+)?) de mana maxima/,
  ]);
  const spiritMods = sumLinePattern(lines, [
    /\+(\d+(?:\.\d+)?) to (?:maximum )?spirit/, /\+(\d+(?:\.\d+)?) de espirito(?: maximo)?/,
  ]);
  const spiritProperty = propertyTotal(slotItems, ['spirit:', 'espirito:']);
  const armour = propertyTotal(slotItems, ['armour:', 'armadura:']);
  const evasion = propertyTotal(slotItems, ['evasion rating:', 'evasao:']);
  const spellDamage = sumLinePattern(lines, [
    /(\d+(?:\.\d+)?)% increased spell damage/,
    /(\d+(?:\.\d+)?)% de dano de feitico aumentado/,
    /(\d+(?:\.\d+)?)% increased damage with spells/,
  ]);
  const physicalDamage = sumLinePattern(lines, [
    /(\d+(?:\.\d+)?)% increased physical damage/,
    /(\d+(?:\.\d+)?)% de dano fisico aumentado/,
  ]);
  const flatSpell = flatDamageAverage(lines, 'spell');
  const flatPhysical = flatDamageAverage(lines, 'physical');
  const movement = sumLinePattern(itemLines(gear?.items?.boots), [
    /(\d+(?:\.\d+)?)% increased movement speed/,
    /(\d+(?:\.\d+)?)% de velocidade de movimento aumentada/,
  ]);
  const weaponAverage = weaponPhysicalAverage(gear?.items?.weapon1);
  const pool = life.total + energyShield;

  const campaign = resolveCampaignResistances({
    code: gear?.campaignResistances ?? null,
    checklist: options.campaign ?? null,
  });
  const account = resistanceAccount({
    ...itemResistanceParts(slotItems, jewels),
    tree: options.tree || null,
    campaign: campaign.totals,
  }, {
    campaignSource: campaign.source,
    finalResistances: options.playerResistances || gear?.playerResistances || null,
  });
  const advice = resistanceAdvice(account, cleanLevel);
  const findings = [];
  const add = (id, kind, priority, title, text) => findings.push({ id, kind, priority, title, text });

  if (!items.length) {
    add('sem-pecas', 'info', 100, t('Ainda não há equipamento para analisar', 'No gear to analyze yet'),
      t('Capture as peças com F8, cole o texto do item ou importe seu personagem. A análise aparece aqui sem precisar escolher build nenhuma.',
        'Capture your pieces with F8, paste the item text or import your character. The analysis shows up here without picking any build.'));
  }
  if (!cleanLevel) {
    add('sem-nivel', 'info', 95, t('Informe seu nível para comparar com a faixa certa', 'Enter your level to compare against the right range'),
      t('Sem o nível, o app não chuta se vida, Escudo de Energia e dano estão baixos. Resistências e slots vazios continuam sendo conferidos.',
        'Without your level, the app does not guess whether life, Energy Shield and damage are low. Resistances and empty slots are still checked.'));
  }

  if (items.length && band) {
    const elemental = ['fire', 'cold', 'lightning'];
    const lowest = Math.min(...elemental.map((key) => account.total[key]));
    if (account.capped) {
      add('resistencias-capadas', 'good', 10, t('Resistências elementais capadas', 'Elemental resistances capped'),
        t('Fogo, gelo e raio somam 75 ou mais na conta disponível. Isso está resolvido.',
          'Fire, cold and lightning add up to 75 or more in the available account. That is sorted.'));
    } else if (lowest < band.resistanceFloor) {
      add('resistencias-baixas', 'alert', cleanLevel >= 65 ? 90 : 70,
        t('Falta resistência para o seu nível', 'Not enough resistance for your level'),
        t(`${advice?.text || ''} Para a faixa de ${band.label}, a referência do app é chegar perto de ${band.resistanceFloor} em fogo, gelo e raio${band.resistanceFloor === 75 ? ' (cap)' : ''}.`,
          `${advice?.text || ''} For the ${band.label} range, the app's reference is getting close to ${band.resistanceFloor} in fire, cold and lightning${band.resistanceFloor === 75 ? ' (cap)' : ''}.`));
    } else if (lowest < RESISTANCE_CAP) {
      add('resistencias-caminho', 'attention', 45, t('Resistências ainda abaixo do cap', 'Resistances still below the cap'),
        t(`A menor soma ${lowest} e o teto é 75. Para ${band.label} não é o buraco mais urgente, mas vale fechar quando trocar uma peça.`,
          `The lowest adds up to ${lowest} and the cap is 75. For ${band.label} it is not the most urgent hole, but worth closing when you swap a piece.`));
    }

    if (band.poolFloor > 0 && pool < band.poolFloor) {
      add('defesa-baixa', 'alert', cleanLevel >= 65 ? 80 : 60,
        t('Pouca vida/Escudo de Energia nos itens', 'Little life/Energy Shield on items'),
        t(`Somando só os itens importados: ${Math.round(life.total)} de vida máxima e ${Math.round(energyShield)} de Escudo de Energia (total ${Math.round(pool)}). A referência larga do app para ${band.label} é pelo menos ${band.poolFloor} nessa soma; árvore e base do personagem não estão nessa conta.`,
          `Counting only the imported items: ${Math.round(life.total)} maximum life and ${Math.round(energyShield)} Energy Shield (total ${Math.round(pool)}). The app's broad reference for ${band.label} is at least ${band.poolFloor} in that sum; the tree and your character base are not in this account.`));
    } else if (band.poolFloor > 0) {
      add('defesa-ok', 'good', 9, t('Vida/Escudo de Energia em faixa saudável nos itens', 'Life/Energy Shield in a healthy range on items'),
        t(`Os itens somam ${Math.round(pool)} entre vida máxima e Escudo de Energia, acima da referência de ${band.poolFloor} para ${band.label}.`,
          `Your items add up to ${Math.round(pool)} between maximum life and Energy Shield, above the ${band.poolFloor} reference for ${band.label}.`));
    }
    if (energyShield > 0 && band.poolFloor > 0 && energyShield < band.poolFloor * 0.35
      && life.total < band.poolFloor * 0.35) {
      add('es-baixo', 'attention', 55, t('Escudo de Energia baixo', 'Low Energy Shield'),
        t(`O Escudo de Energia dos itens soma ${Math.round(energyShield)}. Se ele é sua defesa principal, procure base/mod maior; se sua defesa é vida, priorize vida máxima.`,
          `Energy Shield from your items adds up to ${Math.round(energyShield)}. If it is your main defense, look for a bigger base/mod; if your defense is life, prioritize maximum life.`));
    }
    if (mana.found && band.manaFloor > 0 && mana.total < band.manaFloor) {
      add('mana-baixa', 'attention', 35, t('Pouca mana máxima nos itens', 'Little maximum mana on items'),
        t(`Os itens somam ${Math.round(mana.total)} de mana máxima; a referência do app para ${band.label} é ${band.manaFloor} quando a build depende de mana dos itens.`,
          `Your items add up to ${Math.round(mana.total)} maximum mana; the app's reference for ${band.label} is ${band.manaFloor} when the build depends on mana from items.`));
    }

    const spellProfile = spellDamage.found || flatSpell.found
      || items.some((item) => /wand|sceptre|staff|focus|varinha|cetro|cajado|foco/i
        .test(`${item.itemClass || ''} ${item.baseType || ''}`));
    const physicalProfile = physicalDamage.found || flatPhysical.found || weaponAverage != null;
    if (spellProfile && band.damageFloor > 0 && spellDamage.total < band.damageFloor && !flatSpell.found) {
      add('dano-feitico-baixo', 'attention', 50, t('Pouco dano de feitiço nos itens', 'Little spell damage on items'),
        t(`Os itens somam ${Math.round(spellDamage.total)}% de dano de feitiço aumentado. A referência larga do app para ${band.label} é ${band.damageFloor}%; gemas e árvore podem compensar parte disso.`,
          `Your items add up to ${Math.round(spellDamage.total)}% increased spell damage. The app's broad reference for ${band.label} is ${band.damageFloor}%; gems and the tree can make up part of it.`));
    } else if (spellProfile && band.damageFloor > 0 && spellDamage.total >= band.damageFloor) {
      add('dano-feitico-ok', 'good', 8, t('Dano de feitiço presente nos itens', 'Spell damage present on items'),
        t(`Os itens somam ${Math.round(spellDamage.total)}% de dano de feitiço aumentado, dentro da referência para ${band.label}.`,
          `Your items add up to ${Math.round(spellDamage.total)}% increased spell damage, within the reference for ${band.label}.`));
    }
    if (physicalProfile && band.damageFloor > 0 && physicalDamage.total < band.damageFloor
      && (weaponAverage == null || weaponAverage < band.weaponFloor) && !flatPhysical.found) {
      add('dano-fisico-baixo', 'attention', 50, t('Pouco dano físico nos itens', 'Little physical damage on items'),
        t(`Os itens somam ${Math.round(physicalDamage.total)}% de dano físico aumentado${weaponAverage != null ? ` e a arma tem dano físico médio ${Math.round(weaponAverage)}` : ''}. A referência larga do app para ${band.label} é ${band.damageFloor}% ou uma arma de base mais forte.`,
          `Your items add up to ${Math.round(physicalDamage.total)}% increased physical damage${weaponAverage != null ? ` and your weapon has ${Math.round(weaponAverage)} average physical damage` : ''}. The app's broad reference for ${band.label} is ${band.damageFloor}% or a stronger weapon base.`));
    } else if (physicalProfile && band.damageFloor > 0
      && (physicalDamage.total >= band.damageFloor || (weaponAverage != null && weaponAverage >= band.weaponFloor))) {
      add('dano-fisico-ok', 'good', 8, t('Dano físico presente nos itens', 'Physical damage present on items'),
        t(`Dano físico dos itens: ${Math.round(physicalDamage.total)}% aumentado${weaponAverage != null ? ` e arma com média ${Math.round(weaponAverage)}` : ''}, dentro da referência para ${band.label}.`,
          `Physical damage from items: ${Math.round(physicalDamage.total)}% increased${weaponAverage != null ? ` and weapon averaging ${Math.round(weaponAverage)}` : ''}, within the reference for ${band.label}.`));
    }
    if (!spellProfile && !physicalProfile && cleanLevel >= 20) {
      add('dano-desconhecido', 'info', 25, t('Não dá para saber seu dano principal só pelos itens', 'Cannot tell your main damage from items alone'),
        t('Não apareceu dano de feitiço nem dano físico claro nas peças importadas. Se seu dano vem de lacaios, totem, dano elemental ou da árvore/gemas, esta parte fica sem veredito.',
          'No clear spell damage or physical damage showed up on the imported pieces. If your damage comes from minions, a totem, elemental damage or the tree/gems, this part gets no verdict.'));
    }
  }

  const importantEmpty = MY_GEAR_CORE_SLOTS
    .filter((def) => !['weapon2', 'flask1', 'flask2', 'charm1', 'charm2'].includes(def.id))
    .filter((def) => !gear?.items?.[def.id]);
  if (items.length && importantEmpty.length) {
    add('slots-vazios', 'alert', 65, t('Tem espaço importante vazio', 'An important slot is empty'),
      t(`Sem peça salva em: ${importantEmpty.map((def) => slotLabel(def.id)).join(', ')}. Capture com F8 se já estiver equipado; se estiver vazio no jogo, é ganho fácil.`,
        `No piece saved in: ${importantEmpty.map((def) => slotLabel(def.id)).join(', ')}. Capture it with F8 if it is already equipped; if it is empty in game, it is an easy gain.`));
  }
  if (items.length && cleanLevel >= 20 && gear?.items?.boots && !movement.found) {
    add('sem-velocidade', 'attention', 40, t('Botas sem velocidade de movimento', 'Boots without movement speed'),
      t('Nas botas importadas não aparece velocidade de movimento. Para subir de nível e farmar, esse mod costuma valer mais que um número pequeno de defesa.',
        'Your imported boots show no movement speed. For leveling and farming, that mod is usually worth more than a small defense number.'));
  }
  if (items.length && cleanLevel) {
    const weak = MY_GEAR_SLOTS
      .map((def) => ({ def, item: gear?.items?.[def.id] }))
      .filter(({ item }) => item)
      .filter(({ item }) => {
        const req = requiredLevel(item);
        const itemLevel = itemLevelOf(item);
        const old = (req != null && req <= cleanLevel - 25)
          || (itemLevel != null && itemLevel <= cleanLevel - 30);
        return old && (itemLines(item).length <= 2 || ['normal', 'magic'].includes(item.rarity));
      })
      .slice(0, 3);
    if (weak.length) {
      add('pecas-velhas', 'attention', 45, t('Peça antiga para o seu nível', 'Outdated piece for your level'),
        t(`${weak.map(({ def, item }) => `${slotLabel(def.id)} (${item.name})`).join(', ')} parece de faixa bem abaixo do nível ${cleanLevel} e com poucos modificadores. É candidata natural a troca.`,
          `${weak.map(({ def, item }) => `${slotLabel(def.id)} (${item.name})`).join(', ')} looks well below level ${cleanLevel} range and has few modifiers. A natural candidate to replace.`));
    }
  }
  if (account.partial && items.length) {
    const missing = account.missing.map((key) => RESISTANCE_PART_LABELS[key].toLowerCase()).join(t(' e ', ' and '));
    add('conta-parcial', 'info', 20, t('Conta de resistências parcial', 'Partial resistance account'),
      t(`Falta dado de ${missing}; o total real pode estar maior. Importar o personagem por código ou marcar o Guia da Campanha completa essa parte.`,
        `Missing data for ${missing}; the real total may be higher. Importing your character by code or checking off the Campaign Guide completes this part.`));
  }

  findings.sort((a, b) => b.priority - a.priority);
  return {
    level: cleanLevel,
    band,
    progress,
    metrics: {
      life: Math.round(life.total),
      energyShield: Math.round(energyShield),
      pool: Math.round(pool),
      mana: Math.round(mana.total),
      spirit: Math.round(spiritMods.total + spiritProperty.total),
      armour: Math.round(armour.total),
      evasion: Math.round(evasion.total),
      spellDamage: Math.round(spellDamage.total),
      physicalDamage: Math.round(physicalDamage.total),
      weaponPhysicalAverage: weaponAverage == null ? null : Math.round(weaponAverage),
      movementSpeed: Math.round(movement.total),
    },
    resistances: {
      mine: account.total,
      mineAccount: account,
      buildAccount: null,
      playerResistances: options.playerResistances || gear?.playerResistances || null,
      cap: RESISTANCE_CAP,
      advice,
    },
    findings,
    referenceNote: band
      ? t(`Referência do app para ${band.label} (nível ${band.min}–${band.max}): resistências perto de ${band.resistanceFloor}, vida + Escudo de Energia dos itens a partir de ${band.poolFloor} e dano principal a partir de ${band.damageFloor}%. É faixa larga para achar buraco evidente, não média de meta.`,
        `App reference for ${band.label} (level ${band.min}–${band.max}): resistances near ${band.resistanceFloor}, life + Energy Shield from items from ${band.poolFloor} up, and main damage from ${band.damageFloor}% up. It is a broad range to spot an obvious hole, not a meta average.`)
      : t('Sem nível informado, o app não aplica faixa de referência nem inventa média.',
        'With no level entered, the app applies no reference range and invents no average.'),
  };
}

// ---------- build de comparacao manual (so desta aba) ----------

// Titulo leigo da build colada: classe, ascendencia e habilidade
// principal quando o codigo traz. Ex.: "Witch · Infernalist ·
// Dark Consequence". A tela traduz na exibicao. Sem partes, titulo
// vazio: o rotulo ("Build colada aqui") e da tela, no idioma atual —
// texto guardado na sessao nao pode congelar o idioma da importacao.
export function compareBuildTitle(build) {
  const parts = [build?.className, build?.ascendancyName, build?.skills?.[0]?.name]
    .filter((part) => typeof part === 'string' && part.trim());
  return parts.join(' · ');
}

export function sanitizeResistances(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const totals = emptyResistances();
  for (const key of RESISTANCE_KEYS) {
    const value = Number(raw[key]);
    totals[key] = Number.isFinite(value) ? value : 0;
  }
  return totals;
}

function sanitizeCompareBuild(entry) {
  if (!entry || typeof entry !== 'object' || !Array.isArray(entry.items)) return null;
  const items = entry.items.map(sanitizeItem).filter(Boolean);
  if (!items.length) return null;
  const level = Number(entry.level);
  return {
    title: typeof entry.title === 'string' ? entry.title : '',
    // Nivel 1 e o padrao de codigo sem nivel: nao vale como nivel real.
    level: Number.isFinite(level) && level > 1 ? Math.min(100, Math.round(level)) : null,
    sourceLabel: typeof entry.sourceLabel === 'string' ? entry.sourceLabel : '',
    items,
    // Nos alocados da etapa ativa + campanha/resistencias que o
    // proprio codigo traz: a conta de resistencias usa sem precisar
    // colar de novo.
    specNodes: Array.isArray(entry.specNodes)
      ? entry.specNodes.map(Number).filter((n) => Number.isFinite(n)) : [],
    campaignResistances: sanitizeResistances(entry.campaignResistances),
    playerResistances: sanitizePlayerResistances(entry.playerResistances),
    savedAt: typeof entry.savedAt === 'string' ? entry.savedAt : null,
  };
}

// Guarda a build manual da liga, substituindo a consulta anterior
// DESTA pagina. Nao le nem escreve a build ativa de Builds.
export function setCompareBuild(state, league, build, sourceLabel = '', now = new Date().toISOString()) {
  const entry = sanitizeCompareBuild({
    title: compareBuildTitle(build),
    level: build?.level,
    sourceLabel,
    items: build?.items || [],
    specNodes: build?.specs?.[0]?.nodes || [],
    campaignResistances: build?.campaignResistances || null,
    playerResistances: build?.playerResistances || null,
    savedAt: now,
  });
  if (!entry) return state;
  return { ...state, [league]: entry };
}

// Limpa a comparacao guardada da liga. Importar o proprio
// personagem chama isto: nenhuma consulta anterior sobrevive.
export function clearCompareBuild(state, league) {
  if (!state || !(league in state)) return state || {};
  const next = { ...state };
  delete next[league];
  return next;
}

// Bases conhecidas do catalogo (preenchido quando a aba abre e o
// catalogo carrega): ajuda a achar a base de item magico capturado
// com F8 mesmo com outra aba aberta.
let knownBasesCache = [];
export function setKnownBases(bases) {
  if (Array.isArray(bases) && bases.length) knownBasesCache = bases;
}
export function getKnownBases() { return knownBasesCache; }
