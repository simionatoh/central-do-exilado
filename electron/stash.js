// Leitura da aba Currency da stash (PoE2) por screenshot + reconhecimento
// proprio de digitos.
//
// Privacidade (requisito do usuario): a captura vive SOMENTE em memoria.
// Nada e gravado em disco, nada e enviado para fora. Depois de extrair os
// numeros, os buffers da captura sao descartados; persistem apenas as
// contagens e o diagnostico em texto (digitos e confianca por slot).
//
// Adaptacao automatica a resolucao/escala de UI: o interior dos slots da
// stash e azul-marinho bem caracteristico. detectPanel() procura, na
// captura, a escala e o deslocamento que melhor alinham a grade de
// referencia (1920x1080) com esses pixels azuis, entao o mesmo mapa
// funciona em 720p/1080p/1440p/4K/ultrawide e com escala de UI diferente,
// sem calibracao manual. A calibracao dx/dy/escala da aba Stash e apenas
// ajuste fino opcional sobre a deteccao. Se a deteccao falhar (score
// baixo), cai para escala uniforme pela altura da captura com o painel
// ancorado no canto superior esquerdo.
//
// Reconhecimento de digitos: o OCR generico do Windows nao lia esses
// numeros pequenos de forma confiavel, entao a leitura usa template
// matching sobre os pixels da captura, em JS puro. Os glifos 0-9 abaixo
// sao a fonte do jogo na referencia 1920x1080, extraidos de um print real
// com valores conhecidos. Para cada slot, a regiao da contagem vira uma
// mascara suave de pixels claros e dessaturados e os digitos sao casados
// em sequencia, da esquerda para a direita, com o template reescalado
// para a escala detectada. A pontuacao e um Dice sobre uma janela com
// margem (tinta fora do glifo penaliza, o que separa o digito da arte do
// icone) menos a claridade do anel ao redor do traco (digito do jogo tem
// contorno escuro). Abaixo do limiar, o slot fica "nao lido" para
// correcao manual: o app nunca chuta quantidade.
//
// Gatilho manual (F7 ou botao): uma leitura por tecla apertada,
// sem monitoramento continuo da tela.
// Fora do Electron (testes em node), require('electron') devolve o caminho
// do binario; o guard permite importar as funcoes puras nos testes.
let electron = {};
if (process.versions.electron) {
  try { const e = require('electron'); if (e && typeof e === 'object') electron = e; } catch (e) { /* sem electron */ }
}
const { app, desktopCapturer, globalShortcut, screen } = electron;
const path = require('path');
const fs = require('fs');

// Idioma ativo da interface: o preload avisa o main a partir do
// localStorage da tela (central_idioma) e ele guarda em
// global.__centralLanguage. Padrao portugues (testes em node e
// qualquer falha do aviso). t(pt, en) espelha o t() de src/i18n.mjs,
// que nao e importavel aqui (CommonJS x ESM).
const idiomaAtual = () => (global.__centralLanguage === 'en' ? 'en' : 'pt');
const t = (pt, en) => (idiomaAtual() === 'en' ? en : pt);

const STATE_PATH = app ? path.join(app.getPath('userData'), 'poe-stash.json') : path.join(__dirname, 'poe-stash.json');
const REF_H = 1080;
// Celula (interior azul) de cada slot na referencia: 52x52 px.
const CELL = 52;
// Regiao da contagem dentro da celula (referencia): digitos brancos no
// canto superior esquerdo, medidos no print em tela cheia em
// x+5..x+25, y+5..y+15 (3 digitos). A regiao tem respiro em volta sem
// alcancar a marca de tier II/III (~x+36..x+48, y+36..y+48).
const COUNT_RECT = { dx: 2, dy: 1, w: 34, h: 19 };
// Aceitacao de um digito (ver classifyCount): nota alta aceita direto;
// nota um pouco menor so aceita se vencer o segundo colocado por margem
// clara (captura ao vivo borrada/reescalada derruba a nota absoluta de
// todos os digitos, mas o certo continua vencendo). Empate apertado sem
// nota alta = ambiguo, slot "nao lido" em vez de chute.
const DIGIT_MIN_SCORE = 0.5;
const DIGIT_MARGIN_SCORE = 0.43;
const DIGIT_MARGIN = 0.07;
const DIGIT_AMBIGUOUS_MARGIN = 0.012;
const DIGIT_AMBIGUOUS_CEILING = 0.6;
// Variacoes de escala do template testadas ao redor da escala detectada:
// a captura ao vivo pode vir com escala fracionaria levemente diferente
// da que a deteccao do painel estimou.
const TEMPLATE_SCALE_VARIANTS = [0.96, 1, 1.04];

