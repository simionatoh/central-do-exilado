// Skills e Equipamentos: parse completo do texto de item do PoB, layout de
// slots e catalogo de imagens/descricoes (RePoE, export publico dos dados
// do jogo; imagens e textos sao da GGG, baixados em runtime com cache —
// nada de arte embutida). Interface em pt-BR, nomes do jogo em ingles.

import { ITEM_NAMES_PT } from './i18nGameData.mjs';
import { t } from './i18n.mjs';

// Limpa marcacao do jogo: [Slow|Slowing] -> Slowing, [Glory] -> Glory,
// <underline>{...} e {crafted} somem.
export function cleanGameText(text) {
  return String(text ?? '')
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/\{[^}]*\}/g, '')
    .trim();
}

const META_LINE = /^(Unique ID|Item Level|LevelReq|Implicits|Sockets|Rune|Quality|Corrupted|Mirrored|Split|Fractured Item|Synthesised Item|Shaper Item|Elder Item|Crusader Item|Hunter Item|Redeemer Item|Warlord Item|Influence|Talisman Tier|Stack Size|Note|League|Armour|Evasion Rating|Energy Shield|Ward|Block|Spirit|Physical Damage|Elemental Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Weapon Range|Reload Time|Charges|Duration|Life Recovered|Mana Recovered|Requirements|Requires|Level|Str|Dex|Int|Strength|Dexterity|Intelligence)\b/i;

// Parse do texto cru de um item do PoB:
//   Rarity: RARE / Nome / Base / props... / Implicits: N / mods...
// Devolve raridade, nome, base, propriedades, requisitos e mods linha a
// linha (implicits separados), sem as linhas internas do PoB (ModRange,
// Unique ID). Nunca inventa: o que nao veio no texto, nao aparece.
export function parseItemText(text, slot = '') {
  const rawLines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .filter((l) => !/^<ModRange\b/i.test(l));
  let rarity = 'normal';
  let lines = rawLines;
  if (/^Rarity:/i.test(lines[0] || '')) {
    rarity = lines[0].replace(/^Rarity:\s*/i, '').trim().toLowerCase() || 'normal';
    lines = lines.slice(1);
  }
  const name = lines[0] || '';
  // Base: segunda linha, salvo quando ela ja e metadado (ex.: frasco unico
  // sem linha de base, "Unique ID: ..." colado no nome).
  let baseType = name;
  let rest = lines.slice(1);
  if (rest[0] && !META_LINE.test(rest[0]) && !rest[0].startsWith('--------')) {
    baseType = rest[0];
    rest = rest.slice(1);
  }
  if (rarity === 'normal') { baseType = name; }

  const properties = [];
  const requirements = [];
  const implicits = [];
  const runeMods = [];
  const mods = [];
  let implicitCount = 0;
  let inRequirements = false;
  for (const line of rest) {
    if (line.startsWith('--------')) { inRequirements = false; continue; }
    if (/^Unique ID:/i.test(line)) continue;
    // Linhas internas do PoB nao sao descricao do item.
    if (/^(Prefix|Suffix|Crafted|CatalystQuality|Base Type Id):/i.test(line)) continue;
    const imp = line.match(/^Implicits:\s*(\d+)/i);
    if (imp) { implicitCount = Number(imp[1]) || 0; continue; }
    if (/^Requirements:?$/i.test(line)) { inRequirements = true; continue; }
    if (/^Requires\b/i.test(line) || /^LevelReq:/i.test(line)) {
      requirements.push(cleanGameText(line.replace(/^LevelReq:\s*/i, 'Requires Level ')));
      continue;
    }
    if (inRequirements) { requirements.push(cleanGameText(line)); continue; }
    if (/^(Corrupted|Mirrored|Split|Fractured Item|Synthesised Item)$/i.test(line)
      || /^(Quality|Sockets|Rune|Item Level|Armour|Evasion Rating|Energy Shield|Ward|Block|Spirit|Physical Damage|Elemental Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Weapon Range|Reload Time|Charges|Duration|Life Recovered|Mana Recovered|Stack Size):/i.test(line)) {
      properties.push(cleanGameText(line));
      continue;
    }
    const clean = cleanGameText(line);
    if (!clean) continue;
    // Mod de runa encaixada vem marcado {rune} no texto do PoB e conta
    // dentro do "Implicits: N". Separado aqui para a conta de
    // resistencias mostrar a parcela das runas e o tooltip nao
    // misturar runa com implicito da base.
    if (/\{rune\}/i.test(line)) {
      runeMods.push(clean);
      if (implicitCount > 0) implicitCount -= 1;
      continue;
    }
    if (implicitCount > 0) { implicits.push(clean); implicitCount -= 1; }
    else mods.push(clean);
  }
  return { slot, name, baseType, rarity, properties, requirements, implicits, runeMods, mods, text: String(text ?? '') };
}

