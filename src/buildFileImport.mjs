// Importacao por arquivo baixado: o ".build" oficial do PoE2.
//
// Nem todo guia oferece codigo para copiar. No Mobalytics, por
// exemplo, alguns guias so tem "Export Planner" / "Download Build
// File", que baixa um arquivinho — as vezes um .build solto, as
// vezes um .zip com um .build por etapa/ato. Esse arquivo e o
// formato oficial do Build Planner do jogo (documentacao de
// desenvolvedor da GGG, versao 1 experimental): JSON com name,
// author, link, description, ascendancy (id tipo "Druid1"),
// passives (ids de texto da tabela PassiveSkills, ex. "strength89",
// com level_interval/weapon_set/additional_text opcionais), skills
// (ids Metadata/Items/Gems/SkillGem... com support_skills) e
// inventory_slots (inventory_id, unique_name, additional_text).
//
// Aqui o arquivo vira o mesmo modelo de build do codigo do PoB:
// passives de texto sao resolvidas para os ids numericos da arvore
// oficial (cada no do export da GGG traz o id de texto em `id`),
// skills viram gemas com suportes e inventory_slots viram pecas de
// recomendacao (unico pelo nome ou anotacao do guia — nunca item
// inventado com mods que o arquivo nao traz).
//
// Nada e buscado na internet: e o arquivo que a pessoa baixou do
// guia e escolheu/arrastou para o app.

import { CLASSES, indexTree, inferWeaponTypeFromText } from './buildLogic.mjs';
import { GEM_NAMES_PT } from './i18nGameData.mjs';
import { t } from './i18n.mjs';

const treeUpdateError = () => new Error(t(
  'Não consegui atualizar a árvore de passivas agora. '
    + 'Confira sua conexão e tente importar de novo.',
  'I could not update the passive tree right now. '
    + 'Check your connection and try importing again.',
));

const MAX_ZIP_BYTES = 16 * 1024 * 1024;
const MAX_ENTRY_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 64;

// Marcacao do .build: <red>{texto}, <m>{<b>{texto}} etc. Para exibir
// no app, fica so o texto.
export function cleanBuildMarkup(text) {
  let out = String(text ?? '');
  for (let i = 0; i < 6; i += 1) {
    const next = out.replace(/<[a-zA-Z][^>]*>\{([^{}]*)\}/g, '$1');
    if (next === out) break;
    out = next;
  }
  return out.replace(/[{}]/g, '').trim();
}

const ROMAN_SUFFIX = { One: 'I', Two: 'II', Three: 'III', Four: 'IV', Five: 'V' };

// "Metadata/Items/Gems/SupportGemMagnifiedEffect" -> "Magnified Effect".
// O nome derivado e conferido contra o catalogo de gemas conhecido
// (chaves em ingles do dicionario pt-BR): variantes com numeral
// romano e possessivo ("XophsPyre" -> "Xoph's Pyre") so entram se
// existirem de verdade; senao fica o nome espacado, sem inventar.
export function gemNameFromId(id) {
  const tail = String(id || '').split('/').pop() || '';
  const base = tail.replace(/^(SkillGem|SupportGem|MetaGem)/, '');
  if (!base) return '';
  const spaced = base
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim();
  const candidates = [spaced];
  const suffix = spaced.match(/^(.*) (One|Two|Three|Four|Five)$/);
  if (suffix) candidates.push(`${suffix[1]} ${ROMAN_SUFFIX[suffix[2]]}`);
  for (const candidate of [...candidates]) {
    const possessive = candidate.replace(/^(\w+?)s /, "$1's ");
    if (possessive !== candidate) candidates.push(possessive);
  }
  for (const candidate of candidates) {
    if (GEM_NAMES_PT[candidate]) return candidate;
  }
  return suffix ? `${suffix[1]} ${ROMAN_SUFFIX[suffix[2]]}` : spaced;
}

function entryId(entry) {
  if (typeof entry === 'string') return entry.trim();
  if (entry && typeof entry.id === 'string') return entry.id.trim();
  return '';
}

