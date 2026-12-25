// Validador de Builds da Central do Exilado — lógica pura (sem dependências, sem DOM).
// Interface/mensagens em pt-BR; nomes do jogo (classes, skills, armas) em inglês.
//
// Contrato com a UI:
//   CLASSES, WEAPON_TYPES, LEVEL_BANDS, bandForLevel, expectedPoints,
//   decodePobCode (async), parsePobXml, indexTree, validateBuild,
//   compareBuilds, referenceStagesFor, prepareReferences (async),
//   visibleTreeNodes, suggestBuilds, fillBuildForLevel, isAscendancyBridge,
//   displayNodeName, classArtInfo,
//   expectedAscendancyPoints, phaseSkillsFor.
//
// Referências (src/referencias.json): array de
//   { id, title, author, url, patch, className, ascendancyName, weaponType,
//     bandMin, bandMax, code?, build?, ascendancyOrder?, notes? }
// validateBuild/referenceStagesFor são SÍNCRONOS e esperam referências já
// decodificadas (com .build). Use `await prepareReferences(refs)` uma vez na
// carga para decodificar os `code` (PoB) -> `build`. Referências sem código
// (só metadados/notas) são ignoradas nas comparações de árvore, mas ainda
// fornecem ascendancyOrder/notes.

import { parseItemText, sumResistanceLines } from './gearLogic.mjs';
import { t } from './i18n.mjs';

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

// IDs de ascendência conforme a árvore oficial (poe2-skilltree-export).
// Obs.: a ordem numérica real difere da ordem de apresentação em alguns casos
// (ex.: Mercenary1=Tactician, Monk1=Martial Artist, Duelist1=Master at Arms).
export const CLASSES = [
  { name: 'Warrior', weapons: ['mace', 'shield'], ascendancies: [
    { id: 'Warrior1', name: 'Titan' },
    { id: 'Warrior2', name: 'Warbringer' },
    { id: 'Warrior3', name: 'Smith of Kitava' },
  ] },
  { name: 'Mercenary', weapons: ['crossbow'], ascendancies: [
    { id: 'Mercenary2', name: 'Witchhunter' },
    { id: 'Mercenary3', name: 'Gemling Legionnaire' },
    { id: 'Mercenary1', name: 'Tactician' },
  ] },
  { name: 'Ranger', weapons: ['bow'], ascendancies: [
    { id: 'Ranger1', name: 'Deadeye' },
    { id: 'Ranger3', name: 'Pathfinder' },
  ] },
  { name: 'Huntress', weapons: ['spear'], ascendancies: [
    { id: 'Huntress1', name: 'Amazon' },
    { id: 'Huntress2', name: 'Spirit Walker' },
    { id: 'Huntress3', name: 'Ritualist' },
  ] },
  { name: 'Monk', weapons: ['quarterstaff'], ascendancies: [
    { id: 'Monk2', name: 'Invoker' },
    { id: 'Monk3', name: 'Acolyte of Chayula' },
    { id: 'Monk1', name: 'Martial Artist' },
  ] },
  { name: 'Sorceress', weapons: ['staff', 'wand'], ascendancies: [
    { id: 'Sorceress1', name: 'Stormweaver' },
    { id: 'Sorceress2', name: 'Chronomancer' },
    { id: 'Sorceress3', name: 'Disciple of Varashta' },
  ] },
  { name: 'Witch', weapons: ['wand', 'sceptre'], ascendancies: [
    { id: 'Witch1', name: 'Infernalist' },
    { id: 'Witch2', name: 'Blood Mage' },
    { id: 'Witch3', name: 'Lich' },
  ] },
  { name: 'Druid', weapons: ['talisman'], ascendancies: [
    { id: 'Druid1', name: 'Oracle' },
    { id: 'Druid2', name: 'Shaman' },
  ] },
  { name: 'Duelist', weapons: ['sword', 'shield'], ascendancies: [
    { id: 'Duelist2', name: 'Knight' },
    { id: 'Duelist1', name: 'Master at Arms' },
  ] },
  { name: 'Shadow', weapons: ['dagger', 'traps'], ascendancies: [
    { id: 'Shadow1', name: 'Assassin' },
    { id: 'Shadow2', name: 'Infiltrator' },
  ] },
];

export const WEAPON_TYPES = [
  { id: 'bow', label: 'Bow' },
  { id: 'crossbow', label: 'Crossbow' },
  { id: 'spear', label: 'Spear' },
  { id: 'quarterstaff', label: 'Quarterstaff' },
  { id: 'mace', label: 'Mace' },
  { id: 'sword', label: 'Sword' },
  { id: 'dagger', label: 'Dagger' },
  { id: 'talisman', label: 'Talisman' },
  { id: 'wand', label: 'Wand' },
  { id: 'staff', label: 'Staff' },
  { id: 'sceptre', label: 'Sceptre' },
  { id: 'traps', label: 'Traps' },
  { id: 'shield', label: 'Shield' },
  { id: 'buckler', label: 'Buckler' },
  { id: 'quiver', label: 'Quiver' },
  { id: 'focus', label: 'Focus' },
];

export const LEVEL_BANDS = [
  { id: '1-20', min: 1, max: 20, get label() { return t('Níveis 1–20', 'Levels 1–20'); } },
  { id: '21-40', min: 21, max: 40, get label() { return t('Níveis 21–40', 'Levels 21–40'); } },
  { id: '41-60', min: 41, max: 60, get label() { return t('Níveis 41–60', 'Levels 41–60'); } },
  { id: '61-75', min: 61, max: 75, get label() { return t('Níveis 61–75', 'Levels 61–75'); } },
  { id: '76-90', min: 76, max: 90, get label() { return t('Níveis 76–90', 'Levels 76–90'); } },
  { id: '91-100', min: 91, max: 100, get label() { return t('Níveis 91–100', 'Levels 91–100'); } },
];

export function bandForLevel(level) {
  const lv = clampLevel(level);
  return LEVEL_BANDS.find((b) => lv >= b.min && lv <= b.max) || LEVEL_BANDS[LEVEL_BANDS.length - 1];
}

// Pontos de campanha (quests) estimados por faixa: total de 24 ao fim da
// campanha. É uma estimativa para o orçamento, não um dado exato por quest.
const CAMPAIGN_BY_BAND = {
  '1-20': [0, 8],
  '21-40': [4, 14],
  '41-60': [10, 20],
  '61-75': [16, 24],
  '76-90': [20, 24],
  '91-100': [24, 24],
};

export function expectedPoints(level) {
  const lv = clampLevel(level);
  const levelPoints = Math.min(lv - 1, 99);
  const [campaignMin, campaignMax] = CAMPAIGN_BY_BAND[bandForLevel(lv).id];
  return {
    levelPoints,
    campaignMin,
    campaignMax,
    totalMin: levelPoints + campaignMin,
    totalMax: levelPoints + campaignMax,
  };
}

function clampLevel(level) {
  const n = Number(level);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(100, Math.round(n)));
}

// Skills comuns com arma exigida conhecida. Sem certeza => fora do mapa
// (nenhum aviso). Valor: lista de weaponType aceitos.
const SKILL_WEAPONS = {
  // Talisman / shapeshift (urso, lobo, wyvern)
  'Walking Calamity': ['talisman'], Maul: ['talisman'], 'Furious Slam': ['talisman'],
  'Ferocious Roar': ['talisman'], Rampage: ['talisman'], Pounce: ['talisman'],
  Shred: ['talisman'], 'Lunar Assault': ['talisman'], 'Arctic Howl': ['talisman'],
  'Cross Slash': ['talisman'], 'Wing Blast': ['talisman'], Rend: ['talisman'],
  'Savage Fury': ['talisman'], 'Molten Crash': ['talisman'],
  // Bow
  'Lightning Arrow': ['bow'], 'Lightning Rod': ['bow'], 'Ice Shot': ['bow'],
  'Gas Arrow': ['bow'], 'Poisonburst Arrow': ['bow'], 'Tornado Shot': ['bow'],
  'Electrocuting Arrow': ['bow'], 'Snipe': ['bow'],
  'Rain of Arrows': ['bow'], Barrage: ['bow'], 'Freezing Salvo': ['bow'],
  // Crossbow
  'Permafrost Bolts': ['crossbow'], 'Fragmentation Rounds': ['crossbow'],
  'Galvanic Rounds': ['crossbow'], 'Stormblast Bolts': ['crossbow'],
  'Explosive Grenade': ['crossbow'], 'Hailstorm Rounds': ['crossbow'],
  'Rapid Shot': ['crossbow'],
  // Spear
  'Lightning Spear': ['spear'], 'Explosive Spear': ['spear'], 'Storm Lance': ['spear'],
  'Spear Throw': ['spear'], 'Glacial Lance': ['spear'],
  Rake: ['spear'], 'Whirling Slash': ['spear'], 'Spearfield': ['spear'],
  // Quarterstaff
  'Storm Wave': ['quarterstaff'], 'Falling Thunder': ['quarterstaff'],
  'Whirling Assault': ['quarterstaff'], 'Quarterstaff Strike': ['quarterstaff'],
  'Glacial Cascade': ['quarterstaff'], 'Shattering Palm': ['quarterstaff'],
  'Tempest Bell': ['quarterstaff'], 'Ice Strike': ['quarterstaff'],
  // Mace
  Boneshatter: ['mace'], Sunder: ['mace'],
  Stampede: ['mace'], 'Rolling Slam': ['mace'], Earthquake: ['mace'],
  'Perfect Strike': ['mace'], 'Hammer of the Gods': ['mace'],
  'Forge Hammer': ['mace'], 'Earthshatter': ['mace'], 'Shield Wall': ['mace'],
  // Sword / dagger
  Cyclone: ['sword'], 'Dagger Stab': ['dagger'],
  // Wand
  'Power Siphon': ['wand'], 
};

// ---------------------------------------------------------------------------
// PoB: decode + parse
// ---------------------------------------------------------------------------

export async function decodePobCode(code) {
  if (typeof code !== 'string' || !code.trim()) {
    throw new Error(t('Cole um código do Path of Building para importar a build.', 'Paste a Path of Building code to import the build.'));
  }
  const clean = code.replace(/\s+/g, '');
  if (clean.startsWith('<')) return parsePobXml(code); // XML cru também aceito
  if (/^https?:\/\//i.test(clean)) {
    throw new Error(t('Isso parece um link, não um código. Abra o link, copie o código do Path of Building e cole aqui.', 'That looks like a link, not a code. Open the link, copy the Path of Building code and paste it here.'));
  }
  if (!/^[A-Za-z0-9\-_+/=]+$/.test(clean)) {
    throw new Error(t('Código inválido: ele contém caracteres que não fazem parte de um código do Path of Building.', 'Invalid code: it contains characters that are not part of a Path of Building code.'));
  }
  let bytes;
  try {
    const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    throw new Error(t('Código inválido: não consegui decodificar o texto colado (base64). Confira se copiou o código inteiro.', 'Invalid code: I could not decode the pasted text (base64). Check that you copied the whole code.'));
  }
  let xml;
  try {
    xml = await inflate(bytes);
  } catch {
    throw new Error(t('Código inválido: o conteúdo não descomprimiu como um código do Path of Building. Confira se copiou o código inteiro, sem cortar o começo ou o fim.', 'Invalid code: the content did not decompress as a Path of Building code. Check that you copied the whole code, without cutting the start or the end.'));
  }
  if (!xml.includes('<PathOfBuilding') && !xml.includes('<Build')) {
    throw new Error(t('O código descomprimiu, mas não parece ser uma build do Path of Building (PoE2).', 'The code decompressed, but it does not look like a Path of Building (PoE2) build.'));
  }
  return parsePobXml(xml);
}

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(t('sem DecompressionStream', 'DecompressionStream unavailable'));
  }
  // Código PoB = zlib (deflate com cabeçalho zlib).
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return await new Response(stream).text();
}

function decodeEntities(s) {
  return String(s ?? '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&');
}

function attrsOf(tag) {
  const attrs = {};
  const re = /([\w:-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(tag))) attrs[m[1]] = decodeEntities(m[2]);
  return attrs;
}

