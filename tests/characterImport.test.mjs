// Importacao de uma colagem so: link da pagina do personagem no
// poe.ninja traz conta + nome; o app busca na GGG e converte aqui.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { detectImportSource, normalizeAccountName } from '../src/importSources.mjs';
import { buildFromGggCharacter, itemFromGgg } from '../src/characterImport.mjs';
import { gearFromBuildItems, gearTitle } from '../src/myGearLogic.mjs';

const require = createRequire(import.meta.url);
const { characterUrls, characterError } = require('../electron/builds.js');
const here = path.dirname(fileURLToPath(import.meta.url));

test('link do personagem traz conta e nome, nos dois formatos', () => {
  for (const link of [
    'https://poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa',
    'https://poe.ninja/poe2/profile/ArkHadraniel-1759/conquerors/character/SimiHBruxa',
    'https://poe.ninja/poe2/builds/conquerors-of-wraeclast/character/ArkHadraniel-1759/SimiHBruxa',
    'https://poe.ninja/poe2/profile/ArkHadraniel#1759/character/SimiHBruxa',
  ]) {
    const detected = detectImportSource(link);
    assert.equal(detected.characterName, 'SimiHBruxa', link);
    assert.equal(detected.accountName, 'ArkHadraniel#1759', link);
  }
  assert.equal(normalizeAccountName('Alguem-1234'), 'Alguem#1234');
  assert.equal(normalizeAccountName('Alguem#1234'), 'Alguem#1234');
  assert.equal(normalizeAccountName(''), null);
});

test('URLs oficiais da GGG com realm poe2 e entrada validada', () => {
  const urls = characterUrls('ArkHadraniel#1759', 'SimiHBruxa');
  assert.match(urls.items, /^https:\/\/www\.pathofexile\.com\/character-window\/get-items\?/);
  assert.match(urls.items, /accountName=ArkHadraniel%231759/);
  assert.match(urls.items, /realm=poe2/);
  assert.match(urls.items, /character=SimiHBruxa/);
  assert.match(urls.passives, /get-passive-skills/);
  assert.equal(characterUrls('conta com espaco', 'SimiHBruxa'), null);
  assert.equal(characterUrls('ArkHadraniel#1759', '../etc'), null);
  // Recusa generica nao culpa o perfil do usuario; so a resposta
  // que diz "private" afirma privacidade.
  assert.match(characterError(403), /não quer dizer que seu perfil esteja privado/);
  assert.doesNotMatch(characterError(403), /perfil parece privado/);
  assert.match(characterError(403), /código do Path of Building/);
  assert.match(characterError('private'), /perfil está privado/);
  assert.match(characterError(404), /Não encontrei/);
  assert.match(characterError(0), /conexão/);
});

// Fixture no formato documentado do character-window da GGG.
const itemsPayload = {
  character: {
    name: 'SimiHBruxa', league: 'Conquerors of Wraeclast',
    class: 'Infernalist', level: 90,
  },
  items: [
    {
      inventoryId: 'Weapon', frameType: 2, name: '<<set:MS>><<set:M>><<set:S>>Doom Song',
      typeLine: 'Attuned Wand', baseType: 'Attuned Wand',
      properties: [{ name: 'Physical Damage', values: [['10-20', 0]] }],
      requirements: [{ name: 'Level', values: [['65', 0]] }],
      implicitMods: ['+15% to Fire Resistance'],
      explicitMods: ['+40% to Cold Resistance', '+30 to maximum Life'],
      socketedItems: [{
        typeLine: 'Desert Rune', explicitMods: ['+12% to Fire Resistance'],
      }],
    },
    {
      inventoryId: 'Helm', frameType: 3, name: 'Mask of the Stitched Demon',
      typeLine: 'Fluted Bascinet',
      explicitMods: ['+20% to Lightning Resistance'],
    },
    {
      inventoryId: 'Ring', frameType: 2, name: 'Honour Grip', typeLine: 'Prismatic Ring',
      implicitMods: ['+10% to all Elemental Resistances'],
      explicitMods: ['+10% to all Elemental Resistances'],
    },
    { inventoryId: 'Flask', x: 0, frameType: 1, name: '', typeLine: 'Seething Life Flask' },
    { inventoryId: 'Charm', x: 1, frameType: 1, name: '', typeLine: 'Thawing Charm' },
    // Mochila e gema solta nao sao peca equipada: ficam fora.
    { inventoryId: 'MainInventory', frameType: 5, name: '', typeLine: 'Chaos Orb' },
  ],
};
const passivesPayload = {
  hashes: [12345, 67890],
  items: [{
    inventoryId: 'PassiveJewels', frameType: 2, name: 'Grim Eye',
    typeLine: 'Sapphire', explicitMods: ['+8% to Cold Resistance'],
  }],
};

