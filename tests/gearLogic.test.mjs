import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseItemText, gearView, skillGroups, slimGearCatalog, itemIconPath, gemInfo, cleanGameText,
  missingGearNote, dedupeAffixes,
} from '../src/gearLogic.mjs';
import { parsePobXml } from '../src/buildLogic.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const RARE = `Rarity: RARE
Grim Curtain
Conjurer Mantle
Armour: 1167
Energy Shield: 331
Unique ID: abc123
Item Level: 77
Quality: 20
Sockets: S S
LevelReq: 70
Implicits: 1
{enchant}+31 to maximum Life
+22 to Spirit
+29% to Fire Resistance
Corrupted
\t\t\t<ModRange id="1" range="0.5"/>`;

test('parseItemText: raridade, base, propriedades, requisitos, implicits e mods', () => {
  const item = parseItemText(RARE, 'Body Armour');
  assert.equal(item.rarity, 'rare');
  assert.equal(item.name, 'Grim Curtain');
  assert.equal(item.baseType, 'Conjurer Mantle');
  assert.ok(item.properties.includes('Armour: 1167'));
  assert.ok(item.properties.includes('Quality: 20'));
  assert.deepEqual(item.requirements, ['Requires Level 70']);
  assert.deepEqual(item.implicits, ['+31 to maximum Life']);
  assert.deepEqual(item.mods, ['+22 to Spirit', '+29% to Fire Resistance']);
});

test('parseItemText: frasco unico sem linha de base nao vira Unique ID', () => {
  const item = parseItemText(`Rarity: UNIQUE
Lavianga's Spirits
Gargantuan Mana Flask
Unique ID: abc
Item Level: 60
Implicits: 0
Recovers Mana`, 'Flask 2');
  assert.equal(item.baseType, 'Gargantuan Mana Flask');
  const noBase = parseItemText(`Rarity: UNIQUE