function parseIdList(s) {
  if (!s) return [];
  return s.split(',').map((v) => Number(v.trim())).filter((v) => Number.isFinite(v));
}

const WEAPON_KEYWORDS = [
  ['quarterstaff', /\bquarterstaff\b/i],
  ['crossbow', /\bcrossbow\b/i],
  ['talisman', /\btalisman\b/i],
  ['sceptre', /\bsceptre\b/i],
  ['buckler', /\bbuckler\b/i],
  ['quiver', /\bquiver\b/i],
  ['shield', /\bshield\b/i],
  ['dagger', /\bdagger\b/i],
  ['spear', /\bspear\b/i],
  ['sword', /\bsword\b/i],
  ['focus', /\bfocus\b/i],
  ['staff', /\bstaff\b/i],
  ['wand', /\bwand\b/i],
  ['mace', /\b(mace|maul|hammer|club)\b/i],
  ['bow', /\bbow\b/i],
];

export function inferWeaponTypeFromText(text) {
  if (!text) return null;
  for (const [id, re] of WEAPON_KEYWORDS) if (re.test(text)) return id;
  return null;
}

// Resistencias de campanha guardadas no <Config> ativo do PoB:
// escolhas de quest (testes de Halls of the Dead, Seven Pillars etc.)
// vem como <Input name="quest..." string="+5% to Fire Resistance"/>.
// So o conjunto de config ativo conta (export pode trazer varios), e
// cada quest conta uma vez. Sem config de quest no codigo: null
// (parcela nao informada, nunca numero inventado).
export function parseCampaignResistances(xml) {
  const configMatch = String(xml ?? '').match(/<Config\b([^>]*)>([\s\S]*?)<\/Config>/);
  if (!configMatch) return null;
  const activeId = attrsOf(configMatch[1]).activeConfigSet;
  const sets = [...configMatch[2].matchAll(/<ConfigSet\b([^>]*)>([\s\S]*?)<\/ConfigSet>/g)]
    .map((m) => ({ attrs: attrsOf(m[1]), body: m[2] }));
  const active = sets.find((s) => String(s.attrs.id) === String(activeId)) || sets[0];
  const body = active ? active.body : configMatch[2];
  const seen = new Set();
  const lines = [];
  for (const m of body.matchAll(/<Input\b([^>]*)\/>/g)) {
    const attrs = attrsOf(m[1]);
    if (!/^quest/i.test(attrs.name || '') || !attrs.string) continue;
    if (seen.has(attrs.name)) continue;
    seen.add(attrs.name);
    lines.push(...attrs.string.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  }
  if (!seen.size) return null;
  const { totals } = sumResistanceLines(lines);
  return totals;
}

// Resistencias finais que o PoB calculou e guardou no codigo
// (<PlayerStat stat="FireResist" value="77"/> + FireResistOverCap).
// total = efetivo + acima do teto. Sem PlayerStat: null.
export function parsePlayerResistances(xml) {
  const stats = {};
  for (const m of String(xml ?? '').matchAll(/<PlayerStat\b([^>]*)\/>/g)) {
    const attrs = attrsOf(m[1]);
    if (attrs.stat) stats[attrs.stat] = Number(attrs.value);
  }
  const out = {};
  let found = false;
  for (const [key, stat] of [['fire', 'Fire'], ['cold', 'Cold'], ['lightning', 'Lightning'], ['chaos', 'Chaos']]) {
    const effective = stats[`${stat}Resist`];
    if (!Number.isFinite(effective)) continue;
    found = true;
    const overCap = Number.isFinite(stats[`${stat}ResistOverCap`]) ? stats[`${stat}ResistOverCap`] : 0;
    out[key] = { effective, total: effective + overCap, overCap };
  }
  return found ? out : null;
}

export function parsePobXml(xml) {
  if (typeof xml !== 'string' || !xml.includes('<Build')) {
    throw new Error(t('XML inválido: não encontrei a build (<Build>) no conteúdo.', 'Invalid XML: I did not find the build (<Build>) in the content.'));
  }
  const buildAttrs = attrsOf((xml.match(/<Build\b[^>]*>/) || [''])[0]);

  // --- Specs da árvore ---
  const specs = [];
  const specRe = /<Spec\b([^>]*)>([\s\S]*?)<\/Spec>|<Spec\b([^>]*)\/>/g;
  let sm;
  while ((sm = specRe.exec(xml))) {
    const attrs = attrsOf(sm[1] || sm[3] || '');
    const body = sm[2] || '';
    const ws = (n) => {
      const m = body.match(new RegExp(`<WeaponSet${n}\\b[^>]*nodes="([^"]*)"`));
      return m ? parseIdList(m[1]) : [];
    };
    const specNumber = specs.length + 1;
    specs.push({
      // Titulo do codigo fica como veio; o gerado pelo app
      // acompanha o idioma (getter logo abaixo do push).
      title: attrs.title || '',
      treeVersion: attrs.treeVersion || null,
      classId: attrs.classId != null ? Number(attrs.classId) : null,
      ascendancyId: attrs.ascendancyInternalId || null,
      nodes: parseIdList(attrs.nodes),
      weaponSet1: ws(1),
      weaponSet2: ws(2),
      weaponSet3: ws(3),
    });
    if (!specs[specs.length - 1].title) {
      Object.defineProperty(specs[specs.length - 1], 'title', {
        enumerable: true,
        get: () => t(`Árvore ${specNumber}`, `Tree ${specNumber}`),
      });
    }
  }
  if (!specs.length) {
    specs.push({
      get title() { return t('Árvore 1', 'Tree 1'); },
      treeVersion: null, classId: null, ascendancyId: null, nodes: [], weaponSet1: [], weaponSet2: [], weaponSet3: [],
    });
  }

  // --- Skills (primeiro SkillSet; sem SkillSet, todos os <Skill>) ---
  const skills = [];
  const skillSetMatch = xml.match(/<SkillSet\b[^>]*>([\s\S]*?)<\/SkillSet>/);
  const skillsXml = skillSetMatch ? skillSetMatch[1] : xml;
  const skillRe = /<Skill\b([^>]*)>([\s\S]*?)<\/Skill>/g;
  let km;
  while ((km = skillRe.exec(skillsXml))) {
    const attrs = attrsOf(km[1]);
    const gems = [...km[2].matchAll(/<Gem\b([^>]*)\/?>/g)].map((g) => attrsOf(g[1]));
    const named = gems.filter((g) => g.nameSpec);
    if (!named.length) continue;
    const isSupport = (g) => /SupportGem/.test(g.gemId || '') || /^Support/.test(g.skillId || '');
    const main = named.find((g) => !isSupport(g)) || named[0];
    const detailed = named.map((g) => ({
      name: g.nameSpec,
      isSupport: g !== main,
      level: g.level != null && g.level !== '' ? Number(g.level) : null,
      quality: g.quality != null && g.quality !== '' ? Number(g.quality) : null,
      gemId: g.gemId || null,
      skillId: g.skillId || null,
      enabled: g.enabled !== 'false',
    }));
    skills.push({
      name: main.nameSpec,
      supports: named.filter((g) => g !== main).map((g) => g.nameSpec),
      gems: detailed,
      slot: attrs.slot || '',
    });
  }

  // --- Itens (ItemSet ativo) ---
  const itemsById = new Map();
  const itemRe = /<Item\b([^>]*)>([\s\S]*?)<\/Item>/g;
  let im;
  while ((im = itemRe.exec(xml))) {
    const attrs = attrsOf(im[1]);
    if (attrs.id != null) itemsById.set(String(attrs.id), decodeEntities(im[2]).trim());
  }
  // ItemSet ativo manda (export do poe.ninja/PoB pode trazer varios
  // conjuntos, ex.: leveling e endgame); sem ativo resolvivel, o
  // primeiro conjunto com pecas; sem Slot resolvivel mas com <Item>
  // no XML, as pecas entram mesmo assim — "sem itens" so quando
  // realmente nao ha item nenhum no codigo.
  const itemSets = [...xml.matchAll(/<ItemSet\b([^>]*)>([\s\S]*?)<\/ItemSet>/g)]
    .map((m) => ({ attrs: attrsOf(m[1]), body: m[2] }));
  const activeItemSetId = attrsOf((xml.match(/<Items\b[^>]*>/) || [''])[0]).activeItemSet;
  const orderedSets = [
    ...itemSets.filter((set) => String(set.attrs.id) === String(activeItemSetId)),
    ...itemSets.filter((set) => String(set.attrs.id) !== String(activeItemSetId)),
  ];
  const items = [];
  for (const set of orderedSets) {
    const setItems = [];
    for (const slotMatch of set.body.matchAll(/<Slot\b([^>]*)\/>/g)) {
      const attrs = attrsOf(slotMatch[1]);
      const text = itemsById.get(String(attrs.itemId));
      if (!text) continue;
      setItems.push(parseItemText(text, attrs.name || ''));
    }
    if (setItems.length) { items.push(...setItems); break; }
  }
  if (!items.length && !itemSets.length) {
    for (const slotMatch of xml.matchAll(/<Slot\b([^>]*)\/>/g)) {
      const attrs = attrsOf(slotMatch[1]);
      const text = itemsById.get(String(attrs.itemId));
      if (text) items.push(parseItemText(text, attrs.name || ''));
    }
  }
  if (!items.length) {
    for (const text of itemsById.values()) items.push(parseItemText(text, ''));
  }

  const weaponItem = items.find((i) => /^Weapon 1$/.test(i.slot)) || items.find((i) => /^Weapon/.test(i.slot));
  let weaponType = weaponItem
    ? inferWeaponTypeFromText(`${weaponItem.baseType}\n${weaponItem.text.split('\n').slice(0, 4).join('\n')}`)
    : null;
  if (!weaponType) {
    // Sem item de arma reconhecivel, a skill principal conhecida indica a arma.
    for (const skill of skills) {
      const required = SKILL_WEAPONS[skill.name];
      if (required && required.length === 1) { weaponType = required[0]; break; }
    }
  }

  // Classe/ascendencia: o <Build> manda; se vier vazio/"None" (export de
  // alguns planners), deriva do ascendancyInternalId da spec.
  let className = buildAttrs.className || null;
  let ascendancyName = buildAttrs.ascendClassName || null;
  if (ascendancyName === 'None') ascendancyName = null;
  const specAscId = specs.find((sp) => sp.ascendancyId)?.ascendancyId || null;
  if (specAscId && (!className || !ascendancyName)) {
    for (const cls of CLASSES) {
      const asc = cls.ascendancies.find((a) => a.id === specAscId);
      if (asc) {
        if (!className) className = cls.name;
        if (!ascendancyName) ascendancyName = asc.name;
        break;
      }
    }
  }

  // --- Campanha e resistencias que o proprio codigo traz ---
  // O PoB guarda as escolhas de quest da campanha no <Config> ativo
  // (ex.: teste de Ngamahu = +5% de resistencia ao fogo) e as
  // resistencias finais calculadas em <PlayerStat>. So o que esta
  // dentro do codigo colado pela pessoa; nada de API externa.
  const campaignResistances = parseCampaignResistances(xml);
  const playerResistances = parsePlayerResistances(xml);

  // Nome do personagem: so onde o codigo realmente traz (atributo do
  // <Build> ou elemento <Character> de exportadores). Codigo PoB comum
  // nao guarda nome: null, e a tela permite informar. Nunca inventar.
  const characterTag = attrsOf((xml.match(/<Character\b[^>]*>/) || [''])[0]);
  const rawName = buildAttrs.characterName || buildAttrs.charName
    || characterTag.name || characterTag.characterName || null;
  const characterName = typeof rawName === 'string' && rawName.trim()
    && !/^(none|null|undefined)$/i.test(rawName.trim()) ? rawName.trim() : null;

  return {
    level: buildAttrs.level != null ? clampLevel(buildAttrs.level) : 1,
    className,
    ascendancyName,
    specs,
    skills,
    items,
    weaponType,
    campaignResistances,
    playerResistances,
    characterName,
    source: 'pob',
  };
}

// ---------------------------------------------------------------------------
// Árvore: indexação
// ---------------------------------------------------------------------------

// Classes que compartilham o mesmo nó de início na árvore oficial.
const START_ALIASES = {
  Warrior: 'MARAUDER', Marauder: 'MARAUDER',
  Witch: 'WITCH', Sorceress: 'WITCH',
  Ranger: 'RANGER', Huntress: 'RANGER',
  Duelist: 'DUELIST', Mercenary: 'DUELIST',
  Shadow: 'SIX', Monk: 'SIX',
  Templar: 'TEMPLAR', Druid: 'TEMPLAR',
};

export function indexTree(treeData) {
  if (!treeData || typeof treeData !== 'object' || !treeData.nodes) {
    throw new Error(t('Dados da árvore inválidos: esperado o data.json da árvore oficial (com "nodes").', 'Invalid tree data: expected the official tree data.json (with "nodes").'));
  }
  const rawNodes = Array.isArray(treeData.nodes)
    ? treeData.nodes.map((n) => [String(n.skill ?? n.id), n])
    : Object.entries(treeData.nodes);

  const nodesById = new Map();
  for (const [key, raw] of rawNodes) {
    if (!raw || typeof raw !== 'object') continue;
    const id = Number(raw.skill ?? key);
    if (!Number.isFinite(id)) continue; // ex.: nó "root"
    nodesById.set(id, {
      id,
      skill: id,
      // Id de texto da tabela PassiveSkills (ex.: "strength89"): e o
      // que o arquivo .build oficial usa para apontar cada passiva.
      passiveId: typeof raw.passiveId === 'string' ? raw.passiveId
        : (typeof raw.id === 'string' ? raw.id : null),
      name: raw.name || '',
      stats: Array.isArray(raw.stats) ? raw.stats : [],
      x: raw.x ?? null,
      y: raw.y ?? null,
      out: parseIdList(Array.isArray(raw.out) ? raw.out.join(',') : raw.out),
      in: parseIdList(Array.isArray(raw.in) ? raw.in.join(',') : raw.in),
      isNotable: !!raw.isNotable,
      isKeystone: !!raw.isKeystone,
      isJewelSocket: !!raw.isJewelSocket,
      isMastery: !!raw.isMastery,
      isAscendancyStart: !!raw.isAscendancyStart,
      isFree: !!raw.isFree, // recompensa de quest: não custa ponto nem conecta
      grantedPassivePoints: raw.grantedPassivePoints || 0,
      ascendancyId: raw.ascendancyId || null,
      classStartIndex: raw.classStartIndex ?? null,
      group: raw.group ?? null,
      orbit: raw.orbit ?? null,
      orbitIndex: raw.orbitIndex ?? null,
      icon: raw.icon || '',
      isMultipleChoice: !!raw.isMultipleChoice,
      isMultipleChoiceOption: !!raw.isMultipleChoiceOption,
    });
  }

  // Adjacência não-direcionada (out + in).
  const neighbors = new Map();
  for (const node of nodesById.values()) {
    const set = new Set([...node.out, ...node.in].filter((n) => nodesById.has(n)));
    neighbors.set(node.id, set);
  }
  for (const node of nodesById.values()) {
    for (const nb of neighbors.get(node.id)) neighbors.get(nb)?.add(node.id);
  }

  const classesByName = new Map();
  const ascendancyById = new Map();
  const classList = Array.isArray(treeData.classes) ? treeData.classes : [];
  classList.forEach((cls, index) => {
    if (!cls?.name) return;
    classesByName.set(cls.name, { ...cls, index });
    (cls.ascendancies || []).forEach((asc, ascendancyIndex) => {
      if (asc?.id) {
        ascendancyById.set(asc.id, {
          id: asc.id, name: asc.name || asc.id, className: cls.name,
          ascendancyIndex, image: asc.image || null,
        });
      }
    });
  });
  // Completa com o catálogo conhecido (versão enxuta pode não trazer classes).
  for (const cls of CLASSES) {
    if (!classesByName.has(cls.name)) classesByName.set(cls.name, { name: cls.name, ascendancies: cls.ascendancies });
    for (const asc of cls.ascendancies) {
      if (!ascendancyById.has(asc.id)) ascendancyById.set(asc.id, { ...asc, className: cls.name });
    }
  }
  // Ascendências presentes só nos nós (ex.: Witch3b).
  for (const node of nodesById.values()) {
    if (node.ascendancyId && !ascendancyById.has(node.ascendancyId)) {
      ascendancyById.set(node.ascendancyId, {
        id: node.ascendancyId,
        name: node.isAscendancyStart && node.name ? node.name : node.ascendancyId,
        className: null,
      });
    }
  }

  const classStartByName = new Map();
  const startNodeByLabel = new Map();
  for (const node of nodesById.values()) {
    if (node.classStartIndex != null) {
      startNodeByLabel.set(node.name.toUpperCase(), node.id);
      const indexes = Array.isArray(node.classStartIndex) ? node.classStartIndex : [node.classStartIndex];
      for (const idx of indexes) {
        const cls = classList[idx];
        if (cls?.name) classStartByName.set(cls.name, node.id);
      }
    }
  }
  for (const [className, label] of Object.entries(START_ALIASES)) {
    if (!classStartByName.has(className) && startNodeByLabel.has(label)) {
      classStartByName.set(className, startNodeByLabel.get(label));
    }
  }

  const ascendancyStartById = new Map();
  for (const node of nodesById.values()) {
    if (node.isAscendancyStart && node.ascendancyId) ascendancyStartById.set(node.ascendancyId, node.id);
  }

  let bounds;
  if (treeData.min_x != null && treeData.max_x != null) {
    bounds = { minX: treeData.min_x, maxX: treeData.max_x, minY: treeData.min_y, maxY: treeData.max_y };
  } else {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of nodesById.values()) {
      if (n.x == null || n.y == null) continue;
      minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y);
    }
    bounds = { minX, maxX, minY, maxY };
  }

  const groupsById = new Map();
  const rawGroups = treeData.groups && typeof treeData.groups === 'object' ? treeData.groups : {};
  for (const [key, group] of Object.entries(rawGroups)) {
    if (!group || typeof group.x !== 'number' || typeof group.y !== 'number') continue;
    groupsById.set(String(key), { id: String(key), x: group.x, y: group.y, orbits: group.orbits || [] });
  }

  const nodesByPassiveId = new Map();
  for (const node of nodesById.values()) {
    if (node.passiveId && !nodesByPassiveId.has(node.passiveId)) {
      nodesByPassiveId.set(node.passiveId, node);
    }
  }

  return {
    nodesById, nodesByPassiveId, classesByName, ascendancyById, classStartByName, bounds,
    neighbors, ascendancyStartById, groupsById,
  };
}


