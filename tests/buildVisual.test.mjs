// Visual da arvore: no inicial por classe e ligacoes retas de no a no.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  indexTree, isAscendancyBridge, displayNodeName, classArtInfo,
} from '../src/buildLogic.mjs';

const require = createRequire(import.meta.url);
const { slimTree, isOutdatedTreeCache, CLASS_ART } = require('../electron/builds.js');

// Classes na ordem do data.json oficial e os 6 inicios compartilhados.
const CLASS_NAMES = [
  'Marauder', 'Witch', 'Ranger', 'Duelist', 'Shadow', 'Templar',
  'Warrior', 'Sorceress', 'Huntress', 'Mercenary', 'Monk', 'Druid',
];
const STARTS = [
  { skill: 1, name: 'MARAUDER', classStartIndex: [0, 6], x: -1271, y: 733 },
  { skill: 2, name: 'WITCH', classStartIndex: [1, 7], x: 0, y: -1490 },
  { skill: 3, name: 'RANGER', classStartIndex: [2, 8], x: 1274, y: 735 },
  { skill: 4, name: 'DUELIST', classStartIndex: [3, 9], x: 0, y: 1469 },
  { skill: 5, name: 'SIX', classStartIndex: [4, 10], x: 1270, y: -728 },
  { skill: 6, name: 'TEMPLAR', classStartIndex: [5, 11], x: -1245, y: -728 },
];

function syntheticTree() {
  const classes = CLASS_NAMES.map((name) => ({
    name,
    image: `Art/2DArt/BaseClassIllustrations/${name}BaseIllustration.png`,
    ascendancies: name === 'Druid'
      ? [{ id: 'Druid1', name: 'Oracle' }, { id: 'Druid2', name: 'Shaman' }, { id: 'Druid3', name: null }]
      : name === 'Witch'
        ? [
          { id: 'Witch1', name: 'Infernalist' }, { id: 'Witch2', name: 'Blood Mage' },
          { id: 'Witch3', name: 'Lich' }, { id: 'Witch3b', name: 'Abyssal Lich' },
        ]
        : [],
  }));
  const nodes = {};
  for (const start of STARTS) {
    nodes[start.skill] = {
      ...start, stats: [], out: [], in: [], group: 900 + start.skill,
      orbit: 0, orbitIndex: 0, icon: 'Art/2DArt/SkillIcons/passives/blank.png',
    };
  }
  // Cluster: grupo 10 em (1000, 0), orbita 2 (raio 164) e orbita 3 (334).
  nodes[10] = {
    skill: 10, name: 'A', stats: [], x: 1164, y: 0, out: [11, 12], in: [],
    group: 10, orbit: 2, orbitIndex: 0, icon: 'Art/a.png',
  };
  nodes[11] = {
    skill: 11, name: 'B', stats: [], x: 1000, y: 164, out: [], in: [10],
    group: 10, orbit: 2, orbitIndex: 3, icon: 'Art/b.png', isNotable: true,
  };
  nodes[12] = {
    skill: 12, name: 'C', stats: [], x: 1334, y: 0, out: [13], in: [10],
    group: 10, orbit: 3, orbitIndex: 0, icon: 'Art/c.png',
  };
  nodes[13] = {
    skill: 13, name: 'D', stats: [], x: 2400, y: 900, out: [], in: [12],
    group: 20, orbit: 2, orbitIndex: 1, icon: 'Art/d.png', isKeystone: true,
  };
  return {
    classes, nodes,
    groups: { 10: { x: 1000, y: 0, orbits: [2, 3] }, 20: { x: 2400, y: 736, orbits: [2] } },
    min_x: -3000, max_x: 3000, min_y: -3000, max_y: 3000,
  };
}

test('no inicial mostra a classe do jogador, nunca a classe gemea', () => {
  const index = indexTree(syntheticTree());
  const expectedStart = {
    Marauder: 1, Warrior: 1, Witch: 2, Sorceress: 2, Ranger: 3, Huntress: 3,
    Duelist: 4, Mercenary: 4, Shadow: 5, Monk: 5, Templar: 6, Druid: 6,
  };
  for (const className of CLASS_NAMES) {
    const startId = index.classStartByName.get(className);
    assert.equal(startId, expectedStart[className], className);
    const node = index.nodesById.get(startId);
    assert.equal(
      displayNodeName(node, { className, classStartId: startId }),
      className,
      `${className} nao pode aparecer como ${node.name}`,
    );
  }
  // Caso do bug: build de Druida no inicio compartilhado "TEMPLAR".
  const templarNode = index.nodesById.get(6);
  assert.equal(templarNode.name, 'TEMPLAR');
  assert.equal(displayNodeName(templarNode, { className: 'Druid', classStartId: 6 }), 'Druid');
  // Inicio de outra classe: sem rotulo confuso.
  assert.equal(
    displayNodeName(templarNode, { className: 'Warrior', classStartId: 1 }),
    'Início de outra classe',
  );
});