// Glifos de referencia dos digitos da contagem (fonte do jogo em
// 1920x1080; '#' = traco branco). Tamanhos nativos variam por digito,
// como na fonte proporcional do jogo.
const DIGIT_TEMPLATES = {
  '0': ['...##..', '.#####.', '##...##', '##...##', '#.....#', '#.....#', '##....#', '##...##', '##...##', '.#####.'],
  '1': ['###', '.##', '.##', '.##', '.##', '.##', '.##', '.##', '.##'],
  '2': ['.##...', '#####.', '#..##.', '...##.', '...##.', '...#..', '..##..', '.##...', '##....', '######'],
  '3': ['.##..', '#####', '#..##', '...##', '..##.', '..###', '...##', '...##', '...##', '...##', '####.'],
  '4': ['....#..', '...##..', '..###..', '..###..', '.#.##..', '.#.##..', '#..##..', '#######', '######.', '...##..', '...##..'],
  '5': ['#####', '#....', '#....', '####.', '..###', '...##', '...##', '...##', '...##', '####.'],
  '6': ['...###.', '.###.##', '.##....', '##.....', '##.###.', '###.###', '##...##', '##...##', '##...##', '.##..#.', '.#####.'],
  '7': ['#####', '...##', '...##', '...#.', '..##.', '..#..', '.##..', '.#...', '##...', '##...'],
  '8': ['..###..', '.##.##.', '##...#.', '##..##.', '.####..', '..###..', '.#.###.', '##..###', '#....##', '##..##.', '.#####.'],
  '9': ['...#...', '.#####.', '##..##.', '##...##', '##...##', '##...##', '#######', '..##.##', '....##.', '....##.', '#####..', '.###...'],
};

// Mapa de slots da aba Currency: cx,cy = canto superior esquerdo do
// interior (azul) da celula em 1920x1080. 37 slots dedicados; os
// coringa (wildcard) do rodape ficam de fora (identidade nao fixa).
//
// Origem das coordenadas: print em tela cheia do usuario (1919x1079,
// janela sem borda), medido pela mascara de pixels azul-marinho do
// interior das celulas: bloco esquerdo x=37/98/160, y=154/221/289/356/424;
// central x=240/307/375; joalheiro x=456/516/576, y=154 (fileira
// deslocada em relacao a de baixo); qualidade x=442/510/577,
// y=309/377/464; shards x=206/273/341/408, y=552. Identidades
// conferidas pelos icones do print (familias de tier base/II/III a
// esquerda) e pelo catalogo publico de currency do PoE2 (37 itens).
const SLOTS = [
  // Bloco esquerdo: 5 familias x 3 tiers (base / Greater II / Perfect III)
  { name: 'Orb of Transmutation', cx: 37, cy: 154 },
  { name: 'Greater Orb of Transmutation', cx: 98, cy: 154 },
  { name: 'Perfect Orb of Transmutation', cx: 160, cy: 154 },
  { name: 'Orb of Augmentation', cx: 37, cy: 221 },
  { name: 'Greater Orb of Augmentation', cx: 98, cy: 221 },
  { name: 'Perfect Orb of Augmentation', cx: 160, cy: 221 },
  { name: 'Regal Orb', cx: 37, cy: 289 },
  { name: 'Greater Regal Orb', cx: 98, cy: 289 },
  { name: 'Perfect Regal Orb', cx: 160, cy: 289 },
  { name: 'Exalted Orb', cx: 37, cy: 356 },
  { name: 'Greater Exalted Orb', cx: 98, cy: 356 },
  { name: 'Perfect Exalted Orb', cx: 160, cy: 356 },
  { name: 'Chaos Orb', cx: 37, cy: 424 },
  { name: 'Greater Chaos Orb', cx: 98, cy: 424 },
  { name: 'Perfect Chaos Orb', cx: 160, cy: 424 },
  // Bloco central (orbs raros)
  { name: 'Orb of Alchemy', cx: 240, cy: 154 },
  { name: 'Vaal Orb', cx: 307, cy: 154 },
  { name: 'Orb of Annulment', cx: 375, cy: 154 },
  { name: 'Fracturing Orb', cx: 240, cy: 221 },
  { name: 'Mirror of Kalandra', cx: 307, cy: 221 },
  { name: 'Divine Orb', cx: 375, cy: 221 },
  { name: 'Orb of Chance', cx: 240, cy: 289 },
  { name: "Hinekora's Lock", cx: 307, cy: 289 },
  // Joalheiro (tiers) + Artificer
  { name: "Lesser Jeweller's Orb", cx: 456, cy: 154 },
  { name: "Greater Jeweller's Orb", cx: 516, cy: 154 },
  { name: "Perfect Jeweller's Orb", cx: 576, cy: 154 },
  { name: "Artificer's Orb", cx: 577, cy: 221 },
  // Qualidade / scroll
  { name: "Arcanist's Etcher", cx: 442, cy: 309 },
  { name: "Armourer's Scrap", cx: 510, cy: 309 },
  { name: "Blacksmith's Whetstone", cx: 577, cy: 309 },
  { name: "Glassblower's Bauble", cx: 510, cy: 377 },
  { name: "Gemcutter's Prism", cx: 577, cy: 377 },
  { name: 'Scroll of Wisdom', cx: 577, cy: 464 },
  // Shards (linha inferior central)
  { name: 'Transmutation Shard', cx: 206, cy: 552 },
  { name: 'Regal Shard', cx: 273, cy: 552 },
  { name: 'Chance Shard', cx: 341, cy: 552 },
  { name: "Artificer's Shard", cx: 408, cy: 552 },
];

