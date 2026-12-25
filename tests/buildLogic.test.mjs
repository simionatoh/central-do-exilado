// Testes do Validador de Builds — node puro, sem rede.
// Rodar: node tests/buildLogic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import {
  CLASSES, WEAPON_TYPES, LEVEL_BANDS, bandForLevel, expectedPoints,
  decodePobCode, parsePobXml, indexTree, validateBuild, compareBuilds,
  referenceStagesFor, prepareReferences, visibleTreeNodes, nearestNeighborDistances, suggestBuilds,
  fillBuildForLevel, advanceProgress, guideProgressionOrder, progressToGuideNode, expectedAscendancyPoints, phaseSkillsFor, importedBuildSelection,
} from '../src/buildLogic.mjs';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function syntheticTree() {
  const node = (skill, name, extra = {}) => ({
    skill, name, stats: [], x: skill, y: 0, out: [], in: [], ...extra,
  });
  const nodes = {};
  const add = (n) => { nodes[String(n.skill)] = n; };
  add(node(100, 'TEMPLAR', { classStartIndex: [0] }));
  for (let i = 101; i <= 130; i++) add(node(i, `Passive ${i}`));
  nodes['103'].name = 'Bow Mastery';
  nodes['103'].isNotable = true;
  nodes['103'].stats = ['20% increased Bow Damage'];
  nodes['106'].name = 'Behemoth';
  nodes['106'].isNotable = true;
  nodes['106'].stats = ['3% increased maximum Life'];
  nodes['108'].name = 'Some Keystone';
  nodes['108'].isKeystone = true;
  nodes['109'].name = '[Jewel] Socket';
  nodes['109'].isJewelSocket = true;
  add(node(200, 'Isolated Notable', { isNotable: true }));
  // Ascendência Shaman (Druid2): start 300 -> 301 -> 302 (Reactive Growth)
  //                                     -> 303 -> 304 (Sacred Flow)
  add(node(300, 'Shaman', { ascendancyId: 'Druid2', isAscendancyStart: true }));
  add(node(301, 'Elemental Resistances', { ascendancyId: 'Druid2' }));
  add(node(302, 'Reactive Growth', { ascendancyId: 'Druid2', isNotable: true }));
  add(node(303, 'Defences', { ascendancyId: 'Druid2' }));
  add(node(304, 'Sacred Flow', { ascendancyId: 'Druid2', isNotable: true }));
  add(node(305, 'Lord of the Wilds', { ascendancyId: 'Druid2', isNotable: true }));
  // Outra ascendência (Oracle)
  add(node(400, 'Oracle', { ascendancyId: 'Druid1', isAscendancyStart: true }));
  add(node(401, 'Oracle Notable', { ascendancyId: 'Druid1', isNotable: true }));
  const link = (a, b) => { nodes[String(a)].out.push(String(b)); nodes[String(b)].in.push(String(a)); };
  link(100, 101);
  for (let i = 101; i < 130; i++) link(i, i + 1);
  link(300, 301); link(301, 302); link(300, 303); link(303, 304); link(300, 305);
  link(400, 401);
  return {
    classes: [
      { name: 'Druid', base_str: 11, base_dex: 7, base_int: 11, ascendancies: [
        { id: 'Druid1', name: 'Oracle' }, { id: 'Druid2', name: 'Shaman' }] },
      { name: 'Ranger', base_str: 7, base_dex: 15, base_int: 7, ascendancies: [
        { id: 'Ranger1', name: 'Deadeye' }] },
    ],
    nodes,
    min_x: -100, max_x: 500, min_y: -50, max_y: 50,
  };
}

const treeIndex = indexTree(syntheticTree());

function makeBuild(overrides = {}) {
  return {
    level: 30,
    className: 'Druid',
    ascendancyName: 'Shaman',
    specs: [{
      title: 'Teste', treeVersion: '1_0', classId: 11, ascendancyId: 'Druid2',
      nodes: [100, 101, 102, 103, 104, 105, 106, 300, 301, 302],
      weaponSet1: [], weaponSet2: [],
    }],
    skills: [{ name: 'Maul', supports: ['Rage III'], slot: '' }],
    items: [],
    weaponType: 'talisman',
    source: 'pob',
    ...overrides,
  };
}

