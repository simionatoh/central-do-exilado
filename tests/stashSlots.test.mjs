import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  SLOTS, CELL, DIGIT_TEMPLATES, detectPanel, slotTransform, countRect,
  brightPixelRatio, classifyCount, readAllSlots, countsFromSlotValues,
} = require('../electron/stash.js');

// Valores reais do print do usuario (aba Currency, 1920x1080), na ordem
// de SLOTS. null = slot vazio (sem numero na tela).
const REAL = [
  210, 163, 9, // Transmutation base/Greater/Perfect
  145, 250, 17, // Augmentation
  140, 25, 1, // Regal
  70, 1, null, // Exalted
  37, null, null, // Chaos
  89, 73, 2, // Alchemy, Vaal, Annulment
  5, null, 11, // Fracturing, Mirror, Divine
  null, null, // Chance, Hinekora's Lock
  69, 15, null, 105, // Jeweller's Lesser/Greater/Perfect, Artificer's
  49, 29, 112, 4, 24, 21, // Etcher, Scrap, Whetstone, Bauble, Prism, Scroll
  1, 4, 1, null, // Shards: Transmutation, Regal, Chance, Artificer's
];
assert.equal(SLOTS.length, 37);
assert.equal(REAL.length, SLOTS.length);

const expected = {};
const expectedUnread = [];
SLOTS.forEach((slot, i) => {
  expected[slot.name] = REAL[i] === null ? 0 : REAL[i];
  if (REAL[i] === null) expectedUnread.push(slot.name);
});


// --- Deteccao automatica do painel (qualquer resolucao/escala) ---
// Bitmap BGRA sintetico: fundo preto, interior azul-marinho nos slots
// preenchidos (slot vazio na tela real tem interior escuro, sem azul).
function syntheticFrame(width, height, scale, ox, oy) {
  const bmp = Buffer.alloc(width * height * 4, 0);
  for (let i = 3; i < bmp.length; i += 4) bmp[i] = 255;
  SLOTS.forEach((slot, i) => {
    if (REAL[i] === null) return;
    const x0 = Math.round(slot.cx * scale + ox);
    const y0 = Math.round(slot.cy * scale + oy);
    const x1 = Math.round((slot.cx + CELL) * scale + ox);
    const y1 = Math.round((slot.cy + CELL) * scale + oy);
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
        const p = (y * width + x) * 4;
        bmp[p] = 30; bmp[p + 1] = 5; bmp[p + 2] = 5; // BGRA: azul-marinho
      }
    }
  });
  return bmp;
}

const detectionCases = [
  // [largura, altura, escala esperada, ox, oy, rotulo]
  [1920, 1080, 1, 0, 0, '1080p'],
  [1280, 720, 720 / 1080, 0, 0, '720p'],
  [2560, 1440, 1440 / 1080, 0, 0, '1440p'],
  [3840, 2160, 2, 0, 0, '4K'],
  [3440, 1440, 1440 / 1080, 0, 0, 'ultrawide (escala pela altura)'],
  [2200, 1250, 1, 120, 60, 'janela deslocada'],
  [1920, 1080, 1.15, 0, 0, 'escala de UI 1.15x'],
  [1920, 1080, 0.85, 0, 0, 'escala de UI 0.85x'],
];
for (const [w, h, scale, ox, oy, label] of detectionCases) {
  const det = detectPanel(syntheticFrame(w, h, scale, ox, oy), w, h);
  assert.equal(det.detected, true, label + ': deveria detectar');
  assert.ok(Math.abs(det.scale - scale) < 0.01, label + ': escala ' + det.scale + ' vs ' + scale);
  assert.ok(Math.abs(det.ox - ox) <= 3, label + ': ox ' + det.ox + ' vs ' + ox);
  assert.ok(Math.abs(det.oy - oy) <= 3, label + ': oy ' + det.oy + ' vs ' + oy);
  assert.ok(det.score > 0.1, label + ': score ' + det.score);
}

// Tela sem stash (preta): fallback por altura, sem deteccao.
const blank = detectPanel(Buffer.alloc(1920 * 1080 * 4, 0), 1920, 1080);
assert.equal(blank.detected, false);
assert.equal(blank.scale, 1);
assert.equal(blank.ox, 0);

// Transformacao + retangulo da contagem: deteccao 1440p, sem ajuste fino,
// o recorte do Divine cai dentro da celula e longe da marca de tier.
const det1440 = { scale: 1440 / 1080, ox: 0, oy: 0, score: 0.3, detected: true };
const divine = SLOTS.find((s) => s.name === 'Divine Orb');
const rect = countRect(divine, slotTransform(det1440, { dx: 0, dy: 0, scale: 1 }));
assert.ok(Math.abs(rect.x - (divine.cx + 2) * (1440 / 1080)) <= 1);
assert.ok(rect.width >= 30 && rect.height >= 18);
// Ajuste fino manual continua funcionando por cima da deteccao.
const rectCal = countRect(divine, slotTransform(det1440, { dx: 10, dy: -5, scale: 1 }));
assert.ok(Math.abs(rectCal.x - rect.x - 10 * (1440 / 1080)) <= 1);

