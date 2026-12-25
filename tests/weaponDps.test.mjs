// Alt+Q: DPS da arma a partir do texto do item copiado do jogo.
// Rodar: node tests/weaponDps.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { weaponDpsFromText } from '../src/weaponDps.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const perto = (a, b) => Math.abs(a - b) < 0.001;

test('arma fisica pura (EN): media x APS', () => {
  const r = weaponDpsFromText([
    'Item Class: Two Hand Maces',
    'Rarity: Rare',
    'Doom Crusher',
    'Oak Greathammer',
    '--------',
    'Physical Damage: 100-160 (augmented)',
    'Critical Hit Chance: 5.00%',
    'Attacks per Second: 1.10 (augmented)',
    '--------',
    '90% increased Physical Damage',
  ].join('\n'));
  assert.equal(r.ok, true);
  assert.equal(r.name, 'Doom Crusher');
  assert.equal(r.base, 'Oak Greathammer');
  assert.ok(perto(r.physicalDps, 130 * 1.10));
  assert.ok(perto(r.elementalDps, 0));
  assert.ok(perto(r.totalDps, 143));
  assert.equal(r.crit, 5);
});

test('arma elemental com dois elementos na linha combinada', () => {
  const r = weaponDpsFromText([
    'Item Class: Crossbows',
    'Rarity: Rare',
    'Blood Core',
    'Bleak Crossbow',
    '--------',
    'Physical Damage: 23-92',
    'Elemental Damage: 20-31 (fire), 2-91 (lightning)',
    'Critical Hit Chance: 5.00%',
    'Attacks per Second: 1.60',
  ].join('\n'));
  assert.equal(r.ok, true);
  assert.ok(perto(r.physicalDps, 57.5 * 1.6));
  assert.ok(perto(r.elementalDps, (25.5 + 46.5) * 1.6));
  assert.ok(perto(r.totalDps, 207.2));
});

test('um elemento so, em linha propria, com caos junto', () => {
  const r = weaponDpsFromText([
    'Item Class: Bows',
    'Rarity: Rare',
    'Storm Song',
    'Gemini Bow',
    '--------',
    'Physical Damage: 40-80',
    'Fire Damage: 30-50 (augmented)',
    'Chaos Damage: 10-20',
    'Attacks per Second: 1.45',
  ].join('\n'));
  assert.equal(r.ok, true);
  assert.ok(perto(r.physicalDps, 60 * 1.45));
  assert.ok(perto(r.elementalDps, 40 * 1.45));
  assert.ok(perto(r.chaosDps, 15 * 1.45));
  assert.ok(perto(r.totalDps, 115 * 1.45));
  assert.equal(r.crit, null);
});

test('texto em portugues, com virgula decimal', () => {
  const r = weaponDpsFromText([
    'Classe do Item: Arcos',
    'Raridade: Raro',
    'Canção da Tempestade',
    'Arco Gêmeo',
    '--------',
    'Dano Físico: 40-80 (aumentado)',
    'Dano Elemental: 30-50 (fogo), 10-30 (gelo)',
    'Chance de Acerto Crítico: 6,50%',
    'Ataques por Segundo: 1,45',
  ].join('\n'));
  assert.equal(r.ok, true);
  assert.equal(r.name, 'Canção da Tempestade');
  assert.ok(perto(r.aps, 1.45));
  assert.ok(perto(r.crit, 6.5));
  assert.ok(perto(r.physicalDps, 60 * 1.45));
  assert.ok(perto(r.elementalDps, (40 + 20) * 1.45));
  assert.ok(perto(r.totalDps, 120 * 1.45));
});

test('modificador "Adds X to Y" nao entra duas vezes', () => {
  const r = weaponDpsFromText([
    'Item Class: One Hand Axes',
    'Rarity: Rare',
    'Rune Edge',
    'War Axe',
    '--------',
    'Physical Damage: 50-90',
    'Attacks per Second: 1.30',
    '--------',
    'Adds 11 to 26 Physical Damage to Attacks',
    'Adds 5 to 15 Fire Damage to Attacks',
  ].join('\n'));
  assert.equal(r.ok, true);
  assert.ok(perto(r.physicalDps, 70 * 1.3));
  assert.ok(perto(r.elementalDps, 0));
});

test('item que nao e arma: recado honesto, sem numero', () => {
  const r = weaponDpsFromText([
    'Item Class: Helmets',
    'Rarity: Rare',
    'Doom Visage',
    'Iron Hat',
    '--------',
    'Armour: 120',
    '--------',
    '+80 to maximum Life',
  ].join('\n'));
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'not-weapon');
});

test('arma sem ataques por segundo: diz o que faltou', () => {
  const r = weaponDpsFromText([
    'Item Class: Staves',
    'Rarity: Rare',
    'Old Staff',
    'Wooden Staff',
    '--------',
    'Physical Damage: 30-60',
  ].join('\n'));
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'missing-aps');
});

test('atalho, canais e legenda do Alt+Q existem', () => {
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  assert.match(read('electron/preco.js'), /register\('Alt\+Q'/);
  assert.match(read('electron/preco.js'), /weapon:dps-item/);
  assert.match(read('electron/preco.js'), /weapon:dps-feedback/);
  assert.match(read('electron/preload.js'), /onWeaponDps/);
  assert.match(read('electron/preload.js'), /weaponDpsFeedback/);
  assert.match(read('src/App.jsx'), /Alt \+ Q/);
  assert.match(read('src/App.jsx'), /weaponDpsFromText/);
  assert.match(read('README.md'), /\*\*Alt\+Q\*\*/);
});
