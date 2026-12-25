// A mensagem da leitura do baú (confirmação "leitura feita/salva" e
// erro) só pode aparecer na aba Baú, nunca por cima das outras telas.
// Rodar: node tests/stashMessageTab.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');

test('mensagem do baú não renderiza fora da aba Baú', () => {
  assert.doesNotMatch(app, /stashMessage\s*&&\s*tab\s*!==\s*'stash'/);
  // Nenhuma renderização global da stashMessage fora do StashTab:
  const renders = app.match(/>\{stashMessage\}</g) || [];
  assert.equal(renders.length, 0);
});

test('F7 e botão de ler levam para a aba Baú', () => {
  // applyCaptureResult troca para o Baú em todos os desfechos e o
  // erro do F7 também; o botão garante a aba antes de capturar.
  assert.ok((app.match(/setTab\('stash'\)/g) || []).length >= 5);
  assert.match(app, /handleCaptureStash = async \(\) => \{\s*setTab\('stash'\);/);
});

test('F8 leva para Meu equipamento com pergunta ou peça salva', () => {
  assert.match(app, /needsConfirmation\) \{\s*setPendingGearCapture[\s\S]*?setTab\('items'\);/);
  assert.match(app, /persistMyGear\(next\);\s*\/\/ F8 leva direto[\s\S]*?setTab\('items'\);/);
});

test('Alt+Shift+E não existe mais; Alt+E, F7 e F8 seguem', () => {
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const all = app + read('electron/main.js') + read('electron/preload.js') + read('README.md');
  assert.doesNotMatch(all, /Alt\+Shift\+E|Alt \+ Shift \+ E|onAddCurrency|hotkey:add-currency/);
  assert.match(read('electron/preco.js'), /register\('Alt\+E'/);
  assert.match(read('electron/preco.js'), /register\('F8'/);
  assert.match(read('electron/stash.js'), /register\('F7'/);
  assert.match(app, /settings-char-label/);
});

test('mensagem do baú continua aparecendo dentro da aba Baú', () => {
  assert.match(app, /<StashTab[\s\S]*?message=\{stashMessage\}/);
  assert.match(app, /message && <p className="stash-message">\{message\}<\/p>/);
});