// ---------------------------------------------------------------------------
// Visual da árvore (geometria das conexões e nome do início)
// ---------------------------------------------------------------------------

// Ligacoes da arvore: segmento RETO de no a no, sempre. Decisao do
// usuario: risquinho reto, limpo e entendivel, sem arco nem curva
// inventada passando por cima dos outros nos.
// A unica ligacao que nao se desenha e a ponte inicio da classe <->
// inicio da ascendencia: nos dados ela liga os dois, mas no desenho
// unificado viraria uma diagonal longa cruzando a imagem do centro.
export function isAscendancyBridge(a, b) {
  if (!a || !b) return false;
  const bridge = (x, y) => !!x.isAscendancyStart && !y.ascendancyId;
  return bridge(a, b) || bridge(b, a);
}

// Rotulo central proporcional ao circulo: fonte acompanha o raio em
// tela e encolhe para caber DENTRO do circulo em qualquer zoom (sem
// piso que estoure; circulo pequeno, nome pequeno junto). Posicao na
// parte de baixo interna, sem cobrir o centro da imagem.
export function centerLabelLayout(radiusPx, text, measureWidth = null) {
  const r = Math.max(0, Number(radiusPx) || 0);
  const label = String(text || '');
  if (!r || !label) return { visible: false, fontPx: 0, widthPx: 0, heightPx: 0, xOffset: 0, yOffset: 0 };
  const maxWidth = r * 1.05;
  let fontPx = r * 0.12;
  const widthAt = (font) => (measureWidth
    ? measureWidth(label, font)
    : label.length * font * 0.58);
  let widthPx = widthAt(fontPx);
  if (widthPx > maxWidth && widthPx > 0) {
    fontPx *= maxWidth / widthPx;
    widthPx = widthAt(fontPx);
  }
  const heightPx = fontPx * 1.35;
  return {
    visible: r >= 10,
    fontPx,
    widthPx,
    heightPx,
    xOffset: 0,
    yOffset: -r * 0.76,
    maxWidth,
  };
}

// Nome de exibição de um nó. Os 6 nós iniciais da árvore oficial são
// compartilhados por pares de classes e vêm nomeados pela classe antiga
// (o início Druid/Templar se chama "TEMPLAR", Shadow/Monk se chama
// "SIX"...). Para o jogador, o início dele mostra o nome da classe dele;
// início de outra classe não ganha rótulo confuso.
export function displayNodeName(node, { className = null, classStartId = null } = {}) {
  if (!node) return t('Passiva', 'Passive');
  if (node.classStartIndex != null) {
    if (className && classStartId != null && String(node.skill) === String(classStartId)) {
      return className;
    }
    return t('Início de outra classe', 'Another class start');
  }
  return node.name || t('Passiva', 'Passive');
}

// Classes com arte no export oficial (background-<classe>.webp).
// Marauder/Templar não têm ascendências no PoE2 e não têm arte.
const CLASS_ART = new Set([
  'Warrior', 'Mercenary', 'Ranger', 'Huntress', 'Monk',
  'Sorceress', 'Witch', 'Druid', 'Duelist', 'Shadow',
]);

// Imagem que identifica classe/ascendência: no atlas background-<classe>,
// o frame Class0 é a ilustração base e Class1..N são as ascendências na
// ordem do data.json oficial. Antes de ascender, base; depois, a dela.
export function classArtInfo(treeClasses, className, ascendancyName = null) {
  if (!className || !CLASS_ART.has(className)) return null;
  const cls = (Array.isArray(treeClasses) ? treeClasses : []).find((c) => c.name === className);
  let frameIndex = 0;
  let label = className;
  if (ascendancyName && cls) {
    const idx = (cls.ascendancies || []).findIndex((a) => a.name === ascendancyName);
    if (idx >= 0) {
      frameIndex = idx + 1;
      label = ascendancyName;
    }
  }
  return {
    atlas: `background-${className.toLowerCase()}`,
    frameKey: `class${className}:Class${frameIndex}`,
    label,
    isAscendancy: frameIndex > 0,
  };
}

// ---------------------------------------------------------------------------
// Referências
// ---------------------------------------------------------------------------

const decodeCache = new Map();

// Copia da referencia com os textos visiveis (title/author/notes/why
// e nota de cada etapa) como getters: referencias.json guarda o PT no
// campo normal e o EN no campo irmao (titleEn, notesEn...); a leitura
// na exibicao escolhe pelo idioma ativo, entao trocar o idioma com a
// referencia ja carregada na tela traduz sem recarregar nada. Sem
// campo EN, o texto original aparece nos dois idiomas.
function localizedReference(ref) {
  const out = { ...ref };
  for (const field of ['title', 'author', 'notes', 'why']) {
    const pt = ref[field];
    const en = ref[field + 'En'];
    if (typeof pt === 'string' && typeof en === 'string' && en !== pt) {
      Object.defineProperty(out, field, {
        enumerable: true,
        get: () => t(pt, en),
      });
    }
  }
  if (Array.isArray(ref.skillProgression)) {
    out.skillProgression = ref.skillProgression.map((stage) => {
      if (!stage || typeof stage.note !== 'string' || typeof stage.noteEn !== 'string') return stage;
      const copy = { ...stage };
      const { note, noteEn } = stage;
      Object.defineProperty(copy, 'note', {
        enumerable: true,
        get: () => t(note, noteEn),
      });
      return copy;
    });
  }
  return out;
}