function defaultState() {
  return {
    snapshots: [],
    // Leitura duvidosa aguardando revisao na tabela (unico caso que
    // pede salvamento manual); leitura limpa salva sozinha.
    pendingReading: null,
    // Ultima leitura (quantidades + diagnostico em texto, sem imagem),
    // para a tabela de consulta da aba Bau.
    lastReading: null,
    calibration: { dx: 0, dy: 0, scale: 1 },
    league: 'Standard',
  };
}

function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return defaultState();
    return { ...defaultState(), ...JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8')) };
  } catch (e) {
    return defaultState();
  }
}

function writeState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

// Pixel do interior azul-marinho dos slots (bitmap BGRA): azul presente
// mas escuro, bem acima do vermelho/verde. Medido no print real:
// interior ~RGB(5,5,30); fundo do painel e arte nao casam.
function isSlotBlue(b, g, r) {
  return b >= 20 && b <= 45 && b - r >= 14 && b - g >= 12 && r <= 20 && g <= 20;
}

// Detecta escala + deslocamento da grade de referencia na captura.
// bmp: Buffer/Uint8Array BGRA de width x height. Busca grossa + refino
// maximizando a fracao media de pixels azuis dentro das 37 celulas,
// usando imagem integral da mascara azul (so na regiao esquerda, onde a
// stash fica). Retorna { scale, ox, oy, score, detected }: um ponto da
// referencia (rx,ry) cai em (rx*scale+ox, ry*scale+oy) na captura.
// Sem deteccao confiavel (score < 0.10; no print real ~0.32), fallback
// para escala pela altura com painel ancorado no canto superior esquerdo.
function detectPanel(bmp, width, height) {
  const base = height / REF_H;
  const fallback = { scale: base, ox: 0, oy: 0, score: 0, detected: false };
  if (!bmp || width < 320 || height < 320) return fallback;

  // Regiao de busca: metade esquerda generosa (painel + deslocamento de
  // janela nao maximizada), altura ate abaixo dos shards.
  const regionW = Math.min(width, Math.ceil(760 * base * 1.35) + 280);
  const regionH = Math.min(height, Math.ceil(700 * base * 1.35) + 240);

  // Imagem integral da mascara azul.
  const stride = regionW + 1;
  const sat = new Int32Array(stride * (regionH + 1));
  for (let y = 0; y < regionH; y++) {
    let rowSum = 0;
    const srcBase = y * width * 4;
    const satBase = (y + 1) * stride;
    const satPrev = y * stride;
    for (let x = 0; x < regionW; x++) {
      const i = srcBase + x * 4;
      if (isSlotBlue(bmp[i], bmp[i + 1], bmp[i + 2])) rowSum++;
      sat[satBase + x + 1] = sat[satPrev + x + 1] + rowSum;
    }
  }
  const rectBlue = (x0, y0, x1, y1) => {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0);
    x1 = Math.min(regionW, x1); y1 = Math.min(regionH, y1);
    if (x1 <= x0 || y1 <= y0) return 0;
    return sat[y1 * stride + x1] - sat[y0 * stride + x1]
      - sat[y1 * stride + x0] + sat[y0 * stride + x0];
  };
  const score = (scale, ox, oy) => {
    let total = 0;
    for (const slot of SLOTS) {
      const x0 = Math.round(slot.cx * scale + ox);
      const y0 = Math.round(slot.cy * scale + oy);
      const x1 = Math.round((slot.cx + CELL) * scale + ox);
      const y1 = Math.round((slot.cy + CELL) * scale + oy);
      const area = (x1 - x0) * (y1 - y0);
      if (area > 0) total += rectBlue(x0, y0, x1, y1) / area;
    }
    return total / SLOTS.length;
  };

  let best = { score: -1, scale: base, ox: 0, oy: 0 };
  // Busca grossa: escala de UI de 0.80x a 1.30x da escala pela altura
  // (cobre resolucao diferente E escala de UI do jogo), deslocamento de
  // janela de -30..160px (x) e -60..160px (y) em pixels de referencia.
  for (let f = 0.80; f <= 1.301; f += 0.02) {
    const scale = base * f;
    for (let rx = -30; rx <= 160; rx += 10) {
      const ox = Math.round(rx * scale);
      for (let ry = -60; ry <= 160; ry += 10) {
        const oy = Math.round(ry * scale);
        const s = score(scale, ox, oy);
        if (s > best.score) best = { score: s, scale, ox, oy };
      }
    }
  }
  // Refino em duas passadas ao redor do melhor ponto.
  for (const [stepScale, stepOffset] of [[0.005, 3], [0.001, 1]]) {
    const center = { ...best };
    for (let ds = -2; ds <= 2; ds++) {
      const scale = center.scale + ds * stepScale * base;
      for (let dox = -2; dox <= 2; dox++) {
        for (let doy = -2; doy <= 2; doy++) {
          const ox = center.ox + dox * stepOffset;
          const oy = center.oy + doy * stepOffset;
          const s = score(scale, ox, oy);
          if (s > best.score) best = { score: s, scale, ox, oy };
        }
      }
    }
  }

  if (best.score < 0.10) return { ...fallback, score: best.score };
  return { ...best, detected: true };
}

