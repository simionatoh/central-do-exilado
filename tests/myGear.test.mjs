import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MY_GEAR_HOTKEY, analyzeOwnGear, clearCompareBuild, clearLeagueGear,
  compareBuildTitle, compareGear, gearFromBuildItems, gearProgress,
  leagueGear, loadMyGear, modSignature, parseGameItemText,
  campaignChecklistResistances, itemResistanceParts, priorityLabel,
  priorityTableRows, removeGearSlot, requiredLevel, resistanceAccount,
  gearTitle, resolveCampaignResistances, setGearCharacterName, resistanceAdvice, saveCapturedItem, selfAnalysisBand, setCompareBuild,
  setGearLevel, slotCandidatesForClass,
  sumResistances, treeResistances,
} from '../src/myGearLogic.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Texto como o jogo copia com Ctrl+C (cliente em ingles).
const HELMET = `Item Class: Helmets
Rarity: Rare
Grim Visage
Twilight Diadem
--------
Quality: +20% (augmented)
Energy Shield: 245 (augmented)
--------
Requirements: Level 65, 84 Int
--------
Sockets: S
--------
Item Level: 82
--------
{ Implicit Modifier — Damage }
Minions deal 15% increased Damage
{ Prefix Modifier "Robust" (Tier: 3) — Life }
+45 to maximum Life
{ Suffix Modifier "of the Owl" (Tier: 2) — Attribute }
+28 to Intelligence
{ Suffix Modifier "of Tzteosh" (Tier: 1) — Elemental, Fire, Resistance }
+41% to Fire Resistance`;

const RING = `Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requirements: Level 60
--------
Item Level: 80
--------
{ Implicit Modifier — Elemental, Cold, Resistance }
+26% to Cold Resistance
{ Prefix Modifier "Healthy" (Tier: 2) — Life }
+62 to maximum Life`;

const PT_BELT = `Classe do Item: Cintos
Raridade: Raro
Fivela do Abismo
Cinto de Couro Pesado
--------
Requisitos: Nível 55
--------
Nível do Item: 78
--------
{ Prefix Modifier "Forte" }
+55 de Vida máxima`;

test('parseGameItemText: item real do jogo vira peca com slot, base, implicits e mods', () => {
  const parsed = parseGameItemText(HELMET);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.slotCandidates, ['helmet']);
  assert.equal(parsed.item.name, 'Grim Visage');
  assert.equal(parsed.item.baseType, 'Twilight Diadem');
  assert.equal(parsed.item.rarity, 'rare');
  assert.deepEqual(parsed.item.implicits, ['Minions deal 15% increased Damage']);
  assert.deepEqual(parsed.item.mods, [
    '+45 to maximum Life', '+28 to Intelligence', '+41% to Fire Resistance',
  ]);
  assert.ok(parsed.item.properties.some((l) => l.startsWith('Energy Shield')));
  assert.ok(parsed.item.requirements.some((l) => l.includes('Level 65')));
});

test('parseGameItemText: cliente em portugues encaixa e normaliza raridade', () => {
  const parsed = parseGameItemText(PT_BELT);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.slotCandidates, ['belt']);
  assert.equal(parsed.item.rarity, 'rare');
  assert.equal(parsed.item.baseType, 'Cinto de Couro Pesado');
});

test('parseGameItemText: texto que nao e item explica em linguagem simples', () => {
  const parsed = parseGameItemText('oi, isso nao e item');
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /Ctrl\+C/);
  const currency = parseGameItemText('Item Class: Stackable Currency\nRarity: Currency\nChaos Orb');
  assert.equal(currency.ok, false);
  assert.match(currency.error, /slot/);
});

test('encaixe por classe: arma, mao secundaria, anel, frasco, charme, joia', () => {
  assert.deepEqual(slotCandidatesForClass('Talismans'), ['weapon1']);
  assert.deepEqual(slotCandidatesForClass('Bows'), ['weapon1']);
  assert.deepEqual(slotCandidatesForClass('Shields'), ['weapon2']);
  assert.deepEqual(slotCandidatesForClass('Quivers'), ['weapon2']);
  assert.deepEqual(slotCandidatesForClass('Rings'), ['ring1', 'ring2']);
  assert.deepEqual(slotCandidatesForClass('Life Flasks'), ['flask1', 'flask2']);
  assert.deepEqual(slotCandidatesForClass('Charms'), ['charm1', 'charm2', 'charm3']);
  assert.deepEqual(slotCandidatesForClass('Jewels'), ['jewel']);
  assert.deepEqual(slotCandidatesForClass('Anéis'), ['ring1', 'ring2']);
});

test('saveCapturedItem: anel preenche o vazio, depois substitui avisando', () => {
  let state = {};
  const first = saveCapturedItem(state, 'Standard', parseGameItemText(RING));
  assert.equal(first.slotId, 'ring1');
  state = first.state;
  const second = saveCapturedItem(state, 'Standard', parseGameItemText(RING.replace('Doom Loop', 'Hate Coil')));
  assert.equal(second.slotId, 'ring2');
  state = second.state;
  const third = saveCapturedItem(state, 'Standard', parseGameItemText(RING.replace('Doom Loop', 'New Loop')));
  assert.equal(third.slotId, 'ring1');
  assert.equal(third.replaced.name, 'Doom Loop');
  assert.equal(gearProgress(leagueGear(third.state, 'Standard')).filled, 2);
});

test('persistencia isolada por liga: HC nao mistura com Standard', () => {
  let state = {};
  state = saveCapturedItem(state, 'Hardcore', parseGameItemText(HELMET)).state;
  state = saveCapturedItem(state, 'Standard', parseGameItemText(RING)).state;
  assert.equal(leagueGear(state, 'Hardcore').items.helmet.name, 'Grim Visage');
  assert.equal(leagueGear(state, 'Hardcore').items.ring1, undefined);
  assert.equal(leagueGear(state, 'Standard').items.ring1.name, 'Doom Loop');
  assert.equal(leagueGear(state, 'Standard').items.helmet, undefined);
  // ida e volta pelo JSON salvo, tolerando lixo
  const restored = loadMyGear(JSON.stringify(state));
  assert.equal(leagueGear(restored, 'Hardcore').items.helmet.baseType, 'Twilight Diadem');
  assert.deepEqual(loadMyGear('{quebrado'), {});
  assert.deepEqual(loadMyGear({ Standard: { items: { helmet: { nome: 'x' } } } }).Standard.items, {});
  // remover/limpar so mexe na liga pedida
  const removed = removeGearSlot(state, 'Hardcore', 'helmet');
  assert.equal(leagueGear(removed, 'Standard').items.ring1.name, 'Doom Loop');
  // nome antigo com sigla migra para o nome por extenso sem perder peca
  const migrated = loadMyGear(JSON.stringify({
    'HC SSF Conquerors of Wraeclast': leagueGear(state, 'Hardcore'),
  }));
  assert.equal(
    leagueGear(migrated, 'Hardcore Solo Self-Found Conquerors of Wraeclast').items.helmet.name,
    'Grim Visage',
  );
  const cleared = clearLeagueGear(state, 'Hardcore');
  assert.equal(cleared.Hardcore, undefined);
  assert.ok(cleared.Standard);
});