test('ligacoes retas: so a ponte classe-ascendencia nao desenha', () => {
  const ascStart = { skill: 99, ascendancyId: 'Druid2', isAscendancyStart: true, x: 0, y: 900 };
  const classStart = { skill: 6, classStartIndex: [5, 11], x: -1245, y: -728 };
  const ascNode = { skill: 100, ascendancyId: 'Druid2', x: 100, y: 800 };
  const mainNode = { skill: 10, x: 1164, y: 0 };
  assert.equal(isAscendancyBridge(ascStart, classStart), true, 'diagonal cruzando a imagem fora');
  assert.equal(isAscendancyBridge(classStart, ascStart), true);
  assert.equal(isAscendancyBridge(ascStart, ascNode), false, 'dentro da ascendencia desenha reto');
  assert.equal(isAscendancyBridge(mainNode, classStart), false, 'arvore principal desenha reto');
  // Fiacao: canvas so risca reto, sem arco/curva.
  const fs = require('node:fs');
  const jsx = fs.readFileSync(new URL('../src/BuildValidatorTab.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /ctx\.lineTo\(proj\.x\(b\.x\), proj\.y\(b\.y\)\)/);
  assert.doesNotMatch(jsx, /bezierCurveTo|quadraticCurveTo/);
  assert.match(jsx, /isAscendancyBridge\(a, b\)/);
});

test('slimTree preserva grupo/orbita dos nos', () => {
  const slim = slimTree(syntheticTree());
  assert.deepEqual(slim.groups['10'], { x: 1000, y: 0, orbits: [2, 3] });
  assert.equal(slim.nodes['10'].group, 10);
  assert.equal(slim.nodes['10'].orbit, 2);
  // Sem arte oficial: icone do no nao atravessa o cache/IPC.
  assert.equal(slim.nodes['10'].icon, undefined);
  const druid = slim.classes.find((c) => c.name === 'Druid');
  assert.equal(druid.ascendancies[1].name, 'Shaman');
});

test('imagem limpa: base antes de ascender, ascendencia depois', () => {
  const { classes } = syntheticTree();
  assert.deepEqual(classArtInfo(classes, 'Druid', null), {
    atlas: 'background-druid', frameKey: 'classDruid:Class0', label: 'Druid', isAscendancy: false,
  });
  assert.deepEqual(classArtInfo(classes, 'Druid', 'Shaman'), {
    atlas: 'background-druid', frameKey: 'classDruid:Class2', label: 'Shaman', isAscendancy: true,
  });
  assert.equal(classArtInfo(classes, 'Templar', null), null);
  assert.equal(CLASS_ART.Druid, 'background-druid');
  assert.equal(CLASS_ART.Templar, undefined);
});

test('layout unificado: ascendencia remapeada para o centro da arvore', async () => {
  const { unifiedTreeLayout, ASCENDANCY_CENTER_RADIUS } = await import('../src/buildLogic.mjs');
  const main = [
    { skill: 1, x: -12000, y: -12000 },
    { skill: 2, x: 12000, y: 12000 },
    { skill: 3, x: 0, y: 1500 },
  ];
  const asc = [
    { skill: 10, ascendancyId: 'Druid2', x: -20000, y: -3000, group: 5, orbit: 2 },
    { skill: 11, ascendancyId: 'Druid2', x: -18000, y: -1000, group: 5, orbit: 2 },
  ];
  const layout = unifiedTreeLayout(main, asc);
  assert.equal(layout.center.cx, 0);
  assert.equal(layout.center.cy, 0);
  assert.equal(layout.center.r, ASCENDANCY_CENTER_RADIUS);
  assert.equal(layout.nodes.length, 5);
  for (const n of layout.ascendancyNodes) {
    assert.ok(Math.hypot(n.x, n.y) < layout.center.r, 'ponto dentro do circulo');
    assert.equal(n.group, 5, 'grupo preservado'); assert.equal(n.orbit, 2);
  }
  // Originais intactos; geometria oficial preservada: mesma orientacao
  // e posicoes relativas, so escala uniforme + translacao (sem girar,
  // sem leque). O vetor entre os nos mantem direcao e sentido.
  assert.equal(asc[0].x, -20000);
  const dOrig = Math.hypot(asc[1].x - asc[0].x, asc[1].y - asc[0].y);
  const dNew = Math.hypot(
    layout.ascendancyNodes[1].x - layout.ascendancyNodes[0].x,
    layout.ascendancyNodes[1].y - layout.ascendancyNodes[0].y,
  );
  assert.ok(dNew > 0 && dNew < dOrig, 'escalado para caber no circulo');
  const dxOrig = asc[1].x - asc[0].x; const dyOrig = asc[1].y - asc[0].y;
  const dxNew = layout.ascendancyNodes[1].x - layout.ascendancyNodes[0].x;
  const dyNew = layout.ascendancyNodes[1].y - layout.ascendancyNodes[0].y;
  assert.ok(Math.abs(dxNew / dNew - dxOrig / dOrig) < 1e-9, 'angulo oficial preservado');
  assert.ok(Math.abs(dyNew / dNew - dyOrig / dOrig) < 1e-9, 'orientacao oficial preservada');
  assert.equal(Math.sign(dxNew), Math.sign(dxOrig));
  assert.equal(Math.sign(dyNew), Math.sign(dyOrig));
  // Sem ascendencia: so a principal, circulo central continua existindo.
  const base = unifiedTreeLayout(main, []);
  assert.equal(base.nodes.length, 3);
  assert.equal(base.center.r, ASCENDANCY_CENTER_RADIUS);
});

test('circulo central alinhado: inicios e coletaveis na linha, um nome so', async () => {
  const { unifiedTreeLayout } = await import('../src/buildLogic.mjs');
  // Aneis oficiais (medidos no data.json): inicios a ~1468 da origem,
  // coletaveis de ato (isFree) a ~1618, com variacao pequena entre eles.
  const main = [
    ...STARTS.map((s) => ({ ...s })),
    { skill: 20, name: 'Gemrot Skull', isFree: true, x: 586, y: 1502 },
    { skill: 21, name: 'Clan Relics', isFree: true, x: 1607, y: -149 },
    { skill: 22, name: 'Fora', x: 9000, y: 9000 },
    { skill: 23, name: 'Weapon Mastery: Ruin', isFree: true, x: 15000, y: 2000 },
  ];
  const asc = [
    { skill: 30, ascendancyId: 'Mercenary1', isAscendancyStart: true, name: 'Tactician', x: 0, y: 14000 },
    { skill: 31, ascendancyId: 'Mercenary1', x: 400, y: 14500 },
  ];
  const layout = unifiedTreeLayout(main, asc);
  // Centro no centroide dos inicios (perto da origem oficial), nao no bbox.
  assert.ok(Math.abs(layout.center.cx) < 60 && Math.abs(layout.center.cy) < 60);
  assert.ok(layout.center.r > 1400 && layout.center.r < 1550);
  for (const n of layout.nodes.filter((node) => node.classStartIndex != null)) {
    const d = Math.hypot(n.x - layout.center.cx, n.y - layout.center.cy);
    assert.ok(Math.abs(d - layout.center.r) < 0.01, `${n.name} na linha do circulo`);
  }
  assert.equal(layout.center.freeRing, layout.center.r, 'coletaveis no mesmo raio dos inicios');
  for (const n of layout.nodes.filter((node) => node.isFree && node.skill !== 23)) {
    const d = Math.hypot(n.x - layout.center.cx, n.y - layout.center.cy);
    assert.ok(Math.abs(d - layout.center.r) < 0.01, `${n.name} na linha do circulo`);
  }
  // isFree distante nao e arrastado para o circulo.
  const farFree = layout.nodes.find((node) => node.skill === 23);
  assert.equal(farFree.x, 15000); assert.equal(farFree.y, 2000);
  // Sem fusao com os inicios vizinhos: separacao angular minima real.
  const onLine = layout.nodes.filter((node) => node.classStartIndex != null || (node.isFree && node.skill !== 23));
  for (let i = 0; i < onLine.length; i += 1) {
    for (let j = i + 1; j < onLine.length; j += 1) {
      const dist = Math.hypot(onLine[i].x - onLine[j].x, onLine[i].y - onLine[j].y);
      assert.ok(dist > 100, `${onLine[i].name} e ${onLine[j].name} separados na linha (${Math.round(dist)})`);
    }
  }
  for (const n of layout.ascendancyNodes) {
    assert.ok(Math.hypot(n.x - layout.center.cx, n.y - layout.center.cy) < layout.center.r);
  }
  // Originais intactos.
  assert.equal(main[0].x, STARTS[0].x);
  // Um nome so por imagem: ascendencia mostra so a ascendencia, classe
  // base so a classe — nunca os dois juntos no centro.
  const { classes } = syntheticTree();
  classes.find((c) => c.name === 'Mercenary').ascendancies = [{ id: 'Mercenary1', name: 'Tactician' }];
  assert.equal(classArtInfo(classes, 'Mercenary', 'Tactician').label, 'Tactician');
  assert.equal(classArtInfo(classes, 'Mercenary', null).label, 'Mercenary');
});

test('coluna Voices fora do desenho; busca navega por teclado', async () => {
  const { visibleTreeNodes, isVoicesSocket, moveSearchIndex } = await import('../src/buildLogic.mjs');
  const nodesById = new Map([
    [1, { skill: 1, name: 'Normal', x: 3000, y: 0, out: [2], in: [] }],
    [2, { skill: 2, name: 'Jewel Socket', isJewelSocket: true, x: 3200, y: 0, out: [], in: [1] }],
    // Coluna solta a esquerda do centro nos dados oficiais.
    [3367, { skill: 3367, name: '[SinisterJewelSockets|Sinister] [Jewel] Socket', isJewelSocket: true, x: -1941, y: -330, out: [], in: [] }],
    [62152, { skill: 62152, name: '[SinisterJewelSockets|Sinister] [Jewel] Socket', isJewelSocket: true, x: -1936, y: 296, out: [], in: [] }],
    [9, { skill: 9, name: 'Invoker', ascendancyId: 'Monk2', isAscendancyStart: true, x: 15000, y: 0, out: [], in: [] }],
  ]);
  assert.equal(isVoicesSocket(nodesById.get(3367)), true);
  assert.equal(isVoicesSocket(nodesById.get(2)), false, 'socket normal da arvore fica');
  const { main, ascendancy } = visibleTreeNodes({ nodesById }, 'Monk2');
  assert.deepEqual(main.map((n) => n.skill), [1, 2], 'sem coluna azulada solta');
  assert.deepEqual(ascendancy.map((n) => n.skill), [9]);

  // Setas com ciclo, Enter escolhe o destacado, digitar reseta (0).
  assert.equal(moveSearchIndex(0, 1, 5), 1);
  assert.equal(moveSearchIndex(4, 1, 5), 0, 'do ultimo volta pro primeiro');
  assert.equal(moveSearchIndex(0, -1, 5), 4, 'do primeiro vai pro ultimo');
  assert.equal(moveSearchIndex(2, -1, 5), 1);
  assert.equal(moveSearchIndex(0, 1, 0), -1, 'sem resultados, sem selecao');
  const results = ['Spirit of the Bear', 'Spirit of the Owl', 'Spirit of the Wolf'];
  let idx = 0; // digitou: selecao no primeiro
  idx = moveSearchIndex(idx, 1, results.length);
  idx = moveSearchIndex(idx, 1, results.length);
  assert.equal(results[idx], 'Spirit of the Wolf', 'Enter iria para o destacado');

  // Fiacao na UI: setas/Enter/Esc, aria e destaque no hover.
  const fs = await import('node:fs');
  const jsx = fs.readFileSync(new URL('../src/BuildValidatorTab.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /onKeyDown=\{onSearchKeyDown\}/);
  assert.match(jsx, /aria-activedescendant/);
  assert.match(jsx, /aria-expanded=\{searchResults\.length > 0\}/);
  assert.match(jsx, /onMouseEnter=\{\(\) => setSearchIndex\(i\)\}/);
  assert.match(jsx, /scrollIntoView\(\{ block: 'nearest' \}\)/);
  assert.match(jsx, /setSearch\(e\.target\.value\); setSearchIndex\(0\)/);
});


test('centro: rotulo proporcional dentro do circulo', async () => {
  const { centerLabelLayout } = await import('../src/buildLogic.mjs');
  for (const rPx of [18, 41, 90, 180, 350]) {
    const layout = centerLabelLayout(rPx, 'Discípula de Varashta');
    assert.ok(layout.widthPx <= rPx * 1.05 + 0.01, `largura cabe r=${rPx}`);
    assert.ok(Math.abs(layout.yOffset) + layout.heightPx / 2 < rPx, `altura dentro r=${rPx}`);
    assert.ok(layout.fontPx <= rPx * 0.12 + 0.01, 'fonte proporcional');
  }
  const small = centerLabelLayout(41, 'Xamã');
  const big = centerLabelLayout(350, 'Xamã');
  assert.ok(small.fontPx < big.fontPx, 'zoom out encolhe junto');
});


test('cache antigo sem passiveId e vencido e nao renova via 304', () => {
  const slim = slimTree(syntheticTree());
  // syntheticTree nao traz id de texto: versao enxuta sem passiveId
  // e exatamente o cache antigo que travava a importacao do .build.
  assert.equal(isOutdatedTreeCache(slim), true);
  const novo = JSON.parse(JSON.stringify(slim));
  novo.nodes['10'].passiveId = 'strength89';
  assert.equal(isOutdatedTreeCache(novo), false);
  // Fiacao: cache vencido nao manda ETag (sem If-None-Match nao ha
  // 304 renovando a versao velha) e o ramo 304 exige cache atual.
  const fs = require('node:fs');
  const builds = fs.readFileSync(new URL('../electron/builds.js', import.meta.url), 'utf8');
  assert.match(builds, /etag: outdated \? null/);
  assert.match(builds, /res\.status === 304 && cache && !cache\.outdated/);
});