// Transformacao final referencia -> captura: deteccao automatica com o
// ajuste fino manual (dx/dy em px de referencia, scale multiplicador)
// por cima. Padrao dx=dy=0, scale=1 = so a deteccao.
function slotTransform(detection, calibration) {
  const cal = calibration || { dx: 0, dy: 0, scale: 1 };
  const calScale = cal.scale > 0 ? cal.scale : 1;
  return {
    scale: detection.scale * calScale,
    ox: detection.ox + (cal.dx || 0) * detection.scale,
    oy: detection.oy + (cal.dy || 0) * detection.scale,
  };
}

// Retangulo da contagem de um slot, em pixels da captura.
function countRect(slot, transform, rect) {
  const { scale, ox, oy } = transform;
  const r = rect || COUNT_RECT;
  return {
    x: Math.round((slot.cx + r.dx) * scale + ox),
    y: Math.round((slot.cy + r.dy) * scale + oy),
    width: Math.max(8, Math.round(r.w * scale)),
    height: Math.max(6, Math.round(r.h * scale)),
  };
}

// Fracao de pixels claros e dessaturados (os digitos brancos) num
// retangulo do bitmap BGRA. Slot vazio tem ~0 na regiao da contagem e
// slot cheio tem dezenas de pixels: serve de pre-filtro para nao mandar
// slot vazio pro OCR (onde a arte da silhueta poderia virar digito falso).
function brightPixelRatio(bmp, width, rect) {
  let bright = 0;
  let total = 0;
  const x1 = Math.min(width, rect.x + rect.width);
  for (let y = Math.max(0, rect.y); y < rect.y + rect.height; y++) {
    for (let x = Math.max(0, rect.x); x < x1; x++) {
      const i = (y * width + x) * 4;
      const b = bmp[i], g = bmp[i + 1], r = bmp[i + 2];
      const max = Math.max(r, g, b);
      if (max > 150 && max - Math.min(r, g, b) <= 60) bright++;
      total++;
    }
  }
  return total ? bright / total : 0;
}