test('gearFromBuildItems: equipamento inteiro do PoB entra nos slots', () => {
  const gear = gearFromBuildItems([
    { slot: 'Helmet', text: 'Rarity: RARE\nBuild Helm\nTwilight Diadem\nImplicits: 0\n+78 to maximum Life' },
    { slot: 'Weapon 1', text: 'Rarity: RARE\nBuild Bow\nGemini Bow\nImplicits: 0\nAdds 10 to 20 Physical Damage' },
    { slot: 'Weapon 1 Swap', text: 'Rarity: RARE\nSwap Bow\nGemini Bow\nImplicits: 0' },
  ]);
  assert.equal(gear.items.helmet.name, 'Build Helm');
  assert.equal(gear.items.weapon1.name, 'Build Bow');
  assert.equal(gear.items.weapon1swap, undefined);
  assert.equal(gear.source, 'pob');
});

test('compareGear: mesma base, base diferente, faltando, mod faltando e valor', () => {
  let state = {};
  state = saveCapturedItem(state, 'Standard', parseGameItemText(HELMET)).state;
  state = saveCapturedItem(state, 'Standard', parseGameItemText(RING)).state;
  const buildItems = [
    { slot: 'Helmet', text: 'Rarity: RARE\nBuild Visage\nTwilight Diadem\nImplicits: 1\nMinions deal 15% increased Damage\n+78 to maximum Life\n+28 to Intelligence\n+35% to Chaos Resistance' },
    { slot: 'Ring 1', text: 'Rarity: RARE\nBuild Loop\nRuby Ring\nImplicits: 0\n+62 to maximum Life' },
    { slot: 'Boots', text: 'Rarity: RARE\nBuild Treads\nDragonscale Boots\nImplicits: 0\n30% increased Movement Speed' },
  ];
  const { rows, summary, upgrades } = compareGear(leagueGear(state, 'Standard'), buildItems);
  assert.deepEqual(summary, {
    total: 3, same: 1, different: 1, missing: 1,
    equalOrBetter: 0, similar: 2, below: 0,
  });
  const helmet = rows.find((r) => r.slotId === 'helmet');
  assert.equal(helmet.verdict, 'same');
  assert.deepEqual(helmet.valuePairs, [{ buildLine: '+78 to maximum Life', mineLine: '+45 to maximum Life' }]);
  assert.deepEqual(helmet.missingMods, ['+35% to Chaos Resistance']);
  assert.equal(rows.find((r) => r.slotId === 'ring1').verdict, 'different');
  assert.equal(rows.find((r) => r.slotId === 'boots').verdict, 'missing');
  // Escadinha: faltando corrige primeiro, parecido depois.
  assert.deepEqual(upgrades.map((r) => r.slotId), ['boots', 'helmet', 'ring1']);
  // Veredito leigo: mesma base, numero menor e um mod faltando = parecido.
  assert.equal(helmet.assessment.label, 'Parecido, números menores');
  assert.match(helmet.assessment.explanation, /mesma base, mas seus números estão mais baixos/);
  assert.match(helmet.assessment.explanation, /\+45 to maximum Life/);
  assert.equal(rows.find((r) => r.slotId === 'boots').assessment.label, 'Faltando');
});

test('modSignature: mesmo mod com valor diferente casa', () => {
  assert.equal(modSignature('+45 to maximum Life').key, modSignature('+78 to maximum Life').key);
  assert.deepEqual(modSignature('Adds 10 to 20 Physical Damage').values, [10, 20]);
});