const SLOT_LABELS = {
  Weapon1: ['Weapon 1', 'Arma 1'],
  Weapon2: ['Weapon 2', 'Arma 2'],
  Helm1: ['Helmet', 'Elmo'],
  Helmet1: ['Helmet', 'Elmo'],
  BodyArmour1: ['Body Armour', 'Armadura de Corpo'],
  Gloves1: ['Gloves', 'Luvas'],
  Boots1: ['Boots', 'Botas'],
  Belt1: ['Belt', 'Cinto'],
  Amulet1: ['Amulet', 'Amuleto'],
  Ring1: ['Ring 1', 'Anel 1'],
  Ring2: ['Ring 2', 'Anel 2'],
  Flask1: ['Flask 1', 'Frasco 1'],
  Flask2: ['Flask 2', 'Frasco 2'],
  Charm1: ['Charm 1', 'Patuá 1'],
  Charm2: ['Charm 2', 'Patuá 2'],
  Charm3: ['Charm 3', 'Patuá 3'],
};

function inventoryItem(slot) {
  const inventoryId = String(slot?.inventory_id || '').trim();
  if (!inventoryId) return null;
  let [slotName, label] = SLOT_LABELS[inventoryId]
    || [inventoryId.replace(/(\d+)$/, ' $1'), inventoryId];
  // Rotulo em ingles = nome do slot (Weapon 1, Body Armour...); so e
  // usado quando a peca nao traz nome/base e o rotulo vira o nome dela.
  let labelEn = slotName;
  // Frascos e patuas repetem o mesmo inventory_id (Flask1/Charm1) e
  // se distinguem pela posicao (slot_x 0,1,2) — arquivo real do
  // Mobalytics: vida x=0, mana x=1; tres patuas x=0,1,2.
  const slotX = Number(slot.slot_x) || 0;
  if (/^Flask1$/i.test(inventoryId) && slotX > 0) { slotName = 'Flask 2'; label = 'Frasco 2'; labelEn = 'Flask 2'; }
  if (/^Charm1$/i.test(inventoryId) && slotX > 0) {
    slotName = `Charm ${Math.min(slotX + 1, 3)}`;
    label = `Patuá ${Math.min(slotX + 1, 3)}`;
    labelEn = slotName;
  }
  const uniqueName = typeof slot.unique_name === 'string' && slot.unique_name.trim()
    ? slot.unique_name.trim() : null;
  const note = cleanBuildMarkup(slot.additional_text || '');
  const lines = note.split(/\r?\n/).map((line) => line.trim())
    .filter((line) => line && !/^-{3,}$/.test(line));
  // No arquivo real, a primeira linha da anotacao e a base recomendada
  // ("Voltaic Staff", "Horned Crown") e o resto e a prioridade de
  // atributos numerada. Base vira nome/base (com icone do catalogo);
  // prioridade vira as linhas da descricao.
  let baseName = null;
  let mods = lines;
  if (!uniqueName && lines.length && lines[0].length <= 48
    && !/^\d+[.)]/.test(lines[0]) && !/[+%]/.test(lines[0])) {
    baseName = lines[0];
    mods = lines.slice(1);
  }
  if (!uniqueName && !baseName && !mods.length) return null;
  const name = uniqueName || baseName || label;
  const item = {
    slot: slotName,
    name,
    baseType: name,
    rarity: uniqueName ? 'unique' : 'normal',
    properties: [],
    requirements: [],
    implicits: [],
    runeMods: [],
    mods,
    text: [name, ...mods].join('\n'),
    fromBuildFile: true,
  };
  if (!uniqueName && !baseName) {
    // Nome derivado do rotulo do slot (gerado pelo app, nao pelo
    // guia): getter para acompanhar a troca de idioma na tela.
    const displayName = () => t(label, labelEn);
    Object.defineProperties(item, {
      name: { enumerable: true, get: displayName },
      baseType: { enumerable: true, get: displayName },
      text: { enumerable: true, get: () => [displayName(), ...mods].join('\n') },
    });
  }
  return item;
}