// ---------- resistencias: leitura de linhas de modificador ----------
// Uma leitura so para item, joia, runa, no da arvore e recompensa de
// campanha: ingles do PoB/arvore e portugues do cliente. "Maximum
// Fire Resistance" (teto) NAO casa: e outra estatistica.
export const RESISTANCE_KEYS = ['fire', 'cold', 'lightning', 'chaos'];
export const emptyResistances = () => ({ fire: 0, cold: 0, lightning: 0, chaos: 0 });

const RESISTANCE_LINE_PATTERNS = [
  ['fire', /(-?\d+)%\s*(?:to\s+|de\s+)?(?:fire resistance|resist[eê]ncia (?:ao|a) fogo)/i],
  ['cold', /(-?\d+)%\s*(?:to\s+|de\s+)?(?:cold resistance|resist[eê]ncia (?:ao|a) (?:gelo|frio))/i],
  ['lightning', /(-?\d+)%\s*(?:to\s+|de\s+)?(?:lightning resistance|resist[eê]ncia (?:ao|a) raios?)/i],
  ['chaos', /(-?\d+)%\s*(?:to\s+|de\s+)?(?:chaos resistance|resist[eê]ncia (?:ao|a) caos)/i],
];
const ALL_ELEMENTAL_LINE = /(-?\d+)%\s*(?:to\s+|de\s+)?(?:all elemental resistances|resist[eê]ncia a todos os elementos)/i;
const ALL_RESISTANCES_LINE = /(-?\d+)%\s*(?:to\s+|de\s+)?(?:all resistances|resist[eê]ncia a tudo)/i;
const DUAL_RESISTANCE_LINE = /(-?\d+)%\s*(?:to\s+)?(fire|cold|lightning) and (fire|cold|lightning) resistances/i;
const DUAL_RESISTANCE_PT = /(-?\d+)%\s*de resist[eê]ncia (?:ao|a) (fogo|gelo|frio|raios?) e (?:ao|a) (fogo|gelo|frio|raios?)/i;
const PT_ELEMENT = { fogo: 'fire', gelo: 'cold', frio: 'cold', raio: 'lightning', raios: 'lightning' };

// Soma as resistencias de uma lista de linhas. Devolve tambem se
// alguma linha de resistencia foi encontrada (para distinguir
// "zero de verdade" de "sem dado").
export function sumResistanceLines(lines) {
  const totals = emptyResistances();
  let found = false;
  for (const rawLine of lines || []) {
    const line = cleanGameText(rawLine);
    if (!line || /maximum .* resistance|resist[eê]ncia m[aá]xima/i.test(line)) continue;
    const allEle = line.match(ALL_ELEMENTAL_LINE);
    if (allEle) {
      found = true;
      for (const key of ['fire', 'cold', 'lightning']) totals[key] += Number(allEle[1]);
      continue;
    }
    const all = line.match(ALL_RESISTANCES_LINE);
    if (all) {
      found = true;
      for (const key of RESISTANCE_KEYS) totals[key] += Number(all[1]);
      continue;
    }
    const dual = line.match(DUAL_RESISTANCE_LINE);
    if (dual) {
      found = true;
      totals[dual[2].toLowerCase()] += Number(dual[1]);
      totals[dual[3].toLowerCase()] += Number(dual[1]);
      continue;
    }
    const dualPt = line.match(DUAL_RESISTANCE_PT);
    if (dualPt) {
      found = true;
      totals[PT_ELEMENT[dualPt[2].toLowerCase()]] += Number(dualPt[1]);
      totals[PT_ELEMENT[dualPt[3].toLowerCase()]] += Number(dualPt[1]);
      continue;
    }
    for (const [key, pattern] of RESISTANCE_LINE_PATTERNS) {
      const match = line.match(pattern);
      if (match) { found = true; totals[key] += Number(match[1]); break; }
    }
  }
  return { totals, found };
}

export function addResistances(...parts) {
  const totals = emptyResistances();
  for (const part of parts) {
    if (!part) continue;
    for (const key of RESISTANCE_KEYS) totals[key] += Number(part[key]) || 0;
  }
  return totals;
}