test('fiacao: F8 no Electron, aba Meu equipamento e build ativa guardada', () => {
  const preco = fs.readFileSync(path.join(root, 'electron/preco.js'), 'utf-8');
  assert.match(preco, /globalShortcut\.register\('F8'/);
  assert.match(preco, /gear:capture-item/);
  assert.match(preco, /gear:capture-feedback/);
  const main = fs.readFileSync(path.join(root, 'electron/main.js'), 'utf-8');
  assert.match(main, /registrarCapturaEquipamento/);
  const preload = fs.readFileSync(path.join(root, 'electron/preload.js'), 'utf-8');
  assert.match(preload, /onGearCapture/);
  const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf-8');
  assert.match(app, /Meu equipamento/);
  assert.match(app, /onGearCapture/);
  assert.doesNotMatch(app, /Nenhum item cadastrado ainda/);
  const tab = fs.readFileSync(path.join(root, 'src/MyGearTab.jsx'), 'utf-8');
  assert.match(tab, /Análise da sua build/);
  assert.match(tab, /Comparar com a build da aba Builds/);
  assert.match(tab, /Próximas melhorias/);
  assert.match(tab, /Ver a conta parcela a parcela/);
  assert.match(tab, /Não temos informações sobre os pontos de resistência da campanha/);
  assert.doesNotMatch(tab, /assumindo campanha completa/);
  assert.match(tab, /assessment\.label/);
  assert.match(tab, /onPaste/);
  const validator = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf-8');
  assert.match(validator, /activeBuildGearSession/);
  assert.match(validator, /level: Number\(level\)/);
  assert.equal(MY_GEAR_HOTKEY, 'F8');
});

test('codigo PoB do poe.ninja: itens entram no Meu equipamento (await + ItemSet ativo)', async () => {
  const { deflateSync } = await import('node:zlib');
  const { decodePobCode } = await import('../src/buildLogic.mjs');
  // Formato realista do export poe.ninja/PoB: varios ItemSets, o ativo
  // nao e o primeiro, slots com swap e itemId 0 vazio.
  const xml = `<PathOfBuilding><Build level="90" className="Druid" ascendClassName="Shaman"/>
  <Tree><Spec title="Endgame" nodes="100,101"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1">
    <Skill enabled="true" slot="Weapon 1"><Gem nameSpec="Walking Calamity" gemId="Metadata/Items/Gems/SkillGemWalkingCalamity" skillId="WalkingCalamityPlayer"/></Skill>
  </SkillSet></Skills>
  <Items activeItemSet="2">
    <ItemSet id="1" title="Leveling"><Slot name="Weapon 1" itemId="1"/></ItemSet>
    <ItemSet id="2" title="Endgame">
      <Slot name="Weapon 1" itemId="2"/><Slot name="Weapon 2" itemId="3"/>
      <Slot name="Helmet" itemId="4"/><Slot name="Body Armour" itemId="5"/>
      <Slot name="Ring 1" itemId="6"/><Slot name="Ring 2" itemId="0"/>
      <Slot name="Weapon 1 Swap" itemId="7"/>
    </ItemSet>
    <Item id="1">Rarity: RARE
Old Stick
Oak Talisman</Item>
    <Item id="2">Rarity: RARE
Doom Bite
Ashbark Talisman
Item Level: 82
+78 to maximum Life</Item>
    <Item id="3">Rarity: RARE
Wall
Oak Tower Shield</Item>
    <Item id="4">Rarity: RARE
Grim Visage
Twilight Diadem
+45 to maximum Life</Item>
    <Item id="5">Rarity: UNIQUE
Cloak of Flame
Robe</Item>
    <Item id="6">Rarity: RARE
Doom Loop
Sapphire Ring</Item>
    <Item id="7">Rarity: RARE
Swap Stick
Oak Talisman</Item>
  </Items></PathOfBuilding>`;
  const code = deflateSync(Buffer.from(xml, 'utf8')).toString('base64url');
  const build = await decodePobCode(code);
  // ItemSet ativo (2), nao o de leveling; swap incluido para o Validador.
  assert.equal(build.items.length, 6);
  assert.ok(build.items.some((i) => i.name === 'Doom Bite'));
  assert.ok(!build.items.some((i) => i.name === 'Old Stick'));
  assert.ok(build.skills.length >= 1);
  const gear = gearFromBuildItems(build.items);
  assert.ok(gearProgress(gear).filled >= 4, JSON.stringify(gearProgress(gear)));
  // Regressao: decodePobCode e async; quem chama precisa de await,
  // senao build.items e undefined e o app dizia "sem itens".
  for (const file of ['src/MyGearTab.jsx', 'src/BuildValidatorTab.jsx']) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotMatch(src, /(?<!await )decodePobCode\(/, file);
  }
});

test('veredito/prioridade: igual, melhor, bem abaixo, futuro e leveling', () => {
  const gear = { items: {
    helmet: { name: 'A', baseType: 'Twilight Diadem', rarity: 'rare', implicits: [], mods: ['+78 to maximum Life', '+40% to Fire Resistance'] },
    gloves: { name: 'B', baseType: 'Bound Cuffs', rarity: 'rare', implicits: [], mods: ['+90 to maximum Life'] },
    boots: { name: 'C', baseType: 'Worn Boots', rarity: 'magic', implicits: [], mods: ['+10 to maximum Life'] },
    belt: { name: 'D', baseType: 'Heavy Belt', rarity: 'rare', implicits: [], mods: ['+40 to maximum Life'] },
  }, jewels: [] };
  const buildItems = [
    { slot: 'Helmet', text: 'Rarity: RARE\nBuild Helm\nTwilight Diadem\nImplicits: 0\n+78 to maximum Life\n+40% to Fire Resistance' },
    { slot: 'Gloves', text: 'Rarity: RARE\nBuild Gloves\nBound Cuffs\nImplicits: 0\n+60 to maximum Life' },
    { slot: 'Boots', text: 'Rarity: RARE\nBuild Boots\nDragonscale Boots\nImplicits: 0\n30% increased Movement Speed\n+70 to maximum Life\n+40% to Cold Resistance' },
    { slot: 'Belt', text: 'Rarity: RARE\nBuild Belt\nHeavy Belt\nRequires Level 80\nImplicits: 0\n+90 to maximum Life\n+40% to Lightning Resistance' },
  ];
  const { rows, upgrades } = compareGear(gear, buildItems, { level: 52 });
  const byId = Object.fromEntries(rows.map((r) => [r.slotId, r]));
  assert.equal(byId.helmet.assessment.label, 'Igual à build');
  assert.equal(byId.helmet.assessment.priority, 0);
  assert.equal(byId.gloves.assessment.label, 'Melhor que o da build');
  // Botas: faltam 2 de 3 mods, incluindo velocidade (essencial).
  assert.equal(byId.boots.assessment.label, 'Bem abaixo da build');
  assert.equal(byId.boots.assessment.essentialMissing, true);
  assert.equal(priorityLabel(byId.boots.assessment.priority), 'Corrigir primeiro');
  // Cinto da build pede nivel 80 e o jogador esta no 52: pode esperar.
  assert.equal(byId.belt.assessment.future, true);
  assert.match(byId.belt.assessment.explanation, /pede nível 80 e você está no 52/);
  assert.equal(priorityLabel(byId.belt.assessment.priority), 'Pode esperar por enquanto');
  // Escadinha ordenada: botas primeiro, cinto futuro por ultimo.
  assert.deepEqual(upgrades.map((r) => r.slotId), ['boots', 'belt']);
  assert.equal(requiredLevel({ requirements: ['Requires Level 80'] }), 80);
  assert.equal(requiredLevel({ requirements: ['Requisitos: Nível 55, 40 For'] }), 55);
});

test('resistencias: soma, cap e conselho por nivel', () => {
  const items = [
    { implicits: ['+26% to Cold Resistance'], mods: ['+41% to Fire Resistance', '+10% to all Elemental Resistances'] },
    { implicits: [], mods: ['+20% to Fire and Cold Resistances', '+35% to Chaos Resistance'] },
    { implicits: [], mods: ['+30% de Resistência a Raios'] },
  ];
  assert.deepEqual(sumResistances(items), { fire: 71, cold: 56, lightning: 40, chaos: 35 });
  assert.equal(sumResistances([{ implicits: [], mods: ['+50 to maximum Life'] }]), null);
  // Endgame com resistencia muito baixa: prioridade maxima.
  const low = resistanceAdvice(resistanceAccount({ equipment: { fire: 30, cold: 45, lightning: 50, chaos: 0 }, jewels: {}, runes: {}, tree: {}, campaign: {} }), 85);
  assert.equal(low.status, 'veryLow');
  assert.equal(low.priority, 90);
  assert.match(low.text, /precisa capar resistência/);
  // Leveling: mesma soma, tom de ir corrigindo.
  const leveling = resistanceAdvice(resistanceAccount({ equipment: { fire: 30, cold: 45, lightning: 50, chaos: 0 }, jewels: {}, runes: {}, tree: {}, campaign: {} }), 40);
  assert.ok(leveling.priority < low.priority);
  assert.match(leveling.text, /Subindo de nível/);
  // Capado e quase la.
  assert.equal(resistanceAdvice(resistanceAccount({ equipment: { fire: 80, cold: 75, lightning: 90, chaos: 20 }, jewels: {}, runes: {}, tree: {}, campaign: {} }), 85).status, 'capped');
  const close = resistanceAdvice(resistanceAccount({ equipment: { fire: 70, cold: 72, lightning: 75, chaos: 20 }, jewels: {}, runes: {}, tree: {}, campaign: {} }), 85);
  assert.equal(close.status, 'close');
  assert.match(close.text, /Faltam só 5 pontos/);
});


test('build de comparacao manual: guardada nao entra sozinha, Builds intocada', () => {
  const validatorBuild = {
    title: 'Walking Calamity Shaman', level: 52,
    items: [{ slot: 'Helmet', name: 'Xaman Helm', baseType: 'Twilight Diadem', rarity: 'rare', mods: ['+45 to maximum Life'] }],
  };
  const witchBuild = {
    className: 'Witch', ascendancyName: 'Infernalist', level: 88,
    skills: [{ name: 'Dark Consequence' }],
    items: [{ slot: 'Helmet', name: 'Bruxa Helm', baseType: 'Necrotic Crown', rarity: 'rare', mods: ['+90 to maximum Life'] }],
  };
  // Guardar a manual nao altera a build de Builds nem a torna padrao:
  // a tela comeca em analise propria e so usa apos importar/clicar.
  let state = setCompareBuild({}, 'Conquerors of Wraeclast', witchBuild, 'poe.ninja');
  const manual = state['Conquerors of Wraeclast'];
  assert.equal(manual.title, 'Witch · Infernalist · Dark Consequence');
  assert.equal(compareBuildTitle(witchBuild), manual.title);
  assert.equal(manual.level, 88);
  assert.equal(validatorBuild.title, 'Walking Calamity Shaman');
  assert.equal(validatorBuild.items[0].name, 'Xaman Helm');
  const other = { ...witchBuild, level: 90, skills: [{ name: 'Outra Skill' }] };
  state = setCompareBuild(state, 'Conquerors of Wraeclast', other, 'pobb.in');
  assert.match(state['Conquerors of Wraeclast'].title, /Outra Skill/);
  assert.equal(state.Standard, undefined);
  const before = state;
  state = setCompareBuild(state, 'Conquerors of Wraeclast', { items: [] });
  assert.equal(state, before);
  const noLevel = setCompareBuild({}, 'Standard', { ...witchBuild, level: 1 })['Standard'];
  assert.equal(noLevel.level, null);
});

test('comparar com outra build: fiacao da tela sem tocar no Validador', () => {
  const tab = fs.readFileSync(path.join(root, 'src/MyGearTab.jsx'), 'utf-8');
  assert.match(tab, /Análise da sua build/);
  assert.match(tab, /Comparar com a build da aba Builds/);
  assert.match(tab, /Comparar com outra build/);
  assert.match(tab, /Voltar para análise da sua build/);
  assert.match(tab, /Comparando com:/);
  // Padrao nao le a build de Builds: loadActiveBuildGear so e chamado
  // dentro do clique compareWithBuildsTab, nunca na montagem.
  assert.match(tab, /const \[compareSource, setCompareSource\] = useState\(session\.compareSource \|\| null\)/);
  assert.doesNotMatch(tab, /useState\(loadActiveBuildGear\)/);
  const click = tab.slice(tab.indexOf('const compareWithBuildsTab'), tab.indexOf('return (', tab.indexOf('const compareWithBuildsTab')));
  assert.match(click, /loadActiveBuildGear\(\)/);
  assert.match(click, /setCompareSource\(\{ origin: 'validator', build \}\)/);
  // Importar o proprio personagem limpa toda consulta anterior e
  // volta a analise dele com ele mesmo.
  assert.match(tab, /clearComparison\(\);\s*onImportGear\(gearFromBuildItems/);
  assert.match(tab, /myGearTabSession/);
  assert.doesNotMatch(tab, /resumeManualBuild|Comparar com a build importada nesta tela/);
  assert.doesNotMatch(tab, /loadCompareBuildsFromStorage|persistCompareBuilds/);
  assert.match(tab, /gearTitle\(gear\)/);
  assert.doesNotMatch(tab, /Suas peças —/);
  assert.match(tab, /handleComparePaste/);
  // A aba nunca escreve a build ativa do Validador.
  assert.doesNotMatch(tab, /localStorage\.setItem/);
});


test('tabela de prioridades: 3 colunas, ordenacao e resistencia', () => {
  const gear = { items: {
    boots: { name: 'C', baseType: 'Worn Boots', rarity: 'magic', implicits: [], mods: ['+10 to maximum Life', '+20% to Fire Resistance'] },
    belt: { name: 'D', baseType: 'Heavy Belt', rarity: 'rare', implicits: [], mods: ['+40 to maximum Life'] },
  }, jewels: [] };
  const buildItems = [
    { slot: 'Boots', text: 'Rarity: RARE\nBuild Boots\nDragonscale Boots\nImplicits: 0\n30% increased Movement Speed\n+70 to maximum Life\n+40% to Cold Resistance' },
    { slot: 'Belt', text: 'Rarity: RARE\nBuild Belt\nHeavy Belt\nRequires Level 80\nImplicits: 0\n+90 to maximum Life\n+40% to Lightning Resistance' },
  ];
  const comparison = compareGear(gear, buildItems, { level: 88 });
  // Padrao: mais critica primeiro (resistencia muito baixa no topo).
  const desc = priorityTableRows(comparison);
  const res = desc.find((r) => r.id === 'resistencias');
  assert.ok(res);
  assert.match(res.problem, /Resistências baixas/);
  assert.match(res.solution, /Buscar peças com resistência/);
  assert.match(res.solution, /faltam/);
  for (const row of desc) {
    assert.ok(row.problem && row.solution && row.priority > 0);
  }
  const priorities = desc.map((r) => r.priority);
  assert.deepEqual(priorities, [...priorities].sort((a, b) => b - a));
  // Invertida: menos critica primeiro, mesma linhas.
  const asc = priorityTableRows(comparison, 'asc');
  assert.deepEqual(asc.map((r) => r.id), desc.map((r) => r.id).reverse());
  // Como resolver e concreto e leigo.
  const boots = desc.find((r) => r.id === 'boots');
  assert.match(boots.solution, /Trocar por uma peça mais forte, mirando em Dragonscale Boots/);
  assert.equal(priorityLabel(boots.priority), 'Corrigir primeiro');
});

test('colar nao importa no comparar outra build; so o botao confirma', () => {
  const tab = fs.readFileSync(path.join(root, 'src/MyGearTab.jsx'), 'utf-8');
  const paste = tab.slice(tab.indexOf('const handleComparePaste'), tab.indexOf('const backToSelfAnalysis'));
  assert.match(paste, /setCompareText/);
  assert.doesNotMatch(paste, /importCompareBuild/);
  assert.match(tab, /Importar e comparar/);
  assert.match(tab, /Colar só preenche\s+o campo/);
  assert.match(tab, /análise própria sai e entra a comparação|tela passa a comparar com essa build/);
  // Enter nao importa sem clique consciente.
  assert.doesNotMatch(tab, /onKeyDown=\{\(e\) => \{ if \(e\.key === 'Enter'\) importCompareBuild/);
  // Outros campos mantem colou-importou (texto do item).
  assert.match(tab, /colar já importa/);
  // Tabela com as 3 colunas e botao de ordenacao acessivel.
  assert.match(tab, /O que resolver/);
  assert.match(tab, /Como resolver/);
  assert.match(tab, /mais crítica primeiro/);
  assert.match(tab, /aria-pressed=\{priorityAsc\}/);
});

test('resistencias: conta completa capada com arvore, runas e campanha', () => {
  // Caso do relato: equipamento sozinho parece baixo, mas arvore +
  // runas + campanha fecham o cap de 75 (caos abaixo, sem cap).
  const items = [{
    implicits: ['+10% to all Elemental Resistances'],
    runeMods: ['+18% to Lightning Resistance', 'Bonded: +10% to all Elemental Resistances'],
    mods: ['+42% to Fire Resistance', '+33% to Cold Resistance', '+20% to Lightning Resistance', '+23% to Chaos Resistance'],
  }];
  const parts = itemResistanceParts(items, [{ implicits: [], mods: ['+12% to Cold Resistance'] }]);
  assert.deepEqual(parts.runes, { fire: 10, cold: 10, lightning: 28, chaos: 0 });
  const tree = treeResistances([
    { stats: ['+12% to Fire Resistance', '+8% to all Elemental Resistances'] },
    { stats: ['+10% to Cold Resistance'] },
  ]);
  assert.deepEqual(tree, { fire: 20, cold: 18, lightning: 8, chaos: 0 });
  const campaign = campaignChecklistResistances({
    'a1-beira': true, 'a2-garukhan': true, 'a3-blackjaw': true, 'a4-tawhoa': true,
  });
  // Escolha de Halls of the Dead nao entra (sem registro da opcao).
  assert.deepEqual(campaign.totals, { fire: 10, cold: 10, lightning: 10, chaos: 0 });
  assert.deepEqual(campaign.choicesPending, ['a4-tawhoa']);
  const account = resistanceAccount({ ...parts, tree, campaign: campaign.totals });
  assert.equal(account.partial, false);
  assert.equal(account.capped, true);
  assert.ok(account.total.fire >= 75 && account.total.cold >= 75 && account.total.lightning >= 75);
  assert.equal(account.effective.fire, 75);
  assert.ok(account.overCap.fire > 0);
  assert.equal(account.total.chaos, 23);
  assert.equal(resistanceAdvice(account, 85).status, 'capped');
  // Sem dado de campanha: parcial, sem veredito fechado de "zoado".
  const partial = resistanceAccount({ ...parts, tree, campaign: null });
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.missing, ['campaign']);
  assert.equal(campaignChecklistResistances({}), null);
  assert.equal(treeResistances([]), null);
});

test('analise propria: expectativas por faixa de nivel sem build de comparacao', () => {
  assert.equal(selfAnalysisBand(49).label, 'final da campanha');
  assert.equal(selfAnalysisBand(85).resistanceFloor, 75);
  assert.equal(selfAnalysisBand(null), null);
  const gear = {
    level: 85,
    items: {
      weapon1: { name: 'Varinha Fraca', baseType: 'Driftwood Wand', itemClass: 'Wands', rarity: 'magic', properties: [], requirements: ['Requires Level 10'], implicits: [], mods: ['10% increased Spell Damage'] },
      helmet: { name: 'Capuz', baseType: 'Circlet', rarity: 'rare', properties: ['Energy Shield: 40'], requirements: ['Requires Level 30'], implicits: [], mods: ['+20 to maximum Life', '+20% to Fire Resistance'] },
      boots: { name: 'Botas', baseType: 'Boots', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+30 to maximum Life'] },
    },
    jewels: [],
  };
  const analysis = analyzeOwnGear(gear, { tree: { fire: 0, cold: 0, lightning: 0, chaos: 0 }, campaign: { fire: 0, cold: 0, lightning: 0, chaos: 0 } });
  const ids = analysis.findings.map((f) => f.id);
  assert.ok(ids.includes('resistencias-baixas'));
  assert.ok(ids.includes('defesa-baixa'));
  assert.ok(ids.includes('dano-feitico-baixo'));
  assert.ok(ids.includes('slots-vazios'));
  assert.ok(ids.includes('sem-velocidade'));
  assert.match(analysis.referenceNote, /não média de meta/);
  assert.equal(analysis.metrics.energyShield, 40);
  assert.equal(analysis.resistances.buildAccount, null);
});

test('analise propria: capada e saudavel nao inventa problema; sem nivel explica', () => {
  const strong = {
    level: 70,
    items: {
      weapon1: { name: 'Machado', baseType: 'Axe', itemClass: 'Axes', rarity: 'rare', properties: ['Physical Damage: 100-160'], requirements: [], implicits: [], mods: ['90% increased Physical Damage'] },
      helmet: { name: 'Elmo', baseType: 'Helmet', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+250 to maximum Life', '+75% to Fire Resistance', '+75% to Cold Resistance', '+75% to Lightning Resistance'] },
      body: { name: 'Peito', baseType: 'Armour', rarity: 'rare', properties: ['Energy Shield: 300'], requirements: [], implicits: [], mods: ['+100 to maximum Life'] },
      gloves: { name: 'Luvas', baseType: 'Gloves', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+80 to maximum Life'] },
      boots: { name: 'Botas', baseType: 'Boots', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['30% increased Movement Speed'] },
      belt: { name: 'Cinto', baseType: 'Belt', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+80 to maximum Life'] },
      amulet: { name: 'Amuleto', baseType: 'Amulet', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+50 to maximum Life'] },
      ring1: { name: 'Anel', baseType: 'Ring', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+50 to maximum Life'] },
      ring2: { name: 'Anel 2', baseType: 'Ring', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+50 to maximum Life'] },
    },
    jewels: [],
  };
  const analysis = analyzeOwnGear(strong, { tree: { fire: 0, cold: 0, lightning: 0, chaos: 0 }, campaign: { fire: 0, cold: 0, lightning: 0, chaos: 0 } });
  assert.ok(analysis.findings.some((f) => f.id === 'resistencias-capadas'));
  assert.ok(!analysis.findings.some((f) => f.kind === 'alert'));
  const noLevel = analyzeOwnGear({ ...strong, level: null });
  assert.equal(noLevel.band, null);
  assert.ok(noLevel.findings.some((f) => f.id === 'sem-nivel'));
  assert.match(noLevel.referenceNote, /não aplica faixa/);
});

test('nivel proprio persiste por liga e importacao guarda metadados', () => {
  let state = setGearLevel({}, 'Standard', 49);
  assert.equal(leagueGear(state, 'Standard').level, 49);
  assert.equal(leagueGear(state, 'Hardcore').level, null);
  state = loadMyGear(JSON.stringify(state));
  assert.equal(leagueGear(state, 'Standard').level, 49);
  const gear = gearFromBuildItems([
    { slot: 'Helmet', text: 'Rarity: RARE\nBuild Helm\nTwilight Diadem\nImplicits: 0\n+78 to maximum Life' },
  ], { level: 88, specNodes: [1, 2], campaignResistances: { fire: 10, cold: 0, lightning: 0, chaos: 0 } });
  assert.equal(gear.level, 88);
  assert.deepEqual(gear.specNodes, [1, 2]);
  assert.equal(gear.campaignResistances.fire, 10);
});

// --- F8 vinculado ao personagem, tags completas e icone na captura ---

test('tags de item: todas as classes equipaveis em EN e PT encaixam', () => {
  const cases = [
    ['Helmets', 'helmet'], ['Elmos', 'helmet'], ['Capacetes', 'helmet'], ['Elmo', 'helmet'],
    ['Body Armours', 'body'], ['Peitorais', 'body'], ['Armaduras', 'body'],
    ['Gloves', 'gloves'], ['Luvas', 'gloves'],
    ['Boots', 'boots'], ['Botas', 'boots'],
    ['Belts', 'belt'], ['Cintos', 'belt'],
    ['Amulets', 'amulet'], ['Amuletos', 'amulet'],
    ['Rings', 'ring1'], ['Anéis', 'ring1'], ['Aneis', 'ring1'],
    ['Bows', 'weapon1'], ['Arcos', 'weapon1'],
    ['Crossbows', 'weapon1'], ['Bestas', 'weapon1'],
    ['Wands', 'weapon1'], ['Varinhas', 'weapon1'],
    ['Sceptres', 'weapon1'], ['Cetros', 'weapon1'],
    ['Staves', 'weapon1'], ['Cajados', 'weapon1'],
    ['Talismans', 'weapon1'], ['Talismãs', 'weapon1'],
    ['Quarterstaves', 'weapon1'], ['Bastões', 'weapon1'],
    ['Spears', 'weapon1'], ['Lanças', 'weapon1'],
    ['Maces', 'weapon1'], ['Maças', 'weapon1'],
    ['One Hand Maces', 'weapon1'], ['Maças de Uma Mão', 'weapon1'],
    ['Two Hand Maces', 'weapon1'], ['Maças de Duas Mãos', 'weapon1'],
    ['Axes', 'weapon1'], ['Machados', 'weapon1'],
    ['One Hand Axes', 'weapon1'], ['Machados de Uma Mão', 'weapon1'],
    ['Two Hand Axes', 'weapon1'], ['Machados de Duas Mãos', 'weapon1'],
    ['Swords', 'weapon1'], ['Espadas', 'weapon1'],
    ['One Hand Swords', 'weapon1'], ['Espadas de Uma Mão', 'weapon1'],
    ['Two Hand Swords', 'weapon1'], ['Espadas de Duas Mãos', 'weapon1'],
    ['Daggers', 'weapon1'], ['Adagas', 'weapon1'],
    ['Claws', 'weapon1'], ['Garras', 'weapon1'],
    ['Flails', 'weapon1'], ['Manguais', 'weapon1'],
    ['Traps', 'weapon1'], ['Armadilhas', 'weapon1'], ['Armadilha', 'weapon1'],
    ['Shields', 'weapon2'], ['Escudos', 'weapon2'],
    ['Tower Shields', 'weapon2'], ['Escudos Torreões', 'weapon2'],
    ['Crest Shields', 'weapon2'], ['Escudos-brasão', 'weapon2'],
    ['Targes', 'weapon2'], ['Tarjas', 'weapon2'],
    ['Bucklers', 'weapon2'], ['Broquéis', 'weapon2'],
    ['Foci', 'weapon2'], ['Focos', 'weapon2'],
    ['Quivers', 'weapon2'], ['Aljavas', 'weapon2'],
    ['Life Flasks', 'flask1'], ['Frascos de Vida', 'flask1'],
    ['Mana Flasks', 'flask1'], ['Frascos de Mana', 'flask1'],
    ['Charms', 'charm1'], ['Patuás', 'charm1'],
    ['Jewels', 'jewel'], ['Joias', 'jewel'],
  ];
  for (const [itemClass, slot] of cases) {
    assert.equal(slotCandidatesForClass(itemClass)?.[0], slot, itemClass);
    const parsed = parseGameItemText(
      `Item Class: ${itemClass}\nRarity: Rare\nPeca Teste\nBase Teste\n--------\nItem Level: 80`);
    assert.equal(parsed.ok, true, itemClass);
  }
});

test('setup importado tem dono; F8 sem confirmar nao substitui nada', async () => {
  const { characterLabel, needsReplaceConfirmation } = await import('../src/myGearLogic.mjs');
  const gear = gearFromBuildItems(
    [{ slot: 'Helmet', text: 'Rarity: Rare\nGrim Visage\nTwilight Diadem\n--------\n+45 to maximum Life' }],
    { level: 82, className: 'Witch', ascendancyName: 'Infernalist' },
  );
  assert.equal(gear.character.source, 'importado');
  assert.match(characterLabel(gear), /Witch/);
  assert.equal(needsReplaceConfirmation(gear), true);
  const state = { Standard: gear };
  const attempt = saveCapturedItem(state, 'Standard', parseGameItemText(RING));
  assert.equal(attempt.needsConfirmation, true);
  assert.equal(attempt.state, state);
  assert.equal(leagueGear(attempt.state, 'Standard').items.helmet.name, 'Grim Visage');
  // Confirmou: setup inteiro limpo, entra so a peca capturada.
  const confirmed = saveCapturedItem(state, 'Standard', parseGameItemText(RING),
    new Date().toISOString(), { replaceSetup: true });
  const next = leagueGear(confirmed.state, 'Standard');
  assert.equal(next.items.helmet, undefined);
  assert.equal(next.items.ring1.name, 'Doom Loop');
  assert.equal(next.character.source, 'capturado');
  assert.equal(needsReplaceConfirmation(next), false);
  // Setup capturado: F8 direto, sem pop-up toda hora.
  const direct = saveCapturedItem(confirmed.state, 'Standard', parseGameItemText(HELMET));
  assert.equal(direct.slotId, 'helmet');
  assert.equal(direct.needsConfirmation, undefined);
});

test('setup antigo de codigo sem identidade vira importado protegido', async () => {
  const { needsReplaceConfirmation } = await import('../src/myGearLogic.mjs');
  const loaded = loadMyGear(JSON.stringify({
    Standard: {
      items: { helmet: { name: 'Grim Visage', baseType: 'Twilight Diadem', rarity: 'rare' } },
      jewels: [], source: 'pob',
    },
  }));
  assert.equal(leagueGear(loaded, 'Standard').character.source, 'importado');
  assert.equal(needsReplaceConfirmation(leagueGear(loaded, 'Standard')), true);
});


test('nome do personagem automatico: titulo troca ao importar outro, sem botao', () => {
  const items = [{ slot: 'Helmet', text: 'Rarity: RARE\nElmo\nTwilight Diadem\nImplicits: 0\n+78 to maximum Life' }];
  const first = gearFromBuildItems(items, { characterName: 'DemonMagos', className: 'Witch', ascendancyName: 'Infernalist', level: 88 });
  assert.equal(gearTitle(first), 'Equipamentos de DemonMagos');
  const second = gearFromBuildItems(items, { characterName: 'UrsoDoHugo', className: 'Druid', ascendancyName: 'Shaman', level: 49 });
  assert.equal(gearTitle(second), 'Equipamentos de UrsoDoHugo');
  // Sem nome na fonte: fallback classe/ascendencia, nunca inventado.
  const unnamed = gearFromBuildItems(items, { className: 'Druid', ascendancyName: 'Shaman', level: 49 });
  assert.equal(gearTitle(unnamed), 'Equipamentos de Druida · Xamã');
  assert.equal(gearTitle({ items: {}, jewels: [] }), 'Equipamentos do seu personagem');
  // Nome automatico persiste por liga junto do setup vinculado;
  // sem botao de informar nome na tela.
  const named = gearFromBuildItems(items, { characterName: 'SimiHBruxa', className: 'Witch', ascendancyName: 'Infernalist', level: 90 });
  let state = loadMyGear(JSON.stringify({ Standard: named }));
  assert.equal(gearTitle(leagueGear(state, 'Standard')), 'Equipamentos de SimiHBruxa');
  assert.equal(leagueGear(state, 'Standard').character.source, 'importado');
  const tab = fs.readFileSync(path.join(root, 'src/MyGearTab.jsx'), 'utf-8');
  assert.doesNotMatch(tab, /Informar nome|Editar nome/);
  assert.match(tab, /rememberPendingCharacterName/);
  assert.match(tab, /pendingCharacterName\(\)/);
});

test('campanha honesta: so codigo ou checklist, nada assumido', () => {
  assert.deepEqual(resolveCampaignResistances({}), { totals: null, source: null });
  const fromCode = resolveCampaignResistances({ code: { fire: 5, cold: 0, lightning: 0, chaos: 0 } });
  assert.deepEqual(fromCode.totals, { fire: 5, cold: 0, lightning: 0, chaos: 0 });
  assert.equal(fromCode.source, 'codigo');
  const fromChecklist = resolveCampaignResistances({ checklist: { fire: 10, cold: 10, lightning: 10, chaos: 0 } });
  assert.equal(fromChecklist.source, 'checklist');
  // Analise propria sem dado de campanha: parcela nao informada,
  // conta parcial e alerta fazem sentido (nada inventado).
  const gear = { level: 85, items: { helmet: { name: 'Elmo', baseType: 'Circlet', rarity: 'rare', properties: [], requirements: [], implicits: [], mods: ['+65% to Fire Resistance', '+65% to Cold Resistance', '+55% to Lightning Resistance'] } }, jewels: [] };
  const analysis = analyzeOwnGear(gear, { tree: { fire: 0, cold: 0, lightning: 0, chaos: 0 } });
  assert.equal(analysis.resistances.mineAccount.parts.campaign, undefined);
  assert.ok(analysis.resistances.mineAccount.missing.includes('campaign'));
  assert.equal(analysis.resistances.mineAccount.partial, true);
  // Com campanha no codigo importado, entra exatamente a do codigo.
  const withCode = analyzeOwnGear(
    { ...gear, campaignResistances: { fire: 10, cold: 10, lightning: 20, chaos: 0 } },
    { tree: { fire: 0, cold: 0, lightning: 0, chaos: 0 } },
  );
  assert.deepEqual(withCode.resistances.mineAccount.parts.campaign, { fire: 10, cold: 10, lightning: 20, chaos: 0 });
  assert.equal(withCode.resistances.mineAccount.capped, true);
});

test('importar personagem limpa comparacao ativa e guardada', () => {
  let state = setCompareBuild({}, 'Standard', {
    className: 'Witch', ascendancyName: 'Infernalist', level: 88,
    skills: [{ name: 'Dark Consequence' }],
    items: [{ slot: 'Helmet', name: 'Elmo', baseType: 'Circlet', rarity: 'rare', mods: [] }],
  }, 'poe.ninja');
  assert.ok(state.Standard);
  state = clearCompareBuild(state, 'Standard');
  assert.equal(state.Standard, undefined);
  // Fiacao: comparacao so da sessao (memoria); abertura do app apaga
  // o estado salvo antigo das duas abas e importar limpa tudo.
  const tab = fs.readFileSync(path.join(root, 'src/MyGearTab.jsx'), 'utf-8');
  assert.match(tab, /myGearTabSession\.current = \{/);
  assert.match(tab, /const \[compareBuilds, setCompareBuilds\] = useState\(session\.compareBuilds \|\| \{\}\)/);
  const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf-8');
  assert.match(app, /resetSessionTabs\(localStorage\)/);
});

test('resistencias finais do codigo sao o total exibido (Infernalista 90 capada)', () => {
  const items = [
    { slot: 'Helmet', name: 'Elmo', baseType: 'Circlet', rarity: 'rare', properties: [], requirements: [], implicits: [], runeMods: [], mods: ['+15% to Lightning Resistance', '+40% to Fire Resistance'] },
    { slot: 'Body Armour', name: 'Manto', baseType: 'Robe', rarity: 'rare', properties: [], requirements: [], implicits: [], runeMods: [], mods: ['+30% to Cold Resistance', '+20% to Chaos Resistance'] },
  ];
  const gear = gearFromBuildItems(items, {
    characterName: 'SimiHBruxa', className: 'Witch', ascendancyName: 'Infernalist', level: 90,
    playerResistances: {
      fire: { effective: 75, total: 75, overCap: 0 },
      cold: { effective: 75, total: 75, overCap: 0 },
      lightning: { effective: 75, total: 75, overCap: 0 },
      chaos: { effective: 39, total: 39, overCap: 0 },
    },
  });
  assert.equal(gearTitle(gear), 'Equipamentos de SimiHBruxa');
  const analysis = analyzeOwnGear(gear, {});
  const account = analysis.resistances.mineAccount;
  assert.deepEqual(account.total, { fire: 75, cold: 75, lightning: 75, chaos: 39 });
  assert.equal(account.capped, true);
  assert.equal(account.partial, false);
  assert.equal(account.finalComplete, true);
  // Parcelas continuam como explicacao, divergencia dita.
  assert.equal(account.partsTotal.lightning, 15);
  assert.equal(account.divergence.lightning, 60);
  assert.equal(analysis.resistances.advice.status, 'capped');
  assert.ok(analysis.findings.some((f) => f.id === 'resistencias-capadas'));
  assert.ok(!analysis.findings.some((f) => f.id === 'conta-parcial'));
  // Persistido e relido, continua capado.
  const loaded = leagueGear(loadMyGear(JSON.stringify({ Standard: gear })), 'Standard');
  assert.deepEqual(analyzeOwnGear(loaded, {}).resistances.mineAccount.total,
    { fire: 75, cold: 75, lightning: 75, chaos: 39 });
});

test('linha de resistencia nao quebra o valor para a linha de baixo', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf-8');
  // Coluna do valor larga e sem quebra; quem encolhe e a barra.
  assert.match(css, /\.mygear-res-value \{ flex: 0 0 300px; white-space: nowrap;/);
  assert.match(css, /\.mygear-res-track \{\n  position: relative; flex: 1 1 auto; min-width: 72px;/);
  assert.match(css, /@media \(max-width: 640px\) \{[\s\S]*?\.mygear-res-value \{ flex-basis: 252px; font-size: 12px; \}/);
  // Uma colagem so: colar o link do personagem importa tudo com
  // nome, sem segundo gesto e sem botao de digitar nome.
  const tab = fs.readFileSync(path.join(root, 'src/MyGearTab.jsx'), 'utf-8');
  assert.match(tab, /Cole o link do seu personagem no poe\.ninja e pronto/);
  assert.match(tab, /fetchCharacter\(detected\.accountName, detected\.characterName\)/);
  assert.doesNotMatch(tab, /Agora cole o código dele aqui/);
  assert.doesNotMatch(tab, /Informar nome|Editar nome/);
});

test('reset: abrindo limpo, link reconhece nome e codigo vira titulo', async () => {
  const {
    clearPendingCharacterName, detectImportSource, pendingCharacterName,
    rememberPendingCharacterName,
  } = await import('../src/importSources.mjs');
  clearPendingCharacterName();
  assert.equal(pendingCharacterName(), null);
  const detected = detectImportSource(
    'https://poe.ninja/poe2/builds/conquerors/character/ArkHadraniel-1759/SimiHBruxa',
  );
  assert.equal(rememberPendingCharacterName(detected), 'SimiHBruxa');
  // Codigo colado em seguida (sem nome nele): pendente da sessao entra.
  const gear = gearFromBuildItems(
    [{ slot: 'Helmet', name: 'Elmo', baseType: 'Circlet', rarity: 'rare', mods: [] }],
    {
      characterName: pendingCharacterName(), className: 'Witch',
      ascendancyName: 'Infernalist', level: 90,
    },
  );
  assert.equal(gearTitle(gear), 'Equipamentos de SimiHBruxa');
  clearPendingCharacterName();
  assert.equal(pendingCharacterName(), null);
});


test('colar o link depois do codigo aplica o nome sem reimportar', () => {
  const items = [{ slot: 'Helmet', name: 'Capuz', baseType: 'Capuz', rarity: 'rare', lines: [] }];
  const unnamed = gearFromBuildItems(items, {
    className: 'Witch', ascendancyName: 'Infernalist', level: 90,
  });
  // Fallback traduzido no modo portugues: Bruxa, nao Witch.
  assert.equal(gearTitle(unnamed), 'Equipamentos de Bruxa · Infernalista');
  const state = { Standard: unnamed };
  const named = setGearCharacterName(state, 'Standard', 'SimiHBruxa');
  assert.equal(gearTitle(leagueGear(named, 'Standard')), 'Equipamentos de SimiHBruxa');
  assert.equal(leagueGear(named, 'Standard').character.className, 'Witch');
  // Sem setup, nao cria equipamento do nada; nome vazio nao mexe.
  assert.deepEqual(setGearCharacterName({}, 'Standard', 'SimiHBruxa'), {});
  assert.equal(setGearCharacterName(state, 'Standard', '  '), state);
  // Uma colagem so: link do personagem importa tudo com nome.
  const tab = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'MyGearTab.jsx'), 'utf8');
  assert.match(tab, /isCharacterLink/);
  assert.match(tab, /importFromText/);
  assert.match(tab, /e\.key === 'Enter'/);
  assert.doesNotMatch(tab, /cole primeiro o link/);
});
