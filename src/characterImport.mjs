// Importacao de personagem pela fonte oficial da GGG
// (character-window/get-items + get-passive-skills, realm=poe2),
// a partir do link da pagina do personagem no poe.ninja: conta e
// nome ja estao no link, entao UMA colagem importa tudo, com nome.
// Sem cookie, sem login: so perfil com a aba de personagens publica.
// A busca em si acontece no processo principal (electron/builds.js);
// aqui fica a conversao pura do JSON da GGG para o formato interno
// de itens do Meu equipamento (o mesmo do codigo do PoB).

import { cleanGameText } from './gearLogic.mjs';

// inventoryId da GGG -> nome de slot que a grade ja entende.
// Variantes cobertas porque o PoE2 renomeou alguns slots; item com
// inventoryId desconhecido nao some: entra como extra (joia/extra).
const INVENTORY_SLOTS = {
  Weapon: 'Weapon 1',
  Weapon1: 'Weapon 1',
  Offhand: 'Weapon 2',
  Weapon2: 'Weapon 1 Swap',
  Offhand2: 'Weapon 2 Swap',
  Helm: 'Helmet',
  Helmet: 'Helmet',
  BodyArmour: 'Body Armour',
  Gloves: 'Gloves',
  Boots: 'Boots',
  Belt: 'Belt',
  Amulet: 'Amulet',
  Ring: 'Ring 1',
  Ring2: 'Ring 2',
  PassiveJewels: 'Jewel',
  Jewels: 'Jewel',
};

const FRAME_RARITY = {
  0: 'normal', 1: 'magic', 2: 'rare', 3: 'unique', 4: 'gem', 5: 'currency',
};

function cleanName(raw) {
  // Nome pode vir com marcacao <<set:MS>><<set:M>><<set:S>>Nome.
  return cleanGameText(String(raw || '').replace(/<<[^>]*>>/g, '')).trim();
}

function propertyLines(list) {
  const lines = [];
  for (const prop of Array.isArray(list) ? list : []) {
    const name = cleanGameText(prop?.name || '');
    if (!name) continue;
    const values = (Array.isArray(prop.values) ? prop.values : [])
      .map((v) => cleanGameText(Array.isArray(v) ? v[0] : v))
      .filter(Boolean);
    lines.push(values.length ? `${name}: ${values.join(', ')}` : name);
  }
  return lines;
}

function modLines(list) {
  return (Array.isArray(list) ? list : [])
    .map((line) => cleanGameText(line))
    .filter(Boolean);
}

// Converte um item do JSON da GGG. Devolve null para o que nao e
// peca equipada (gema solta, moeda, item do inventario/mochila).
export function itemFromGgg(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inventoryId = String(raw.inventoryId || '');
  if (!inventoryId || inventoryId === 'MainInventory' || inventoryId === 'Cursor') {
    return null;
  }
  let slot = INVENTORY_SLOTS[inventoryId] || null;
  if (!slot && /^Flask/i.test(inventoryId)) {
    const index = Number.isFinite(raw.x) ? raw.x : 0;
    slot = `Flask ${Math.min(2, index + 1)}`;
  }
  if (!slot && /^Charm/i.test(inventoryId)) {
    const index = Number.isFinite(raw.x) ? raw.x : 0;
    slot = `Charm ${Math.min(3, index + 1)}`;
  }
  if (!slot) slot = inventoryId; // extra: a grade mostra fora dos slots
  const rarity = FRAME_RARITY[raw.frameType] || 'normal';
  const typeLine = cleanName(raw.typeLine || raw.baseType || '');
  const name = cleanName(raw.name) || typeLine;
  if (!name) return null;
  const baseType = rarity === 'normal' || rarity === 'magic' ? typeLine || name : typeLine || name;
  const implicits = modLines(raw.implicitMods);
  const mods = [
    ...modLines(raw.explicitMods),
    ...modLines(raw.craftedMods),
    ...modLines(raw.fracturedMods),
    ...modLines(raw.enchantMods),
  ];
  // Runas/almase encaixadas: campo proprio quando a GGG manda;
  // senao, os mods das pecas encaixadas que ainda nao estao na lista
  // (sem duplicar o que ja veio nos explicitos).
  let runeMods = modLines(raw.runeMods);
  if (!runeMods.length && Array.isArray(raw.socketedItems)) {
    const known = new Set([...implicits, ...mods]);
    for (const socketed of raw.socketedItems) {
      const socketedType = String(socketed?.typeLine || '');
      if (!/rune|soul core/i.test(socketedType)) continue;
      for (const line of modLines(socketed.explicitMods)) {
        if (!known.has(line)) runeMods.push(line);
      }
    }
  }
  return {
    slot,
    name,
    baseType,
    rarity,
    properties: propertyLines(raw.properties),
    requirements: propertyLines(raw.requirements),
    implicits,
    runeMods,
    mods,
    text: '',
  };
}

// Personagem inteiro: itens equipados + joias da arvore + nos
// alocados, no formato que gearFromBuildItems ja consome.
export function buildFromGggCharacter(itemsPayload, passivesPayload) {
  const character = itemsPayload?.character || passivesPayload?.character || {};
  const items = (Array.isArray(itemsPayload?.items) ? itemsPayload.items : [])
    .map(itemFromGgg)
    .filter(Boolean);
  const jewels = (Array.isArray(passivesPayload?.items) ? passivesPayload.items : [])
    .map((raw) => itemFromGgg({ inventoryId: 'PassiveJewels', ...raw }))
    .filter(Boolean);
  const hashes = Array.isArray(passivesPayload?.hashes)
    ? passivesPayload.hashes.filter((h) => Number.isFinite(h))
    : [];
  return {
    items: [...items, ...jewels],
    characterName: cleanName(character.name) || null,
    level: Number.isFinite(character.level) ? character.level : null,
    // A GGG manda a classe ja com a ascendencia no campo class
    // (ex.: "Infernalist"); campos separados, quando existem, vencem.
    className: cleanName(character.baseClass || character.className
      || (character.ascendancyClass ? character.class : null)) || null,
    ascendancyName: cleanName(character.ascendancyClass
      || character.ascendancyName
      || (character.baseClass || character.className ? null : character.class)) || null,
    specNodes: hashes,
    league: cleanName(character.league) || null,
  };
}
