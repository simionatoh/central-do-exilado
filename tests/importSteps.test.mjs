// Importacao em etapas do Meu equipamento (beta.5): passo 1 le nome
// e liga do endereco do link do poe.ninja sem buscar a pagina; passo 2
// aceita codigo e links diretos, incluindo poe2db e pob.codes.
// Rodar: node tests/importSteps.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  detectImportSource, parseCharacterLink, leagueNameFromSlug,
} from '../src/importSources.mjs';
import { gearFromBuildItems, gearTitle } from '../src/myGearLogic.mjs';

const require = createRequire(import.meta.url);
const { shareLinkRawUrls } = require('../electron/builds.js');
const myGearSource = readFileSync(new URL('../src/MyGearTab.jsx', import.meta.url), 'utf8');

test('passo 1: formato builds le nome (ultimo segmento) e liga', () => {
  const parsed = parseCharacterLink(
    'https://poe.ninja/poe2/builds/conquerors-of-wraeclast/character/ArkHadraniel-1759/SimiHBruxa',
  );
  assert.equal(parsed.characterName, 'SimiHBruxa');
  assert.equal(parsed.characterLeague, 'Conquerors of Wraeclast');
  assert.equal(parsed.accountName, 'ArkHadraniel#1759');
});

test('passo 1: formato profile com e sem liga', () => {
  const withLeague = parseCharacterLink(
    'https://poe.ninja/poe2/profile/ArkHadraniel-1759/conquerors-of-wraeclast/character/SimiHBruxa',
  );
  assert.equal(withLeague.characterName, 'SimiHBruxa');
  assert.equal(withLeague.characterLeague, 'Conquerors of Wraeclast');
  const noLeague = parseCharacterLink(
    'https://poe.ninja/poe2/profile/ArkHadraniel-1759/character/SimiHBruxa',
  );
  assert.equal(noLeague.characterName, 'SimiHBruxa');
  assert.equal(noLeague.characterLeague, null);
});

test('passo 1: link invalido nao habilita (null)', () => {
  assert.equal(parseCharacterLink('https://pobb.in/abc123'), null);
  assert.equal(parseCharacterLink('https://poe.ninja/poe2/builds/conquerors-of-wraeclast'), null);
  assert.equal(parseCharacterLink('eNrtCodigoQualquer'), null);
  assert.equal(parseCharacterLink(''), null);
});

test('slug de liga vira nome por extenso', () => {
  assert.equal(leagueNameFromSlug('conquerors-of-wraeclast'), 'Conquerors of Wraeclast');
  assert.equal(leagueNameFromSlug('standard'), 'Standard');
  assert.equal(leagueNameFromSlug(''), null);
});

test('nome do passo 1 entra no titulo Equipamentos de <nome>', () => {
  const parsed = parseCharacterLink(
    'https://poe.ninja/poe2/builds/conquerors-of-wraeclast/character/ArkHadraniel-1759/SimiHBruxa',
  );
  const gear = gearFromBuildItems(
    [{ slot: 'Helmet', name: 'Cap', baseType: 'Cap', rarity: 'rare', mods: [] }],
    { characterName: parsed.characterName, className: 'Witch', ascendancyName: 'Infernalist' },
  );
  assert.match(gearTitle(gear), /SimiHBruxa/);
});

test('sem passo 1 (so codigo): titulo cai para classe/ascendencia', () => {
  const gear = gearFromBuildItems(
    [{ slot: 'Helmet', name: 'Cap', baseType: 'Cap', rarity: 'rare', mods: [] }],
    { characterName: null, className: 'Witch', ascendancyName: 'Infernalist' },
  );
  assert.doesNotMatch(gearTitle(gear), /SimiHBruxa/);
});

test('passo 2: poe2db e pob.codes sao links diretos com raw publico', () => {
  const db = detectImportSource('https://poe2db.tw/pob/abc123');
  assert.equal(db.direct, true);
  assert.equal(db.site, 'poe2db');
  assert.deepEqual(shareLinkRawUrls('https://poe2db.tw/pob/abc123').urls,
    ['https://poe2db.tw/pob/abc123/raw']);
  const codes = detectImportSource('https://pob.codes/b/h1Xd1dqfVua');
  assert.equal(codes.direct, true);
  assert.equal(codes.site, 'pobcodes');
  assert.deepEqual(shareLinkRawUrls('https://pob.codes/b/h1Xd1dqfVua').urls,
    ['https://api.pob.codes/h1Xd1dqfVua/raw']);
});

test('tela em etapas: passo 2 desabilitado ate passo 1 ou atalho', () => {
  assert.match(myGearSource, /importStep === 1 \? \(/);
  assert.match(myGearSource, /Salvar e continuar/);
  assert.match(myGearSource, /etapa 2 de 2/);
  assert.match(myGearSource, /Voltar ao passo 1/);
  assert.match(myGearSource, /Import Code for Path of Building/);
  assert.match(myGearSource, /Não tenho o link, importar só o código/);
  assert.match(myGearSource, /Personagem: \$\{charLink\.characterName\}/);
  // Nada de buscar a pagina do personagem: sem fetchCharacter nesta tela.
  assert.doesNotMatch(myGearSource, /fetchCharacter/);
});