export async function prepareReferences(references) {
  const list = normalizeReferences(references);
  const out = [];
  for (const ref of list) {
    if (ref.build || !ref.code) { out.push(localizedReference(ref)); continue; }
    if (!decodeCache.has(ref.code)) {
      try {
        decodeCache.set(ref.code, { build: await decodePobCode(ref.code) });
      } catch (err) {
        decodeCache.set(ref.code, { error: err.message });
      }
    }
    const cached = decodeCache.get(ref.code);
    const localized = localizedReference(ref);
    // Sem spread aqui: ele avaliaria os getters e congelaria o idioma.
    if (cached.build) localized.build = cached.build;
    else localized.decodeError = cached.error;
    out.push(localized);
  }
  return out;
}

function normalizeReferences(references) {
  if (!references) return [];
  if (Array.isArray(references)) return references;
  if (Array.isArray(references.references)) return references.references;
  return [];
}

function resolveBand(band) {
  if (!band) return null;
  if (typeof band === 'object') return band;
  return LEVEL_BANDS.find((b) => b.id === band) || null;
}

// Pontos "principais" de uma spec (sem ascendência, sem início, sem weapon sets).
function specPointBreakdown(spec, treeIndex) {
  const nodes = new Set(spec?.nodes || []);
  const rawWs = [new Set(spec?.weaponSet1 || []), new Set(spec?.weaponSet2 || []), new Set(spec?.weaponSet3 || [])];
  const ascendancy = [];
  const main = new Set();
  const unknown = new Set();
  const isMainNode = (id) => {
    const node = treeIndex?.nodesById.get(id);
    return !!node && !node.ascendancyId && node.classStartIndex == null && !node.isFree;
  };
  for (const id of [...nodes, ...rawWs[0], ...rawWs[1], ...rawWs[2]]) {
    if (treeIndex && !treeIndex.nodesById.has(id)) unknown.add(id);
  }
  // Weapon sets limpos: so nos principais conhecidos (desconhecido,
  // ascendencia, inicio e free nao contam ponto de weapon set).
  const [ws1, ws2, ws3] = rawWs.map((ws) => new Set([...ws].filter(isMainNode)));
  for (const id of nodes) {
    const node = treeIndex?.nodesById.get(id);
    if (!node) continue; // desconhecido: ignorado nos pontos (aviso agrupado)
    if (node.ascendancyId) {
      if (!node.isAscendancyStart) ascendancy.push(id);
      continue;
    }
    if (node.classStartIndex != null) continue;
    if (node.isFree) continue;
    if (ws1.has(id) || ws2.has(id) || ws3.has(id)) continue;
    main.add(id);
  }
  return { nodes, ws1, ws2, ws3, ascendancy, main, unknown };
}

function specTotalPoints(spec, treeIndex) {
  const b = specPointBreakdown(spec, treeIndex);
  return b.main.size + Math.max(b.ws1.size, b.ws2.size, b.ws3.size);
}

// Estágios de referência aplicáveis a uma ascendência + faixa de nível.
// Retorna [{ referenceId, title, author, url, specIndex, specTitle, nodes,
//            ascendancyOrder, weaponType, isFuture }] — estágios futuros
// (próxima spec / faixa posterior) vêm com isFuture=true, para esmaecer.
export function referenceStagesFor(references, ascendancyName, band, treeIndex = null, level = null) {
  const bandObj = resolveBand(band);
  const stages = [];
  for (const ref of normalizeReferences(references)) {
    if (ascendancyName && ref.ascendancyName && ref.ascendancyName !== ascendancyName) continue;
    if (!ref.build?.specs?.length) continue;
    const refMin = ref.bandMin ?? 1;
    const refMax = ref.bandMax ?? 100;
    const overlaps = !bandObj || (refMin <= bandObj.max && refMax >= bandObj.min);
    const isFutureRef = bandObj && refMin > bandObj.max;
    if (!overlaps && !isFutureRef) continue;

    // Escolhe a spec cujo total de pontos melhor cabe na faixa.
    const target = bandObj
      ? expectedPoints(level ?? Math.round((bandObj.min + bandObj.max) / 2)).totalMax
      : Infinity;
    let bestIdx = 0;
    let bestScore = Infinity;
    ref.build.specs.forEach((spec, i) => {
      const total = treeIndex ? specTotalPoints(spec, treeIndex) : (spec.nodes?.length || 0);
      const score = total <= target ? target - total : (total - target) * 2 + 1000;
      if (score < bestScore) { bestScore = score; bestIdx = i; }
    });

    const pushStage = (specIndex, isFuture) => {
      const spec = ref.build.specs[specIndex];
      stages.push({
        referenceId: ref.id,
        // Getters: estagio guardado na tela acompanha o idioma.
        get title() { return ref.title; },
        get author() { return ref.author || null; },
        url: ref.url || null,
        specIndex,
        get specTitle() { return spec.title; },
        nodes: [...(spec.nodes || [])],
        ascendancyOrder: ref.ascendancyOrder || null,
        weaponType: ref.weaponType || ref.build.weaponType || null,
        isFuture,
      });
    };
    pushStage(bestIdx, !!isFutureRef);
    if (!isFutureRef && bestIdx + 1 < ref.build.specs.length) pushStage(bestIdx + 1, true);
  }
  return stages;
}

// BFS: distâncias (em arestas) a partir de um conjunto de origens,
// andando só por nós permitidos (allowed=null => árvore inteira).
function bfsDistances(treeIndex, origins, allowed = null) {
  const dist = new Map();
  const queue = [];
  for (const id of origins) {
    if (treeIndex.nodesById.has(id) && !dist.has(id)) { dist.set(id, 0); queue.push(id); }
  }
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    for (const nb of treeIndex.neighbors.get(id) || []) {
      if (dist.has(nb)) continue;
      if (allowed && !allowed.has(nb)) continue;
      dist.set(nb, dist.get(id) + 1);
      queue.push(nb);
    }
  }
  return dist;
}

// ---------------------------------------------------------------------------
// Validação
// ---------------------------------------------------------------------------