test('conversao do JSON da GGG para o formato interno, com nome', () => {
  const build = buildFromGggCharacter(itemsPayload, passivesPayload);
  assert.equal(build.characterName, 'SimiHBruxa');
  assert.equal(build.level, 90);
  assert.equal(build.ascendancyName, 'Infernalist');
  assert.deepEqual(build.specNodes, [12345, 67890]);
  const bySlot = Object.fromEntries(build.items.map((i) => [i.slot, i]));
  assert.equal(bySlot['Weapon 1'].name, 'Doom Song');
  assert.equal(bySlot['Weapon 1'].baseType, 'Attuned Wand');
  assert.equal(bySlot['Weapon 1'].rarity, 'rare');
  assert.deepEqual(bySlot['Weapon 1'].runeMods, ['+12% to Fire Resistance']);
  assert.equal(bySlot.Helmet.rarity, 'unique');
  assert.equal(bySlot['Ring 1'].name, 'Honour Grip');
  assert.equal(bySlot['Flask 1'].baseType, 'Seething Life Flask');
  assert.equal(bySlot['Charm 2'].baseType, 'Thawing Charm');
  assert.equal(bySlot.Jewel.name, 'Grim Eye');
  assert.equal(build.items.length, 6);

  const gear = gearFromBuildItems(build.items, {
    characterName: build.characterName, level: build.level,
    ascendancyName: build.ascendancyName, specNodes: build.specNodes,
  });
  assert.equal(gearTitle(gear), 'Equipamentos de SimiHBruxa');
  assert.equal(gear.items.weapon1.name, 'Doom Song');
  assert.equal(gear.jewels.length, 1);
});

test('item desconhecido nao some e mochila fica fora', () => {
  assert.equal(itemFromGgg({ inventoryId: 'MainInventory', typeLine: 'Chaos Orb' }), null);
  const extra = itemFromGgg({ inventoryId: 'Relic', frameType: 2, name: 'X', typeLine: 'Relic' });
  assert.equal(extra.slot, 'Relic');
  const empty = buildFromGggCharacter(null, null);
  assert.deepEqual(empty.items, []);
  assert.equal(empty.characterName, null);
});

test('tela apresenta uma colagem so, sem fluxo link + codigo', () => {
  const tab = fs.readFileSync(path.join(here, '..', 'src', 'MyGearTab.jsx'), 'utf8');
  assert.match(tab, /Cole o link do seu personagem no poe\.ninja e pronto/);
  assert.match(tab, /fetchCharacter/);
  // Nome do link fica guardado mesmo se a busca for recusada.
  assert.match(tab, /rememberPendingCharacterName\(detected\)/);
  assert.match(tab, /já ficou guardado: colando o código aqui, ele entra com o nome/);
  assert.match(tab, /isCharacterLink\(text\.trim\(\)\)/);
  assert.doesNotMatch(tab, /cole primeiro o link/);
  assert.doesNotMatch(tab, /sem importar de novo/);
  assert.doesNotMatch(tab, /reconhece o nome dele e preenche sozinho quando o código entrar/);
});