// Afixos para exibicao sem duplicacao visual: linha identica repetida
// (implicito da base igual ao explicito, ex.: anel prismatico com
// +10% a todos os elementos dos dois lados; ou linha repetida do
// codigo) aparece uma vez so, com a contagem (x2). A conta de
// resistencias continua somando as duas, como no jogo. Ordem: a
// primeira ocorrencia manda (implicito, runa, explicito).
export function dedupeAffixes(item) {
  const groups = [
    ['implicit', item?.implicits || []],
    ['rune', item?.runeMods || []],
    ['mod', item?.mods || []],
  ];
  const seen = new Map();
  const out = [];
  for (const [kind, lines] of groups) {
    for (const line of lines) {
      const key = String(line).trim().toLowerCase();
      const existing = seen.get(key);
      if (existing) { existing.count += 1; continue; }
      const entry = { kind, line, count: 1 };
      seen.set(key, entry);
      out.push(entry);
    }
  }
  return out;
}

// Getters: rotulo lido na exibicao, acompanha a troca de idioma.
export const RARITY_LABELS = {
  get normal() { return t('Normal', 'Normal'); },
  get magic() { return t('Mágico', 'Magic'); },
  get rare() { return t('Raro', 'Rare'); },
  get unique() { return t('Único', 'Unique'); },
  get gem() { return t('Gema', 'Gem'); },
  get currency() { return t('Moeda', 'Currency'); },
};

// Grade de slots reconhecivel (como no jogo/poe.ninja). `match` casa o nome
// do slot como vem no PoB; o primeiro item que casa ocupa o slot.
export const GEAR_SLOTS = [
  { id: 'weapon1', get label() { return t('Arma 1', 'Weapon 1'); }, match: /^Weapon 1$/i },
  { id: 'helmet', get label() { return t('Elmo', 'Helmet'); }, match: /^Helmet$/i },
  { id: 'amulet', get label() { return t('Amuleto', 'Amulet'); }, match: /^Amulet$/i },
  { id: 'weapon2', get label() { return t('Arma 2', 'Weapon 2'); }, match: /^Weapon 2$/i },
  { id: 'body', get label() { return t('Armadura de Corpo', 'Body Armour'); }, match: /^Body Armour$/i },
  { id: 'ring1', get label() { return t('Anel 1', 'Ring 1'); }, match: /^Ring 1$/i },
  { id: 'gloves', get label() { return t('Luvas', 'Gloves'); }, match: /^Gloves$/i },
  { id: 'ring2', get label() { return t('Anel 2', 'Ring 2'); }, match: /^Ring 2$/i },
  { id: 'boots', get label() { return t('Botas', 'Boots'); }, match: /^Boots$/i },
  { id: 'belt', get label() { return t('Cinto', 'Belt'); }, match: /^Belt$/i },
  { id: 'charm1', get label() { return t('Patuá 1', 'Charm 1'); }, match: /^Charm 1$/i },
  { id: 'charm2', get label() { return t('Patuá 2', 'Charm 2'); }, match: /^Charm 2$/i },
  { id: 'charm3', get label() { return t('Patuá 3', 'Charm 3'); }, match: /^Charm 3$/i },
  { id: 'flask1', get label() { return t('Frasco 1', 'Flask 1'); }, match: /^Flask 1$/i },
  { id: 'flask2', get label() { return t('Frasco 2', 'Flask 2'); }, match: /^Flask 2$/i },
  { id: 'weapon1swap', get label() { return t('Arma 1 (reserva)', 'Weapon 1 (swap)'); }, match: /^Weapon 1 Swap$/i },
  { id: 'weapon2swap', get label() { return t('Arma 2 (reserva)', 'Weapon 2 (swap)'); }, match: /^Weapon 2 Swap$/i },
];

// Monta a visao de equipamentos: slots da grade posicional (com item ou
// vazio), joias da arvore (fileira Base Jewels) e extras que nao couberam
// na grade, sem perder nenhum item.
export function gearView(items) {
  const parsed = (Array.isArray(items) ? items : []).map((item) => (
    item && item.mods ? item : parseItemText(item?.text || '', item?.slot || '')
  ));
  const used = new Set();
  const slots = GEAR_SLOTS.map((def) => {
    const item = parsed.find((candidate, i) => !used.has(i) && def.match.test(candidate.slot || ''));
    if (item) used.add(parsed.indexOf(item));
    // label como getter: a grade pode ficar montada enquanto o
    // idioma troca; o rotulo reavalia na exibicao.
    const slot = { ...def, item: item || null };
    Object.defineProperty(slot, 'label', { enumerable: true, get: () => def.label });
    return slot;
  });
  const rest = parsed.filter((_, i) => !used.has(i));
  const isJewel = (item) => /jewel/i.test(item.slot || '')
    || /jewel/i.test(item.baseType || '');
  return {
    slots,
    jewels: rest.filter(isJewel),
    extras: rest.filter((item) => !isJewel(item)),
  };
}