export function validateBuild(build, specIndex, treeIndex, references) {
  const issues = [];
  // message como getter com os dois textos: o resultado da validacao
  // pode ficar guardado (useMemo/estado) enquanto o idioma troca, e a
  // leitura na exibicao sai no idioma ativo. severity/code sao
  // codigos internos, nao texto visivel.
  const issue = (severity, code, pt, en, nodeId) => {
    const entry = { severity, code };
    Object.defineProperty(entry, 'message', {
      enumerable: true,
      get: () => t(pt, en),
    });
    if (nodeId != null) entry.nodeId = nodeId;
    issues.push(entry);
  };

  const level = clampLevel(build?.level ?? 1);
  const band = bandForLevel(level);
  const expected = expectedPoints(level);
  const spec = build?.specs?.[specIndex ?? 0] || build?.specs?.[0] || { nodes: [], weaponSet1: [], weaponSet2: [] };
  const breakdown = specPointBreakdown(spec, treeIndex);
  const allocated = breakdown.nodes;
  const weaponSetNodes = { set1: [...breakdown.ws1], set2: [...breakdown.ws2] };
  const points = {
    main: breakdown.main.size,
    weaponSet1: breakdown.ws1.size,
    weaponSet2: breakdown.ws2.size,
    ascendancy: breakdown.ascendancy.length,
    unknown: breakdown.unknown.size,
    expected,
  };

  const className = build?.className || null;
  const ascendancyName = build?.ascendancyName || null;
  const classDef = CLASSES.find((c) => c.name === className) || null;
  const startId = className ? treeIndex.classStartByName.get(className) : null;

  // --- Nós desconhecidos (agrupados; ignorados nos pontos e na árvore) ---
  const unknown = [...breakdown.unknown];
  if (unknown.length) {
    issue('aviso', 'unknown-nodes',
      `${unknown.length} nó(s) do código não existem na árvore atual (IDs ${unknown.join(', ')}) — a build pode ser de outro patch/versão da árvore ou trazer nós especiais do planner. Eles foram ignorados nos pontos e no desenho; o restante da build foi validado normalmente.`,
      `${unknown.length} node(s) from the code do not exist in the current tree (IDs ${unknown.join(', ')}) — the build may be from another patch/tree version or include special planner nodes. They were ignored in the points and the drawing; the rest of the build was validated normally.`);
  }

  // --- Ascendência x classe ---
  const specAscId = spec.ascendancyId || null;
  const ascDef = specAscId ? treeIndex.ascendancyById.get(specAscId) : null;
  if (specAscId && className) {
    const belongs = ascDef?.className === className || specAscId.startsWith(className);
    if (!belongs) {
      issue('erro', 'ascendancy-class-mismatch',
        `A ascendência ${ascDef?.name || specAscId} não pertence à classe ${className}. Confira a classe/ascendência da build.`,
        `The ${ascDef?.name || specAscId} ascendancy does not belong to the ${className} class. Check the build class/ascendancy.`);
    }
  }
  if (ascendancyName && classDef && !classDef.ascendancies.some((a) => a.name === ascendancyName)) {
    issue('erro', 'ascendancy-class-mismatch',
      `${ascendancyName} não é uma ascendência de ${className} (opções: ${classDef.ascendancies.map((a) => a.name).join(', ')}).`,
      `${ascendancyName} is not a ${className} ascendancy (options: ${classDef.ascendancies.map((a) => a.name).join(', ')}).`);
  }
  const expectedAscId = specAscId
    || classDef?.ascendancies.find((a) => a.name === ascendancyName)?.id
    || null;
  const otherAscNodes = [...allocated].filter((id) => {
    const node = treeIndex.nodesById.get(id);
    return node?.ascendancyId && expectedAscId && node.ascendancyId !== expectedAscId;
  });
  if (otherAscNodes.length) {
    const names = otherAscNodes.slice(0, 5)
      .map((id) => treeIndex.nodesById.get(id)?.name || id).join(', ');
    issue('erro', 'other-ascendancy-nodes',
      `${otherAscNodes.length} nó(s) são de outra ascendência, não de ${ascendancyName || expectedAscId} (${names}${otherAscNodes.length > 5 ? ', …' : ''}). Confira a ascendência da build.`,
      `${otherAscNodes.length} node(s) belong to another ascendancy, not ${ascendancyName || expectedAscId} (${names}${otherAscNodes.length > 5 ? ', …' : ''}). Check the build ascendancy.`);
  }

  // --- Conectividade (por conjunto: principal, principal+WS1, principal+WS2) ---
  // Um no principal pode ligar pelo caminho de um weapon set (travel nodes
  // duplicados nos dois conjuntos sao comuns em export de planner); ele so
  // e desconectado se nao for alcancado em NENHUMA configuracao. No de
  // weapon set precisa ser alcancado no conjunto dele.
  if (startId != null) {
    const configs = [
      { ws: new Set(), label: null },
      { ws: breakdown.ws1, label: 'Conjunto de Armas 1' },
      { ws: breakdown.ws2, label: 'Conjunto de Armas 2' },
      { ws: breakdown.ws3, label: 'Conjunto de Armas 3' },
    ].filter((c, i) => i === 0 || c.ws.size);
    const reachedAny = new Set();
    const disconnectedWs = new Set();
    for (const config of configs) {
      const allowed = new Set([...breakdown.main, ...config.ws, startId]);
      const reached = bfsDistances(treeIndex, [startId], allowed);
      for (const id of reached.keys()) reachedAny.add(id);
      if (config.label) {
        for (const id of config.ws) if (!reached.has(id)) disconnectedWs.add(id);
      }
    }
    const disconnected = new Set([
      ...[...breakdown.main].filter((id) => !reachedAny.has(id)),
      ...disconnectedWs,
    ]);
    if (disconnected.size) {
      const names = [...disconnected].slice(0, 5)
        .map((id) => treeIndex.nodesById.get(id)?.name || id).join(', ');
      issue('aviso', 'disconnected-nodes',
        `${disconnected.size} nó(s) estão desconectados do início da classe ${className || ''} (${names}${disconnected.size > 5 ? ', …' : ''}) — falta caminho de passivas alocadas até eles${unknown.length ? ', ou a ligação passava por um dos nós desconhecidos ignorados' : ''} (a menos que sejam alocados por jewel).`,
        `${disconnected.size} node(s) are disconnected from the ${className || ''} class start (${names}${disconnected.size > 5 ? ', …' : ''}) — there is no path of allocated passives to them${unknown.length ? ', or the connection went through one of the ignored unknown nodes' : ''} (unless they are allocated by a jewel).`);
    }
  } else if (className) {
    issue('aviso', 'unknown-class-start',
      `Não encontrei o início da classe ${className} na árvore; a conectividade não foi verificada.`,
      `I did not find the ${className} class start in the tree; connectivity was not checked.`);
  }

  // --- Conectividade da ascendência (agrupada) ---
  if (expectedAscId) {
    const ascStart = treeIndex.ascendancyStartById.get(expectedAscId);
    if (ascStart != null && breakdown.ascendancy.length) {
      const allowed = new Set([...breakdown.ascendancy, ascStart]);
      const reached = bfsDistances(treeIndex, [ascStart], allowed);
      const disconnectedAsc = breakdown.ascendancy.filter((id) => !reached.has(id));
      if (disconnectedAsc.length) {
        const names = disconnectedAsc.slice(0, 5)
          .map((id) => treeIndex.nodesById.get(id)?.name || id).join(', ');
        issue('aviso', 'disconnected-ascendancy-nodes',
          `${disconnectedAsc.length} nó(s) de ascendência estão desconectados do início da ascendência (${names}${disconnectedAsc.length > 5 ? ', …' : ''}).`,
          `${disconnectedAsc.length} ascendancy node(s) are disconnected from the ascendancy start (${names}${disconnectedAsc.length > 5 ? ', …' : ''}).`);
      }
    }
  }

  // --- Orçamento de pontos ---
  const grantedPoints = [...allocated].reduce(
    (sum, id) => sum + (treeIndex.nodesById.get(id)?.grantedPassivePoints || 0), 0);
  const spentWithSet = points.main + Math.max(points.weaponSet1, points.weaponSet2, breakdown.ws3.size);
  if (spentWithSet > expected.totalMax + grantedPoints) {
    issue('erro', 'points-over-budget',
      `Pontos acima do orçamento: ${spentWithSet} gastos (principal ${points.main} + weapon set) para o nível ${level}, que permite no máximo ~${expected.totalMax} (${expected.levelPoints} de nível + até ${expected.campaignMax} de campanha).`,
      `Points over budget: ${spentWithSet} spent (main ${points.main} + weapon set) for level ${level}, which allows at most ~${expected.totalMax} (${expected.levelPoints} from levels + up to ${expected.campaignMax} from the campaign).`);
  } else if (spentWithSet < expected.totalMin + grantedPoints - 2 && level >= 10) {
    issue('aviso', 'points-under-budget',
      `Pontos sobrando: ${spentWithSet} gastos para o nível ${level}; o esperado é pelo menos ~${expected.totalMin}. Você pode ter pontos de campanha/nível ainda não gastos.`,
      `Points left over: ${spentWithSet} spent for level ${level}; at least ~${expected.totalMin} is expected. You may have campaign/level points not spent yet.`);
  }
  for (const [label, labelEn, size] of [['Conjunto de Armas 1', 'Weapon Set 1', points.weaponSet1], ['Conjunto de Armas 2', 'Weapon Set 2', points.weaponSet2]]) {
    if (size > 24) {
      issue('erro', 'weapon-set-over-budget',
        `${label} tem ${size} pontos específicos; o limite de weapon set é 24.`,
        `${labelEn} has ${size} specific points; the weapon set limit is 24.`);
    }
  }
  if (points.ascendancy > 8) {
    issue('erro', 'ascendancy-over-budget',
      `Ascendência com ${points.ascendancy} pontos; o máximo é 8 (4 trials).`,
      `Ascendancy with ${points.ascendancy} points; the maximum is 8 (4 trials).`);
  } else if (points.ascendancy % 2 === 1) {
    issue('aviso', 'ascendancy-odd-points',
      `Ascendência com ${points.ascendancy} pontos (ímpar): trials dão 2 pontos por vez, então provavelmente falta alocar 1 ponto ou há um nó a mais.`,
      `Ascendancy with ${points.ascendancy} points (odd): trials give 2 points at a time, so you probably still need to allocate 1 point or there is one node too many.`);
  }

  // --- Keystone/jewel em weapon set ---
  for (const [label, labelEn, ws] of [['Conjunto de Armas 1', 'Weapon Set 1', breakdown.ws1], ['Conjunto de Armas 2', 'Weapon Set 2', breakdown.ws2]]) {
    for (const id of ws) {
      const node = treeIndex.nodesById.get(id);
      if (node?.isKeystone) {
        issue('erro', 'keystone-in-weapon-set',
          `A keystone "${node.name}" está no ${label}; keystones não podem ser específicas de weapon set.`,
          `The "${node.name}" keystone is in ${labelEn}; keystones cannot be weapon-set specific.`, id);
      } else if (node?.isJewelSocket) {
        issue('erro', 'jewel-in-weapon-set',
          `O socket de jewel "${node.name || id}" está no ${label}; sockets de jewel não podem ser específicos de weapon set.`,
          `The "${node.name || id}" jewel socket is in ${labelEn}; jewel sockets cannot be weapon-set specific.`, id);
      }
    }
  }

  // --- Arma x skills / nós de arma específica ---
  const weaponType = build?.weaponType || null;
  if (weaponType) {
    for (const skill of build?.skills || []) {
      const required = SKILL_WEAPONS[skill.name];
      if (required && !required.includes(weaponType)) {
        const label = WEAPON_TYPES.find((w) => w.id === weaponType)?.label || weaponType;
        issue('aviso', 'skill-weapon-mismatch',
          `A skill ${skill.name} exige ${required.map((r) => WEAPON_TYPES.find((w) => w.id === r)?.label || r).join(' ou ')}, mas a arma da build é ${label}.`,
          `The ${skill.name} skill requires ${required.map((r) => WEAPON_TYPES.find((w) => w.id === r)?.label || r).join(' or ')}, but the build weapon is ${label}.`);
      }
    }
    const offhand = new Set(['shield', 'buckler', 'quiver', 'focus']);
    const deadPoints = [];
    for (const id of [...breakdown.main, ...breakdown.ws1, ...breakdown.ws2]) {
      const node = treeIndex.nodesById.get(id);
      if (!node || (!node.isNotable && !node.isKeystone)) continue;
      // Só os stats citam a arma de forma confiável (nome pode ser metáfora,
      // ex.: "Clawed Hammer" numa build de talismã).
      const text = node.stats.join(' ');
      const cited = WEAPON_KEYWORDS
        .filter(([wid, re]) => !offhand.has(wid) && re.test(text.replace(/quarterstaff/gi, ' ')) || (wid === 'quarterstaff' && /quarterstaff/i.test(text)))
        .map(([wid]) => wid);
      const unique = [...new Set(cited)];
      if (unique.length && !unique.includes(weaponType)) deadPoints.push(node.name);
    }

    if (deadPoints.length) {
      const label = WEAPON_TYPES.find((w) => w.id === weaponType)?.label || weaponType;
      issue('aviso', 'weapon-node-dead-points',
        `${deadPoints.length} nó(s) mencionam outra arma que não ${label} (${deadPoints.slice(0, 5).join(', ')}${deadPoints.length > 5 ? ', …' : ''}) — podem ser pontos mortos para essa arma.`,
        `${deadPoints.length} node(s) mention a weapon other than ${label} (${deadPoints.slice(0, 5).join(', ')}${deadPoints.length > 5 ? ', …' : ''}) — they may be dead points for that weapon.`);
    }
  }

  // --- Referências ---
  const refs = normalizeReferences(references);
  const stages = referenceStagesFor(refs, ascendancyName, band, treeIndex, level);
  const currentStages = stages.filter((s) => !s.isFuture);
  const futureStages = stages.filter((s) => s.isFuture);

  const allocatedMain = new Set([...breakdown.main, ...breakdown.ws1, ...breakdown.ws2]);
  const stageMainSet = (stage) => {
    const set = new Set();
    for (const id of stage.nodes) {
      const node = treeIndex.nodesById.get(id);
      if (!node || node.ascendancyId || node.classStartIndex != null || node.isFree) continue;
      set.add(id);
    }
    return set;
  };

  // Faltantes populares (>=50% das referências atuais da mesma faixa+ascendência)
  const missingPopular = [];
  if (currentStages.length) {
    const counts = new Map();
    for (const stage of currentStages) {
      for (const id of stageMainSet(stage)) counts.set(id, (counts.get(id) || 0) + 1);
    }
    const origins = new Set([...allocatedMain, ...(startId != null ? [startId] : [])]);
    const dist = bfsDistances(treeIndex, origins);
    for (const [id, count] of counts) {
      const percent = Math.round((count / currentStages.length) * 100);
      if (percent < 50 || allocatedMain.has(id)) continue;
      const node = treeIndex.nodesById.get(id);
      missingPopular.push({
        nodeId: id,
        name: node?.name || String(id),
        percent,
        pathCost: dist.has(id) ? dist.get(id) : null,
      });
    }
    missingPopular.sort((a, b) => b.percent - a.percent || (a.pathCost ?? 999) - (b.pathCost ?? 999));
  }

  // Nós (notáveis/keystones) que nenhuma referência atual pega
  const unreferenced = [];
  if (currentStages.length) {
    const referenced = new Set();
    for (const stage of currentStages) for (const id of stageMainSet(stage)) referenced.add(id);
    for (const id of allocatedMain) {
      const node = treeIndex.nodesById.get(id);
      if (node && (node.isNotable || node.isKeystone) && !referenced.has(id)) {
        unreferenced.push({ nodeId: id, name: node.name });
      }
    }
    unreferenced.sort((a, b) => a.name.localeCompare(b.name));
  }

  // Nós futuros (etapa posterior / referência de faixa acima)
  const futureNodes = [];
  {
    const seen = new Set();
    for (const stage of futureStages) {
      for (const id of stageMainSet(stage)) {
        if (allocatedMain.has(id) || seen.has(id)) continue;
        seen.add(id);
        futureNodes.push({ nodeId: id, name: treeIndex.nodesById.get(id)?.name || String(id) });
      }
    }
    futureNodes.sort((a, b) => a.name.localeCompare(b.name));
  }

  // Similaridade (Jaccard) com a referência atual mais próxima
  let similarity = null;
  for (const stage of currentStages) {
    const refSet = stageMainSet(stage);
    const union = new Set([...allocatedMain, ...refSet]);
    if (!union.size) continue;
    let inter = 0;
    for (const id of allocatedMain) if (refSet.has(id)) inter++;
    const percent = Math.round((inter / union.size) * 100);
    if (!similarity || percent > similarity.percent) {
      similarity = { referenceId: stage.referenceId, percent };
    }
  }

  // --- Ordem de ascendência vs referência ---
  const orderRef = refs.find((r) =>
    r.ascendancyOrder?.length && (!ascendancyName || r.ascendancyName === ascendancyName));
  if (orderRef && breakdown.ascendancy.length) {
    const takenNames = breakdown.ascendancy
      .map((id) => treeIndex.nodesById.get(id))
      .filter((n) => n?.isNotable)
      .map((n) => n.name);
    const order = orderRef.ascendancyOrder;
    order.forEach((name, i) => {
      const laterTaken = order.slice(i + 1).some((n) => takenNames.includes(n));
      if (laterTaken && !takenNames.includes(name)) {
        issue('aviso', 'ascendancy-order',
          `Ordem de ascendência: a referência pega ${name} antes de ${order.slice(i + 1).find((n) => takenNames.includes(n))}; você ainda não tem ${name}.`,
          `Ascendancy order: the reference takes ${name} before ${order.slice(i + 1).find((n) => takenNames.includes(n))}; you do not have ${name} yet.`);
      }
    });
    for (const name of takenNames) {
      if (!order.includes(name)) {
        issue('info', 'ascendancy-off-order',
          `O nó de ascendência ${name} não está na ordem recomendada da referência (${order.join(' → ')}). Confira se foi intencional.`,
          `The ${name} ascendancy node is not in the reference recommended order (${order.join(' → ')}). Check whether that was intentional.`);
      }
    }
  }

  return {
    band,
    points,
    issues,
    missingPopular,
    unreferenced,
    futureNodes,
    similarity,
    referenceCount: currentStages.length,
    allocated: [...allocated],
    ascendancyAllocated: [...breakdown.ascendancy],
    weaponSetNodes,
  };
}