// --- Reconhecimento de digitos por template matching ---

// Reescala um glifo para a escala detectada com media de area (o mesmo
// borrao que a renderizacao/captura produz em outra resolucao) e
// pre-calcula o anel ao redor do traco.
function scaleTemplate(rows, scale) {
  const srcH = rows.length;
  const srcW = rows[0].length;
  const w = Math.max(2, Math.round(srcW * scale));
  const h = Math.max(3, Math.round(srcH * scale));
  const ink = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy0 = (y * srcH) / h;
    const sy1 = ((y + 1) * srcH) / h;
    for (let x = 0; x < w; x++) {
      const sx0 = (x * srcW) / w;
      const sx1 = ((x + 1) * srcW) / w;
      let sum = 0;
      for (let yy = Math.floor(sy0); yy < Math.min(srcH, Math.ceil(sy1)); yy++) {
        for (let xx = Math.floor(sx0); xx < Math.min(srcW, Math.ceil(sx1)); xx++) {
          const ox = Math.min(sx1, xx + 1) - Math.max(sx0, xx);
          const oy = Math.min(sy1, yy + 1) - Math.max(sy0, yy);
          if (ox > 0 && oy > 0 && rows[yy][xx] === '#') sum += ox * oy;
        }
      }
      ink[y * w + x] = sum / ((sx1 - sx0) * (sy1 - sy0));
    }
  }
  // Borrão leve no template: a captura ao vivo (reescala fracionaria,
  // compressao) espalha o traco por ~1px; casar com o glifo levemente
  // borrado tolera isso sem afrouxar o limiar para a arte do icone.
  const blurred = new Float32Array(w * h);
  const blurCenter = scale >= 0.9 ? 0.82 : 1;
  const blurNeighbor = scale >= 0.9 ? 0.045 : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = ink[y * w + x] * blurCenter;
      let weight = blurCenter;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
          sum += ink[ny * w + nx] * blurNeighbor;
          weight += blurNeighbor;
        }
      }
      blurred[y * w + x] = sum / weight;
    }
  }
  ink.set(blurred);
  const ring = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (ink[y * w + x] > 0.3) continue;
      for (let dy = -1; dy <= 1 && !ring[y * w + x]; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && ink[ny * w + nx] > 0.3) {
            ring[y * w + x] = 1;
            break;
          }
        }
      }
    }
  }
  return { w, h, ink, ring };
}

const templateCache = new Map();
function scaledTemplates(scale) {
  const key = Math.round(scale * 200);
  if (!templateCache.has(key)) {
    const all = [];
    for (const variant of TEMPLATE_SCALE_VARIANTS) {
      for (const [digit, rows] of Object.entries(DIGIT_TEMPLATES)) {
        all.push({ digit, ...scaleTemplate(rows, scale * variant) });
      }
    }
    templateCache.set(key, all);
  }
  return templateCache.get(key);
}

// Mascara suave da regiao da contagem de um slot, direto do bitmap BGRA
// da captura: pixel claro e dessaturado (o branco do digito) tende a 1,
// o resto (azul-marinho, arte colorida) tende a 0.
function countMask(bmp, width, height, slot, transform) {
  const { scale, ox, oy } = transform;
  const x0 = Math.round((slot.cx + COUNT_RECT.dx) * scale + ox);
  const y0 = Math.round((slot.cy + COUNT_RECT.dy) * scale + oy);
  const w = Math.max(8, Math.round(COUNT_RECT.w * scale));
  const h = Math.max(6, Math.round(COUNT_RECT.h * scale));
  const values = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = y0 + y;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < w; x++) {
      const sx = x0 + x;
      if (sx < 0 || sx >= width) continue;
      const i = (sy * width + sx) * 4;
      const b = bmp[i];
      const g = bmp[i + 1];
      const r = bmp[i + 2];
      const max = Math.max(r, g, b);
      const spread = max - Math.min(r, g, b);
      // Dessaturacao suave: franja colorida de compressao/reescala nao
      // zera o pixel do digito, so reduz o peso dele.
      const saturationFactor = spread <= 50 ? 1 : Math.max(0, 1 - (spread - 50) / 90);
      values[y * w + x] = saturationFactor * Math.max(0, Math.min(1, (max - 80) / 110));
    }
  }
  // Normalizacao local de brilho/gamma: se o pixel mais claro da regiao
  // e um digito apagado (captura escura/borrada), reescala a mascara
  // para o traco voltar a ~1. O teto do ganho e o piso do pico evitam
  // amplificar arte fraca de slot vazio ate virar digito falso.
  let peak = 0;
  for (const v of values) if (v > peak) peak = v;
  if (peak >= 0.45 && peak < 0.98) {
    const gain = Math.min(1 / peak, 1.7);
    for (let i = 0; i < values.length; i++) values[i] = Math.min(1, values[i] * gain);
  }
  return { values, w, h };
}

