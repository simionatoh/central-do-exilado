// Importacao por arquivo baixado (.build oficial / .zip do guia):
// fixture fiel ao exemplo da documentacao de desenvolvedor da GGG
// (Titan Warrior) + zip com uma etapa por arquivo, como o download
// "Export Planner" do Mobalytics entrega quando o guia nao tem
// "Copy Code". Rodar: node tests/buildFileImport.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  indexTree, importedProgression, progressionStepForStage,
  progressionStageAt, progressionNextNotable,
} from '../src/buildLogic.mjs';
import {
  cleanBuildMarkup,
  ensurePassiveTreeIndex,
  extractBuildFilesFromZip,
  gemNameFromId,
  importBuildFileBytes,
  parseBuildFile,
} from '../src/buildFileImport.mjs';
import { detectImportSource, pastedImportAction } from '../src/importSources.mjs';

// Arvore minima com os ids de texto do exemplo oficial.
function fakeTree() {
  const node = (skill, id, extra = {}) => ({
    skill, id, name: id, x: skill, y: 0, out: [], in: [], ...extra,
  });
  return indexTree({
    classes: [{ name: 'Warrior', ascendancies: [{ id: 'Warrior1', name: 'Titan' }] },
      { name: 'Druid', ascendancies: [{ id: 'Druid1', name: 'Oracle' }] }],
    nodes: {
      1: node(1, 'melee17'),
      2: node(2, 'strength89'),
      3: node(3, 'AscendancyWarrior1Notable4', { ascendancyId: 'Warrior1', isNotable: true }),
      4: node(4, 'jewel_slot1956', { isJewelSocket: true }),
      5: node(5, 'plant1'),
      6: node(6, 'plant2'),
    },
    groups: {},
  });
}

// Exemplo da documentacao oficial da GGG (recortado).
const TITAN = {
  name: 'Titan Warrior',
  author: 'Grinding Gear Games',
  ascendancy: 'Warrior1',
  passives: [
    'melee17',
    { id: 'strength89', additional_text: '<m>{<red>{Strength +5 is recommended}}' },
    { id: 'jewel_slot1956', weapon_set: 1 },
    'AscendancyWarrior1Notable4',
    'nao_existe_na_arvore',
  ],
  skills: [
    {
      id: 'Metadata/Items/Gems/SkillGemEarthquake',
      support_skills: [
        'Metadata/Items/Gems/SupportGemMagnifiedEffect',
        { id: 'Metadata/Items/Gems/SupportGemBrutalityTwo' },
      ],
    },
  ],
  inventory_slots: [
    { inventory_id: 'Weapon1', additional_text: '<silver>{Any Two Handed Mace}' },
    { inventory_id: 'Ring1', unique_name: "Kalandra's Touch", additional_text: '<grey>{Prioridade: resistencia}' },
    { inventory_id: 'Boots1', additional_text: '<red>{Armour (Str Base)}\n\n<grey>{1. Movement Speed}' },
  ],
};

test('.build oficial vira build do app: arvore, skills e recomendacoes', () => {
  const build = parseBuildFile(TITAN, fakeTree());
  assert.equal(build.className, 'Warrior');
  assert.equal(build.ascendancyName, 'Titan');
  assert.equal(build.level, null); // arquivo nao traz nivel: nao inventa
  assert.deepEqual(build.specs[0].nodes.sort(), [1, 2, 3, 4]);
  assert.deepEqual(build.specs[0].weaponSet1, [4]);
  assert.deepEqual(build.unresolvedPassives, ['nao_existe_na_arvore']);
  assert.equal(build.skills[0].name, 'Earthquake');
  assert.deepEqual(build.skills[0].supports, ['Magnified Effect', 'Brutality II']);
  assert.equal(build.weaponType, 'mace');
  const ring = build.items.find((item) => item.slot === 'Ring 1');
  assert.equal(ring.name, "Kalandra's Touch");
  assert.equal(ring.rarity, 'unique');
  const boots = build.items.find((item) => item.slot === 'Boots');
  assert.equal(boots.name, 'Armour (Str Base)');
  assert.deepEqual(boots.mods, ['1. Movement Speed']);
});