// ---------------------------------------------------------------------------
// Comparação entre duas builds
// ---------------------------------------------------------------------------

export function compareBuilds(buildA, specA, buildB, specB, treeIndex) {
  const setOf = (build, specIdx) => {
    const spec = build?.specs?.[specIdx ?? 0] || build?.specs?.[0];
    const set = new Set();
    for (const id of spec?.nodes || []) {
      const node = treeIndex?.nodesById.get(id);
      if (node?.classStartIndex != null || node?.isAscendancyStart || node?.isFree) continue;
      set.add(id);
    }
    return set;
  };
  const a = setOf(buildA, specA);
  const b = setOf(buildB, specB);
  const nameOf = (id) => treeIndex?.nodesById.get(id)?.name || String(id);
  const onlyA = [...a].filter((id) => !b.has(id)).map((id) => ({ nodeId: id, name: nameOf(id) }));
  const onlyB = [...b].filter((id) => !a.has(id)).map((id) => ({ nodeId: id, name: nameOf(id) }));
  onlyA.sort((x, y) => x.name.localeCompare(y.name));
  onlyB.sort((x, y) => x.name.localeCompare(y.name));
  let common = 0;
  for (const id of a) if (b.has(id)) common++;
  const union = new Set([...a, ...b]).size;
  return {
    onlyA,
    onlyB,
    common,
    similarity: union ? Math.round((common / union) * 100) : 100,
  };
}

// ---------------------------------------------------------------------------
// Iniciante: sugestão de build + preenchimento automático por nível
// ---------------------------------------------------------------------------

// Nós que podem aparecer em cada desenho. A árvore principal NUNCA inclui
// nós de ascendência (na árvore oficial cada ascendência mora num cluster
// distante, fora da árvore principal) e o painel inclui SOMENTE os nós da
// ascendência selecionada — é isso que impede uma ascendência de aparecer
// sobreposta a outra.
// Sockets internos da joia Voices ("Sinister Jewel Socket"): nos dados
// oficiais ficam numa coluna solta a esquerda do centro, sem conexao
// nenhuma — nao sao nos da arvore no jogo (so existem dentro da joia).
// Desenhar isso vira uma coluna azulada desalinhada ao lado do circulo.
export function isVoicesSocket(node) {
  return !!node?.isJewelSocket && !node.ascendancyId
    && /sinister/i.test(node.name || '')
    && !(node.out?.length) && !(node.in?.length);
}

// Navegacao por teclado na busca de ponto: seta move a selecao com
// ciclo (do ultimo volta pro primeiro e vice-versa); sem resultados,
// indice -1. Digitar reseta para o primeiro resultado (indice 0).
export function moveSearchIndex(current, delta, count) {
  if (!count || count < 1) return -1;
  const cur = Number.isFinite(current) ? current : 0;
  return ((cur + delta) % count + count) % count;
}

export function visibleTreeNodes(treeIndex, ascendancyId) {
  const main = [];
  const ascendancy = [];
  for (const node of treeIndex?.nodesById.values() || []) {
    if (typeof node.x !== 'number' || typeof node.y !== 'number') continue;
    if (isVoicesSocket(node)) continue;
    if (!node.ascendancyId) main.push(node);
    else if (ascendancyId && node.ascendancyId === ascendancyId) ascendancy.push(node);
  }
  return { main, ascendancy };
}

// Layout unificado, como no jogo: a imagem da ascendência (ou da classe
// base) fica no CENTRO da árvore de passivas, com os pontos da ascendência
// encaixados dentro do círculo. Geometria oficial medida no data.json:
// os 6 inícios de classe formam um anel a ~1468 unidades da origem e os
// nós coletáveis de ato (isFree: espírito, resistências, recompensas)
// formam outro anel a ~1618. O círculo central é alinhado a esses anéis:
// centro no centroide dos inícios, raio = distância média dos inícios
// (cada início é projetado radialmente para ficar exatamente NA linha do
// círculo) e coletáveis projetados para a MESMA linha do círculo,
// em cima da borda como os inícios — tudo alinhadinho, como no jogo. Sem inícios nos dados (testes
// sintéticos), cai para o centro do bbox com o raio padrão. Os nós da
// ascendência são cópias remapeadas (layout relativo oficial preservado,
// escalado para caber no círculo); os originais não são tocados.
export const ASCENDANCY_CENTER_RADIUS = 1280;

// O disco do no (centro + raio em unidades do mundo) cruza a borda do
// circulo central? Esses nos precisam ser redesenhados INTEIROS por
// cima da imagem, senao a imagem cobre metade deles (semicirculo).
export function discCrossesCircle(x, y, nodeRadiusWorld, cx, cy, r) {
  return Math.abs(Math.hypot(x - cx, y - cy) - r) < nodeRadiusWorld;
}

export function unifiedTreeLayout(mainNodes, ascendancyNodes, groupsById = null) {
  const main = (mainNodes || []).filter((n) => typeof n.x === 'number' && typeof n.y === 'number');
  const asc = (ascendancyNodes || []).filter((n) => typeof n.x === 'number' && typeof n.y === 'number');
  let cx = 0;
  let cy = 0;
  let r = ASCENDANCY_CENTER_RADIUS;
  const starts = main.filter((n) => n.classStartIndex != null);
  if (starts.length >= 3) {
    cx = starts.reduce((sum, n) => sum + n.x, 0) / starts.length;
    cy = starts.reduce((sum, n) => sum + n.y, 0) / starts.length;
    r = starts.reduce((sum, n) => sum + Math.hypot(n.x - cx, n.y - cy), 0) / starts.length;
  } else if (main.length) {
    const minX = Math.min(...main.map((n) => n.x));
    const maxX = Math.max(...main.map((n) => n.x));
    const minY = Math.min(...main.map((n) => n.y));
    const maxY = Math.max(...main.map((n) => n.y));
    cx = (minX + maxX) / 2;
    cy = (minY + maxY) / 2;
  }
  // Coletáveis de ato sobre a linha do círculo, mesmo raio dos inícios.
  const free = main.filter((n) => n.isFree);
  const freeRing = free.length ? r : null;
  const center = { cx, cy, r, freeRing };
  // Projeta inícios e coletáveis para a linha do círculo (cópias; o
  // resto da árvore principal fica intacto).
  const project = (n, targetR) => {
    const d = Math.hypot(n.x - cx, n.y - cy);
    if (!d || !targetR || Math.abs(d - targetR) < 0.01) return n;
    return {
      ...n,
      x: cx + ((n.x - cx) / d) * targetR,
      y: cy + ((n.y - cy) / d) * targetR,
    };
  };
  const mainMapped = main.map((n) => {
    if (n.classStartIndex != null && starts.length >= 3) return project(n, r);
    // So os coletaveis do anel central (atos, ~1,1x o raio) vao para a
    // linha; isFree distante (weapon mastery etc.) fica onde esta.
    if (n.isFree && freeRing && Math.hypot(n.x - cx, n.y - cy) < r * 1.4) return project(n, freeRing);
    return n;
  });
  const baseGroups = groupsById instanceof Map ? new Map(groupsById) : new Map();
  if (!asc.length) {
    return { nodes: mainMapped, ascendancyNodes: [], center, groupsById: baseGroups };
  }
  // Desenho da ascendencia EXATAMENTE como nos dados oficiais da GGG
  // (grindinggear/poe2-skilltree-export, data.json): posicoes x/y
  // relativas e orientacao preservadas, sem girar, sem leque, sem
  // reposicionar ramo. A unica transformacao e escala uniforme +
  // translacao do centro da caixa oficial para o centro do circulo,
  // cabendo dentro dele com margem. Ligacoes retas entre os nos
  // ligados nos dados, como o resto da arvore.
  const minX = Math.min(...asc.map((n) => n.x));
  const maxX = Math.max(...asc.map((n) => n.x));
  const minY = Math.min(...asc.map((n) => n.y));
  const maxY = Math.max(...asc.map((n) => n.y));
  const officialCx = (minX + maxX) / 2;
  const officialCy = (minY + maxY) / 2;
  const maxDist = Math.max(1, ...asc.map((n) => Math.hypot(n.x - officialCx, n.y - officialCy)));
  const scale = (center.r * 0.82) / maxDist;
  const mapped = asc.map((n) => ({
    ...n,
    x: cx + (n.x - officialCx) * scale,
    y: cy + (n.y - officialCy) * scale,
  }));
  const mappedGroups = new Map(baseGroups);
  return {
    nodes: [...mainMapped, ...mapped],
    ascendancyNodes: mapped,
    center,
    groupsById: mappedGroups,
  };
}