// Grupos de skills normalizados: gema principal + suportes detalhados.
// Aceita o formato novo (gems detalhadas) e o antigo (supports strings).
export function skillGroups(skills) {
  return (Array.isArray(skills) ? skills : []).map((skill) => {
    const gems = Array.isArray(skill.gems) && skill.gems.length
      ? skill.gems
      : [
        { name: skill.name, isSupport: false, level: skill.level ?? null, quality: skill.quality ?? null },
        ...(skill.supports || []).map((s) => (typeof s === 'object'
          ? { isSupport: true, ...s }
          : { name: s, isSupport: true, level: null, quality: null })),
      ];
    const main = gems.find((g) => !g.isSupport) || gems[0];
    return {
      name: main?.name || skill.name || '',
      slot: skill.slot || '',
      main,
      supports: gems.filter((g) => g !== main),
    };
  }).filter((group) => group.name);
}

// Catalogo enxuto a partir dos JSONs do RePoE (base_items, uniques,
// skill_gems, skills): nome -> caminho da imagem; gema -> imagem,
// descricao, tipos e cor. Usado no fallback fora do Electron; o Electron
// faz o mesmo enxugamento e cacheia o resultado em userData.
export function supportTier(name, craftingLevel) {
  const roman = String(name || '').match(/ (I|II|III|IV|V)$/);
  if (roman) return { I: 1, II: 2, III: 3, IV: 4, V: 5 }[roman[1]];
  return Number.isFinite(craftingLevel) && craftingLevel > 0 ? craftingLevel : null;
}

export function slimGearCatalog({ baseItems, uniques, skillGems, skills } = {}) {
  const items = {};
  for (const value of Object.values(baseItems || {})) {
    const dds = value?.visual_identity?.dds_file;
    if (value?.name && dds && value.release_state === 'released' && !items[value.name]) {
      items[value.name] = dds.replace(/\.dds$/i, '.png');
    }
  }
  const uniqueIcons = {};
  for (const value of Object.values(uniques || {})) {
    const dds = value?.visual_identity?.dds_file;
    if (value?.name && dds) uniqueIcons[value.name] = dds.replace(/\.dds$/i, '.png');
  }
  const gems = {};
  for (const value of Object.values(skillGems || {})) {
    const name = value?.base_item?.display_name;
    if (!name) continue;
    let description = null;
    let types = [];
    for (const grantId of value.grants_skills || []) {
      const active = skills?.[grantId]?.active_skill;
      if (active?.description) {
        description = cleanGameText(active.description);
        types = Array.isArray(active.types) ? active.types : [];
        break;
      }
    }
    gems[name] = {
      icon: value.icon_dds_file ? value.icon_dds_file.replace(/\.dds$/i, '.png') : null,
      description,
      supportText: value.support_text ? cleanGameText(value.support_text) : null,
      types,
      color: value.color || null,
      gemType: value.gem_type || null,
      // Nivel/tier da pedra base do suporte: numeral da familia
      // (I/II/III) quando existe — ex.: Duracao Prolongada II e
      // nivel 2 — senao o crafting_level do catalogo RePoE
      // (ex.: Heft nivel 5, Lifetap nivel 2).
      tier: value.gem_type === 'support' ? supportTier(name, value.crafting_level) : null,
    };
  }
  return { items, uniques: uniqueIcons, gems };
}

// Item magico capturado no jogo (F8) antes de o catalogo carregar e
// salvo com baseType = nome inteiro ("Deadly Ultimate Life Flask of
// ..."), porque a base so e separada do nome com as bases conhecidas.
// A imagem nao pode depender de recapturar: se o nome contem uma base
// do catalogo, a mais longa que casa (com fronteira de palavra) e a
// base de verdade. Vale retroativo para o que ja esta salvo.
const containedBaseCache = new WeakMap();
function containedBaseIcon(item, catalog) {
  const items = catalog.items || {};
  let names = containedBaseCache.get(catalog);
  if (!names) {
    names = Object.keys(items).filter((name) => name.length >= 4)
      .sort((a, b) => b.length - a.length);
    containedBaseCache.set(catalog, names);
  }
  const haystacks = [item.baseType, item.name].filter(Boolean);
  for (const name of names) {
    for (const haystack of haystacks) {
      const at = haystack.indexOf(name);
      if (at < 0) continue;
      const before = at === 0 ? '' : haystack[at - 1];
      const after = haystack[at + name.length] || '';
      if (!/[A-Za-zÀ-ÿ]/.test(before) && !/[A-Za-zÀ-ÿ]/.test(after)) return items[name];
    }
  }
  return null;
}