const POB_XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding>
  <Build level="42" className="Druid" ascendClassName="Shaman" mainSocketGroup="1"/>
  <Tree activeSpec="1">
    <Spec title="1. Leveling" treeVersion="1_0" classId="11" ascendClassId="2"
          ascendancyInternalId="Druid2" nodes="100,101,102,103,300,301,302,107,108">
      <WeaponSet1 nodes="107"/>
      <WeaponSet2 nodes="108"/>
    </Spec>
    <Spec title="2. Endgame" treeVersion="1_0" classId="11" ascendancyInternalId="Druid2"
          nodes="100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" slot="Weapon 1">
        <Gem nameSpec="Walking Calamity" gemId="Metadata/Items/Gems/SkillGemWalkingCalamity" skillId="WalkingCalamityPlayer"/>
        <Gem nameSpec="Efficiency II" gemId="Metadata/Items/Gems/SupportGemEfficiencyTwo" skillId="SupportEfficiencyPlayerTwo"/>
      </Skill>
      <Skill enabled="true">
        <Gem nameSpec="Ferocious Roar" gemId="Metadata/Items/Gems/SkillGemFerociousRoar" skillId="FerociousRoarPlayer"/>
      </Skill>
    </SkillSet>
  </Skills>
  <Items activeItemSet="1">
    <ItemSet id="1">
      <Slot name="Weapon 1" itemId="1"/>
      <Slot name="Weapon 2" itemId="2"/>
    </ItemSet>
    <Item id="1">
Rarity: RARE
Doom Bite
Ashbark Talisman
Item Level: 40
    </Item>
    <Item id="2">
Rarity: RARE
Wall
Oak Tower Shield
    </Item>
  </Items>