// Pontos de ascendência esperados por nível (2 por trial; trials ao longo
// da campanha). Estimativa para o preenchimento, não trava: quem fez a
// trial antes/later ajusta o nível ou importa a própria build.
// Distancia (unidades do mundo) de cada no ao vizinho mais proximo,
// para o desenho limitar o raio e nenhum no se fundir com o vizinho
// em cluster denso. Nos de mastery moram no centro do cluster, na
// mesma posicao de outro no (medido na arvore real: 437 mastery,
// distancia ~0 ao no central) — eles sao desenhados pequenininhos e
// vazados, e nao contam como vizinho para nao encolher os demais.
export function nearestNeighborDistances(nodes) {
  const list = (nodes || []).filter((n) => typeof n.x === 'number' && typeof n.y === 'number');
  const cell = 400;
  const grid = new Map();
  list.forEach((n, i) => {
    if (n.isMastery) return;
    const key = `${Math.floor(n.x / cell)},${Math.floor(n.y / cell)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  });
  const out = new Map();
  list.forEach((n, i) => {
    let best = Infinity;
    for (let ring = 0; ring < 4; ring += 1) {
      for (let gx = -ring; gx <= ring; gx += 1) {
        for (let gy = -ring; gy <= ring; gy += 1) {
          if (Math.max(Math.abs(gx), Math.abs(gy)) !== ring) continue;
          const arr = grid.get(`${Math.floor(n.x / cell) + gx},${Math.floor(n.y / cell) + gy}`) || [];
          for (const j of arr) {
            if (j === i) continue;
            const d = Math.hypot(n.x - list[j].x, n.y - list[j].y);
            if (d < best) best = d;
          }
        }
      }
      if (best < ring * cell) break;
    }
    out.set(String(n.skill), best);
  });
  return out;
}

export function expectedAscendancyPoints(level) {
  const lv = clampLevel(level);
  if (lv < 20) return 0;
  if (lv < 38) return 2;
  if (lv < 55) return 4;
  if (lv < 75) return 6;
  return 8;
}

// Orçamento de pontos principais usado no preenchimento: nível + campanha
// estimada (meio da faixa esperada), sem passar do máximo da faixa.
export function fillBudget(level) {
  const expected = expectedPoints(level);
  const campaign = Math.round((expected.campaignMin + expected.campaignMax) / 2);
  return Math.min(expected.totalMax, expected.levelPoints + campaign);
}

// Builds de referência para a combinação classe + ascendência + arma.
//
// Busca em CAMADAS, respeitando os 3 filtros (nada de sugerir build de
// outra combinação como se fosse a pedida):
//   1. exact: bate TODOS os filtros informados. Só essas são "sugestão
//      direta"; auto-aplicar continua só com exata que tem código.
//   2. Sem exata: exact vem vazio e closest traz o que há de mais próximo,
//      para a UI mostrar DEPOIS da mensagem honesta de "não encontramos".
//      Proximidade (pesos): ascendência igual 100 > classe+arma 90 >
//      classe igual 60 > arma igual 30. Código/faixa/iniciante são só
//      desempate pequeno (máx. 14), nunca viram o ranking. Build sem
//      nenhum filtro em comum fica fora; closest limitado a 4.
// Cada item traz matches/mismatches por filtro, para o card dizer o que
// bate e o que difere (ex.: mesma classe, ascendência e arma diferentes).
export function suggestBuilds(references, { className = null, ascendancyName = null, weaponType = null, level = null } = {}) {
  const band = level != null ? bandForLevel(level) : null;
  const filters = [
    { field: 'className', labelPt: 'classe', labelEn: 'class', value: className },
    { field: 'ascendancyName', labelPt: 'ascendência', labelEn: 'ascendancy', value: ascendancyName },
    { field: 'weaponType', labelPt: 'arma', labelEn: 'weapon', value: weaponType },
  ].filter((f) => f.value);
  const weights = { ascendancyName: 100, className: 60, weaponType: 30 };
  const scored = [];
  for (const ref of normalizeReferences(references)) {
    const checks = filters.map((f) => ({
      field: f.field,
      // Getter: sugestao guardada na tela acompanha o idioma.
      get label() { return t(f.labelPt, f.labelEn); },
      filterValue: f.value,
      referenceValue: ref[f.field] || null,
      match: ref[f.field] === f.value,
    }));
    const matches = checks.filter((c) => c.match);
    const mismatches = checks.filter((c) => !c.match);
    if (filters.length && !matches.length) continue; // nada em comum: fora
    let score = matches.reduce((sum, c) => sum + (weights[c.field] || 0), 0);
    if (ref.build?.specs?.length) score += 8; // tem árvore para preencher
    if (band && (ref.bandMin ?? 1) <= band.max && (ref.bandMax ?? 100) >= band.min) score += 4;
    if (ref.beginnerFriendly) score += 2;
    scored.push({
      reference: ref,
      score,
      exact: filters.length > 0 && mismatches.length === 0,
      sameClass: checks.some((c) => c.field === 'className' && c.match),
      sameAsc: checks.some((c) => c.field === 'ascendancyName' && c.match),
      sameWeapon: checks.some((c) => c.field === 'weaponType' && c.match),
      matches,
      mismatches,
    });
  }
  scored.sort((a, b) => b.score - a.score
    || String(a.reference.title).localeCompare(String(b.reference.title)));
  const exact = scored.filter((item) => item.exact);
  const closest = exact.length ? [] : scored.slice(0, 4);
  return {
    exact,
    closest,
    // Compat: lista exibível (exatas, ou as mais próximas quando não há exata).
    suggestions: exact.length ? exact : closest,
    hasExact: exact.length > 0,
    hasExactWithCode: exact.some((item) => item.reference.build?.specs?.length),
  };
}

// Skills da fase (leveling) de uma referência: skillProgression ordenada
// por fromLevel; sem ela, as skills do código da build.
export function phaseSkillsFor(reference, level) {
  const lv = clampLevel(level);
  const progression = Array.isArray(reference?.skillProgression)
    ? [...reference.skillProgression].sort((a, b) => (a.fromLevel || 1) - (b.fromLevel || 1))
    : [];
  let current = null;
  let next = null;
  for (const stage of progression) {
    if ((stage.fromLevel || 1) <= lv) current = stage;
    else if (!next) next = stage;
  }
  // note/next como getters delegando a etapa: se a referencia veio
  // preparada, a nota ja reavalia o idioma; se veio crua do JSON, o
  // noteEn irmao resolve. Resultado guardado nao congela o idioma.
  const stageNote = (stage) => (stage
    ? (typeof stage.noteEn === 'string' && typeof stage.note === 'string'
      ? t(stage.note, stage.noteEn)
      : (stage.note || null))
    : null);
  const localizedStage = (stage) => {
    if (!stage) return null;
    const copy = { ...stage };
    Object.defineProperty(copy, 'note', {
      enumerable: true,
      get: () => stageNote(stage),
    });
    return copy;
  };
  if (current) {
    return {
      skills: current.skills || [],
      get note() { return stageNote(current); },
      next: localizedStage(next),
    };
  }
  if (progression.length) {
    return {
      skills: progression[0].skills || [],
      get note() { return stageNote(progression[0]); },
      next: localizedStage(progression[1] || null),
    };
  }
  return {
    skills: (reference?.build?.skills || []).map((s) => s.name),
    note: null,
    next: null,
  };
}

// Custo de caminho ponderado: notável/keystone "puxa" o preenchimento para
// ele (custa menos entrar), jewel/mastery custam mais. O custo de um nó é
// o custo do caminho desde a origem, então pegar os N nós mais baratos
// mantém tudo conectado à origem.
function nodeWeight(node) {
  if (!node) return 1;
  if (node.isKeystone) return 0.3;
  if (node.isNotable) return 0.35;
  if (node.isJewelSocket) return 2.5;
  if (node.isMastery) return 1.6;
  return 1;
}

function weightedPathCosts(treeIndex, originId, allowed) {
  const cost = new Map();
  if (originId == null || !treeIndex.nodesById.has(originId)) return cost;
  cost.set(originId, 0);
  // Dijkstra simples (conjuntos são pequenos: nós de uma build).
  const pending = new Set([originId]);
  while (pending.size) {
    let current = null;
    let best = Infinity;
    for (const id of pending) {
      if (cost.get(id) < best) { best = cost.get(id); current = id; }
    }
    pending.delete(current);
    for (const nb of treeIndex.neighbors.get(current) || []) {
      if (allowed && !allowed.has(nb)) continue;
      const next = best + nodeWeight(treeIndex.nodesById.get(nb));
      if (next < (cost.get(nb) ?? Infinity)) {
        cost.set(nb, next);
        pending.add(nb);
      }
    }
  }
  return cost;
}

// Ordem de progressão dos nós principais de uma referência: etapas (Specs)
// em ordem crescente de pontos mandam (nó entra quando aparece pela
// primeira vez); dentro da mesma etapa, custo de caminho desde o início
// da classe. Sem etapas úteis, só o custo de caminho.
// Ordem canonica do guia: somente nos que a referencia aloca (specs/
// etapas em ordem; dentro da etapa, custo de caminho restrito aos nos
// do proprio guia). Nenhum no fora do guia entra, e nenhum atalho por
// caminho mais curto fora do guia e inventado.
export function guideProgressionOrder(reference, treeIndex) {
  return progressionOrder(reference, treeIndex).order;
}

function progressionOrder(reference, treeIndex) {
  const specs = [...(reference.build?.specs || [])]
    .map((spec) => ({ spec, total: specTotalPoints(spec, treeIndex) }))
    .sort((a, b) => a.total - b.total);
  const className = reference.className || reference.build?.className;
  const startId = className ? treeIndex.classStartByName.get(className) : null;
  const allMain = new Set();
  const firstStage = new Map();
  specs.forEach(({ spec }, stageIdx) => {
    const b = specPointBreakdown(spec, treeIndex);
    for (const id of [...b.main, ...b.ws1, ...b.ws2, ...b.ws3]) {
      if (!treeIndex.nodesById.has(id)) continue;
      allMain.add(id);
      if (!firstStage.has(id)) firstStage.set(id, stageIdx);
    }
  });
  const costs = weightedPathCosts(treeIndex, startId, new Set([...allMain, ...(startId != null ? [startId] : [])]));
  const order = [...allMain].sort((a, b) =>
    (firstStage.get(a) - firstStage.get(b))
    || ((costs.get(a) ?? Infinity) - (costs.get(b) ?? Infinity))
    || a - b);
  return { order, startId, specs: specs.map((s) => s.spec) };
}

// Nós de ascendência na ordem recomendada: caminho até cada notável da
// ascendancyOrder, na ordem; sem ordem declarada, custo de caminho desde
// o início da ascendência entre os nós que a referência aloca.
function ascendancyProgression(reference, treeIndex, ascendancyId) {
  const startId = ascendancyId ? treeIndex.ascendancyStartById.get(ascendancyId) : null;
  if (startId == null) return { order: [], startId: null };
  const cluster = new Set(
    [...treeIndex.nodesById.values()]
      .filter((n) => n.ascendancyId === ascendancyId && !n.isAscendancyStart)
      .map((n) => n.id),
  );
  const costs = weightedPathCosts(treeIndex, startId, new Set([...cluster, startId]));
  const byName = new Map();
  for (const id of cluster) {
    const node = treeIndex.nodesById.get(id);
    if (node?.isNotable && node.name) byName.set(node.name, id);
  }
  const order = [];
  const seen = new Set();
  const pushPathTo = (targetId) => {
    // Reconstrói um caminho barato da origem até o alvo andando de volta
    // pelo vizinho de menor custo.
    const path = [];
    let current = targetId;
    const guard = new Set();
    while (current != null && current !== startId && !guard.has(current)) {
      guard.add(current);
      path.unshift(current);
      let parent = null;
      let best = Infinity;
      for (const nb of treeIndex.neighbors.get(current) || []) {
        if (nb !== startId && !cluster.has(nb)) continue;
        const c = costs.get(nb) ?? Infinity;
        if (c < best) { best = c; parent = nb; }
      }
      current = parent;
    }
    for (const id of path) {
      if (!seen.has(id)) { seen.add(id); order.push(id); }
    }
  };
  const declared = (reference.ascendancyOrder || []).filter((name) => byName.has(name));
  if (declared.length) {
    for (const name of declared) pushPathTo(byName.get(name));
  } else {
    const allocated = new Set();
    for (const spec of reference.build?.specs || []) {
      for (const id of spec.nodes || []) if (cluster.has(id)) allocated.add(id);
    }
    const pool = allocated.size ? [...allocated] : [...cluster];
    // Sem ordem declarada: caminho ate os notaveis que a referencia
    // pega, do mais perto ao mais longe (notavel cedo, como no jogo).
    const notables = pool
      .filter((id) => treeIndex.nodesById.get(id)?.isNotable)
      .sort((a, b) => (costs.get(a) ?? Infinity) - (costs.get(b) ?? Infinity) || a - b);
    for (const id of notables) pushPathTo(id);
    pool.sort((a, b) => (costs.get(a) ?? Infinity) - (costs.get(b) ?? Infinity) || a - b);
    for (const id of pool) {
      if (!seen.has(id)) { seen.add(id); order.push(id); }
    }
  }
  return { order, startId };
}

// Preenche a build sugerida até o nível: orçamento do nível alocado na
// ordem de progressão da referência, ascendência parcial esperada,
// próximos pontos e nós futuros. Devolve uma build pronta para
// validateBuild/desenho, sem o iniciante clicar nó a nó.
export function fillBuildForLevel(reference, treeIndex, level, options = {}) {
  if (!reference?.build?.specs?.length || !treeIndex) return null;
  const lv = clampLevel(level);
  const className = reference.className || reference.build.className || null;
  const ascendancyName = reference.ascendancyName || reference.build.ascendancyName || null;
  const classDef = CLASSES.find((c) => c.name === className);
  const ascendancyId = classDef?.ascendancies.find((a) => a.name === ascendancyName)?.id
    || reference.build.specs[0]?.ascendancyId
    || null;

  const { order, startId } = progressionOrder(reference, treeIndex);
  // extraPoints: ajuste do progresso por clique (ver advanceProgress).
  // Pode ser negativo para compensar o salto da estimativa de campanha
  // entre faixas, de modo que cada clique gaste exatamente os pontos
  // do caminho ate o proximo notavel — nem um a mais.
  const extraPoints = Math.round(Number(options.extraPoints) || 0);
  const budget = Math.max(0, Math.min(fillBudget(lv) + extraPoints, order.length));
  // Prefixo ESTRITO da ordem do guia: alocacao e exatamente os
  // primeiros `budget` nos da ordem de progressao da referencia, na
  // ordem dela. Nada de pular no desconectado reordenando, nada de
  // caminho mais curto: o preenchimento acompanha o guia, sempre.
  const allocatedMain = order.slice(0, budget);
  const futureMain = order.slice(budget);
  const nextOrder = futureMain.slice(0, 5);

  const asc = ascendancyProgression(reference, treeIndex, ascendancyId);
  const ascBudget = Math.min(expectedAscendancyPoints(lv), asc.order.length);
  const allocatedAsc = asc.order.slice(0, ascBudget);
  const futureAsc = asc.order.slice(ascBudget);

  // Unico proximo passo que a tela destaca: o primeiro ponto notavel
  // (ou keystone) futuro NA ORDEM DO GUIA, e quantos pontos do guia
  // faltam ate ele (intermediarios do guia incluidos).
  const nextNotable = (() => {
    const idx = futureMain.findIndex((id) => {
      const node = treeIndex.nodesById.get(id);
      return node && (node.isNotable || node.isKeystone);
    });
    if (idx < 0) return null;
    const id = futureMain[idx];
    const node = treeIndex.nodesById.get(id);
    return {
      nodeId: id,
      name: node.name || String(id),
      isNotable: !!node.isNotable,
      isKeystone: !!node.isKeystone,
      pointsUntil: idx + 1,
    };
  })();

  const phase = phaseSkillsFor(reference, lv);
  const nameOf = (id) => treeIndex.nodesById.get(id)?.name || String(id);
  const describe = (id) => {
    const node = treeIndex.nodesById.get(id);
    return {
      nodeId: id,
      name: nameOf(id),
      isNotable: !!node?.isNotable,
      isKeystone: !!node?.isKeystone,
    };
  };

  const nodes = [
    ...(startId != null ? [startId] : []),
    ...allocatedMain,
    ...(asc.startId != null && allocatedAsc.length ? [asc.startId] : []),
    ...allocatedAsc,
  ];

  return {
    build: {
      level: lv,
      className,
      ascendancyName,
      specs: [{
        get title() { return t(`Build sugerida até o nível ${lv}`, `Suggested build up to level ${lv}`); },
        treeVersion: reference.build.specs[0]?.treeVersion || null,
        classId: reference.build.specs[0]?.classId ?? null,
        ascendancyId,
        nodes,
        weaponSet1: [],
        weaponSet2: [],
        weaponSet3: [],
      }],
      skills: phase.skills.map((name) => ({ name, supports: [], slot: '' })),
      items: [],
      weaponType: reference.weaponType || reference.build.weaponType || null,
      source: 'suggested',
      referenceId: reference.id,
    },
    reference,
    level: lv,
    budget,
    allocatedMain,
    allocatedAscendancy: allocatedAsc,
    futureNodeIds: futureMain,
    futureAscendancyIds: futureAsc,
    nextPoints: nextOrder.map(describe),
    nextNotable,
    extraPoints,
    nextAscendancy: futureAsc.length ? describe(futureAsc[futureAsc.findIndex(
      (id) => treeIndex.nodesById.get(id)?.isNotable,
    )] ?? futureAsc[0]) : null,
    phaseSkills: phase,
  };
}

// Progresso por clique no proximo ponto notavel: "ja peguei esse
// ponto". O nivel exibido sobe o equivalente aos pontos do caminho
// (pointsUntil, intermediarios incluidos) e o ajuste extraPoints
// compensa o salto da estimativa de campanha entre faixas, para o
// orcamento crescer exatamente esses pontos. No nivel 100 o nivel
// nao sobe mais, mas o progresso continua pelo ajuste. Sem proximo
// notavel (build completa/importada/so-guia) nao avanca nada.
export function advanceProgress({ level, bonusPoints = 0, pointsUntil } = {}) {
  const points = Math.round(Number(pointsUntil) || 0);
  if (points <= 0) return null;
  const fromLevel = clampLevel(level);
  const toLevel = Math.min(100, fromLevel + points);
  const budgetDelta = fillBudget(toLevel) - fillBudget(fromLevel);
  return {
    level: toLevel,
    bonusPoints: Math.round(Number(bonusPoints) || 0) + points - budgetDelta,
    pointsSpent: points,
  };
}

// Clique num ponto do guia a frente (ex.: notavel 10 pontos adiante):
// avanca seguindo rigorosamente a ordem do guia ate ele — os pontos
// gastos sao exatamente os nos do guia entre o estado atual e o alvo,
// na ordem do guia, sem atalho e sem no fora do guia. Alvo fora do
// futuro do guia (ja alocado, fora da referencia, importada) = null.
export function progressToGuideNode(filled, targetId) {
  if (!filled || !Array.isArray(filled.futureNodeIds)) return null;
  const idx = filled.futureNodeIds.findIndex((id) => String(id) === String(targetId));
  if (idx < 0) return null;
  return { nodeId: filled.futureNodeIds[idx], pointsUntil: idx + 1 };
}

// Build importada no mesmo modelo manipulavel das referencias: as
// etapas (arquivo do Export Planner com um .build por ato, ou codigo
// com varias etapas) viram uma ordem de progressao canonica — cada
// passo adiciona ou remove exatamente um no, na ordem em que o guia
// apresenta, transformando uma etapa na seguinte (inclusive respec
// entre atos). Nada de caminho inventado fora da build importada e
// nada de foto estatica: a barrinha anda passo a passo, para frente
// e para tras, e nas fronteiras de etapa o conjunto e exatamente o
// da etapa (28/53/76/82/95 pontos no zip do Oracle, por exemplo).
// Etapa unica tambem progride: os nos entram na ordem do codigo.
const PROGRESSION_KINDS = ['nodes', 'weaponSet1', 'weaponSet2'];

export function importedProgression(build) {
  const specs = build && Array.isArray(build.specs) ? build.specs : [];
  if (!specs.length) return null;
  const current = { nodes: [], weaponSet1: [], weaponSet2: [] };
  const steps = [];
  const states = [{ nodes: [], weaponSet1: [], weaponSet2: [] }];
  const boundaries = [];
  specs.forEach((spec, stageIndex) => {
    for (const kind of PROGRESSION_KINDS) {
      const target = [...new Set(((spec && spec[kind]) || []).map(String))];
      const targetSet = new Set(target);
      // Respec primeiro: sai o que a etapa seguinte nao usa mais,
      // na ordem inversa da que entrou.
      for (const id of [...current[kind]].reverse()) {
        if (!targetSet.has(id)) {
          current[kind] = current[kind].filter((x) => x !== id);
          steps.push({ kind, nodeId: id, action: 'remove', stageIndex });
          states.push({
            nodes: [...current.nodes],
            weaponSet1: [...current.weaponSet1],
            weaponSet2: [...current.weaponSet2],
          });
        }
      }
      for (const id of target) {
        if (!current[kind].includes(id)) {
          current[kind].push(id);
          steps.push({ kind, nodeId: id, action: 'add', stageIndex });
          states.push({
            nodes: [...current.nodes],
            weaponSet1: [...current.weaponSet1],
            weaponSet2: [...current.weaponSet2],
          });
        }
      }
    }
    boundaries.push({
      stageIndex,
      step: steps.length,
      title: spec && spec.title ? String(spec.title) : `Etapa ${stageIndex + 1}`,
      points: new Set(((spec && spec.nodes) || []).map(String)).size,
    });
  });
  if (!steps.length) return null;
  return { steps, states, boundaries, totalSteps: steps.length };
}

export function progressionStepForStage(progression, stageIndex) {
  if (!progression) return 0;
  const boundary = progression.boundaries[
    Math.max(0, Math.min(Math.round(Number(stageIndex) || 0), progression.boundaries.length - 1))
  ];
  return boundary ? boundary.step : progression.totalSteps;
}

export function progressionStageAt(progression, step) {
  if (!progression) return 0;
  const value = Math.max(0, Math.min(Math.round(Number(step) || 0), progression.totalSteps));
  const boundary = progression.boundaries.find((b) => value <= b.step);
  return boundary ? boundary.stageIndex : progression.boundaries.length - 1;
}

// Proximo ponto notavel futuro na progressao importada, mesmo padrao
// das referencias: o primeiro notavel/keystone que o guia ainda vai
// adicionar a partir do passo atual. pointsUntil conta os pontos
// que faltam pegar ate ele (remocoes de respec nao sao ponto novo).
export function progressionNextNotable(progression, step, treeIndex) {
  if (!progression || !treeIndex || !treeIndex.nodesById) return null;
  const value = Math.max(0, Math.min(Math.round(Number(step) || 0), progression.totalSteps));
  let pointsUntil = 0;
  for (let i = value; i < progression.steps.length; i += 1) {
    const s = progression.steps[i];
    if (s.kind !== 'nodes' || s.action !== 'add') continue;
    pointsUntil += 1;
    const node = treeIndex.nodesById.get(Number(s.nodeId))
      || treeIndex.nodesById.get(String(s.nodeId));
    if (node && (node.isNotable || node.isKeystone)) {
      return {
        nodeId: String(s.nodeId),
        name: node.name,
        pointsUntil,
        step: i + 1,
        stageIndex: s.stageIndex,
      };
    }
  }
  return null;
}

// Seleção manual sincronizada a partir de uma build importada: a build
// importada manda. Classe/ascendência vêm do código; arma só quando
// inferida dos itens/skills — sem inferência, limpa em vez de manter a
// arma da seleção anterior (que misturava as duas builds na tela).
export function importedBuildSelection(build) {
  return {
    className: build?.className || '',
    ascendancyName: build?.ascendancyName || '',
    weaponType: build?.weaponType || '',
  };
}

// Referência com código de árvore de verdade (decodificado, com etapas):
// só essas preenchem a árvore. As demais são só-guia (metadados/skills do
// guia, sem código público confiável embutido).
export function referenceHasTreeCode(reference) {
  return !!(reference && reference.build && Array.isArray(reference.build.specs)
    && reference.build.specs.length);
}

// Estado ao clicar numa build sugerida (exata ou "mais próxima"): os
// filtros acompanham SEMPRE a build escolhida, para a tela não ficar
// contraditória (ex.: filtro Ritualist/traps com a Amazon selecionada).
export function suggestionSelection(item) {
  const ref = item && item.reference ? item.reference : item;
  if (!ref) return null;
  return {
    selectedReferenceId: String(ref.id ?? ''),
    manual: {
      className: ref.className || '',
      ascendancyName: ref.ascendancyName || '',
      weaponType: ref.weaponType || '',
    },
    guideOnly: !referenceHasTreeCode(ref),
  };
}

// Painel honesto de referência só-guia: o que dá para mostrar sem código
// (fonte, por que, skills da fase, ordem de ascendência, link do guia e,
// quando o guia publica, link pobb para importar a árvore). Devolve null
// para referência com código (essa preenche a árvore normalmente).
export function guideReferencePanel(reference, level) {
  if (!reference || referenceHasTreeCode(reference)) return null;
  return {
    guideOnly: true,
    id: reference.id,
    // Getters delegando a referencia (preparada ou crua com *En):
    // painel guardado na tela acompanha a troca de idioma.
    get title() {
      return typeof reference.titleEn === 'string' && typeof reference.title === 'string'
        ? t(reference.title, reference.titleEn) : reference.title;
    },
    get author() {
      return typeof reference.authorEn === 'string' && typeof reference.author === 'string'
        ? t(reference.author, reference.authorEn) : (reference.author || null);
    },
    url: reference.url || null,
    pobUrl: reference.pobUrl || null,
    patch: reference.patch || null,
    className: reference.className || null,
    ascendancyName: reference.ascendancyName || null,
    weaponType: reference.weaponType || null,
    mainSkill: reference.mainSkill || null,
    get why() {
      return typeof reference.whyEn === 'string' && typeof reference.why === 'string'
        ? t(reference.why, reference.whyEn) : (reference.why || null);
    },
    ascendancyOrder: Array.isArray(reference.ascendancyOrder)
      ? reference.ascendancyOrder : [],
    phaseSkills: phaseSkillsFor(reference, level),
    get message() {
      return t(
        'Esta referência ainda não tem código público no pacote do app, '
          + 'então a árvore não preenche automaticamente e não há aba de '
          + 'equipamentos para mostrar: sem o código da build, o app não tem '
          + 'os itens e as gemas dela.',
        'This reference does not have a public code in the app package yet, '
          + 'so the tree does not fill in automatically and there is no gear tab '
          + 'to show: without the build code, the app does not have its items and gems.',
      );
    },
  };
}