test('nome de gema sai do id Metadata, com numeral romano conferido', () => {
  assert.equal(gemNameFromId('Metadata/Items/Gems/SkillGemWalkingCalamity'), 'Walking Calamity');
  assert.equal(gemNameFromId('Metadata/Items/Gems/SupportGemMagnifiedEffect'), 'Magnified Effect');
  assert.equal(gemNameFromId('Metadata/Items/Gems/SupportGemBrutalityTwo'), 'Brutality II');
  assert.equal(cleanBuildMarkup('<m>{<red>{Strength +5}}'), 'Strength +5');
});

test('arquivo que nao e .build da erro em linguagem leiga', () => {
  assert.throws(() => parseBuildFile('{"foo":1}', fakeTree()), /Export Planner/);
  assert.throws(() => parseBuildFile('nao e json', fakeTree()), /arquivo de build/);
  assert.throws(() => parseBuildFile(TITAN, null), /Não consegui atualizar a árvore de passivas/);
});

test('conteudo .build colado e reconhecido e importa', () => {
  const text = JSON.stringify(TITAN);
  assert.equal(detectImportSource(text).kind, 'build-file');
  assert.equal(pastedImportAction(text).action, 'import');
});

// Zip minimo (metodo deflate) so para o teste, sem dependencia.
function makeZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, text] of files) {
    const nameBytes = Buffer.from(name);
    const data = Buffer.from(text);
    const compressed = zlib.deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, compressed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += 30 + nameBytes.length + compressed.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, ...centrals, eocd]));
}

test('zip do guia com uma etapa por arquivo vira build com etapas', async () => {
  const stage = (name, passives) => JSON.stringify({
    name, ascendancy: 'Druid1', passives,
    skills: [{ id: 'Metadata/Items/Gems/SkillGemEntangle', support_skills: [] }],
  });
  const zip = makeZip([
    ['2-ato-2.build', stage('Planta Ato 2', ['plant1', 'plant2'])],
    ['1-ato-1.build', stage('Planta Ato 1', ['plant1'])],
    ['leiame.txt', 'ignore'],
  ]);
  const files = await extractBuildFilesFromZip(zip);
  assert.deepEqual(files.map((f) => f.name), ['1-ato-1.build', '2-ato-2.build']);
  const build = await importBuildFileBytes(zip, 'plant-oracle.zip', fakeTree());
  assert.equal(build.className, 'Druid');
  assert.equal(build.ascendancyName, 'Oracle');
  assert.equal(build.specs.length, 2);
  assert.deepEqual(build.specs[0].nodes, [5]);
  assert.deepEqual(build.specs[1].nodes, [5, 6]);
  assert.equal(build.skills[0].name, 'Entangle');
});

test('.build solto importa pelos bytes; zip sem .build explica', async () => {
  const bytes = new TextEncoder().encode(JSON.stringify(TITAN));
  const build = await importBuildFileBytes(bytes, 'titan.build', fakeTree());
  assert.equal(build.buildName, 'Titan Warrior');
  await assert.rejects(
    importBuildFileBytes(makeZip([['foto.png', 'x']]), 'x.zip', fakeTree()),
    /nenhum arquivo de build/,
  );
});

// Regressao: cache antigo da arvore (sem passiveId) fazia a importacao
// do .build parar pedindo para fechar/abrir o app — e nao resolvia,
// porque o ETag do cache antigo recebia 304 e renovava a versao velha.
// Agora a importacao busca a arvore nova na hora e segue sozinha.
test('cache antigo sem ids: busca arvore nova e importa o zip sozinho', async () => {
  const oldIndex = indexTree({
    classes: [{ name: 'Druid', ascendancies: [{ id: 'Druid1', name: 'Oracle' }] }],
    nodes: {
      5: { skill: 5, name: 'plant1', x: 5, y: 0, out: [], in: [], group: 1 },
      6: { skill: 6, name: 'plant2', x: 6, y: 0, out: [], in: [], group: 1 },
    },
    groups: { 1: { x: 0, y: 0, orbits: [] } },
  });
  assert.equal(oldIndex.nodesByPassiveId.size, 0);
  let fetches = 0;
  const fetchTree = async () => {
    fetches += 1;
    return {
      classes: [{ name: 'Druid', ascendancies: [{ id: 'Druid1', name: 'Oracle' }] }],
      nodes: {
        5: { skill: 5, passiveId: 'plant1', name: 'plant1', x: 5, y: 0, out: [], in: [], group: 1 },
        6: { skill: 6, passiveId: 'plant2', name: 'plant2', x: 6, y: 0, out: [], in: [], group: 1 },
      },
      groups: { 1: { x: 0, y: 0, orbits: [] } },
    };
  };
  const stage = (name, passives) => JSON.stringify({ name, ascendancy: 'Druid1', passives, skills: [] });
  const zip = makeZip([
    ['1-ato-1.build', stage('Ato 1', ['plant1'])],
    ['2-ato-2.build', stage('Ato 2', ['plant1', 'plant2'])],
  ]);
  const { index, data } = await ensurePassiveTreeIndex(oldIndex, fetchTree);
  assert.equal(fetches, 1);
  assert.ok(data);
  const build = await importBuildFileBytes(zip, 'plant-oracle.zip', index);
  assert.equal(build.specs.length, 2);
  assert.deepEqual(build.unresolvedPassives, []);
  // Arvore ja boa: nao busca de novo.
  const again = await ensurePassiveTreeIndex(index, fetchTree);
  assert.equal(fetches, 1);
  assert.equal(again.data, null);
});