Substantial Ultimate Life Flask of the Sylvan
Unique ID: abc
Item Level: 60
Implicits: 0
Recovers Life`, 'Flask 1');
  assert.equal(noBase.baseType, noBase.name);
});

test('gearView: grade posicional com vazios, joias separadas e swap', () => {
  const { slots, jewels, extras } = gearView([
    { slot: 'Weapon 1', text: 'Rarity: UNIQUE\nFury of the King\nAshbark Talisman\nImplicits: 0\nAdds Fire Damage' },
    { slot: 'Weapon 1 Swap', text: 'Rarity: RARE\nSwap Spear\nIronhead Spear\nImplicits: 0\n+10 to Life' },
    { slot: 'Jewel 1', text: 'Rarity: RARE\nHypnotic Eye\nSapphire\nImplicits: 0\n+10 to Life' },
    { slot: 'Passive Tree Jewel 2', text: 'Rarity: MAGIC\nRuby\nRuby\nImplicits: 0\n+5 to Strength' },
    { slot: 'Mystery', text: 'Rarity: NORMAL\nOdd Trinket\nOdd Trinket\nImplicits: 0' },
  ]);
  assert.equal(slots.find((s) => s.id === 'weapon1').item.name, 'Fury of the King');
  assert.equal(slots.find((s) => s.id === 'weapon1swap').item.name, 'Swap Spear');
  assert.equal(slots.find((s) => s.id === 'helmet').item, null);
  assert.equal(jewels.length, 2);
  assert.equal(extras.length, 1);
  assert.equal(extras[0].slot, 'Mystery');
});

test('layout posicional estilo poe.ninja: areas, seletor I/II e Base Jewels', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const jsx = readFileSync(new URL('../src/GearPanel.jsx', import.meta.url), 'utf8');
  const myGear = readFileSync(new URL('../src/MyGearTab.jsx', import.meta.url), 'utf8');
  // Celulas quadradas na proporcao do inventario: arma 2x3 em retrato,
  // elmo 2x2, amuleto/aneis 1x1 ao lado, armadura 2x3, luvas/botas 2x2,
  // cinto 2x1, frascos/patuas quadradinhos embaixo. Nada de slot largo
  // com item miniatura: coluna e linha usam a mesma celula.
  assert.match(css, /"weapon1 weapon1 \. helmet helmet amulet weapon2 weapon2"/);
  assert.match(css, /"weapon1 weapon1 ring1 body body ring2 weapon2 weapon2"/);
  assert.match(css, /"gloves gloves \. body body \. boots boots"/);
  assert.match(css, /"\. \. \. belt belt \. \. \."/);
  assert.match(css, /"\. flask1 charm1 charm2 charm3 flask2 \. \."/);
  // Fileira de frascos/patuas centrada: 5 quadradinhos em 8 colunas
  // pendem meia celula para a esquerda; o deslocamento de meia celula
  // (mais meio gap de 6px) centra a fileira em qualquer largura.
  assert.match(css, /\.gear-slot-flask1, \.gear-slot-charm1, \.gear-slot-charm2,\s*\.gear-slot-charm3, \.gear-slot-flask2 \{\s*transform: translateX\(calc\(\(var\(--gear-cell\) \+ 6px\) \/ 2\)\);/);
  assert.match(css, /grid-template-columns: repeat\(8, var\(--gear-cell\)\)/);
  assert.match(css, /grid-auto-rows: var\(--gear-cell\)/);
  assert.match(css, /--gear-cell: min\(60px, calc\(\(100cqw - 42px\) \/ 8\)\)/);
  assert.match(css, /\.gear-grid-wrap \{ container-type: inline-size; max-width: 560px; margin: 0 auto; \}/);
  assert.doesNotMatch(css, /\.gear-grid \{[^}]*max-width: 760px/);
  // Imagem preenche o slot; fallback sem letra gigante.
  assert.match(css, /\.gear-slot \.gear-img \{ width: 100%; height: 100%; object-fit: contain; \}/);
  assert.match(jsx, /gear-fallback/);
  // Fallback sem diamante generico: so a inicial discreta.
  assert.doesNotMatch(jsx, /M12 3 L20 9/);
  // Mesma grade compacta nos dois lugares.
  assert.match(jsx, /gear-grid-wrap/);
  assert.match(myGear, /gear-grid-wrap/);
  // Slot so com imagem: nome nao fica no slot, tooltip mostra tudo.
  assert.doesNotMatch(jsx, /gear-item-name/);
  assert.match(jsx, /<ItemTooltip item=\{item\} \/>/);
  // Seletores I/II de weapon set e fileira de joias.
  assert.match(jsx, /gear-weaponset/);
  assert.match(jsx, /set === 1 \? 'I' : 'II'/);
  assert.match(jsx, /Joias da Árvore/);
});

test('skillGroups: principal + suportes detalhados e formato antigo', () => {
  const groups = skillGroups([
    {
      name: 'Entangle', slot: 'Weapon 1',
      gems: [
        { name: 'Entangle', isSupport: false, level: 20, quality: 20 },
        { name: 'Concentrated Effect', isSupport: true, level: 5, quality: null },
      ],
    },
    { name: 'Maul', supports: ['Rage III'], slot: '' },
  ]);
  assert.equal(groups[0].main.level, 20);
  assert.equal(groups[0].supports[0].name, 'Concentrated Effect');
  assert.equal(groups[1].supports[0].name, 'Rage III');
});

test('parsePobXml: gemas com nivel/qualidade e itens completos', () => {
  const xml = `<PathOfBuilding><Build level="90" className="Witch" ascendClassName="Infernalist"/>
    <Tree><Spec title="t" nodes="1"/></Tree>
    <Skills><SkillSet><Skill slot="Weapon 1">
      <Gem nameSpec="Entangle" gemId="Metadata/Items/Gem/SkillGemEntangle" level="20" quality="20"/>
      <Gem nameSpec="Concentrated Effect" gemId="Metadata/Items/Gems/SupportGemConcentratedEffect" level="5" quality="0"/>
    </Skill></SkillSet></Skills>
    <Items><Item id="1">${RARE}</Item>
    <ItemSet><Slot name="Body Armour" itemId="1"/></ItemSet></Items></PathOfBuilding>`;
  const build = parsePobXml(xml);
  assert.equal(build.skills[0].gems[0].level, 20);
  assert.equal(build.skills[0].gems[1].isSupport, true);
  assert.equal(build.items[0].rarity, 'rare');
  assert.ok(build.items[0].mods.includes('+22 to Spirit'));
});

test('slimGearCatalog + lookup de icone/descricao', () => {
  const catalog = slimGearCatalog({
    baseItems: { a: { name: 'Conjurer Mantle', release_state: 'released', visual_identity: { dds_file: 'Art/2DItems/Armours/Conjurer.dds' } } },
    uniques: { b: { name: 'Fury of the King', visual_identity: { dds_file: 'Art/2DItems/Uniques/Fury.dds' } } },
    skillGems: {
      c: {
        base_item: { display_name: 'Entangle' }, icon_dds_file: 'Art/2DArt/SkillIcons/4k/DruidEntangle.dds',
        grants_skills: ['EntanglePlayer'], color: 'w', gem_type: 'active',
      },
    },
    skills: { EntanglePlayer: { active_skill: { description: 'Conjures [Slow|Slowing] vines.', types: ['Spell'] } } },
  });
  assert.equal(itemIconPath({ rarity: 'rare', name: 'Grim Curtain', baseType: 'Conjurer Mantle' }, catalog),
    'Art/2DItems/Armours/Conjurer.png');
  assert.equal(itemIconPath({ rarity: 'unique', name: 'Fury of the King', baseType: 'Ashbark Talisman' }, catalog),
    'Art/2DItems/Uniques/Fury.png');
  assert.equal(gemInfo('Entangle', catalog).description, 'Conjures Slowing vines.');
  assert.equal(cleanGameText('[Glory] e [Fire|fogo]'), 'Glory e fogo');
});

test('itemIconPath: frasco/patua magico salvo sem base separada acha a imagem', () => {
  // Capturado com F8 antes de o catalogo carregar: baseType = nome
  // inteiro do item magico. A base contida no nome resolve a imagem,
  // retroativo, sem recapturar (era o D/S/L/B do print).
  const catalog = {
    items: {
      'Ultimate Life Flask': 'Art/2DItems/Flasks/Basetypes/FlaskLife09.png',
      'Thawing Charm': 'Art/2DItems/Charms/Basetypes/ThawingCharm.png',
      'Ruby Charm': 'Art/2DItems/Charms/Basetypes/RubyCharm.png',
      Ruby: 'Art/2DItems/Jewels/Ruby.png',
      'Gold Ring': 'Art/2DItems/Rings/GoldRing.png',
    },
    uniques: {},
    gems: {},
  };
  assert.equal(itemIconPath({
    rarity: 'magic',
    name: 'Deadly Ultimate Life Flask of the Sylvan',
    baseType: 'Deadly Ultimate Life Flask of the Sylvan',
  }, catalog), 'Art/2DItems/Flasks/Basetypes/FlaskLife09.png');
  assert.equal(itemIconPath({
    rarity: 'magic', name: 'Staunching Thawing Charm of Staunching',
    baseType: 'Staunching Thawing Charm of Staunching',
  }, catalog), 'Art/2DItems/Charms/Basetypes/ThawingCharm.png');
  // Base mais longa vence: Ruby Charm, nao a joia Ruby.
  assert.equal(itemIconPath({
    rarity: 'magic', name: 'Lucky Ruby Charm', baseType: 'Lucky Ruby Charm',
  }, catalog), 'Art/2DItems/Charms/Basetypes/RubyCharm.png');
  // Base exata continua mandando (anel raro chamado Ruby nao vira joia).
  assert.equal(itemIconPath({
    rarity: 'rare', name: 'Ruby Loop', baseType: 'Gold Ring',
  }, catalog), 'Art/2DItems/Rings/GoldRing.png');
  // Sem base no nome, continua sem imagem (fallback discreto).
  assert.equal(itemIconPath({
    rarity: 'magic', name: 'Mystery Trinket', baseType: 'Mystery Trinket',
  }, catalog), null);
});

test('sub-abas Arvore/Habilidades e Equipamentos e botao Inicio', () => {
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  const gear = fs.readFileSync(path.join(root, 'src/GearPanel.jsx'), 'utf8');
  assert.match(jsx, /role="tablist"/);
  assert.match(jsx, /\{t\('Árvore', 'Tree'\)\}/);
  assert.match(jsx, /\{t\('Habilidades e Equipamentos', 'Skills and Equipment'\)\}/);
  assert.match(jsx, /<GearPanel/);
  assert.doesNotMatch(jsx, /Voltar ao modo iniciante/);
  assert.match(jsx, /\{t\('Início', 'Start'\)\}/);
  // Lista de texto antiga substituida pela sub-aba visual.
  assert.doesNotMatch(jsx, /Equipamentos da build/);
  assert.match(gear, /gear-grid/);
  assert.match(gear, /role="tooltip"/);
  // Principio: so aparece o que agrega — sub-aba so com itens/gemas reais,
  // secoes vazias somem, sem swap nao ha botao II, painel vazio nao renderiza.
  assert.match(jsx, /\{hasGearContent && \(\s*<div className="build-subtabs"/);
  assert.match(jsx, /const effectiveSubTab = subTab === 'gear' && hasGearContent/);
  assert.doesNotMatch(jsx, /guidePanel\.phaseSkills\.skills \|\| \[\]\)\.map/);
  assert.match(gear, /if \(!hasItems && !hasSkills\) return null;/);
  assert.match(gear, /\{hasItems && \(/);
  assert.match(gear, /\{hasSkills && groups\.length > 0 && \(/);
  assert.match(gear, /\{hasSwap && \(\s*<div className="gear-weaponset"/);
  assert.doesNotMatch(gear, /disabled=\{set === 2 && !hasSwap\}/);
  assert.doesNotMatch(gear, /Nenhuma build com skills/);
  assert.doesNotMatch(gear, /não traz skills no código/);
});

test('missingGearNote: explica discreto o que a build nao trouxe', () => {
  // Importada sem itens nem gemas: explica a aba que nao aparece e o caminho.
  const semNada = missingGearNote({ items: [], skills: [] }, 'imported');
  assert.match(semNada, /veio sem informações de itens e gemas/);
  assert.match(semNada, /aba Habilidades e Equipamentos não aparece/);
  assert.match(semNada, /código completo/);
  // Referencia com codigo sem gear: mesma ideia, sem prometer importacao.
  const ref = missingGearNote({ items: [], skills: [] }, 'reference');
  assert.match(ref, /build de referência veio sem informações/);
  // Parcial: diz o que veio e o que nao veio.
  assert.match(missingGearNote({ items: [{}], skills: [] }), /com os itens, mas sem as gemas/);
  assert.match(missingGearNote({ items: [], skills: [{}] }), /com as gemas de habilidade, mas sem os itens/);
  // Completa: nenhuma nota. Sem build: nenhuma nota.
  assert.equal(missingGearNote({ items: [{}], skills: [{}] }), null);
  assert.equal(missingGearNote(null), null);
  // Nota discreta renderizada no resumo e dentro da sub-aba parcial,
  // sem banner de alerta.
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  const gear = fs.readFileSync(path.join(root, 'src/GearPanel.jsx'), 'utf8');
  assert.match(jsx, /\{gearNote && <p className="build-missing-note">\{gearNote\}<\/p>\}/);
  assert.match(gear, /missingGearNote\(build\)/);
  assert.match(gear, /build-missing-note/);
});

test('anel prismatico: implicito igual ao explicito aparece uma vez (x2), runa separada', () => {
  const ring = parseItemText(`Rarity: RARE