// Pontua um template numa posicao da mascara: Dice entre a mascara e o
// glifo numa janela com margem (tinta clara fora do glifo, como o resto
// da arte ou o corpo de um digito maior lido como '1', derruba a nota),
// menos a claridade media do anel ao redor do traco (o digito do jogo
// tem contorno escuro; arte clara encostada no traco penaliza).
function scoreDigit(mask, tpl, ox, oy, padX, padY) {
  let inter = 0;
  let sumMask = 0;
  let sumTpl = 0;
  let ringSum = 0;
  let ringCount = 0;
  for (let y = -padY; y < tpl.h + padY; y++) {
    for (let x = -padX; x < tpl.w + padX; x++) {
      const mx = ox + x;
      const my = oy + y;
      const a = mx >= 0 && my >= 0 && mx < mask.w && my < mask.h
        ? mask.values[my * mask.w + mx] : 0;
      const inside = x >= 0 && y >= 0 && x < tpl.w && y < tpl.h;
      const b = inside ? tpl.ink[y * tpl.w + x] : 0;
      inter += Math.min(a, b);
      sumMask += a;
      sumTpl += b;
      if (inside && tpl.ring[y * tpl.w + x]) {
        ringSum += a;
        ringCount++;
      }
    }
  }
  const dice = sumMask + sumTpl > 0 ? (2 * inter) / (sumMask + sumTpl) : 0;
  return dice - 0.4 * (ringCount ? ringSum / ringCount : 0);
}

// Le a contagem de um slot a partir da mascara: casa os digitos em
// sequencia, da esquerda para a direita. O primeiro digito comeca perto
// do canto da celula e cada seguinte comeca logo depois do anterior,
// como a fonte do jogo imprime; isso mantem a arte do icone (a direita
// e abaixo) fora da leitura. A busca de alinhamento cobre +-2px de
// referencia ao redor da posicao esperada e tres escalas de template
// ao redor da detectada, para tolerar a captura ao vivo (deslocamento,
// escala fracionaria, borrao) sem afrouxar a aceitacao.
//
// Aceitacao por digito: nota >= DIGIT_MIN_SCORE, ou nota um pouco menor
// vencendo o segundo colocado por margem clara. Empate apertado sem
// nota alta = ambiguo. Dois guardas evitam valor errado (pior que
// "nao lido"): continuacao fraca nao vira digito extra da arte, e se
// sobra algo com cara de digito depois do ultimo aceito, a leitura e
// marcada incompleta em vez de truncar o numero (69 nao vira 1).
// Retorna { value, text, digits, bestScore, runnerUp, ambiguous,
// incomplete } com value null quando nao ha leitura confiavel.
function classifyCount(mask, scale) {
  const templates = scaledTemplates(scale);
  const padX = Math.max(1, Math.round(2 * scale));
  const padY = Math.max(1, Math.round(scale));
  const digits = [];
  let bestScore = 0;
  let runnerUp = null;
  let xLo = Math.round(2 * scale);
  let xHi = Math.round(7 * scale);
  const yLo = Math.max(0, Math.round(scale));
  const yHi = Math.round(8 * scale);
  const finish = (extra) => {
    const text = digits.map((d) => d.digit).join('');
    const value = text ? parseInt(text, 10) : null;
    return {
      value: value !== null && value <= 5000 ? value : null,
      text,
      digits,
      bestScore,
      runnerUp,
      ...extra,
    };
  };
  for (let pos = 0; pos < 4; pos++) {
    // Melhor nota por digito (entre variantes de escala e alinhamentos).
    const perDigit = new Map();
    for (const tpl of templates) {
      let tplBest = -Infinity;
      let tplX = 0;
      for (let oy = yLo; oy <= yHi; oy++) {
        for (let ox = xLo; ox <= xHi; ox++) {
          const s = scoreDigit(mask, tpl, ox, oy, padX, padY);
          if (s > tplBest) { tplBest = s; tplX = ox; }
        }
      }
      const prev = perDigit.get(tpl.digit);
      if (!prev || tplBest > prev.score) {
        perDigit.set(tpl.digit, { digit: tpl.digit, score: tplBest, x: tplX, w: tpl.w });
      }
    }
    const ranked = [...perDigit.values()].sort((a, b) => b.score - a.score);
    const best = ranked[0];
    const second = ranked[1] || { digit: null, score: 0 };
    if (pos === 0) bestScore = best.score;
    const margin = best.score - second.score;
    // Quarto digito (>=1000) e raro e a arte a direita imita um '1':
    // exige nota e margem maiores para nao inventar digito extra.
    const minScore = pos === 3 ? 0.58 : DIGIT_MIN_SCORE;
    const accepted = best.score >= minScore
      || (pos < 2 && best.score >= DIGIT_MARGIN_SCORE && margin >= DIGIT_MARGIN);
    if (!accepted) {
      runnerUp = { digit: second.digit, score: Math.round(second.score * 100) / 100 };
      // Sobrou algo com cara de digito depois do ultimo aceito: a
      // leitura truncaria o numero, entao o slot fica nao lido.
      if (digits.length && digits.length < 3 && best.score >= 0.46 && margin >= 0.05) {
        return finish({ value: null, incomplete: true, nextBest: { digit: best.digit, score: Math.round(best.score * 100) / 100, x: best.x, margin: Math.round(margin * 100) / 100 } });
      }
      break;
    }
    if (margin < DIGIT_AMBIGUOUS_MARGIN && best.score < DIGIT_AMBIGUOUS_CEILING) {
      runnerUp = { digit: second.digit, score: Math.round(second.score * 100) / 100 };
      return finish({ value: null, ambiguous: true });
    }
    digits.push({ digit: best.digit, score: Math.round(best.score * 100) / 100, margin: Math.round(margin * 100) / 100 });
    xLo = best.x + best.w - Math.max(1, Math.round(scale));
    xHi = best.x + best.w + Math.round(3 * scale);
  }
  return finish({});
}