test('download da arvore falha: erro curto e honesto, sem mandar reabrir o app', async () => {
  await assert.rejects(
    ensurePassiveTreeIndex(null, async () => ({ error: 'sem rede' })),
    /Não consegui atualizar a árvore de passivas agora\. Confira sua conexão/,
  );
  await assert.rejects(
    ensurePassiveTreeIndex(null, async () => { throw new Error('offline'); }),
    /Confira sua conexão e tente importar de novo/,
  );
});


// Build importada nao e foto estatica: as etapas viram progressao
// manipulavel, passo a passo, no mesmo padrao das referencias.
test('progressao importada: barrinha anda pelas etapas, com respec e proximo notavel', () => {
  const tree = fakeTree();
  // Etapa 2 troca plant1 por plant2 (respec) e pega o notavel.
  const build = {
    specs: [
      { title: 'Ato 1', nodes: [5, 1], weaponSet1: [], weaponSet2: [] },
      { title: 'Ato 2', nodes: [1, 6, 3], weaponSet1: [], weaponSet2: [] },
    ],
  };
  const prog = importedProgression(build);
  assert.deepEqual(prog.boundaries.map((b) => b.points), [2, 3]);
  // Fronteiras: conjunto exatamente o da etapa.
  assert.deepEqual(
    prog.states[progressionStepForStage(prog, 0)].nodes.sort(), ['1', '5']);
  assert.deepEqual(
    prog.states[progressionStepForStage(prog, 1)].nodes.sort(), ['1', '3', '6']);
  // Passo a passo: cada passo muda exatamente um no.
  for (let i = 1; i < prog.states.length; i += 1) {
    const before = new Set(prog.states[i - 1].nodes);
    const after = new Set(prog.states[i].nodes);
    const diff = [...before].filter((x) => !after.has(x)).length
      + [...after].filter((x) => !before.has(x)).length;
    assert.equal(diff, 1);
  }
  // Ir e voltar: estado no passo 0 e vazio; etapa do passo acompanha.
  assert.deepEqual(prog.states[0].nodes, []);
  assert.equal(progressionStageAt(prog, 0), 0);
  assert.equal(progressionStageAt(prog, prog.totalSteps), 1);
  // Proximo notavel futuro a partir do comeco e da fronteira do Ato 1.
  const first = progressionNextNotable(prog, 0, tree);
  assert.equal(first.nodeId, '3');
  assert.equal(first.step, prog.totalSteps);
  const atStage1 = progressionNextNotable(prog, progressionStepForStage(prog, 0), tree);
  assert.equal(atStage1.nodeId, '3');
  assert.equal(atStage1.pointsUntil, 2); // plant2 + notavel (respec nao conta)
  // No fim, nenhum proximo notavel.
  assert.equal(progressionNextNotable(prog, prog.totalSteps, tree), null);
  // Etapa unica tambem progride na ordem do codigo.
  const single = importedProgression({ specs: [{ title: 'Final', nodes: [5, 6, 3] }] });
  assert.equal(single.totalSteps, 3);
  assert.deepEqual(single.states[2].nodes, ['5', '6']);
});