// Causa do icone que nao vinha: peca capturada no cliente em
// portugues chega com nome/base em portugues ("Talismã Alfa",
// "Frasco de Vida Colossal"), mas o catalogo RePoE e indexado pelo
// nome em ingles. O dicionario gerado do PoE2DB pt (ITEM_NAMES_PT,
// ingles -> portugues) e invertido aqui para casar os dois lados,
// inclusive base portuguesa grudada no nome de item magico e nome
// de unico em portugues. Vale retroativo para peca ja salva.
const PT_TO_EN = new Map();
for (const [en, pt] of Object.entries(ITEM_NAMES_PT)) {
  if (!PT_TO_EN.has(pt)) PT_TO_EN.set(pt, en);
}
const PT_BASES_LONGEST = [...PT_TO_EN.keys()]
  .filter((name) => name.length >= 4).sort((a, b) => b.length - a.length);

export function englishItemName(name) {
  return (name && PT_TO_EN.get(name)) || null;
}

function containedPtBaseIcon(item, catalog) {
  const haystacks = [item.baseType, item.name].filter(Boolean);
  for (const pt of PT_BASES_LONGEST) {
    const en = PT_TO_EN.get(pt);
    const icon = catalog.items?.[en] || catalog.uniques?.[en];
    if (!icon) continue;
    for (const haystack of haystacks) {
      const at = haystack.indexOf(pt);
      if (at < 0) continue;
      const before = at === 0 ? '' : haystack[at - 1];
      const after = haystack[at + pt.length] || '';
      if (!/[A-Za-zÀ-ÿ]/.test(before) && !/[A-Za-zÀ-ÿ]/.test(after)) return icon;
    }
  }
  return null;
}

export function itemIconPath(item, catalog) {
  if (!item) return null;
  // Icone resolvido e guardado na captura manda, mesmo sem catalogo.
  if (item.iconPath) return item.iconPath;
  if (!catalog) return null;
  const enName = englishItemName(item.name);
  const enBase = englishItemName(item.baseType);
  if (item.rarity === 'unique') {
    const unique = catalog.uniques?.[item.name] || (enName && catalog.uniques?.[enName]);
    if (unique) return unique;
  }
  return catalog.items?.[item.baseType]
    || (enBase && catalog.items?.[enBase])
    || catalog.uniques?.[item.name]
    || (enName && catalog.uniques?.[enName])
    || catalog.items?.[item.name]
    || (enName && catalog.items?.[enName])
    || containedBaseIcon(item, catalog)
    || containedPtBaseIcon(item, catalog)
    || null;
}

export function gemInfo(name, catalog) {
  return (name && catalog?.gems?.[name]) || null;
}

// Explicacao discreta, em linguagem simples, de por que uma secao nao
// aparece: a build simplesmente nao trouxe aquela informacao. Sem isso a
// pessoa acha que importou e "sumiu tudo". Build completa nao gera nota.
// `origin`: 'imported' (build importada) ou 'reference' (build sugerida
// com codigo). Retorna null quando nao ha nada faltando para explicar.
export function missingGearNote(build, origin = 'imported') {
  if (!build) return null;
  const hasItems = (build.items || []).length > 0;
  const hasSkills = (build.skills || []).length > 0;
  if (hasItems && hasSkills) return null;
  if (!hasItems && !hasSkills) {
    return origin === 'reference'
      ? t('O código desta build de referência veio sem informações de itens e '
          + 'gemas, por isso a aba Habilidades e Equipamentos não aparece aqui.',
        'The code for this reference build came with no item or gem '
          + 'information, so the Skills and Gear tab does not show here.')
      : t('Esta build veio sem informações de itens e gemas, por isso a aba '
          + 'Habilidades e Equipamentos não aparece aqui. Se o guia tiver um código '
          + 'completo da build, importe ele para ver os itens e as gemas nesta tela.',
        'This build came with no item or gem information, so the Skills '
          + 'and Gear tab does not show here. If the guide has a complete build code, '
          + 'import it to see the items and gems on this screen.');
  }
  if (hasItems) {
    return t('Esta build veio com os itens, mas sem as gemas de habilidade. '
      + 'Por isso você vê os equipamentos aqui, mas não a parte das habilidades.',
    'This build came with the items, but without the skill gems. '
      + 'That is why you see the gear here, but not the skills part.');
  }
  return t('Esta build veio com as gemas de habilidade, mas sem os itens. '
    + 'Por isso você vê as habilidades aqui, mas não os equipamentos.',
  'This build came with the skill gems, but without the items. '
    + 'That is why you see the skills here, but not the gear.');
}