function classFromAscendancyId(ascendancyId) {
  for (const cls of CLASSES) {
    const asc = cls.ascendancies.find((a) => a.id === ascendancyId);
    if (asc) return { className: cls.name, ascendancyName: asc.name };
  }
  return { className: null, ascendancyName: null };
}

export function treeIndexHasPassiveIds(treeIndex) {
  return !!(treeIndex && treeIndex.nodesByPassiveId && treeIndex.nodesByPassiveId.size);
}

// Arvore em memoria sem os ids de texto (cache de versao antiga do
// app, ou arvore ainda nao carregada): busca a arvore agora — o
// processo principal baixa a versao nova quando o cache esta velho —
// espera e devolve o indice pronto para importar, sem a pessoa
// fechar/abrir o app nem importar de novo na mao. Se a busca falhar
// de verdade (sem conexao, servidor fora), erro curto e honesto.
export async function ensurePassiveTreeIndex(treeIndex, fetchTree) {
  if (treeIndexHasPassiveIds(treeIndex)) return { index: treeIndex, data: null };
  let data = null;
  try {
    data = typeof fetchTree === 'function' ? await fetchTree() : null;
  } catch (e) {
    data = null;
  }
  if (data && !data.error && data.nodes) {
    try {
      const index = indexTree(data);
      if (treeIndexHasPassiveIds(index)) return { index, data };
    } catch (e) { /* cai no erro honesto abaixo */ }
  }
  throw treeUpdateError();
}