// Pre-filtro de slot vazio: regiao sem digito = 0, com digito > limiar.
{
  const w = 200, h = 100;
  const bmp = Buffer.alloc(w * h * 4, 0);
  const r = { x: 10, y: 10, width: 28, height: 16 };
  assert.equal(brightPixelRatio(bmp, w, r), 0);
  for (let y = 12; y < 24; y++) for (let x = 14; x < 20; x++) {
    const p = (y * w + x) * 4;
    bmp[p] = 240; bmp[p + 1] = 240; bmp[p + 2] = 240;
  }
  assert.ok(brightPixelRatio(bmp, w, r) > 0.01);
}

// --- Reconhecimento de digitos por template matching ---
// Frame sintetico: interior azul nos slots e os digitos desenhados a
// partir dos proprios glifos de referencia (branco sobre o azul), com
// ruido de arte clara a direita da contagem. Em escala 1 e 1440p a
// leitura tem que ser exata nos 37 slots; a validacao no print real
// (37/37) foi feita a parte, sem embutir a imagem do usuario no repo.
function frameWithDigits(width, height, scale) {
  const bmp = syntheticFrame(width, height, scale, 0, 0);
  const paint = (x, y, v) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const p = (y * width + x) * 4;
    bmp[p] = v; bmp[p + 1] = v; bmp[p + 2] = v;
  };
  SLOTS.forEach((slot, i) => {
    const value = REAL[i];
    if (value === null) return;
    let cursorX = slot.cx + 5;
    for (const ch of String(value)) {
      const rows = DIGIT_TEMPLATES[ch];
      rows.forEach((row, ry) => {
        [...row].forEach((cell, rx) => {
          if (cell !== '#') return;
          const x0 = Math.round((cursorX + rx) * scale);
          const y0 = Math.round((slot.cy + 5 + ry) * scale);
          const x1 = Math.max(x0 + 1, Math.round((cursorX + rx + 1) * scale));
          const y1 = Math.max(y0 + 1, Math.round((slot.cy + 5 + ry + 1) * scale));
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) paint(x, y, 240);
        });
      });
      cursorX += rows[0].length + 2;
    }
    // Arte clara encostada a direita da contagem nao pode virar digito.
    for (let y = 18; y < 30; y++) for (let x = 28; x < 40; x++) {
      if ((x + y) % 3) paint(Math.round((slot.cx + x) * scale), Math.round((slot.cy + y) * scale), 200);
    }
  });
  return bmp;
}

for (const [w, h, scale, label] of [
  [1920, 1080, 1, '1080p'],
  [2560, 1440, 1440 / 1080, '1440p'],
  [3840, 2160, 2, '4K'],
]) {
  const bmp = frameWithDigits(w, h, scale);
  const det = detectPanel(bmp, w, h);
  assert.equal(det.detected, true, label + ': deteccao');
  const { values, diagnostics, emptySlots } = readAllSlots(bmp, w, h, slotTransform(det, { dx: 0, dy: 0, scale: 1 }));
  assert.deepEqual(values, REAL, label + ': valores ' + JSON.stringify(values));
  assert.equal(diagnostics['Divine Orb'].text, '11', label + ': diagnostico');
  assert.ok(diagnostics['Divine Orb'].scores.every((v) => v >= 0.5), label + ': confianca');
  // Slot vazio se distingue de ilegivel: os 8 vazios do print sao
  // reportados como vazios, nao como falha de leitura.
  assert.deepEqual([...emptySlots].sort(), [...expectedUnread].sort(), label + ': slots vazios');
}

// Mascara vazia ou so ruido: nenhum digito, nunca chute.
{
  const empty = { values: new Float32Array(34 * 19), w: 34, h: 19 };
  assert.equal(classifyCount(empty, 1).value, null);
  const noise = { values: new Float32Array(34 * 19).fill(0.4), w: 34, h: 19 };
  const noiseResult = classifyCount(noise, 1);
  assert.equal(noiseResult.value, null);
  // Diagnostico de nao lido inclui o segundo colocado.
  assert.ok(noiseResult.runnerUp && noiseResult.runnerUp.digit, 'runnerUp no diagnostico');
  // Mascara vazia tem nota baixa o bastante para ser "slot vazio".
  assert.ok(classifyCount(empty, 1).bestScore <= 0.25);
}

const fromValues = countsFromSlotValues(SLOTS.map((slot, i) => REAL[i]));
assert.deepEqual(fromValues.counts, expected);
assert.deepEqual([...fromValues.unread].sort(), [...expectedUnread].sort());
assert.equal(fromValues.matched, REAL.filter((v) => v !== null).length);

console.log('stashSlots: deteccao automatica e reconhecimento de digitos OK (' + fromValues.matched + '/' + SLOTS.length + ' slots do print)');