</PathOfBuilding>`;

function pobCodeFromXml(xml) {
  return deflateSync(Buffer.from(xml, 'utf8')).toString('base64url');
}

// ---------------------------------------------------------------------------
// Constantes / faixas / pontos
// ---------------------------------------------------------------------------

test('CLASSES: 10 classes com IDs de ascendência da árvore real', () => {
  assert.equal(CLASSES.length, 10);
  const druid = CLASSES.find((c) => c.name === 'Druid');
  assert.deepEqual(druid.ascendancies, [
    { id: 'Druid1', name: 'Oracle' }, { id: 'Druid2', name: 'Shaman' }]);
  assert.equal(CLASSES.find((c) => c.name === 'Mercenary')
    .ascendancies.find((a) => a.name === 'Tactician').id, 'Mercenary1');
  assert.equal(CLASSES.find((c) => c.name === 'Ranger')
    .ascendancies.find((a) => a.name === 'Pathfinder').id, 'Ranger3');
  assert.ok(WEAPON_TYPES.some((w) => w.id === 'talisman' && w.label === 'Talisman'));
});

test('bandForLevel e expectedPoints', () => {
  assert.equal(LEVEL_BANDS.length, 6);
  assert.equal(bandForLevel(1).id, '1-20');
  assert.equal(bandForLevel(20).id, '1-20');
  assert.equal(bandForLevel(21).id, '21-40');
  assert.equal(bandForLevel(52).id, '41-60');
  assert.equal(bandForLevel(100).id, '91-100');
  assert.equal(bandForLevel(999).id, '91-100');
  const p = expectedPoints(90);
  assert.equal(p.levelPoints, 89);
  assert.equal(p.totalMax, 89 + 24);
  assert.ok(expectedPoints(10).totalMin <= expectedPoints(10).totalMax);
});

// ---------------------------------------------------------------------------
// Decode / parse
// ---------------------------------------------------------------------------

test('parsePobXml: specs, weapon sets, skills, itens e arma inferida', () => {
  const build = parsePobXml(POB_XML);
  assert.equal(build.level, 42);
  assert.equal(build.className, 'Druid');
  assert.equal(build.ascendancyName, 'Shaman');
  assert.equal(build.source, 'pob');
  assert.equal(build.specs.length, 2);
  assert.equal(build.specs[0].ascendancyId, 'Druid2');
  assert.deepEqual(build.specs[0].weaponSet1, [107]);
  assert.deepEqual(build.specs[0].weaponSet2, [108]);
  assert.equal(build.skills[0].name, 'Walking Calamity');
  assert.deepEqual(build.skills[0].supports, ['Efficiency II']);
  assert.equal(build.items[0].slot, 'Weapon 1');
  assert.equal(build.items[0].baseType, 'Ashbark Talisman');
  assert.equal(build.weaponType, 'talisman');
});

test('decodePobCode: base64url+zlib, com espaços, e erro claro em pt-BR', async () => {
  const code = pobCodeFromXml(POB_XML);
  const spaced = `${code.slice(0, 20)} \n ${code.slice(20)}`;
  const build = await decodePobCode(spaced);
  assert.equal(build.className, 'Druid');
  assert.equal(build.specs.length, 2);
  await assert.rejects(() => decodePobCode(''), /Cole um código/);
  await assert.rejects(() => decodePobCode('https://pobb.in/abc'), /parece um link/);
  await assert.rejects(() => decodePobCode('!!!não-é-código!!!'), /inválido/i);
  await assert.rejects(
    () => decodePobCode(Buffer.from('texto qualquer').toString('base64url')), /inválido/i);
});

// ---------------------------------------------------------------------------
// indexTree
// ---------------------------------------------------------------------------

test('indexTree: nós, classes, ascendências, início e bounds', () => {
  assert.ok(treeIndex.nodesById.get(103).isNotable);
  assert.equal(treeIndex.ascendancyById.get('Druid2').name, 'Shaman');
  assert.equal(treeIndex.ascendancyById.get('Druid2').className, 'Druid');
  assert.equal(treeIndex.classStartByName.get('Druid'), 100);
  assert.deepEqual(treeIndex.bounds, { minX: -100, maxX: 500, minY: -50, maxY: 50 });
  assert.ok(treeIndex.neighbors.get(101).has(100));
  assert.ok(treeIndex.neighbors.get(101).has(102));
});

// ---------------------------------------------------------------------------
// validateBuild
// ---------------------------------------------------------------------------

test('validateBuild: build saudável não gera erros', () => {
  const result = validateBuild(makeBuild(), 0, treeIndex, []);
  assert.equal(result.band.id, '21-40');
  assert.equal(result.points.main, 6);
  assert.equal(result.points.ascendancy, 2);
  assert.equal(result.issues.filter((i) => i.severity === 'erro').length, 0);
  assert.deepEqual(result.ascendancyAllocated.sort(), [301, 302]);
  assert.equal(result.similarity, null);
  assert.equal(result.referenceCount, 0);
});

test('validateBuild: nó desconhecido e desconectado', () => {
  const build = makeBuild();
  build.specs[0].nodes.push(99999, 200);
  const result = validateBuild(build, 0, treeIndex, []);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('unknown-nodes'));
  assert.ok(codes.includes('disconnected-nodes'));
  // Desconhecido agrupado num aviso só e fora dos pontos.
  assert.equal(result.issues.filter((i) => i.code === 'unknown-nodes').length, 1);
  assert.equal(result.points.unknown, 1);
  assert.equal(result.points.main, 7); // 101-106 + 200; 99999 ignorado
});

test('validateBuild: ascendência incompatível e nó de outra ascendência', () => {
  const build = makeBuild({ ascendancyName: 'Deadeye' });
  build.specs[0].nodes.push(401);
  const result = validateBuild(build, 0, treeIndex, []);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('ascendancy-class-mismatch'));
  assert.ok(codes.includes('other-ascendancy-nodes'));
});

test('validateBuild: orçamento, ascendência ímpar e keystone/jewel em weapon set', () => {
  const build = makeBuild({ level: 2 });
  build.specs[0].nodes = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112,
    300, 301, 302, 303];
  build.specs[0].weaponSet1 = [108]; // keystone
  build.specs[0].weaponSet2 = [109]; // jewel socket
  const result = validateBuild(build, 0, treeIndex, []);
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes('points-over-budget'));
  assert.ok(codes.includes('ascendancy-odd-points')); // 301,302,303 = 3
  assert.ok(codes.includes('keystone-in-weapon-set'));
  assert.ok(codes.includes('jewel-in-weapon-set'));
  assert.equal(result.points.weaponSet1, 1);
});

test('validateBuild: arma x skill e nó de arma específica morto', () => {
  const build = makeBuild({
    weaponType: 'bow',
    skills: [{ name: 'Walking Calamity', supports: [], slot: '' },
             { name: 'Lightning Arrow', supports: [], slot: '' }],
  });
  // Nó 103 (Bow Mastery) com bow = ok; com talismã viraria ponto morto.
  let result = validateBuild(build, 0, treeIndex, []);
  assert.ok(result.issues.some((i) => i.code === 'skill-weapon-mismatch'
    && /Walking Calamity/.test(i.message)));
  assert.ok(!result.issues.some((i) => i.code === 'weapon-node-dead-points'));
  build.weaponType = 'talisman';
  build.skills = [{ name: 'Maul', supports: [], slot: '' }];
  result = validateBuild(build, 0, treeIndex, []);
  assert.ok(result.issues.some((i) => i.code === 'weapon-node-dead-points'));
});

test('validateBuild: referências — faltantes populares, não referenciados, futuros, similaridade, ordem', () => {
  const refBuild = (nodes) => ({
    level: 30, className: 'Druid', ascendancyName: 'Shaman', weaponType: 'talisman',
    specs: [{ title: 'Ref', ascendancyId: 'Druid2', nodes, weaponSet1: [], weaponSet2: [] },
            { title: 'Ref futura', ascendancyId: 'Druid2', nodes: [...nodes, ...Array.from({length:21},(_,i)=>110+i)], weaponSet1: [], weaponSet2: [] }],
    skills: [], items: [], source: 'pob',
  });
  const references = [
    { id: 'ref-a', title: 'A', ascendancyName: 'Shaman', bandMin: 1, bandMax: 100,
      ascendancyOrder: ['Reactive Growth', 'Sacred Flow'],
      build: refBuild([100, 101, 102, 103, 104, 105, 106, 107, 300, 301, 302]) },
    { id: 'ref-b', title: 'B', ascendancyName: 'Shaman', bandMin: 1, bandMax: 100,
      build: refBuild([100, 101, 102, 104, 105, 106, 107, 300, 301, 302]) },
  ];
  const build = makeBuild({ level: 15 });
  build.specs[0].nodes = [100, 101, 102, 104, 105, 200, 300, 303, 304]; // sem 106/107; Sacred Flow sem Reactive
  const result = validateBuild(build, 0, treeIndex, references);
  assert.equal(result.referenceCount, 2);
  const missingIds = result.missingPopular.map((m) => m.nodeId);
  assert.ok(missingIds.includes(106) && missingIds.includes(107)); // 100% das refs
  assert.equal(result.missingPopular.find((m) => m.nodeId === 106).percent, 100);
  assert.equal(result.missingPopular.find((m) => m.nodeId === 106).pathCost, 1); // vizinho do 105
  assert.ok(result.unreferenced.some((u) => u.nodeId === 200));
  assert.ok(result.futureNodes.some((f) => f.nodeId === 110));
  assert.ok(result.similarity && result.similarity.percent > 0);
  assert.ok(result.issues.some((i) => i.code === 'ascendancy-order'));
});

test('referenceStagesFor + prepareReferences (decodifica code, ignora sem código)', async () => {
  const refs = await prepareReferences([
    { id: 'com-codigo', title: 'X', ascendancyName: 'Shaman', bandMin: 1, bandMax: 100,
      code: pobCodeFromXml(POB_XML) },
    { id: 'sem-codigo', title: 'Y', ascendancyName: 'Shaman', bandMin: 1, bandMax: 100,
      notes: 'só metadados' },
    { id: 'outra-asc', title: 'Z', ascendancyName: 'Deadeye', bandMin: 1, bandMax: 100,
      code: pobCodeFromXml(POB_XML) },
  ]);
  assert.equal(refs[0].build.className, 'Druid');
  assert.equal(refs[1].build, undefined);
  const stages = referenceStagesFor(refs, 'Shaman', bandForLevel(5), treeIndex);
  assert.equal(stages.length, 2); // spec atual + futura da mesma referência
  assert.equal(stages[0].referenceId, 'com-codigo');
  assert.equal(stages[0].isFuture, false);
  assert.equal(stages[1].isFuture, true);
});

test('compareBuilds: onlyA/onlyB/common/similarity', () => {
  const a = makeBuild();
  const b = makeBuild();
  b.specs[0].nodes = [100, 101, 102, 103, 104, 107, 300, 301, 302];
  const cmp = compareBuilds(a, 0, b, 0, treeIndex);
  assert.deepEqual(cmp.onlyA.map((n) => n.nodeId).sort(), [105, 106]);
  assert.deepEqual(cmp.onlyB.map((n) => n.nodeId), [107]);
  assert.equal(cmp.common, 6); // 101,102,103,104,301,302 (inícios excluídos)
  assert.equal(cmp.similarity, Math.round((6 / 9) * 100));
});

// ---------------------------------------------------------------------------
// Iniciante: filtro de ascendência, sugestão e preenchimento por nível
// ---------------------------------------------------------------------------

test('visibleTreeNodes: principal sem ascendências, painel só da selecionada', () => {
  const visible = visibleTreeNodes(treeIndex, 'Druid2');
  assert.ok(visible.main.length > 0);
  assert.equal(visible.main.filter((n) => n.ascendancyId).length, 0);
  assert.deepEqual(
    visible.ascendancy.map((n) => n.skill).sort((a, b) => a - b),
    [300, 301, 302, 303, 304, 305],
  );
  assert.ok(visible.ascendancy.every((n) => n.ascendancyId === 'Druid2'));
  // Sem ascendência selecionada, painel vazio (nada sobreposto).
  assert.deepEqual(visibleTreeNodes(treeIndex, null).ascendancy, []);
});

const syntheticReference = {
  id: 'urso-teste', title: 'Urso de teste', author: 'Teste', patch: '1.0',
  className: 'Druid', ascendancyName: 'Shaman', weaponType: 'talisman',
  bandMin: 1, bandMax: 100, beginnerFriendly: true,
  ascendancyOrder: ['Reactive Growth', 'Sacred Flow'],
  skillProgression: [
    { fromLevel: 1, skills: ['Maul', 'Furious Slam'] },
    { fromLevel: 52, skills: ['Walking Calamity'] },
  ],
  build: {
    level: 90, className: 'Druid', ascendancyName: 'Shaman', weaponType: 'talisman',
    specs: [{
      title: 'Final', treeVersion: '1_0', ascendancyId: 'Druid2',
      nodes: [100, ...Array.from({ length: 30 }, (_, i) => 101 + i), 300, 301, 302, 303, 304],
      weaponSet1: [], weaponSet2: [],
    }],
    skills: [{ name: 'Walking Calamity', supports: [], slot: '' }],
    items: [],
  },
};

test('suggestBuilds: camada exata só retorna quem bate os 3 filtros', () => {
  const refs = [
    syntheticReference,
    { id: 'oracle-guia', title: 'Oracle guia', className: 'Druid',
      ascendancyName: 'Oracle', weaponType: 'staff', bandMin: 1, bandMax: 100 },
    { id: 'deadeye', title: 'Deadeye', className: 'Ranger',
      ascendancyName: 'Deadeye', weaponType: 'bow', bandMin: 1, bandMax: 100,
      build: syntheticReference.build },
  ];
  const exact = suggestBuilds(refs, {
    className: 'Druid', ascendancyName: 'Shaman', weaponType: 'talisman', level: 30,
  });
  assert.equal(exact.hasExact, true);
  assert.equal(exact.hasExactWithCode, true);
  assert.deepEqual(exact.exact.map((i) => i.reference.id), ['urso-teste']);
  assert.deepEqual(exact.closest, []);
  assert.ok(exact.exact[0].matches.length === 3 && exact.exact[0].mismatches.length === 0);

  // Oracle+staff só tem guia sem código: exata existe, mas não preenche.
  const guideOnly = suggestBuilds(refs, {
    className: 'Druid', ascendancyName: 'Oracle', weaponType: 'staff', level: 30,
  });
  assert.equal(guideOnly.hasExact, true);
  assert.equal(guideOnly.hasExactWithCode, false);
  assert.deepEqual(guideOnly.exact.map((i) => i.reference.id), ['oracle-guia']);
});

test('suggestBuilds: sem exata, closest ranqueado com matches/mismatches', () => {
  const refs = [
    { id: 'tactician', title: 'Tactician', className: 'Mercenary',
      ascendancyName: 'Tactician', weaponType: 'spear', bandMin: 1, bandMax: 100,
      build: syntheticReference.build },
    { id: 'deadeye', title: 'Deadeye', className: 'Ranger',
      ascendancyName: 'Deadeye', weaponType: 'bow', bandMin: 1, bandMax: 100,
      build: syntheticReference.build },
    { id: 'witchhunter', title: 'Witchhunter', className: 'Mercenary',
      ascendancyName: 'Witchhunter', weaponType: 'crossbow', bandMin: 1, bandMax: 100 },
    { id: 'sem-relacao', title: 'Titan', className: 'Warrior',
      ascendancyName: 'Titan', weaponType: 'mace', bandMin: 1, bandMax: 100,
      build: syntheticReference.build },
  ];
  // Caso do print: Mercenary + Witchhunter + Bow não tem exata.
  const result = suggestBuilds(refs, {
    className: 'Mercenary', ascendancyName: 'Witchhunter', weaponType: 'bow', level: 75,
  });
  assert.equal(result.hasExact, false);
  assert.deepEqual(result.exact, []);
  // Mesma ascendência+classe primeiro, mesma classe depois, só arma por último;
  // Deadeye nunca na frente de Mercenary; sem relação fica fora.
  assert.deepEqual(result.closest.map((i) => i.reference.id),
    ['witchhunter', 'tactician', 'deadeye']);
  const tactician = result.closest[1];
  assert.deepEqual(tactician.matches.map((m) => m.field), ['className']);
  assert.deepEqual(tactician.mismatches.map((m) => m.field), ['ascendancyName', 'weaponType']);
  assert.ok(result.closest.every((i) => !i.exact));

  // Nada em comum com nenhum filtro: nem closest (UI mostra só a mensagem).
  const none = suggestBuilds(refs, {
    className: 'Sorceress', ascendancyName: 'Chronomancer', weaponType: 'wand', level: 30,
  });
  assert.deepEqual(none.exact, []);
  assert.deepEqual(none.closest, []);
});

test('fillBuildForLevel: preenche até o nível, conectado, ascendência parcial', () => {
  assert.equal(expectedAscendancyPoints(10), 0);
  assert.equal(expectedAscendancyPoints(30), 2);
  assert.equal(expectedAscendancyPoints(90), 8);

  const filled = fillBuildForLevel(syntheticReference, treeIndex, 30);
  const expected = expectedPoints(30);
  // Árvore sintética tem 30 nós: preenche todos, sem passar do orçamento.
  assert.equal(filled.allocatedMain.length, 30);
  assert.ok(filled.allocatedMain.length <= expected.totalMax);
  // Reactive Growth primeiro (301 caminho + 302), nada de Oracle.
  assert.deepEqual(filled.allocatedAscendancy, [301, 302]);
  assert.ok(filled.build.specs[0].nodes.every((id) => id !== 400 && id !== 401));
  // Skill da fase: Maul no 30, Walking Calamity só no 52.
  assert.deepEqual(filled.phaseSkills.skills, ['Maul', 'Furious Slam']);
  assert.equal(filled.phaseSkills.next.fromLevel, 52);
  assert.deepEqual(phaseSkillsFor(syntheticReference, 52).skills, ['Walking Calamity']);

  // Conectividade e validação sem alarmes falsos de leveling.
  const result = validateBuild(filled.build, 0, treeIndex, [syntheticReference]);
  assert.equal(result.points.main, filled.allocatedMain.length);
  assert.equal(result.points.ascendancy, 2);
  assert.deepEqual(result.issues.filter((i) => i.severity === 'erro'), []);
  assert.ok(!result.issues.some((i) => i.code === 'disconnected-node'));
  assert.ok(!result.issues.some((i) => i.code === 'points-over-budget'));

  // Nível menor preenche menos e lista os próximos 5 pontos em ordem.
  const early = fillBuildForLevel(syntheticReference, treeIndex, 10);
  assert.ok(early.allocatedMain.length < filled.allocatedMain.length);
  assert.equal(early.nextPoints.length, 5);
  // Unico proximo passo destacado: primeiro notavel futuro da progressao,
  // com quantos pontos faltam ate ele; build completa nao tem proximo.
  const withNext = [1, 2, 3, 5, 8, 10]
    .map((lv) => fillBuildForLevel(syntheticReference, treeIndex, lv))
    .find((f) => f.nextNotable);
  assert.ok(withNext, 'algum nivel inicial tem proximo notavel');
  assert.ok(withNext.nextNotable.isNotable || withNext.nextNotable.isKeystone);
  assert.ok(withNext.nextNotable.pointsUntil >= 1);
  assert.ok(withNext.futureNodeIds.includes(withNext.nextNotable.nodeId));
  assert.ok(!withNext.allocatedMain.includes(withNext.nextNotable.nodeId));
  assert.equal(filled.nextNotable, null);
  assert.equal(early.allocatedAscendancy.length, 0);
  assert.ok(early.futureNodeIds.length > 0);
});

test('advanceProgress: clicar no proximo notavel aloca o caminho e sobe o nivel', () => {
  // Estado inicial com proximo notavel (nivel baixo da fixture).
  let level = 1;
  let bonusPoints = 0;
  let filled = fillBuildForLevel(syntheticReference, treeIndex, level, { extraPoints: bonusPoints });
  assert.ok(filled.nextNotable, 'fixture tem proximo notavel no nivel 1');
  const before = filled.allocatedMain.length;
  const target = filled.nextNotable;

  // Um clique: nivel sobe o equivalente aos pontos do caminho, o
  // caminho inteiro (intermediarios + notavel) entra alocado e um
  // novo proximo e calculado (ou a build completa, sem proximo).
  const advanced = advanceProgress({ level, bonusPoints, pointsUntil: target.pointsUntil });
  assert.equal(advanced.level, level + target.pointsUntil);
  assert.equal(advanced.pointsSpent, target.pointsUntil);
  const after = fillBuildForLevel(syntheticReference, treeIndex, advanced.level,
    { extraPoints: advanced.bonusPoints });
  assert.equal(after.allocatedMain.length, before + target.pointsUntil);
  assert.ok(after.allocatedMain.includes(target.nodeId));
  if (after.nextNotable) {
    assert.notEqual(after.nextNotable.nodeId, target.nodeId);
    assert.ok(!after.allocatedMain.includes(after.nextNotable.nodeId));
  }

  // Repetivel ate completar: cada clique avanca um notavel, sem
  // passar do total de nos nem travar.
  level = advanced.level; bonusPoints = advanced.bonusPoints; filled = after;
  let clicks = 1;
  while (filled.nextNotable && clicks < 20) {
    const prevCount = filled.allocatedMain.length;
    const step = advanceProgress({
      level, bonusPoints, pointsUntil: filled.nextNotable.pointsUntil,
    });
    assert.ok(step);
    level = step.level; bonusPoints = step.bonusPoints;
    filled = fillBuildForLevel(syntheticReference, treeIndex, level, { extraPoints: bonusPoints });
    assert.equal(filled.allocatedMain.length, prevCount + step.pointsSpent);
    clicks += 1;
  }
  assert.equal(filled.nextNotable, null);
  // Sem notavel futuro nao ha clique: podem restar pontos pequenos da
  // referencia depois do ultimo notavel, sem destaque.
  assert.ok(filled.allocatedMain.length <= 30);
  assert.ok(clicks > 1);

  // Sem proximo notavel nao avanca (build completa/importada/so-guia
  // nao chamam, e a logica recusa pontos invalidos).
  assert.equal(advanceProgress({ level: 30, bonusPoints: 0, pointsUntil: 0 }), null);
  assert.equal(advanceProgress({ level: 30, bonusPoints: 0, pointsUntil: null }), null);
  // Nivel 100: nivel nao sobe, progresso continua pelo ajuste.
  const atCap = advanceProgress({ level: 100, bonusPoints: 0, pointsUntil: 3 });
  assert.equal(atCap.level, 100);
  assert.equal(atCap.bonusPoints, 3);
});

test('guia rigoroso: prefixo exato da ordem do guia, clique a frente sem atalho', () => {
  const order = guideProgressionOrder(syntheticReference, treeIndex);
  const guideSet = new Set(order);
  // Nenhum no fora do guia na ordem, sem duplicados.
  assert.equal(guideSet.size, order.length);
  for (const lv of [1, 5, 10, 20, 30]) {
    const f = fillBuildForLevel(syntheticReference, treeIndex, lv);
    // Alocacao = prefixo exato da ordem do guia; futuro = o resto, na ordem.
    assert.deepEqual(f.allocatedMain, order.slice(0, f.allocatedMain.length));
    assert.deepEqual(f.futureNodeIds, order.slice(f.allocatedMain.length));
    assert.ok(f.allocatedMain.every((id) => guideSet.has(id)));
    if (f.nextNotable) {
      assert.equal(f.futureNodeIds[f.nextNotable.pointsUntil - 1], f.nextNotable.nodeId);
    }
  }
  // Clique "errado" num notavel bem a frente: avanca exatamente pelos
  // nos do guia entre o estado atual e o alvo, na ordem do guia.
  const start = fillBuildForLevel(syntheticReference, treeIndex, 1);
  const aheadIdx = start.futureNodeIds.reduce((acc, id, i) => (
    (treeIndex.nodesById.get(id)?.isNotable || treeIndex.nodesById.get(id)?.isKeystone)
      ? i : acc), -1);
  assert.ok(aheadIdx > start.nextNotable.pointsUntil - 1, 'fixture tem notavel a frente do proximo');
  const targetId = start.futureNodeIds[aheadIdx];
  const target = progressToGuideNode(start, targetId);
  assert.equal(target.pointsUntil, aheadIdx + 1);
  const advanced = advanceProgress({ level: 1, bonusPoints: 0, pointsUntil: target.pointsUntil });
  const after = fillBuildForLevel(syntheticReference, treeIndex, advanced.level,
    { extraPoints: advanced.bonusPoints });
  assert.deepEqual(after.allocatedMain,
    order.slice(0, start.allocatedMain.length + target.pointsUntil));
  assert.equal(after.allocatedMain[after.allocatedMain.length - 1], targetId);
  // Alvo ja alocado ou fora do guia: nao avanca nada.
  assert.equal(progressToGuideNode(after, targetId), null);
  assert.equal(progressToGuideNode(start, 999999), null);
  assert.equal(progressToGuideNode(null, targetId), null);
});

test('referências embutidas: Shaman/Invoker com código, guias sem código marcados', async () => {
  const data = JSON.parse(readFileSync(new URL('../src/referencias.json', import.meta.url), 'utf8'));
  const refs = await prepareReferences(data.references);
  const byId = new Map(refs.map((r) => [r.id, r]));

  const shaman = suggestBuilds(refs, {
    className: 'Druid', ascendancyName: 'Shaman', weaponType: 'talisman', level: 30,
  });
  assert.equal(shaman.hasExact, true);
  assert.equal(shaman.suggestions[0].reference.id, 'shaman-walking-calamity');
  assert.ok(byId.get('shaman-walking-calamity').build.specs.length > 0);
  // No nível 30 a skill da fase não é Walking Calamity (só ~52).
  const phase = phaseSkillsFor(byId.get('shaman-walking-calamity'), 30);
  assert.ok(phase.skills.includes('Maul'));
  assert.ok(!phase.skills.includes('Walking Calamity'));
  assert.equal(phase.next.fromLevel, 41);

  const invoker = suggestBuilds(refs, {
    className: 'Monk', ascendancyName: 'Invoker', weaponType: 'quarterstaff', level: 30,
  });
  assert.equal(invoker.hasExact, true);
  assert.equal(invoker.suggestions[0].reference.id, 'invoker-glacial-cascade');
  assert.ok(byId.get('invoker-glacial-cascade').build.specs.length >= 5);

  // Caso do print com o pacote real: Mercenary/Witchhunter/Bow sem exata;
  // Witchhunter de besta e Tactician (Mercenary) antes de qualquer Deadeye.
  const printCase = suggestBuilds(refs, {
    className: 'Mercenary', ascendancyName: 'Witchhunter', weaponType: 'bow', level: 75,
  });
  assert.equal(printCase.hasExact, false);
  assert.equal(printCase.closest[0].reference.id, 'witchhunter-permafrost-pohx');
  assert.equal(printCase.closest[1].reference.ascendancyName, 'Tactician');
  const deadeyeAt = printCase.closest.findIndex((i) => i.reference.ascendancyName === 'Deadeye');
  assert.ok(deadeyeAt === -1 || deadeyeAt > 1);

  // Guias sem código aparecem como sugestão de leitura, sem fingir árvore.
  for (const id of ['oracle-entangle', 'pathfinder-poisonburst', 'amazon-lightning-spear', 'witchhunter-permafrost-pohx']) {
    assert.ok(byId.has(id), id);
    assert.equal(byId.get(id).build, undefined, id);
    assert.ok(byId.get(id).url && byId.get(id).author, id);
  }
  // Toda referência com código decodifica.
  for (const ref of refs) {
    if (ref.code) assert.ok(ref.build?.specs?.length, ref.id);
  }
});


test('importação: seleção sincroniza com a build importada, sem resíduo anterior', () => {
  // Cenário do print: filtros Mercenary/Witchhunter/Bow, código Druid/Shaman.
  const build = parsePobXml(POB_XML);
  assert.deepEqual(importedBuildSelection(build), {
    className: 'Druid', ascendancyName: 'Shaman', weaponType: 'talisman',
  });
  // Sem arma inferível, limpa em vez de manter a arma da seleção anterior.
  assert.equal(importedBuildSelection({ className: 'Witch', ascendancyName: 'Lich' }).weaponType, '');
});

test('parsePobXml: classe/ascendência derivadas do ascendancyInternalId e arma da skill', () => {
  const xml = POB_XML
    .replace('className="Druid" ascendClassName="Shaman"', 'className="" ascendClassName="None"');
  const build = parsePobXml(xml);
  assert.equal(build.className, 'Druid');
  assert.equal(build.ascendancyName, 'Shaman');
});

test('validateBuild: caminho por weapon set não gera desconectado falso', () => {
  // Travel nodes 104/105 duplicados nos dois weapon sets; 106 (principal)
  // só liga através deles.
  const build = makeBuild({ level: 30 });
  build.specs[0].nodes = [100, 101, 102, 103, 104, 105, 106, 300, 301, 302];
  build.specs[0].weaponSet1 = [104, 105];
  build.specs[0].weaponSet2 = [104, 105];
  const result = validateBuild(build, 0, treeIndex, []);
  assert.ok(!result.issues.some((i) => i.code === 'disconnected-nodes'),
    JSON.stringify(result.issues));
  assert.equal(result.points.main, 4); // 101,102,103,106
  assert.equal(result.points.weaponSet1, 2);
});

test('validateBuild: desconhecidos agrupados não estouram o orçamento', () => {
  const build = makeBuild({ level: 96 });
  build.specs[0].nodes = [100, 101, 102, 103, 63579, 39207, 33518, 17045, 300, 301, 302, 303, 304];
  const result = validateBuild(build, 0, treeIndex, []);
  const unknown = result.issues.filter((i) => i.code === 'unknown-nodes');
  assert.equal(unknown.length, 1);
  assert.match(unknown[0].message, /63579, 39207, 33518, 17045/);
  assert.equal(result.points.unknown, 4);
  assert.ok(!result.issues.some((i) => i.code === 'points-over-budget'));
});


test('nearestNeighborDistances: vizinho mais proximo, mastery nao encolhe os demais', () => {
  const nodes = [
    { skill: 1, x: 0, y: 0 },
    { skill: 2, x: 100, y: 0, isNotable: true },
    { skill: 3, x: 0, y: 0, isMastery: true },
    { skill: 4, x: 1000, y: 0 },
  ];
  const d = nearestNeighborDistances(nodes);
  assert.equal(d.get('1'), 100); // mastery na mesma posicao nao conta
  assert.equal(d.get('2'), 100);
  assert.equal(d.get('4'), 900);
});

test('parsePobXml: campanha e resistencias finais do proprio codigo', () => {
  const xml = `<PathOfBuilding2>
    <Build className="Druid" ascendClassName="Shaman" level="93">
      <PlayerStat stat="FireResist" value="77"/>
      <PlayerStat stat="FireResistOverCap" value="23"/>
      <PlayerStat stat="ChaosResist" value="64"/>
    </Build>
    <Config activeConfigSet="1">
      <ConfigSet id="1" title="Default">
        <Input name="questAct 4Halls Of The DeadNgamahu's Test" string="+5% to Fire Resistance"/>
        <Input name="questInterlude 2QimahSeven Pillars" string="+5% to all Elemental Resistances"/>
      </ConfigSet>
      <ConfigSet id="2" title="Outro">
        <Input name="questAct 4Halls Of The DeadTasalio's Test" string="+5% to Cold Resistance"/>
      </ConfigSet>
    </Config>
    <Tree><Spec title="A" nodes="1"/></Tree>
  </PathOfBuilding2>`;
  const build = parsePobXml(xml);
  // So o config ativo conta; o outro conjunto nao entra.
  assert.deepEqual(build.campaignResistances, { fire: 10, cold: 5, lightning: 5, chaos: 0 });
  assert.deepEqual(build.playerResistances.fire, { effective: 77, total: 100, overCap: 23 });
  assert.deepEqual(build.playerResistances.chaos, { effective: 64, total: 64, overCap: 0 });
  assert.equal(build.characterName, null);
});

test('parsePobXml: nome do personagem quando o codigo traz', () => {
  const xml = `<PathOfBuilding2>
    <Build className="Witch" ascendClassName="Infernalist" level="88" characterName="DemonMagos"></Build>
    <Config activeConfigSet="1"><ConfigSet id="1">
      <Input name="questAct 1ClearfellBeira of the Rotten Pack" string="+10% to Cold Resistance"/>
      <Input name="questAct 4Halls Of The DeadNgamahu's Test" string="+5% to Fire Resistance"/>
    </ConfigSet></Config>
    <Tree><Spec title="A" nodes="1"/></Tree>
  </PathOfBuilding2>`;
  const build = parsePobXml(xml);
  assert.equal(build.characterName, 'DemonMagos');
});