// Le todos os slots da captura. Retorna os valores alinhados com SLOTS
// (numero ou null) e o diagnostico em texto por slot com digito ou com
// algo claro na regiao (slot vazio nao gera diagnostico).
function readAllSlots(bmp, width, height, transform) {
  const values = [];
  const diagnostics = {};
  const emptySlots = [];
  for (const slot of SLOTS) {
    const mask = countMask(bmp, width, height, slot, transform);
    const result = classifyCount(mask, transform.scale);
    values.push(result.value);
    // Slot vazio de verdade: nenhum digito e a melhor nota e tao baixa
    // que nao ha tinta de numero na regiao (no print real e nas
    // degradacoes testadas, vazio <= 0,18 e cheio >= 0,32). Isso separa
    // "vazio" (neutro na interface) de "ilegivel" (havia numero, mas a
    // leitura nao teve confianca; esse sim pede conferencia).
    if (result.value === null && !result.digits.length && result.bestScore <= 0.25) {
      emptySlots.push(slot.name);
    }
    if (result.digits.length || result.bestScore > 0.25) {
      diagnostics[slot.name] = {
        text: result.text,
        scores: result.digits.map((d) => d.score),
        ...(result.value === null ? {
          bestScore: Math.round(result.bestScore * 100) / 100,
          ...(result.runnerUp ? { runnerUp: result.runnerUp } : {}),
          ...(result.ambiguous ? { ambiguous: true } : {}),
          ...(result.incomplete ? { incomplete: true, nextBest: result.nextBest } : {}),
        } : {}),
      };
    }
  }
  return { values, diagnostics, emptySlots };
}

// values: array alinhado com SLOTS, numero ou null (nao lido).
function countsFromSlotValues(values) {
  const counts = {};
  const unread = [];
  let matched = 0;
  SLOTS.forEach((slot, i) => {
    const value = values[i];
    if (typeof value === 'number') {
      counts[slot.name] = value;
      matched++;
    } else {
      counts[slot.name] = 0;
      unread.push(slot.name);
    }
  });
  return { counts, unread, matched };
}