// Um objeto .build -> modelo de build do app. `treeIndex` (indexTree)
// resolve os ids de texto das passivas; sem ele, ou com cache antigo
// da arvore sem os ids, lanca erro em linguagem leiga em vez de
// importar uma arvore vazia fingindo que deu certo.
export function parseBuildFile(data, treeIndex, fileName = '') {
  const obj = typeof data === 'string' ? safeJson(data) : data;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)
    || (!Array.isArray(obj.passives) && !Array.isArray(obj.skills)
      && !Array.isArray(obj.inventory_slots))) {
    throw new Error(t(
      'Esse arquivo não parece ser o arquivo de build do jogo (.build). '
        + 'No guia, baixe pelo “Export Planner” / “Download Build File” e '
        + 'importe o arquivo baixado aqui — pode ser o .build ou o .zip dele.',
      'That file does not look like the game build file (.build). '
        + 'In the guide, download it via “Export Planner” / “Download Build File” and '
        + 'import the downloaded file here — it can be the .build or its .zip.',
    ));
  }
  if (!treeIndexHasPassiveIds(treeIndex)) {
    throw treeUpdateError();
  }

  const nodes = [];
  const weaponSet1 = [];
  const weaponSet2 = [];
  const unresolved = [];
  const seen = new Set();
  for (const entry of obj.passives || []) {
    const passiveId = entryId(entry);
    if (!passiveId) continue;
    const weaponSet = entry && typeof entry === 'object' ? Number(entry.weapon_set) || 0 : 0;
    const key = `${passiveId}|${weaponSet}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const node = treeIndex.nodesByPassiveId.get(passiveId);
    if (!node) { unresolved.push(passiveId); continue; }
    if (weaponSet === 1) weaponSet1.push(node.id);
    else if (weaponSet === 2) weaponSet2.push(node.id);
    else nodes.push(node.id);
  }
  // Conjuntos de armas tambem fazem parte da arvore da build.
  for (const id of [...weaponSet1, ...weaponSet2]) {
    if (!nodes.includes(id)) nodes.push(id);
  }

  const skills = [];
  for (const entry of obj.skills || []) {
    const skillId = entryId(entry);
    const name = gemNameFromId(skillId);
    if (!name) continue;
    const supports = (entry && Array.isArray(entry.support_skills) ? entry.support_skills : [])
      .map((support) => ({ id: entryId(support), name: gemNameFromId(entryId(support)) }))
      .filter((support) => support.name);
    skills.push({
      name,
      supports: supports.map((support) => support.name),
      gems: [
        { name, isSupport: false, level: null, quality: null, gemId: skillId, skillId: null, enabled: true },
        ...supports.map((support) => ({
          name: support.name, isSupport: true, level: null, quality: null,
          gemId: support.id, skillId: null, enabled: true,
        })),
      ],
      slot: '',
    });
  }

  const items = (obj.inventory_slots || []).map(inventoryItem).filter(Boolean);
  const ascendancyId = typeof obj.ascendancy === 'string' ? obj.ascendancy.trim() : null;
  const { className, ascendancyName } = classFromAscendancyId(ascendancyId);
  const weaponNote = (obj.inventory_slots || [])
    .find((slot) => /^Weapon1$/i.test(String(slot?.inventory_id || '')));
  const weaponType = weaponNote
    ? inferWeaponTypeFromText(cleanBuildMarkup(weaponNote.additional_text || '') + ' ' + (weaponNote.unique_name || '')) : null;

  const build = {
    // O .build nao traz nivel do personagem: null mantem o nivel que
    // a pessoa ja estava vendo, sem inventar um.
    level: null,
    className,
    ascendancyName,
    specs: [{
      // Titulo do guia/arquivo fica como veio; o fallback gerado
      // pelo app acompanha o idioma (getter abaixo).
      title: String(obj.name || fileName || '').trim(),
      treeVersion: null,
      classId: null,
      ascendancyId,
      nodes,
      weaponSet1,
      weaponSet2,
      weaponSet3: [],
    }],
    skills,
    items,
    weaponType,
    campaignResistances: null,
    playerResistances: null,
    characterName: null,
    buildName: typeof obj.name === 'string' ? obj.name.trim() : null,
    author: typeof obj.author === 'string' ? obj.author.trim() : null,
    description: typeof obj.description === 'string'
      ? cleanBuildMarkup(obj.description) : null,
    link: typeof obj.link === 'string' ? obj.link.trim() : null,
    unresolvedPassives: unresolved,
    source: 'build-file',
  };
  if (!build.specs[0].title) {
    Object.defineProperty(build.specs[0], 'title', {
      enumerable: true,
      get: () => t('Build do arquivo', 'Build from file'),
    });
  }
  return build;
}

function safeJson(text) {
  try { return JSON.parse(String(text || '').replace(/^﻿/, '')); } catch (e) { return null; }
}

// Varios .build (zip com uma etapa por arquivo): cada um vira uma
// etapa da mesma build; habilidades/equipamentos ficam os da ultima
// etapa que os trouxer (a mais completa do guia).
export function parseBuildFiles(files, treeIndex) {
  const builds = (files || []).map((file) => parseBuildFile(file.text, treeIndex, file.name));
  if (!builds.length) {
    throw new Error(t('Não encontrei nenhum arquivo de build (.build) aí dentro.', 'I did not find any build file (.build) in there.'));
  }
  if (builds.length === 1) return builds[0];
  const last = builds[builds.length - 1];
  const withSkills = [...builds].reverse().find((build) => build.skills.length);
  const withItems = [...builds].reverse().find((build) => build.items.length);
  return {
    ...last,
    weaponType: last.weaponType
      || (builds.find((build) => build.weaponType) || {}).weaponType || null,
    specs: builds.map((build) => build.specs[0]),
    skills: withSkills ? withSkills.skills : [],
    items: withItems ? withItems.items : [],
    unresolvedPassives: builds.flatMap((build) => build.unresolvedPassives || []),
  };
}

// ---------- zip (sem dependencia: diretorio central + deflate) ----------

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(t('sem DecompressionStream', 'DecompressionStream unavailable'));
  }
  const stream = new Blob([bytes]).stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Le um .zip e devolve os .build/.json de dentro, em ordem de nome
// (etapa 1, etapa 2...). So metodo guardado (0) e deflate (8), que e
// o que o download do guia gera; qualquer outra coisa vira erro
// leigo, sem tentar interpretar o que nao conhece.
export async function extractBuildFilesFromZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at) => view.getUint16(at, true);
  const u32 = (at) => view.getUint32(at, true);
  // Fim do diretorio central: procura a assinatura de tras para frente.
  let eocd = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 65536); at -= 1) {
    if (u32(at) === 0x06054b50) { eocd = at; break; }
  }
  if (eocd < 0) throw new Error(t('Esse .zip não abriu aqui. Baixe o arquivo de novo no guia e tente outra vez.', 'That .zip did not open here. Download the file again from the guide and try once more.'));
  const count = u16(eocd + 10);
  let at = u32(eocd + 16);
  const entries = [];
  for (let i = 0; i < count && at + 46 <= bytes.length; i += 1) {
    if (u32(at) !== 0x02014b50) break;
    const method = u16(at + 10);
    const compressedSize = u32(at + 20);
    const nameLength = u16(at + 28);
    const extraLength = u16(at + 30);
    const commentLength = u16(at + 32);
    const localAt = u32(at + 42);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.push({ name, method, compressedSize, localAt });
    at += 46 + nameLength + extraLength + commentLength;
  }
  const wanted = entries
    .filter((entry) => /\.(build|json)$/i.test(entry.name)
      && !entry.name.startsWith('__MACOSX/') && !entry.name.endsWith('/'))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .slice(0, MAX_ENTRIES);
  if (!wanted.length) {
    throw new Error(t(
      'Dentro desse .zip não tinha nenhum arquivo de build (.build). '
        + 'Confira se baixou pelo “Export Planner” / “Download Build File” do guia.',
      'There was no build file (.build) inside that .zip. '
        + 'Check that you downloaded it via the guide “Export Planner” / “Download Build File”.',
    ));
  }
  const files = [];
  for (const entry of wanted) {
    if (entry.compressedSize > MAX_ENTRY_BYTES) {
      throw new Error(t('Um dos arquivos de build dentro do .zip é grande demais para ser uma build.', 'One of the build files inside the .zip is too large to be a build.'));
    }
    const local = entry.localAt;
    if (local + 30 > bytes.length || u32(local) !== 0x04034b50) {
      throw new Error(t('Esse .zip veio com problema. Baixe o arquivo de novo no guia e tente outra vez.', 'That .zip came with a problem. Download the file again from the guide and try once more.'));
    }
    const dataAt = local + 30 + u16(local + 26) + u16(local + 28);
    const compressed = bytes.subarray(dataAt, dataAt + entry.compressedSize);
    let data;
    if (entry.method === 0) data = compressed;
    else if (entry.method === 8) data = await inflateRaw(compressed);
    else {
      throw new Error(t('Esse .zip usa um formato que o app não abre. Extraia ele e importe o arquivo .build de dentro.', 'That .zip uses a format the app cannot open. Extract it and import the .build file inside.'));
    }
    if (data.length > MAX_ENTRY_BYTES) {
      throw new Error(t('Um dos arquivos de build dentro do .zip é grande demais para ser uma build.', 'One of the build files inside the .zip is too large to be a build.'));
    }
    files.push({ name: entry.name.split('/').pop(), text: new TextDecoder().decode(data) });
  }
  return files;
}

export function isBuildFileName(name) {
  return /\.(build|zip|json)$/i.test(String(name || ''));
}

// Bytes do arquivo escolhido/arrastado -> build do app. Aceita
// .build/.json solto e .zip com .build dentro (o download do guia).
export async function importBuildFileBytes(bytes, fileName, treeIndex) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (!data.length) throw new Error(t('Esse arquivo veio vazio. Baixe ele de novo no guia.', 'That file came empty. Download it again from the guide.'));
  if (data.length > MAX_ZIP_BYTES) {
    throw new Error(t('Esse arquivo é grande demais para ser uma build. Confira se escolheu o arquivo certo.', 'That file is too large to be a build. Check that you chose the right file.'));
  }
  const isZip = data.length > 4 && data[0] === 0x50 && data[1] === 0x4b
    && data[2] === 0x03 && data[3] === 0x04;
  if (isZip || /\.zip$/i.test(String(fileName || ''))) {
    return parseBuildFiles(await extractBuildFilesFromZip(data), treeIndex);
  }
  return parseBuildFile(new TextDecoder().decode(data), treeIndex, fileName);
}