Honour Grip
Prismatic Ring
Item Level: 81
LevelReq: 56
Implicits: 1
+10% to all Elemental Resistances
Adds 11 to 26 Physical Damage to Attacks
+134 to maximum Life
+10% to all Elemental Resistances
+38% to Fire Resistance`, 'Ring 1');
  const affixes = dedupeAffixes(ring);
  assert.deepEqual(affixes.map((a) => [a.line, a.count]), [
    ['+10% to all Elemental Resistances', 2],
    ['Adds 11 to 26 Physical Damage to Attacks', 1],
    ['+134 to maximum Life', 1],
    ['+38% to Fire Resistance', 1],
  ]);
  const boots = parseItemText(`Rarity: RARE
Victory Pace
Cryptic Leggings
Sockets: S
Rune: Greater Storm Rune
Implicits: 2
{enchant}{rune}Bonded: +20 to maximum Life
{enchant}{rune}+18% to Lightning Resistance
30% increased Movement Speed`, 'Boots');
  assert.deepEqual(boots.runeMods, ['Bonded: +20 to maximum Life', '+18% to Lightning Resistance']);
  assert.deepEqual(boots.implicits, []);
  assert.deepEqual(boots.mods, ['30% increased Movement Speed']);
});

test('itemIconPath: peca capturada em portugues casa com catalogo em ingles', () => {
  const catalog = {
    items: {
      'Alpha Talisman': 'Art/talisman.png',
      'Colossal Life Flask': 'Art/flask.png',
      'Twilight Diadem': 'Art/diadem.png',
    },
    uniques: {},
  };
  // Nome/base em portugues do cliente.
  assert.equal(itemIconPath(
    { rarity: 'rare', name: 'Garra do Abismo', baseType: 'Talismã Alfa' }, catalog),
  'Art/talisman.png');
  // Magico com base portuguesa grudada no nome (retroativo).
  assert.equal(itemIconPath(
    { rarity: 'magic', name: 'Frasco de Vida Colossal do Urso', baseType: 'Frasco de Vida Colossal do Urso' }, catalog),
  'Art/flask.png');
  // Icone guardado na captura manda mesmo sem catalogo.
  assert.equal(itemIconPath(
    { rarity: 'rare', name: 'X', baseType: 'Y', iconPath: 'Art/guardado.png' }, null),
  'Art/guardado.png');
});