function isMostlyBlack(image) {
  const bmp = image.toBitmap();
  let dark = 0;
  let total = 0;
  for (let i = 0; i < bmp.length; i += 4 * 97) { // amostra esparsa
    total++;
    if (bmp[i] < 12 && bmp[i + 1] < 12 && bmp[i + 2] < 12) dark++;
  }
  return total > 0 && dark / total > 0.98;
}

let capturing = false;

async function captureStash(league) {
  if (capturing) return { ok: false, error: t('Já existe uma leitura em andamento.', 'A reading is already in progress.') };
  capturing = true;
  try {
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const { width, height } = display.size;
    const scaleFactor = display.scaleFactor || 1;
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      // thumbnailSize em pixels fisicos: com escala do Windows >100%,
      // display.size (DIP) capturaria menor que a tela real.
      thumbnailSize: {
        width: Math.round(width * scaleFactor),
        height: Math.round(height * scaleFactor),
      },
    });
    const source = sources.find((s) => String(s.display_id) === String(display.id)) || sources[0];
    if (!source || source.thumbnail.isEmpty()) {
      return { ok: false, error: t('Não consegui capturar a tela. Se o jogo estiver em tela cheia exclusiva, troque para janela sem borda.', 'I could not capture the screen. If the game is in exclusive fullscreen, switch to borderless window.') };
    }
    let frame = source.thumbnail;
    if (isMostlyBlack(frame)) {
      return { ok: false, error: t('A captura veio preta (tela cheia exclusiva costuma causar isso). Use janela sem borda e tente de novo.', 'The capture came out black (exclusive fullscreen usually causes this). Use borderless window and try again.') };
    }
    const size = frame.getSize();
    const state = readState();
    const frameBitmap = frame.toBitmap();

    // 1) Onde a grade da stash esta nesta captura (qualquer resolucao).
    const detection = detectPanel(frameBitmap, size.width, size.height);
    const transform = slotTransform(detection, state.calibration);

    // 2) Reconhecimento dos digitos de cada slot, so nos pixels em
    // memoria. Slot vazio ou ilegivel fica "nao lido", nunca chute.
    const { values, diagnostics, emptySlots } = readAllSlots(frameBitmap, size.width, size.height, transform);
    frame = null; // descarta a captura; ficam so os numeros e o diagnostico
    const { counts, unread, matched } = countsFromSlotValues(values);
    // Sem erro duro por poucos numeros: quem decide salvar direto ou
    // deixar pendente para revisao e a logica da interface
    // (assessReading em src/stashLogic.mjs).
    const reading = {
      timestamp: new Date().toISOString(),
      league: league || state.league || 'Standard',
      counts,
      unread,
      emptySlots,
      diagnostics,
      detection: {
        scale: Math.round(detection.scale * 1000) / 1000,
        offsetX: detection.ox,
        offsetY: detection.oy,
        score: Math.round(detection.score * 1000) / 1000,
        detected: detection.detected,
      },
    };
    // A captura nao grava nada: a interface aplica a leitura (salva
    // direto se limpa, pendente se duvidosa) e persiste o estado.
    return { ok: true, reading, matched, total: SLOTS.length, empty: emptySlots.length, detection: reading.detection };
  } catch (e) {
    return { ok: false, error: t('Erro na leitura da stash: ', 'Error reading the stash: ') + e.message };
  } finally {
    capturing = false;
  }
}

function registerStash(ipcMain, getWindow) {
  ipcMain.handle('stash:read-state', () => readState());
  ipcMain.handle('stash:write-state', (event, state) => {
    writeState({ ...defaultState(), ...state });
    return { success: true };
  });
  ipcMain.handle('stash:capture', (event, league) => captureStash(league));

  app.whenReady().then(() => {
    require('./controle').register('F7', async () => {
      const overlay = require('./preco');
      if (overlay.fecharSeAberta() || capturing) return;
      const result = await captureStash(readState().league);
      overlay.resumoBau(result);
      const win = getWindow && getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('stash:capture-result', result);
    });
  });
}

module.exports = {
  registerStash,
  SLOTS,
  CELL,
  COUNT_RECT,
  DIGIT_TEMPLATES,
  DIGIT_MIN_SCORE,
  detectPanel,
  slotTransform,
  countRect,
  brightPixelRatio,
  countMask,
  classifyCount,
  readAllSlots,
  countsFromSlotValues,
  t,
  idiomaAtual,
};
