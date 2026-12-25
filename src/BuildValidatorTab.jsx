import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CLASSES,
  WEAPON_TYPES,
  LEVEL_BANDS,
  bandForLevel,
  expectedPoints,
  decodePobCode,
  parsePobXml,
  indexTree,
  validateBuild,
  compareBuilds,
  prepareReferences,
  visibleTreeNodes,
  moveSearchIndex,
  unifiedTreeLayout,
  discCrossesCircle,
  nearestNeighborDistances,
  suggestBuilds,
  fillBuildForLevel,
  advanceProgress, progressToGuideNode, importedProgression,
  progressionStepForStage, progressionStageAt, progressionNextNotable,
  isAscendancyBridge,
  centerLabelLayout,
  displayNodeName,
  classArtInfo,
  importedBuildSelection,
  referenceHasTreeCode,
  suggestionSelection,
  guideReferencePanel,
} from './buildLogic.mjs';
import referencias from './referencias.json';
import GearPanel from './GearPanel.jsx';
import SourcesToggle from './SourcesToggle.jsx';
import { missingGearNote } from './gearLogic.mjs';
import { activeBuildGearSession, buildTabSession } from './sessionReset.mjs';
import { tr, translateText, matchesTranslated, TRANSLATION_NOTE, TRANSLATION_SOURCES } from './i18n.mjs';
import {
  IMPORT_SOURCES,
  detectImportSource,
  pastedImportAction,
  unsupportedLinkMessage,
} from './importSources.mjs';
import {
  ensurePassiveTreeIndex, importBuildFileBytes, parseBuildFile,
} from './buildFileImport.mjs';

// Validador de Builds do PoE2.
//
// Entrada: codigo do Path of Building, link de compartilhamento PoB
// (pobb.in, Maxroll, poe.ninja — buscado via Electron) ou link de guia
// (Mobalytics, Maxroll, poe.ninja — o app reconhece e guia a copiar o
// codigo que o site oferece; nada de scraping). Ou fluxo de iniciante:
// classe/ascendencia/arma/nivel, build
// sugerida das referencias e arvore ja preenchida ate o nivel (clicar num
// no e so para ver detalhes). A validacao em
// si (pontos por faixa de nivel, nos populares faltantes, similaridade com
// builds de referencia) vive em buildLogic.mjs; aqui fica a UI, o canvas da
// arvore unificada (ascendencia no centro, como no jogo). Interface em pt-BR, nomes do jogo em
// ingles, como no resto do app.


const ART_BASE_URL = 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/assets/';

function loadArtImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

// So a arte da classe em uso. No Electron vem do cache em userData;
// fora dele (navegador/prova), busca direto do export oficial.
async function fetchClassArt(className) {
  const api = typeof window !== 'undefined' ? window.electronAPI : null;
  if (api && typeof api.getClassArt === 'function') {
    const res = await api.getClassArt(className);
    if (!res || !res.frames || !res.dataUrl) return null;
    const image = await loadArtImage(res.dataUrl);
    return image ? { frames: res.frames, image } : null;
  }
  const name = `background-${String(className).toLowerCase()}`;
  const res = await fetch(`${ART_BASE_URL}${name}.json`);
  if (!res.ok) return null;
  const descriptor = await res.json();
  const image = await loadArtImage(`${ART_BASE_URL}${name}.webp`);
  return image && descriptor.frames ? { frames: descriptor.frames, image } : null;
}

// Arvore acompanha o tema do sistema; azul Discord e o teto, proximo
// notavel laranja-marrom so como destaque distinguivel do azul.
export function useLightTheme() {
  const [light, setLight] = useState(() => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-color-scheme: light)').matches);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e) => setLight(e.matches);
    setLight(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', onChange); };
  }, []);
  return light;
}

export const COLORS = {
  bg: '#0d0d0f',
  edge: '#2e2e34',
  edgeAllocated: '#7b85f5',
  node: '#55555f',
  nodeNotable: '#8a7a52',
  nodeKeystone: '#b08d57',
  nodeJewel: '#5f7a8a',
  allocated: '#5865f2',
  allocatedCore: '#ffffff',
  weapon1: '#ef5350',
  weapon2: '#66bb6a',
  nextNotable: '#c46a1b',
  highlight: '#ffffff',
  label: '#cfcfcf',
};

export const COLORS_LIGHT = {
  ...COLORS,
  bg: '#eef0f4',
  edge: '#c3c9d4',
  node: '#9aa3b2',
  highlight: '#2e3338',
  label: '#2e3338',
};

// ---------- helpers de formato (tolerantes ao contrato da logica) ----------

function fmtPercent(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  // A logica ja devolve percent em 0-100.
  return `${Math.round(Number(value))}%`;
}

// Stats da arvore vem com marcacao do jogo: [EnergyShield|Energy Shield],
// <underline>{...}. Limpa para exibicao.
function cleanStat(stat) {
  return String(stat || '')
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/<\/?[a-zA-Z]+>/g, '')
    .replace(/[{}]/g, '');
}

function nodeTypeLabel(node) {
  if (!node) return '';
  if (node.isKeystone) return 'Passiva Fundamental';
  if (node.isAscendancyStart) return 'Início da ascendência';
  if (node.isNotable) return 'Notável';
  if (node.isJewelSocket) return 'Encaixe de Joia';
  if (node.isMastery) return 'Maestria';
  if (node.classStartIndex != null) return 'Início de classe';
  return 'Passiva';
}

// Lista de ids pode vir como array de ids, de objetos {nodeId,...} ou Set.
function toIdArray(value) {
  if (!value) return [];
  const arr = value instanceof Set ? [...value] : Array.isArray(value) ? value : [];
  return arr
    .map((item) => (item && typeof item === 'object' ? item.nodeId ?? item.id ?? item.skill : item))
    .filter((id) => id != null)
    .map(String);
}

function entryId(entry) {
  if (entry == null) return null;
  if (typeof entry === 'object') {
    const id = entry.nodeId ?? entry.id ?? entry.skill;
    return id == null ? null : String(id);
  }
  return String(entry);
}

function weaponLabel(weaponType) {
  if (!weaponType) return '—';
  const found = (WEAPON_TYPES || []).find((w) => w.id === weaponType || w.label === weaponType);
  return tr(found ? found.label : String(weaponType));
}

function bandLabel(band, level) {
  const b = band && typeof band === 'object' ? band : (LEVEL_BANDS || []).find((x) => x.id === band);
  if (b && b.label) return b.label;
  try {
    const byLevel = bandForLevel(level);
    if (byLevel && byLevel.label) return byLevel.label;
    if (typeof byLevel === 'string') {
      const found = (LEVEL_BANDS || []).find((x) => x.id === byLevel);
      if (found) return found.label;
    }
  } catch (e) { /* faixa desconhecida: mostra so o nivel */ }
  return null;
}

// Orcamento esperado de pontos principais no nivel: faixa (nivel + quests
// de campanha), como a logica calcula em expectedPoints/points.expected.
function expectedRange(points, level) {
  const fromPoints = points ? points.expected : null;
  if (fromPoints && typeof fromPoints.totalMin === 'number') return fromPoints;
  try { return expectedPoints(level); } catch (e) { return null; }
}

// Etapa inicial de uma build importada: a que menciona a faixa do nivel no
// titulo ("lvl 40-60", "level 70+"), senao a ultima (build final do guia).
function pickSpecIndex(build) {
  const specs = build.specs || [];
  if (specs.length <= 1) return 0;
  const level = Number(build.level) || 0;
  if (level > 0) {
    for (let i = 0; i < specs.length; i += 1) {
      const title = String(specs[i].title || '');
      const range = title.match(/(\d{1,3})\s*[-–a]\s*(\d{1,3})/);
      if (range && level >= Number(range[1]) && level <= Number(range[2])) return i;
      const plus = title.match(/(?:lvl|level|nível|nivel)\s*(\d{1,3})\s*\+/i);
      if (plus && level >= Number(plus[1])) return i;
    }
  }
  return specs.length - 1;
}

// Decodifica o que foi colado e anexa a fonte em build.importSource.
// Link de guia (sem importacao direta) lanca erro com .guide preenchido:
// a UI mostra o passo a passo em vez de um erro seco.
async function decodeInput(text, pendingSource = null, treeIndex = null) {
  const trimmed = String(text || '').trim();
  const detected = detectImportSource(trimmed);
  if (detected.kind === 'empty') {
    throw new Error('Cole um código do Path of Building ou um link de build (pobb.in, Maxroll, poe.ninja, Mobalytics).');
  }
  if (detected.kind === 'unsupported') throw new Error(unsupportedLinkMessage());
  if (detected.kind === 'link' && !detected.direct) {
    const err = new Error(
      `Link do ${detected.label} reconhecido. Esse tipo de página o app não lê sozinho: `
      + 'copie o código do Path of Building no site (passo a passo abaixo) e cole aqui.',
    );
    err.guide = detected;
    throw err;
  }
  let build;
  if (detected.kind === 'build-file') {
    build = parseBuildFile(trimmed, treeIndex);
    build.importSource = pendingSource && pendingSource.url
      ? pendingSource
      : { site: 'arquivo', label: 'Arquivo de build (.build)', url: build.link || null };
    return build;
  }
  if (detected.kind === 'link') {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    const fetchLink = api && (api.fetchBuildLink || api.fetchPobbCode);
    if (typeof fetchLink !== 'function') {
      throw new Error(`Buscar link do ${detected.label} só funciona dentro do app. Cole o código do Path of Building.`);
    }
    const res = await fetchLink(detected.url);
    const code = typeof res === 'string' ? res : res && res.code;
    if (!code) {
      throw new Error((res && res.error)
        || `Não foi possível buscar a build nesse link do ${detected.label}.`);
    }
    build = await decodePobCode(code);
    build.importSource = { site: detected.site, label: detected.label, url: detected.url };
    return build;
  }
  build = detected.kind === 'xml' ? parsePobXml(trimmed) : await decodePobCode(trimmed);
  build.importSource = pendingSource && pendingSource.url
    ? pendingSource
    : { site: 'pob', label: 'Path of Building', url: null };
  return build;
}

function assertBuild(build) {
  if (!build || !Array.isArray(build.specs) || !build.specs.length) {
    throw new Error('Não consegui ler essa build. Confira se o código é do Path of Building 2 e tente de novo.');
  }
  return build;
}

// ---------- canvas da arvore ----------

// Tamanho do no em px de tela acompanhando o zoom: afastou (zoom
// out), os nos encolhem de verdade — continuam brilhando, mas
// pequenininhos, sem virar bolotas amontoadas; aproximou, crescem e
// ficam nitidos. O fator de encolhimento no zoom out e o que evita o
// amontoado: so o clamp antigo (piso alto) deixava tudo grande.
export function nodeRadius(node, scale, nearestDist) {
  // Mastery mora no centro do cluster, na mesma posicao de outro no:
  // desenhado grande, funde tudo numa bolota cinza. Ele e so um
  // marcador pequenininho (e vazado no desenho base).
  if (node.isMastery) return Math.min(2.2, Math.max(0.7, 30 * scale));
  // Raio maximo em px de tela bem contido: em cluster denso os nos
  // centrais nao podem se fundir — cada no continua distinguivel
  // mesmo no zoom fechado, e o notable segue reconhecivel (maior que
  // o comum) sem virar bolota.
  let world = 40;
  let min = 0.75;
  let max = 6;
  if (node.isKeystone) { world = 92; min = 1.3; max = 11; } else if (node.isAscendancyStart) { world = 85; min = 1.2; max = 10; } else if (node.classStartIndex != null) { world = 78; min = 1.2; max = 10; } else if (node.isNotable) { world = 68; min = 1; max = 9; } else if (node.isJewelSocket || node.isFree) { world = 54; min = 0.9; max = 7; }
  const zoomShrink = Math.max(0.55, Math.min(1.15, 0.55 + scale * 1.8));
  let r = Math.max(min, Math.min(max, world * scale * zoomShrink));
  // Garantia anti-fusao: o raio nunca passa de 42% da distancia ao
  // vizinho mais proximo (em px de tela), entao dois vizinhos somam
  // no maximo 84% da distancia entre eles — sempre separados, com
  // piso minimo legivel por tipo.
  if (Number.isFinite(nearestDist) && nearestDist > 0) {
    r = Math.max(min, Math.min(r, 0.42 * nearestDist * scale));
  }
  return r;
}

// Anel do proximo notavel em espaco de tela com
// clamp: no zoom out ficam pertinho do no e fininhos — bem
// evidenciados pela cor, mas pequenos; no zoom in, afastam e
// engrossam junto.
export function ringOffset(scale) {
  return Math.max(1, Math.min(2.5, 1 + scale * 6));
}
export function ringWidthScreen(ringWidth, scale) {
  const base = ringWidth || 2;
  return Math.max(0.9, Math.min(base, base * (0.5 + scale * 2)));
}
export function haloOffset(scale) {
  return Math.max(2, Math.min(5, 2 + scale * 10));
}


// Legenda da arvore em linguagem de leigo, junto do canvas (acima
// dele, nao escondida abaixo da dobra) e so com os destaques que
// estao na tela: quem bate o olho entende cada cor sem precisar
// conhecer os termos do jogo.
export function TreeLegend({ allocated, weapon1, weapon2, nextNotableName, onNextNotableClick }) {
  const items = [];
  if (allocated) items.push(['dot', COLORS.allocated, 'Ponto já pego na sua build']);
  if (nextNotableName) items.push(['ring', COLORS.nextNotable, `Próximo ponto notável: ${tr(nextNotableName)}`]);
  if (weapon1) items.push(['dot', COLORS.weapon1, 'Conjunto de Armas 1']);
  if (weapon2) items.push(['dot', COLORS.weapon2, 'Conjunto de Armas 2']);
  if (!items.length) return null;
  return (
    <ul className="build-legend" aria-label="O que cada cor da árvore significa">
      {items.map(([kind, color, label]) => {
        const content = (
          <>
            <span
              className={kind === 'ring' ? 'build-dot build-dot-ring' : 'build-dot'}
              style={kind === 'ring' ? { borderColor: color } : { background: color }}
            />
            {label}
          </>
        );
        // O proximo notavel na legenda e clicavel: clicar marca como
        // pego e avanca o progresso (mesmo clique da arvore/painel).
        return (
          <li key={label}>
            {kind === 'ring' && onNextNotableClick ? (
              <button
                type="button"
                className="build-legend-next"
                onClick={onNextNotableClick}
                title="Já peguei esse ponto — marcar e avançar"
              >
                {content}
              </button>
            ) : content}
          </li>
        );
      })}
    </ul>
  );
}

// Arestas so entre nos do proprio conjunto (principal ou painel da
// ascendencia): nada de linha ligando para cluster de outra ascendencia.
function edgesWithin(nodes, nodeById) {
  const ids = new Set(nodes.map((n) => String(n.skill)));
  const seen = new Set();
  const edges = [];
  for (const node of nodes) {
    for (const otherId of [...(node.out || []), ...(node.in || [])]) {
      const key = String(otherId);
      if (!ids.has(key)) continue;
      const pair = String(node.skill) < key ? `${node.skill}|${key}` : `${key}|${node.skill}`;
      if (seen.has(pair)) continue;
      seen.add(pair);
      const other = nodeById.get(key);
      if (other && typeof other.x === 'number') edges.push([node, other]);
    }
  }
  return edges;
}

function bboxOf(nodes) {
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const n of nodes) {
    if (typeof n.x !== 'number' || typeof n.y !== 'number') continue;
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

// Traca uma ligacao RETA de no a no (decisao do usuario: risquinho
// reto e limpo, sem arco/curva). A ponte classe<->ascendencia nao
// desenha: seria uma diagonal longa cruzando a imagem do centro.
// proj: { x(worldX)->px, y(worldY)->px, scale }
function traceConnection(ctx, a, b, proj) {
  if (isAscendancyBridge(a, b)) return;
  ctx.moveTo(proj.x(a.x), proj.y(a.y));
  ctx.lineTo(proj.x(b.x), proj.y(b.y));
}

// Imagem da classe/ascendencia num circulo limpo, identidade do app:
// recorte circular, borda simples, sem anel ornamental nem firula.
// art: { image, frames, frameKey, label } ou null (fallback com inicial).
function drawArtCircle(ctx, art, cxPx, cyPx, rPx, darken) {
  if (rPx < 8) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cxPx, cyPx, rPx, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#17171b';
  ctx.fillRect(cxPx - rPx, cyPx - rPx, rPx * 2, rPx * 2);
  const entry = art && art.frames && art.frames[art.frameKey];
  const frame = entry && entry.frame;
  if (art && art.image && frame) {
    // Cover: preenche o circulo mantendo a proporcao da ilustracao.
    const scale = Math.max((rPx * 2) / frame.w, (rPx * 2) / frame.h);
    const dw = frame.w * scale;
    const dh = frame.h * scale;
    ctx.drawImage(art.image, frame.x, frame.y, frame.w, frame.h,
      cxPx - dw / 2, cyPx - dh / 2, dw, dh);
  } else if (art && art.label) {
    ctx.fillStyle = 'rgba(255,152,0,0.16)';
    ctx.fillRect(cxPx - rPx, cyPx - rPx, rPx * 2, rPx * 2);
    ctx.fillStyle = 'rgba(255,179,0,0.85)';
    ctx.font = `700 ${Math.round(rPx * 0.9)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(art.label.charAt(0), cxPx, cyPx);
    ctx.textBaseline = 'alphabetic';
  }
  if (darken) {
    ctx.fillStyle = `rgba(13,13,15,${darken})`;
    ctx.fillRect(cxPx - rPx, cyPx - rPx, rPx * 2, rPx * 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cxPx, cyPx, rPx, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,152,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}


// Icones dos controles da arvore: SVG inline desenhado por codigo,
// sem emoji e sem arte do jogo. currentColor herda a cor do botao.
function TreeIcon({ kind }) {
  const paths = {
    center: (
      <>
        <circle cx="12" cy="12" r="6.5" />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
        <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
      </>
    ),
    fit: (
      <>
        <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />
        <circle cx="12" cy="12" r="3.2" />
      </>
    ),
    expand: (
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M4 4l5.5 5.5M20 4l-5.5 5.5M4 20l5.5-5.5M20 20l-5.5-5.5" />
    ),
    compress: (
      <path d="M9.5 4v5.5H4M14.5 4v5.5H20M9.5 20v-5.5H4M14.5 20v-5.5H20M4 4l5.5 5.5M20 4l-5.5 5.5M4 20l5.5-5.5M20 20l-5.5-5.5" />
    ),
  };
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[kind]}
    </svg>
  );
}

function TreeToolButton({ icon, label, tooltip, onClick, buttonRef, pressed }) {
  return (
    <button
      type="button"
      ref={buttonRef}
      className="build-tree-tool"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <TreeIcon kind={icon} />
      <span className="build-tree-tool-tip" role="tooltip">{tooltip}</span>
    </button>
  );
}

// Canvas 2D com pan (arrastar), zoom na roda centrado no cursor, tooltip no
// hover e clique para selecionar. Performance com ~5 mil nos: a camada
// estatica (arestas + nos base) e pre-renderizada uma vez num canvas
// offscreen e so reposicionada com drawImage; no zoom fechado, desenha so o
// viewport usando uma grade espacial (que tambem serve ao hit-test).
function TreeCanvas({
  nodes, edges, nodeById, className, classStartId, displayName,
  art, centerCircle,
  allocated, weapon1, weapon2, nextNotableId, highlightId, focusRequest, buildKey, interactive,
  heightClass, ariaLabel, onSelect,
  treeFullscreen, onToggleFullscreen, fullscreenBtnRef,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const viewRef = useRef({ cx: 0, cy: 0, scale: 0.04, fitScale: 0.04, initialized: false });
  const sizeRef = useRef({ w: 0, h: 0 });
  const dragRef = useRef(null);
  const interactedRef = useRef(false);
  const rafRef = useRef(0);
  const staticRef = useRef({ key: null, canvas: null, scale: 1, minX: 0, minY: 0 });
  const [hover, setHover] = useState(null);
  const lightTheme = useLightTheme();
  const C = lightTheme ? COLORS_LIGHT : COLORS;

  const bbox = useMemo(() => bboxOf(nodes), [nodes]);
  const nodeIdSet = useMemo(() => new Set(nodes.map((n) => String(n.skill))), [nodes]);
  const nearestById = useMemo(() => nearestNeighborDistances(nodes), [nodes]);
  const radiusOf = useCallback(
    (n, scale) => nodeRadius(n, scale, nearestById.get(String(n.skill))),
    [nearestById],
  );

  // Grade espacial: celulas de 600 unidades do mundo.
  const grid = useMemo(() => {
    const cell = 600;
    const map = new Map();
    for (const n of nodes) {
      if (typeof n.x !== 'number') continue;
      const key = `${Math.floor(n.x / cell)},${Math.floor(n.y / cell)}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(n);
    }
    return { cell, map };
  }, [nodes]);

  const nodesInRect = useCallback((minX, minY, maxX, maxY) => {
    const { cell, map } = grid;
    const out = [];
    const gx0 = Math.floor(minX / cell); const gx1 = Math.floor(maxX / cell);
    const gy0 = Math.floor(minY / cell); const gy1 = Math.floor(maxY / cell);
    for (let gx = gx0; gx <= gx1; gx += 1) {
      for (let gy = gy0; gy <= gy1; gy += 1) {
        const bucket = map.get(`${gx},${gy}`);
        if (bucket) out.push(...bucket);
      }
    }
    return out;
  }, [grid]);

  const fitTo = useCallback((box, maxScale) => {
    const { w, h } = sizeRef.current;
    if (!box || !w || !h) return;
    const bw = Math.max(1, box.maxX - box.minX);
    const bh = Math.max(1, box.maxY - box.minY);
    let scale = Math.min(w / bw, h / bh) * 0.94;
    if (maxScale) scale = Math.min(scale, maxScale);
    viewRef.current = {
      ...viewRef.current, cx: box.cx, cy: box.cy, scale, initialized: true,
    };
  }, []);

  // Circulo central da ascendencia/classe, como no jogo: imagem no meio
  // da arvore com os pontos da ascendencia dentro dele.
  const artCircle = centerCircle || null;

  const fitAll = useCallback(() => {
    if (!bbox) return;
    const { w, h } = sizeRef.current;
    const box = bbox;
    if (w && h) {
      viewRef.current.fitScale = Math.min(w / Math.max(1, box.maxX - box.minX), h / Math.max(1, box.maxY - box.minY)) * 0.94;
    }
    fitTo(box);
  }, [bbox, fitTo]);

  const centerOnBuild = useCallback(() => {
    // So nos deste desenho: alocado de outro conjunto (ex.: ascendencia
    // no canvas principal) nao entra nem no enquadramento.
    const allocatedNodes = [...allocated]
      .filter((id) => nodeIdSet.has(String(id)))
      .map((id) => nodeById.get(String(id))).filter(Boolean);
    const box = allocatedNodes.length ? bboxOf(allocatedNodes) : null;
    if (box) {
      // Respiro ao redor da build e teto de zoom para nao colar num no so.
      const pad = 900;
      fitTo({
        minX: box.minX - pad, maxX: box.maxX + pad,
        minY: box.minY - pad, maxY: box.maxY + pad, cx: box.cx, cy: box.cy,
      }, 0.34);
    } else {
      fitAll();
    }
  }, [allocated, nodeById, nodeIdSet, fitTo, fitAll]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(50, Math.floor(rect.width));
    const h = Math.max(50, Math.floor(rect.height));
    sizeRef.current = { w, h };
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    if (!viewRef.current.initialized) fitAll();
    const view = viewRef.current;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    if (!bbox) return;

    const toX = (x) => (x - view.cx) * view.scale + w / 2;
    const toY = (y) => (y - view.cy) * view.scale + h / 2;
    const viewMinX = view.cx - w / 2 / view.scale;
    const viewMaxX = view.cx + w / 2 / view.scale;
    const viewMinY = view.cy - h / 2 / view.scale;
    const viewMaxY = view.cy + h / 2 / view.scale;

    // Camada estatica pre-renderizada (so vale a pena na arvore grande).
    const useStatic = nodes.length > 500 && view.scale <= 0.2;
    if (useStatic) {
      const st = staticRef.current;
      if (st.key !== nodes || st.light !== lightTheme || !st.canvas) {
        const bw = bbox.maxX - bbox.minX;
        const bh = bbox.maxY - bbox.minY;
        const s0 = Math.min(0.09, 2400 / Math.max(1, bw), 2400 / Math.max(1, bh));
        // Margem maior que o maior raio desenhado: sem ela, no no limite
        // do bbox era cortado pelo canvas offscreen (semicirculo).
        const padPx = 16;
        const off = document.createElement('canvas');
        off.width = Math.max(2, Math.ceil(bw * s0) + padPx * 2);
        off.height = Math.max(2, Math.ceil(bh * s0) + padPx * 2);
        const octx = off.getContext('2d');
        const ox = (x) => (x - bbox.minX) * s0 + padPx;
        const oy = (y) => (y - bbox.minY) * s0 + padPx;
        octx.strokeStyle = C.edge;
        octx.lineWidth = 1;
        octx.beginPath();
        const oproj = { x: ox, y: oy, scale: s0 };
        for (const [a, b] of edges) traceConnection(octx, a, b, oproj);
        octx.stroke();
        for (const n of nodes) {
          if (typeof n.x !== 'number') continue;
          octx.fillStyle = n.isKeystone ? C.nodeKeystone
            : n.isNotable ? C.nodeNotable
              : n.isJewelSocket ? C.nodeJewel : C.node;
          octx.beginPath();
          octx.arc(ox(n.x), oy(n.y), radiusOf(n, s0), 0, Math.PI * 2);
          if (n.isMastery) { octx.strokeStyle = C.node; octx.lineWidth = 1; octx.stroke(); } else octx.fill();
        }
        staticRef.current = { key: nodes, light: lightTheme, canvas: off, scale: s0, minX: bbox.minX - padPx / s0, minY: bbox.minY - padPx / s0 };
      }
      const stNow = staticRef.current;
      const ratio = view.scale / stNow.scale;
      ctx.drawImage(
        stNow.canvas,
        toX(stNow.minX), toY(stNow.minY),
        stNow.canvas.width * ratio, stNow.canvas.height * ratio,
      );
    } else {
      // Zoom fechado (ou painel pequeno): vetor, so o viewport.
      const visible = nodesInRect(viewMinX - 400, viewMinY - 400, viewMaxX + 400, viewMaxY + 400);
      ctx.strokeStyle = C.edge;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const n of visible) {
        for (const outId of n.out || []) {
          const target = nodeById.get(String(outId));
          if (!target || !nodeIdSet.has(String(outId)) || typeof target.x !== 'number') continue;
          traceConnection(ctx, n, target, { x: toX, y: toY, scale: view.scale });
        }
      }
      ctx.stroke();
      for (const n of visible) {
        ctx.fillStyle = n.isKeystone ? C.nodeKeystone
          : n.isNotable ? C.nodeNotable
            : n.isJewelSocket ? C.nodeJewel : C.node;
        ctx.beginPath();
        ctx.arc(toX(n.x), toY(n.y), radiusOf(n, view.scale), 0, Math.PI * 2);
        if (n.isMastery) { ctx.strokeStyle = C.node; ctx.lineWidth = 1; ctx.stroke(); } else ctx.fill();
      }
    }

    // Imagem da ascendencia/classe no centro, POR CIMA da camada base
    // (o centro oficial e vazio; o circulo nao esconde no principal) e
    // com as ligacoes/nos da ascendencia redesenhados dentro dele.
    if (artCircle && art && art.label) {
      drawArtCircle(ctx, art, toX(artCircle.cx), toY(artCircle.cy),
        artCircle.r * view.scale, 0.38);
      ctx.strokeStyle = 'rgba(207,207,207,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const [a, b] of edges) {
        if (!a.ascendancyId || !b.ascendancyId) continue;
        traceConnection(ctx, a, b, { x: toX, y: toY, scale: view.scale });
      }
      ctx.stroke();
      for (const n of nodes) {
        if (!n.ascendancyId || typeof n.x !== 'number') continue;
        ctx.fillStyle = n.isNotable || n.isAscendancyStart
          ? C.nodeNotable : C.node;
        ctx.beginPath();
        ctx.arc(toX(n.x), toY(n.y), radiusOf(n, view.scale), 0, Math.PI * 2);
        ctx.fill();
      }
      // Inicios de classe, coletaveis de ato (ambos na linha do circulo)
      // e qualquer no principal cujo disco cruza a borda: redesenhados
      // INTEIROS por cima da imagem, para nenhum virar semicirculo.
      for (const n of nodes) {
        if (n.ascendancyId || typeof n.x !== 'number') continue;
        const onLine = n.classStartIndex != null
          || (n.isFree && Math.abs(Math.hypot(n.x - artCircle.cx, n.y - artCircle.cy) - artCircle.r) < 1);
        const crosses = discCrossesCircle(n.x, n.y,
          radiusOf(n, view.scale) / view.scale, artCircle.cx, artCircle.cy, artCircle.r);
        if (!onLine && !crosses) continue;
        // Coletavel de ato em cinza claro na linha do circulo (como na
        // prova aprovada), inicio de classe em ambar/bege.
        ctx.fillStyle = n.classStartIndex != null ? C.nodeNotable
          : n.isFree ? '#b8c4cc' : C.nodeJewel;
        ctx.beginPath();
        ctx.arc(toX(n.x), toY(n.y), radiusOf(n, view.scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,213,128,0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    const drawNode = (node, fill, ring, ringWidth, alpha) => {
      if (!node || typeof node.x !== 'number') return;
      // No principal TOTALMENTE atras do circulo central nao aparece por
      // cima da imagem; cruzando a borda, desenha inteiro (sem corte).
      if (artCircle && !node.ascendancyId
        && Math.hypot(node.x - artCircle.cx, node.y - artCircle.cy)
          + radiusOf(node, view.scale) / view.scale < artCircle.r) return;
      const x = toX(node.x);
      const y = toY(node.y);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) return;
      const r = radiusOf(node, view.scale);
      ctx.save();
      if (alpha != null) ctx.globalAlpha = alpha;
      if (fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (ring) {
        ctx.strokeStyle = ring;
        ctx.lineWidth = ringWidthScreen(ringWidth, view.scale);
        ctx.beginPath();
        ctx.arc(x, y, r + ringOffset(view.scale), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    };
    // REGRA do desenho: este canvas so desenha nos do conjunto `nodes`
    // dele. Conjuntos de destaque podem trazer ids de fora (faltantes
    // principais no painel, nos de outra ascendencia numa spec antiga);
    // sem este filtro eles eram desenhados nas coordenadas oficiais,
    // sobrepondo clusters. Aqui fora-do-conjunto e ignorado sempre.
    const byId = (id) => (nodeIdSet.has(String(id)) ? nodeById.get(String(id)) : null);
    const inSet = (set) => [...(set || [])].filter((id) => nodeIdSet.has(String(id)));

    // Arestas acesas entre nos alocados (e weapon sets ligados a eles).
    const lit = new Set([...inSet(allocated), ...inSet(weapon1), ...inSet(weapon2)]);
    if (classStartId != null && nodeIdSet.has(String(classStartId))) lit.add(String(classStartId));
    // Inicio da ascendencia aceso junto: caminho alocado conectado
    // ate o centro tambem em zoom out, sem buraco antes do circulo.
    const hasAscAllocated = [...lit].some((id) => nodeById.get(id)?.ascendancyId);
    if (hasAscAllocated) {
      const ascStart = nodes.find((n) => n.isAscendancyStart);
      if (ascStart) lit.add(String(ascStart.skill));
    }
    if (lit.size) {
      ctx.strokeStyle = C.edgeAllocated;
      ctx.lineWidth = Math.max(1.7, Math.min(3.2, view.scale * 10));
      ctx.beginPath();
      const seen = new Set();
      for (const id of lit) {
        const node = byId(id);
        if (!node || typeof node.x !== 'number') continue;
        for (const otherId of [...(node.out || []), ...(node.in || [])]) {
          const otherKey = String(otherId);
          if (!lit.has(otherKey)) continue;
          const pair = id < otherKey ? `${id}|${otherKey}` : `${otherKey}|${id}`;
          if (seen.has(pair)) continue;
          seen.add(pair);
          const other = byId(otherKey);
          if (!other || typeof other.x !== 'number') continue;
          traceConnection(ctx, node, other, { x: toX, y: toY, scale: view.scale });
        }
      }
      ctx.stroke();
    }

    for (const id of inSet(weapon1)) drawNode(byId(id), C.weapon1, '#ffcdd2', 1.6);
    for (const id of inSet(weapon2)) drawNode(byId(id), C.weapon2, '#c8e6c9', 1.6);
    // Unico destaque de proximo passo: anel laranja-marrom no proximo
    // ponto notavel, pequeno e acompanhando o zoom (drawNode ja aplica
    // ringOffset/ringWidthScreen com clamp).
    if (nextNotableId != null) {
      drawNode(byId(nextNotableId), '#2e1a08', C.nextNotable, 2.4);
    }
    for (const id of inSet(allocated)) {
      const node = byId(id);
      if (!node || typeof node.x !== 'number') continue;
      // Halo translucido no lugar de shadowBlur (bem mais barato no pan).
      const x = toX(node.x);
      const y = toY(node.y);
      if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      ctx.fillStyle = 'rgba(255, 152, 0, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, radiusOf(node, view.scale) + haloOffset(view.scale), 0, Math.PI * 2);
      ctx.fill();
      drawNode(node, C.allocated, null, 0);
      drawNode(node, null, C.allocatedCore, 1);
    }
    if (highlightId != null) drawNode(byId(highlightId), null, C.highlight, 2.4);
    if (hover && hover.node && nodeIdSet.has(String(hover.node.skill))) {
      drawNode(hover.node, null, 'rgba(255,255,255,0.65)', 1.4);
    }

    // Rotulos: UM nome so no centro — o da imagem exibida (classe base
    // ou ascendencia). O rotulo do inicio da classe so aparece quando
    // nao ha imagem/nome central (classe sem arte), senao os dois nomes
    // se sobrepoem na borda do circulo ("Tactician" sobre "Mercenary").
    // Notaveis/keystones ganham rotulo no zoom fechado.
    ctx.textAlign = 'center';
    if (view.scale >= 0.07 && classStartId != null && className && !(art && art.label && artCircle)) {
      const start = nodeById.get(String(classStartId));
      if (start && nodeIdSet.has(String(classStartId)) && typeof start.x === 'number') {
        ctx.font = '600 11px "Segoe UI", sans-serif';
        const labelY = toY(start.y) - radiusOf(start, view.scale) - 12;
        ctx.strokeStyle = 'rgba(13,13,15,0.9)';
        ctx.lineWidth = 3;
        ctx.strokeText(tr(className), toX(start.x), labelY);
        ctx.fillStyle = 'rgba(207,207,207,0.9)';
        ctx.fillText(tr(className), toX(start.x), labelY);
      }
    }
    if (art && art.label && artCircle) {
      // Nome unico da imagem, DENTRO do circulo e proporcional ao
      // raio em tela: em zoom out encolhe junto com o circulo, nunca
      // vaza para fora nem cobre a imagem com fonte fixa.
      const centerLabel = tr(art.label);
      const rPx = artCircle.r * view.scale;
      const layout = centerLabelLayout(rPx, centerLabel, (text, fontPx) => {
        ctx.font = `600 ${fontPx}px "Segoe UI", sans-serif`;
        return ctx.measureText(text).width;
      });
      if (layout.visible) {
        const cxPx = toX(artCircle.cx) + layout.xOffset;
        const cyPx = toY(artCircle.cy) + layout.yOffset;
        ctx.font = `600 ${layout.fontPx}px "Segoe UI", sans-serif`;
        ctx.textBaseline = 'middle';
        const padX = Math.min(8, layout.fontPx * 0.45);
        ctx.fillStyle = 'rgba(13,13,15,0.55)';
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(cxPx - layout.widthPx / 2 - padX, cyPx - layout.heightPx / 2,
            layout.widthPx + padX * 2, layout.heightPx, layout.heightPx / 2);
        } else {
          ctx.rect(cxPx - layout.widthPx / 2 - padX, cyPx - layout.heightPx / 2,
            layout.widthPx + padX * 2, layout.heightPx);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(13,13,15,0.9)';
        ctx.lineWidth = Math.max(1, layout.fontPx * 0.16);
        ctx.strokeText(centerLabel, cxPx, cyPx);
        ctx.fillStyle = 'rgba(255,213,128,0.95)';
        ctx.fillText(centerLabel, cxPx, cyPx);
        ctx.textBaseline = 'alphabetic';
      }
    }
    if (view.scale >= 0.2) {
      const visible = nodesInRect(viewMinX, viewMinY, viewMaxX, viewMaxY)
        // Inicio de ascendencia/classe nao ganha segundo rotulo: o nome
        // central ja e o unico (sem imagem central, o inicio da
        // ascendencia continua rotulado).
        .filter((n) => (n.isNotable || n.isKeystone
          || (n.isAscendancyStart && !(art && art.label && artCircle))) && n.name)
        .filter((n) => !artCircle || n.ascendancyId
          || Math.hypot(n.x - artCircle.cx, n.y - artCircle.cy) >= artCircle.r);
      if (visible.length <= 90) {
        ctx.fillStyle = C.label;
        ctx.font = '11px "Segoe UI", sans-serif';
        for (const n of visible) {
          ctx.fillText(displayName ? displayName(n) : n.name, toX(n.x), toY(n.y) - radiusOf(n, view.scale) - 5);
        }
      }
    }
  }, [nodes, edges, nodeById, nodeIdSet, bbox, allocated, weapon1, weapon2,
    nextNotableId, highlightId, hover, fitAll, nodesInRect, radiusOf,
    className, classStartId, displayName, art, artCircle, edges, C, lightTheme]);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      draw();
    });
  }, [draw]);

  useEffect(() => { scheduleDraw(); }, [scheduleDraw]);

  // Redimensionamento: mantem o centro, so redesenha (e enquadra na 1a vez).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => scheduleDraw());
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [scheduleDraw]);

  // Troca de conjunto de nos (ex.: outra ascendencia): reenquadra.
  const nodesKeyRef = useRef(null);
  useEffect(() => {
    if (nodesKeyRef.current !== nodes) {
      nodesKeyRef.current = nodes;
      viewRef.current.initialized = false;
      interactedRef.current = false;
      scheduleDraw();
    }
  }, [nodes, scheduleDraw]);

  // Build nova carregada: centraliza nela se o usuario ainda nao mexeu no mapa.
  const buildKeyRef = useRef(null);
  useEffect(() => {
    if (buildKey && buildKey !== buildKeyRef.current) {
      buildKeyRef.current = buildKey;
      if (!interactedRef.current && allocated.size) {
        centerOnBuild();
        scheduleDraw();
      }
    }
  }, [buildKey, allocated, centerOnBuild, scheduleDraw]);

  // Pedido externo de centralizar num no (lista de faltantes, busca etc.).
  const focusNonceRef = useRef(0);
  useEffect(() => {
    if (!focusRequest || focusRequest.nonce === focusNonceRef.current) return;
    focusNonceRef.current = focusRequest.nonce;
    if (!nodeIdSet.has(String(focusRequest.id))) return;
    const node = nodeById.get(String(focusRequest.id));
    if (!node || typeof node.x !== 'number') return;
    interactedRef.current = true;
    viewRef.current.cx = node.x;
    viewRef.current.cy = node.y;
    viewRef.current.scale = Math.max(viewRef.current.scale, 0.32);
    viewRef.current.initialized = true;
    scheduleDraw();
  }, [focusRequest, nodeById, nodeIdSet, scheduleDraw]);

  const hitTest = useCallback((mx, my) => {
    const { w, h } = sizeRef.current;
    const view = viewRef.current;
    const wx = view.cx + (mx - w / 2) / view.scale;
    const wy = view.cy + (my - h / 2) / view.scale;
    const reach = Math.max(140, 16 / view.scale);
    const candidates = nodesInRect(wx - reach, wy - reach, wx + reach, wy + reach);
    let best = null;
    let bestDist = Infinity;
    const insideCenter = artCircle
      && Math.hypot(wx - artCircle.cx, wy - artCircle.cy) < artCircle.r;
    for (const n of candidates) {
      // Dentro do circulo central so a ascendencia responde ao mouse;
      // no principal atras da imagem nunca recebe hover/clique.
      if (insideCenter && !n.ascendancyId) continue;
      if (!insideCenter && n.ascendancyId) continue;
      const dx = n.x - wx;
      const dy = n.y - wy;
      const dist = Math.hypot(dx, dy);
      const limit = Math.max(reach * 0.55, nodeRadius(n, view.scale) / view.scale + 30);
      if (dist <= limit && dist < bestDist) {
        best = n;
        bestDist = dist;
      }
    }
    return best;
  }, [nodesInRect, artCircle]);

  // Zoom na roda centrado no cursor (listener nao-passivo p/ preventDefault).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !interactive) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = event.clientX - rect.left;
      const my = event.clientY - rect.top;
      const { w, h } = sizeRef.current;
      const view = viewRef.current;
      const wx = view.cx + (mx - w / 2) / view.scale;
      const wy = view.cy + (my - h / 2) / view.scale;
      const factor = Math.exp(-event.deltaY * 0.0016);
      const minScale = Math.max(0.008, view.fitScale * 0.65);
      const scale = Math.max(minScale, Math.min(1.4, view.scale * factor));
      view.scale = scale;
      view.cx = wx - (mx - w / 2) / scale;
      view.cy = wy - (my - h / 2) / scale;
      interactedRef.current = true;
      scheduleDraw();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [interactive, scheduleDraw]);

  const pointerPos = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event) => {
    if (!interactive) return;
    const pos = pointerPos(event);
    dragRef.current = { startX: pos.x, startY: pos.y, cx: viewRef.current.cx, cy: viewRef.current.cy, moved: false };
    canvasRef.current.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event) => {
    const pos = pointerPos(event);
    const drag = dragRef.current;
    if (drag && interactive) {
      const dx = pos.x - drag.startX;
      const dy = pos.y - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) {
        interactedRef.current = true;
        viewRef.current.cx = drag.cx - dx / viewRef.current.scale;
        viewRef.current.cy = drag.cy - dy / viewRef.current.scale;
        setHover(null);
        scheduleDraw();
        return;
      }
    }
    const node = hitTest(pos.x, pos.y);
    setHover((prev) => {
      if (!node) return prev ? null : prev;
      if (prev && prev.node === node && Math.abs(prev.x - pos.x) < 3 && Math.abs(prev.y - pos.y) < 3) return prev;
      return { node, x: pos.x, y: pos.y };
    });
  };

  const onPointerUp = (event) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && drag.moved) return;
    const pos = pointerPos(event);
    const node = hitTest(pos.x, pos.y);
    if (node && onSelect) onSelect(node);
  };

  return (
    <div className="build-canvas-block">
    <div className={`build-canvas-wrap ${heightClass || ''}`} ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="build-canvas"
        role="img"
        aria-label={ariaLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => { dragRef.current = null; setHover(null); }}
      />
      {interactive && (
        <div className="build-tree-tools" role="toolbar" aria-label="Controles da árvore de passivas">
          <TreeToolButton
            icon="center"
            label="Centralizar na build"
            tooltip="Centralizar na build — enquadra os pontos alocados"
            onClick={() => { centerOnBuild(); scheduleDraw(); }}
          />
          <TreeToolButton
            icon="fit"
            label="Ver árvore toda"
            tooltip="Ver árvore toda — mostra a árvore inteira"
            onClick={() => { fitAll(); scheduleDraw(); }}
          />
          {onToggleFullscreen && (
            <TreeToolButton
              icon={treeFullscreen ? 'compress' : 'expand'}
              buttonRef={fullscreenBtnRef}
              pressed={Boolean(treeFullscreen)}
              label={treeFullscreen
                ? 'Sair da tela cheia da árvore de passivas'
                : 'Abrir a árvore de passivas em tela cheia'}
              tooltip={treeFullscreen
                ? 'Sair da tela cheia — volta para a janela normal (Esc também sai)'
                : 'Tela cheia — abre a árvore em tela cheia (Esc para sair)'}
              onClick={onToggleFullscreen}
            />
          )}
        </div>
      )}
      {hover && hover.node && (
        <div
          className="build-tooltip"
          style={{
            left: Math.min(hover.x + 14, Math.max(8, sizeRef.current.w - 270)),
            top: Math.max(8, hover.y + 14),
          }}
        >
          <div className="build-tooltip-name">{displayName ? displayName(hover.node) : (hover.node.name || 'Passiva')}</div>
          <div className="build-tooltip-type">{nodeTypeLabel(hover.node)}</div>
          {(hover.node.stats || []).map((stat, i) => (
            <div key={i} className="build-tooltip-stat">
              {translateText(cleanStat(stat)).split('\n').map((line, j) => <div key={j}>{line}</div>)}
            </div>
          ))}
        </div>
      )}
    </div>
    </div>
  );
}

// Lista de chips de nos com teto inicial (listas de futuros/faltantes podem
// passar de cem itens na selecao manual).
function ChipList({ entries, nodeById, onCenter, extraFor, initial = 40 }) {
  const [expanded, setExpanded] = useState(false);
  const list = entries || [];
  const visible = expanded ? list : list.slice(0, initial);
  return (
    <div className="build-chip-list">
      {visible.map((entry) => {
        const id = entryId(entry);
        const node = id ? nodeById.get(id) : null;
        const name = (entry && typeof entry === 'object' && entry.name)
          || (node && tr(node.name)) || (id ? `Nó ${id}` : 'Nó');
        const extra = extraFor ? extraFor(entry) : null;
        return (
          <button
            key={`${id}-${name}`}
            type="button"
            className="build-chip"
            onClick={() => id && onCenter(id)}
            title="Centralizar na árvore"
          >
            {name}
            {extra ? <span className="build-chip-extra">{extra}</span> : null}
          </button>
        );
      })}
      {list.length > initial && (
        <button
          type="button"
          className="build-btn build-btn-small"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Mostrar menos' : `Mostrar todos (${list.length})`}
        </button>
      )}
    </div>
  );
}

// ---------- aba ----------

export default function BuildValidatorTab({ pendingDownload = null, onConsumePendingDownload = null } = {}) {
  // So da sessao: a aba abre limpa a cada abertura do app (modo
  // iniciante, sem selecao nem build importada). Trocar de aba e
  // voltar dentro da sessao mantem o que a pessoa fez.
  const [session] = useState(() => buildTabSession.current || {});

  // Arvore oficial (via Electron, com cache) e referencias decodificadas.
  const [treeData, setTreeData] = useState(null);
  const [treeMeta, setTreeMeta] = useState(null);
  const [treeError, setTreeError] = useState(null);
  const [treeLoading, setTreeLoading] = useState(true);
  const [refs, setRefs] = useState(null); // null = ainda preparando
  const [refsError, setRefsError] = useState(null);

  // Entrada do usuario.
  const [mode, setMode] = useState(session.mode === 'import' ? 'import' : 'manual');
  const [input, setInput] = useState(session.input || '');
  const [importedBuild, setImportedBuild] = useState(session.importedBuild || null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);
  // Link de guia reconhecido (Mobalytics/Maxroll/poe.ninja): passo a passo
  // para copiar o codigo no site; a fonte fica guardada para atribuir a
  // build quando o codigo for colado.
  const [importGuide, setImportGuide] = useState(null);
  // Painel de importacao recolhido por padrao: a aba abre no modo
  // iniciante; importar e caminho de veterano, atras de um botao discreto.
  // Nao persiste: reabrir o app nao ressuscita o painel aberto.
  const [importPanelOpen, setImportPanelOpen] = useState(false);
  // Passo unico de importacao dentro do painel do guia (referencia
  // so-guia sem link publico de codigo): campo proprio, sempre vazio ao
  // abrir, colar ja importa. Nao mistura com o campo da tela inicial.
  const [guideImportOpen, setGuideImportOpen] = useState(false);
  const [guideImportText, setGuideImportText] = useState('');
  const [guideImportError, setGuideImportError] = useState(null);
  // Sub-aba: 'tree' (selecionar build + arvore) ou 'gear' (skills e
  // equipamentos nos slots). Trocar nao perde estado.
  const [subTab, setSubTab] = useState(session.subTab === 'gear' ? 'gear' : 'tree');
  const [importedSource, setImportedSource] = useState(session.importSource || null);
  const [manual, setManual] = useState({
    className: '', ascendancyName: '', weaponType: '',
    ...(session.manual || {}),
  });
  const [level, setLevel] = useState(
    Number.isFinite(Number(session.level)) && Number(session.level) > 0 ? Number(session.level) : 1,
  );
  const [specIndex, setSpecIndex] = useState(Number(session.specIndex) || 0);
  const [selectedReferenceId, setSelectedReferenceId] = useState(session.selectedReferenceId || '');
  // Progresso por clique no proximo notavel: ajuste de orcamento
  // (bonusPoints, pode ser negativo) + pilha para desfazer o ultimo
  // avanco. Persistidos junto do resto do estado da aba.
  const [bonusPoints, setBonusPoints] = useState(
    Number.isFinite(Number(session.bonusPoints)) ? Number(session.bonusPoints) : 0,
  );
  const [progressStack, setProgressStack] = useState(
    Array.isArray(session.progressStack)
      ? session.progressStack.filter((e) => e && Number.isFinite(Number(e.level)))
        .map((e) => ({ level: Number(e.level), bonusPoints: Number(e.bonusPoints) || 0 }))
      : [],
  );
  const [weaponOverride, setWeaponOverride] = useState(session.weaponOverride || '');
  // Progressao manipulavel da build importada: passo atual na ordem
  // do guia (null = fronteira da etapa selecionada) + pilha do
  // Desfazer do clique no proximo notavel, igual as referencias.
  const [importedStep, setImportedStep] = useState(
    Number.isFinite(Number(session.importedStep)) && session.importedStep != null
      ? Number(session.importedStep) : null,
  );
  const [importedUndo, setImportedUndo] = useState(
    Array.isArray(session.importedUndo)
      ? session.importedUndo.filter((e) => e && Number.isFinite(Number(e.step)))
        .map((e) => ({ step: Number(e.step), specIndex: Number(e.specIndex) || 0 }))
      : [],
  );

  // Comparacao com uma segunda build.
  const [compareInput, setCompareInput] = useState(session.compareInput || '');
  const [compareBuild, setCompareBuild] = useState(session.compareBuild || null);
  const [compareSpecIndex, setCompareSpecIndex] = useState(Number(session.compareSpecIndex) || 0);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState(null);

  // Canvas / selecao.
  const [selectedNode, setSelectedNode] = useState(null);
  const [highlightId, setHighlightId] = useState(null);
  const [focusRequest, setFocusRequest] = useState(null);
  const [search, setSearch] = useState(session.search || '');
  const [searchIndex, setSearchIndex] = useState(0);
  const searchListRef = useRef(null);
  const canvasSectionRef = useRef(null);

  // Tela cheia da arvore: a MESMA secao vira overlay fixo (CSS), sem
  // remontar os canvases — pan/zoom/selecao sobrevivem a entrar e sair,
  // e o ResizeObserver do TreeCanvas redesenha no novo tamanho. Se a
  // Fullscreen API aceitar, o overlay tambem ocupa o monitor; se falhar
  // (ou nao existir), o overlay sozinho ja preenche a janela do app.
  const [treeFullscreen, setTreeFullscreen] = useState(false);
  const fullscreenBtnRef = useRef(null);
  const wasFullscreenRef = useRef(false);

  const closeTreeFullscreen = useCallback(() => {
    setTreeFullscreen(false);
    if (typeof document !== 'undefined' && document.fullscreenElement
      && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const openTreeFullscreen = useCallback(() => {
    setTreeFullscreen(true);
    const section = canvasSectionRef.current;
    if (section && typeof section.requestFullscreen === 'function') {
      try {
        const result = section.requestFullscreen();
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch (e) { /* sem fullscreen do monitor: fica o overlay */ }
    }
  }, []);

  useEffect(() => {
    if (!treeFullscreen) {
      if (wasFullscreenRef.current) {
        wasFullscreenRef.current = false;
        if (fullscreenBtnRef.current) fullscreenBtnRef.current.focus();
      }
      return undefined;
    }
    wasFullscreenRef.current = true;
    if (fullscreenBtnRef.current) fullscreenBtnRef.current.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') closeTreeFullscreen();
    };
    // Esc com fullscreen do monitor sai dele sem passar pelo keydown:
    // se o elemento em fullscreen sumiu, fecha o overlay junto.
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setTreeFullscreen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [treeFullscreen, closeTreeFullscreen]);

  const loadTree = useCallback(async () => {
    setTreeLoading(true);
    setTreeError(null);
    try {
      const api = window.electronAPI;
      if (!api || typeof api.getBuildTree !== 'function') {
        throw new Error('A árvore de passivas só carrega dentro do app (Electron).');
      }
      const res = await api.getBuildTree();
      if (!res || res.error || !res.nodes) {
        throw new Error((res && res.error) || 'Não foi possível carregar a árvore de passivas.');
      }
      setTreeData(res);
      setTreeMeta({ fetchedAt: res.fetchedAt, fromCache: res.fromCache, stale: res.stale });
    } catch (e) {
      setTreeError(e.message || 'Não foi possível carregar a árvore de passivas.');
    } finally {
      setTreeLoading(false);
    }
  }, []);

  useEffect(() => { loadTree(); }, [loadTree]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => prepareReferences(referencias.references || []))
      .then((prepared) => { if (!cancelled) setRefs(Array.isArray(prepared) ? prepared : []); })
      .catch(() => {
        if (!cancelled) {
          setRefs([]);
          setRefsError('Não foi possível preparar as builds de referência; a validação segue sem comparação com elas.');
        }
      });
    return () => { cancelled = true; };
  }, []);

  // Guarda o estado so na memoria da sessao: trocar de aba e voltar
  // mantem tudo; fechar o app zera a aba.
  useEffect(() => {
    buildTabSession.current = {
      mode, input, compareInput, manual, level, specIndex, weaponOverride,
      selectedReferenceId, importSource: importedSource, bonusPoints, progressStack,
      importedBuild, compareBuild, compareSpecIndex, subTab, search,
      importedStep, importedUndo,
    };
  }, [mode, input, compareInput, manual, level, specIndex, weaponOverride, selectedReferenceId, importedSource, bonusPoints, progressStack, importedBuild, compareBuild, compareSpecIndex, subTab, search, importedStep, importedUndo]);

  // Limpa texto/estado de importacao pendente: trocar de classe,
  // ascendencia ou arma (ou reabrir o painel) nunca reaproveita texto
  // antigo — colar substitui, nao concatena.
  const clearImportFields = useCallback(() => {
    setInput('');
    setImportGuide(null);
    setImportError(null);
    setGuideImportOpen(false);
    setGuideImportText('');
    setGuideImportError(null);
  }, []);

  // Indices da arvore para desenho/busca (a logica usa o indexTree dela).
  const treeIndex = useMemo(() => {
    if (!treeData) return null;
    try { return indexTree(treeData); } catch (e) { return null; }
  }, [treeData]);

  // Importar arquivo .build precisa dos ids de texto das passivas.
  // Se a arvore em memoria veio de cache antigo (sem esses ids), o
  // app busca a arvore nova na hora, espera e segue a importacao
  // sozinho — nada de pedir para fechar/abrir o app.
  const ensureTreeForBuildFile = useCallback(async () => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    const { index, data } = await ensurePassiveTreeIndex(
      treeIndex,
      api && typeof api.getBuildTree === 'function' ? () => api.getBuildTree() : null,
    );
    if (data) {
      setTreeData(data);
      setTreeMeta({ fetchedAt: data.fetchedAt, fromCache: data.fromCache, stale: data.stale });
      setTreeError(null);
    }
    return index;
  }, [treeIndex]);

  const nodeById = useMemo(() => {
    const map = new Map();
    if (treeIndex) {
      for (const node of treeIndex.nodesById.values()) map.set(String(node.skill), node);
    }
    return map;
  }, [treeIndex]);

  // A build importada manda: substitui tudo atomicamente e sincroniza
  // classe/ascendencia/arma/nivel dos filtros a partir dela, sem
  // deixar referencia, comparacao ou selecao da build anterior.
  // Vale para codigo, link e arquivo baixado (.build/.zip).
  const applyImportedBuild = useCallback((build, inputLabel, options = {}) => {
    setImportedBuild(build);
    setImportedSource(build.importSource || null);
    setImportGuide(null);
    setImportPanelOpen(false);
    setGuideImportOpen(false);
    setGuideImportText('');
    setGuideImportError(null);
    setInput(inputLabel);
    setMode('import');
    setManual(importedBuildSelection(build));
    setSelectedReferenceId('');
    setCompareBuild(null);
    setCompareInput('');
    setCompareError(null);
    setSearch('');
    if (!options.keepSpec) {
      const picked = pickSpecIndex(build);
      setSpecIndex(picked);
      setImportedStep(progressionStepForStage(importedProgression(build), picked));
      setImportedUndo([]);
    }
    if (!options.keepLevel && Number(build.level) > 0) setLevel(Number(build.level));
    if (!options.keepWeapon) setWeaponOverride('');
    setSelectedNode(null);
    setHighlightId(null);
  }, []);

  const importBuild = useCallback(async (text, options = {}) => {
    setImporting(true);
    setImportError(null);
    if (options.guideStep || options.guidePanel) setGuideImportError(null);
    try {
      const pending = options.source || (importGuide
        ? { site: importGuide.site, label: importGuide.label, url: importGuide.url }
        : null);
      const index = detectImportSource(String(text || '').trim()).kind === 'build-file'
        ? await ensureTreeForBuildFile() : treeIndex;
      const build = assertBuild(await decodeInput(text, pending, index));
      applyImportedBuild(build, String(text || ''), options);
      return true;
    } catch (e) {
      if (options.guideStep || options.guidePanel) {
        // Erro fica no painel do guia, sem fechar o passo: a pessoa
        // corrige ali mesmo, sem subir a tela nem importar de novo.
        setGuideImportError(e && e.guide
          ? `Esse é o link da página do ${e.guide.label}, e o site do guia não entrega o código direto para o app. Abra o guia, copie o código da build lá e cole aqui.`
          : (e.message || 'Não consegui ler essa build.'));
      } else if (e && e.guide) {
        // Link de guia: nao e erro, e o fluxo guiado de copiar o codigo.
        setImportGuide(e.guide);
        setImportError(null);
      } else {
        setImportError(e.message || 'Não consegui ler essa build.');
      }
      return false;
    } finally {
      setImporting(false);
    }
  }, [importGuide, treeIndex, ensureTreeForBuildFile, applyImportedBuild]);

  // Arquivo baixado do guia (.build solto ou .zip com um .build por
  // etapa): o caso do guia sem "Copy Code", so "Export Planner".
  const importBuildFile = useCallback(async (file, options = {}) => {
    if (!file) return false;
    setImporting(true);
    setImportError(null);
    if (options.guideStep || options.guidePanel) setGuideImportError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const index = await ensureTreeForBuildFile();
      const build = assertBuild(await importBuildFileBytes(bytes, file.name, index));
      build.importSource = options.source
        || { site: 'arquivo', label: file.name, url: build.link || null };
      applyImportedBuild(build, file.name, options);
      return true;
    } catch (e) {
      const message = e.message || 'Não consegui ler esse arquivo de build.';
      if (options.guideStep || options.guidePanel) setGuideImportError(message);
      else setImportError(message);
      return false;
    } finally {
      setImporting(false);
    }
  }, [ensureTreeForBuildFile, applyImportedBuild]);

  // Build detectada nos Downloads (vigia ligado em Configuracoes):
  // um clique importa, ignorar descarta. Nunca entra sozinha.
  const importPendingDownload = async () => {
    if (!pendingDownload) return;
    const data = pendingDownload.data;
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data || []);
    const ok = await importBuildFile({
      name: pendingDownload.name,
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    }, {});
    if (ok && onConsumePendingDownload) onConsumePendingDownload();
  };

  const generalFileRef = useRef(null);
  const guideFileRef = useRef(null);
  const dropFile = (options) => (event) => {
    event.preventDefault();
    const file = event.dataTransfer && event.dataTransfer.files
      && event.dataTransfer.files[0];
    if (file) importBuildFile(file, options);
  };

  // --- Iniciante: builds sugeridas para classe/ascendencia/arma ---
  const suggestionResult = useMemo(() => {
    const empty = { exact: [], closest: [], suggestions: [], hasExact: false, hasExactWithCode: false };
    if (!Array.isArray(refs)) return empty;
    if (!manual.className && !manual.ascendancyName && !manual.weaponType) return empty;
    return suggestBuilds(refs, {
      className: manual.className || null,
      ascendancyName: manual.ascendancyName || null,
      weaponType: manual.weaponType || null,
      level,
    });
  }, [refs, manual, level]);

  // A mais comum da combinacao ja vem aplicada; clicar noutra troca.
  // So aplica sozinha referencia exata com codigo (preenche a arvore);
  // referencia so de guia ou combinacao proxima espera o clique.
  const selectedSuggestion = useMemo(() => {
    const list = suggestionResult.suggestions;
    if (!list.length) return null;
    const chosen = list.find((item) => String(item.reference.id) === String(selectedReferenceId));
    if (chosen) return chosen;
    return list.find((item) => item.exact && item.reference.build?.specs?.length) || null;
  }, [suggestionResult, selectedReferenceId]);
  const selectedReference = selectedSuggestion ? selectedSuggestion.reference : null;
  // Referencia so-guia selecionada (sem codigo): painel do guia em vez de
  // arvore vazia com contadores/erros de build manual zerada.
  const guidePanel = mode === 'manual' && selectedReference
    ? guideReferencePanel(selectedReference, level) : null;
  const guideOnlySelected = !!guidePanel;

  // Arvore preenchida ate o nivel a partir da build sugerida.
  const filled = useMemo(() => {
    if (mode !== 'manual' || !selectedReference?.build?.specs?.length || !treeIndex) return null;
    try { return fillBuildForLevel(selectedReference, treeIndex, level, { extraPoints: bonusPoints }); } catch (e) { return null; }
  }, [mode, selectedReference, treeIndex, level, bonusPoints]);

  // Build efetiva: importada ou manual, com nivel/arma editaveis por cima.
  const manualBuild = useMemo(() => {
    if (filled) return filled.build;
    if (!manual.className) return null;
    const cls = (CLASSES || []).find((c) => c.name === manual.className);
    const asc = cls ? (cls.ascendancies || []).find((a) => a.name === manual.ascendancyName) : null;
    const treeClassIndex = treeData && Array.isArray(treeData.classes)
      ? treeData.classes.findIndex((c) => c.name === manual.className)
      : -1;
    return {
      level,
      className: manual.className,
      ascendancyName: manual.ascendancyName || null,
      specs: [{
        title: 'Seleção manual',
        treeVersion: null,
        classId: treeClassIndex >= 0 ? treeClassIndex : (CLASSES || []).findIndex((c) => c.name === manual.className),
        ascendancyId: asc ? asc.id : null,
        nodes: [],
        weaponSet1: [],
        weaponSet2: [],
      }],
      skills: [],
      items: [],
      weaponType: manual.weaponType || null,
      source: 'manual',
    };
  }, [filled, manual, level, treeData]);

  const baseBuild = mode === 'manual' ? manualBuild : importedBuild;
  // Build importada ativa: tela so dela — sem erros/avisos de validacao,
  // sem comparacao automatica com build sugerida/referencia e sem a
  // secao do iniciante por cima. Erro de importacao em si continua visivel.
  const importedActive = mode === 'import' && !!importedBuild;
  const build = useMemo(() => {
    if (!baseBuild) return null;
    return {
      ...baseBuild,
      level,
      weaponType: mode === 'manual' ? baseBuild.weaponType : (weaponOverride || baseBuild.weaponType),
    };
  }, [baseBuild, level, mode, weaponOverride]);

  const spec = build && build.specs.length
    ? build.specs[Math.max(0, Math.min(specIndex, build.specs.length - 1))]
    : null;
  const effectiveSpecIndex = build
    ? Math.max(0, Math.min(specIndex, build.specs.length - 1))
    : 0;

  // Build importada convertida para a ordem de progressao do guia:
  // a barrinha move os nos passo a passo, sem foto estatica.
  const progression = useMemo(
    () => (importedActive ? importedProgression(build) : null),
    [importedActive, build],
  );
  const progressionStep = progression
    ? Math.max(0, Math.min(
      importedStep != null ? importedStep : progressionStepForStage(progression, effectiveSpecIndex),
      progression.totalSteps,
    ))
    : 0;
  const progressionState = progression ? progression.states[progressionStep] : null;
  const progressionStage = progression
    ? progression.boundaries[progressionStageAt(progression, progressionStep)] : null;

  const result = useMemo(() => {
    if (!build || !spec || !treeIndex || refs === null) return null;
    try {
      return validateBuild(build, effectiveSpecIndex, treeIndex, importedActive ? [] : refs);
    } catch (e) {
      return { error: 'A validação falhou para essa build. Confira o código/etapa e tente de novo.' };
    }
  }, [build, spec, effectiveSpecIndex, treeIndex, refs, importedActive]);

  const compareResult = useMemo(() => {
    if (!build || !spec || !compareBuild || !treeIndex) return null;
    try {
      return compareBuilds(build, effectiveSpecIndex, compareBuild, compareSpecIndex, treeIndex);
    } catch (e) {
      return { error: 'Não foi possível comparar as builds.' };
    }
  }, [build, spec, effectiveSpecIndex, compareBuild, compareSpecIndex, treeIndex]);

  const runCompare = useCallback(async () => {
    setComparing(true);
    setCompareError(null);
    try {
      const index = detectImportSource(String(compareInput || '').trim()).kind === 'build-file'
        ? await ensureTreeForBuildFile() : treeIndex;
      const other = assertBuild(await decodeInput(compareInput, null, index));
      setCompareBuild(other);
      setCompareSpecIndex(pickSpecIndex(other));
    } catch (e) {
      setCompareError(e.message || 'Não consegui ler a segunda build.');
    } finally {
      setComparing(false);
    }
  }, [compareInput, treeIndex, ensureTreeForBuildFile]);

  // Ascendencia da build (importada ou sugerida): so ela aparece no
  // painel; a arvore principal nao recebe no de ascendencia nenhum.
  const ascendancyId = useMemo(() => {
    if (build?.ascendancyName) {
      for (const cls of CLASSES || []) {
        const asc = (cls.ascendancies || []).find((a) => a.name === build.ascendancyName);
        if (asc) return asc.id;
      }
      if (treeData && Array.isArray(treeData.classes)) {
        for (const cls of treeData.classes) {
          const asc = (cls.ascendancies || []).find((a) => a.name === build.ascendancyName);
          if (asc) return asc.id;
        }
      }
    }
    if (spec && typeof spec.ascendancyId === 'string' && /[A-Za-z]/.test(spec.ascendancyId)) {
      return spec.ascendancyId;
    }
    return null;
  }, [build, treeData, spec]);

  // Conjuntos visiveis por construcao: principal sem ascendencias,
  // painel so com a ascendencia selecionada.
  const visible = useMemo(
    () => (treeIndex ? visibleTreeNodes(treeIndex, ascendancyId) : { main: [], ascendancy: [] }),
    [treeIndex, ascendancyId],
  );
  const mainNodes = visible.main;
  const ascendancyNodes = visible.ascendancy;
  // Inicio rotulado e o da classe da build (o nome interno do no e da
  // classe antiga que compartilha o inicio, ex.: Druid/Templar).
  const playerClassName = (build && build.className) || manual.className || null;
  const playerAscendancyName = (build && build.ascendancyName) || manual.ascendancyName || null;
  const classStartId = useMemo(() => {
    if (!treeIndex || !playerClassName) return null;
    const id = treeIndex.classStartByName.get(playerClassName);
    return id == null ? null : String(id);
  }, [treeIndex, playerClassName]);
  const nodeDisplayName = useCallback((node) => {
    if (node && node.isAscendancyStart && playerAscendancyName) return tr(playerAscendancyName);
    return tr(displayNodeName(node, { className: playerClassName, classStartId }));
  }, [playerClassName, playerAscendancyName, classStartId]);

  // Imagem limpa da classe/ascendencia (so o atlas background-<classe>,
  // baixado/cacheado pelo Electron). Sem arte, o canvas usa o fallback
  // com a inicial e o nome — nunca quebra.
  const artInfo = useMemo(
    () => classArtInfo(treeData && treeData.classes, playerClassName, playerAscendancyName),
    [treeData, playerClassName, playerAscendancyName],
  );
  const [classArt, setClassArt] = useState(null);
  useEffect(() => {
    let cancelled = false;
    if (!playerClassName) { setClassArt(null); return undefined; }
    fetchClassArt(playerClassName)
      .then((art) => { if (!cancelled) setClassArt(art); })
      .catch(() => { if (!cancelled) setClassArt(null); });
    return () => { cancelled = true; };
  }, [playerClassName]);
  const art = artInfo ? {
    ...(classArt || {}), frameKey: artInfo.frameKey, label: artInfo.label,
  } : null;
  // Arvore unificada: ascendencia remapeada para o centro da arvore
  // principal (como no jogo), num canvas so. O mapa do canvas usa as
  // copias remapeadas; o resto da aba segue com os nos originais.
  const unified = useMemo(
    () => unifiedTreeLayout(mainNodes, ascendancyNodes, treeIndex ? treeIndex.groupsById : null),
    [mainNodes, ascendancyNodes, treeIndex],
  );
  const canvasNodeById = useMemo(() => {
    const map = new Map(nodeById);
    // Todas as cópias do layout unificado (ascendência remapeada e
    // inícios/coletáveis projetados nos anéis do círculo central).
    for (const n of unified.nodes) map.set(String(n.skill), n);
    return map;
  }, [nodeById, unified]);
  const unifiedEdges = useMemo(
    () => edgesWithin(unified.nodes, canvasNodeById),
    [unified, canvasNodeById],
  );

  // Conjuntos para o canvas, a partir da etapa (fonte da verdade do desenho)
  // e do resultado da validacao (faltantes/futuros/sem referencia).
  const allocatedMain = useMemo(() => {
    const set = new Set();
    const sourceNodes = progressionState ? progressionState.nodes : (spec ? spec.nodes : []);
    if (sourceNodes) {
      for (const id of toIdArray(sourceNodes)) {
        const node = nodeById.get(id);
        if (node && !node.ascendancyId) set.add(id);
      }
    }
    return set;
  }, [spec, progressionState, nodeById]);

  // Alocados do painel: SOMENTE a ascendencia selecionada. No de outra
  // ascendencia numa spec antiga vira aviso da validacao, nao desenho.
  const allocatedAsc = useMemo(() => {
    const set = new Set();
    const sourceNodes = progressionState ? progressionState.nodes : (spec ? spec.nodes : []);
    if (sourceNodes && ascendancyId) {
      for (const id of toIdArray(sourceNodes)) {
        const node = nodeById.get(id);
        if (node && node.ascendancyId === ascendancyId) set.add(id);
      }
    }
    return set;
  }, [spec, progressionState, nodeById, ascendancyId]);

  const weapon1Set = useMemo(
    () => new Set(toIdArray(progressionState ? progressionState.weaponSet1 : (spec ? spec.weaponSet1 : []))),
    [spec, progressionState],
  );
  const weapon2Set = useMemo(
    () => new Set(toIdArray(progressionState ? progressionState.weaponSet2 : (spec ? spec.weaponSet2 : []))),
    [spec, progressionState],
  );

  // Conjuntos do canvas unificado (principal + ascendencia juntos).
  const allocatedAll = useMemo(
    () => new Set([...allocatedMain, ...allocatedAsc]), [allocatedMain, allocatedAsc],
  );
  // Unico destaque de proximo passo: o proximo ponto notavel futuro,
  // tanto na build sugerida quanto na importada convertida para a
  // progressao do guia. So-guia nao tem arvore, nao tem destaque.
  const importedNextNotable = importedActive && progression
    ? progressionNextNotable(progression, progressionStep, treeIndex) : null;
  const nextNotable = importedActive
    ? importedNextNotable
    : (!guideOnlySelected && filled ? filled.nextNotable : null);

  // "Ja peguei esse ponto": clicar no proximo notavel (arvore, legenda
  // ou painel) aloca o caminho ate ele, sobe o nivel o equivalente e
  // recalcula o proximo. Repetivel, um notavel por clique. Importada
  // e so-guia nao tem proximo notavel: nada acontece.
  const takeNextNotable = useCallback(() => {
    if (!nextNotable) return;
    if (importedActive && progression) {
      // Mesmo gesto das referencias: clicar marca como pego e avanca
      // a progressao ate esse ponto, na ordem do guia.
      setImportedUndo((stack) => [...stack, { step: progressionStep, specIndex: effectiveSpecIndex }]);
      setImportedStep(nextNotable.step);
      setSpecIndex(nextNotable.stageIndex);
      return;
    }
    const advanced = advanceProgress({
      level, bonusPoints, pointsUntil: nextNotable.pointsUntil,
    });
    if (!advanced) return;
    setProgressStack((stack) => [...stack, { level, bonusPoints }]);
    setLevel(advanced.level);
    setBonusPoints(advanced.bonusPoints);
  }, [nextNotable, level, bonusPoints, importedActive, progression, progressionStep, effectiveSpecIndex]);

  // Clique num notavel/keystone do guia mais a frente (clicou
  // "errado", 10 pontos adiante): o app corrige seguindo rigorosamente
  // o caminho do guia ate la — aloca exatamente os nos do guia entre
  // o estado atual e o alvo, na ordem do guia, sem atalho. Importada
  // e so-guia nao tem filled de guia: nada avanca.
  const takeGuideNode = useCallback((nodeId) => {
    if (importedActive && progression) {
      const idx = progression.steps.findIndex((step, i) => i >= progressionStep
        && step.kind === 'nodes' && step.action === 'add'
        && String(step.nodeId) === String(nodeId));
      if (idx < 0) return false;
      setImportedUndo((stack) => [...stack, { step: progressionStep, specIndex: effectiveSpecIndex }]);
      setImportedStep(idx + 1);
      setSpecIndex(progression.steps[idx].stageIndex);
      return true;
    }
    if (importedActive || guideOnlySelected || !filled) return false;
    const target = progressToGuideNode(filled, nodeId);
    if (!target) return false;
    const advanced = advanceProgress({
      level, bonusPoints, pointsUntil: target.pointsUntil,
    });
    if (!advanced) return false;
    setProgressStack((stack) => [...stack, { level, bonusPoints }]);
    setLevel(advanced.level);
    setBonusPoints(advanced.bonusPoints);
    return true;
  }, [importedActive, guideOnlySelected, filled, level, bonusPoints, progression, progressionStep, effectiveSpecIndex]);

  const undoImportedProgress = useCallback(() => {
    setImportedUndo((stack) => {
      if (!stack.length) return stack;
      const prev = stack[stack.length - 1];
      setImportedStep(prev.step);
      setSpecIndex(prev.specIndex);
      return stack.slice(0, -1);
    });
  }, []);

  const undoProgress = useCallback(() => {
    setProgressStack((stack) => {
      if (!stack.length) return stack;
      const prev = stack[stack.length - 1];
      setLevel(prev.level);
      setBonusPoints(prev.bonusPoints);
      return stack.slice(0, -1);
    });
  }, []);

  // Mudar nivel na mao (campo/slider) ou trocar a combinacao/build
  // zera o ajuste de progresso: o nivel digitado manda sozinho.
  const resetProgress = useCallback(() => {
    setBonusPoints(0);
    setProgressStack([]);
  }, []);

  const centerNode = useCallback((id) => {
    const node = nodeById.get(String(id));
    if (!node) return;
    setSelectedNode(node);
    setHighlightId(String(id));
    setFocusRequest({ id: String(id), nonce: Date.now() + Math.random() });
    if (canvasSectionRef.current) {
      canvasSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [nodeById]);

  const selectNode = useCallback((node) => {
    setSelectedNode(node);
    setHighlightId(node && node.skill != null ? String(node.skill) : null);
    // Clicar no proximo notavel marca como pego e avanca pelo caminho
    // do guia; clicar num notavel/keystone do guia mais a frente
    // avanca seguindo o guia ate ele. Qualquer outro no continua so
    // mostrando os detalhes.
    if (node && nextNotable && String(node.skill) === String(nextNotable.nodeId)) {
      takeNextNotable();
    } else if (node && (node.isNotable || node.isKeystone)) {
      takeGuideNode(node.skill);
    }
  }, [nextNotable, takeNextNotable, takeGuideNode]);

  const searchResults = useMemo(() => {
    const query = search.trim();
    if (query.length < 2) return [];
    return [...mainNodes, ...ascendancyNodes]
      .filter((n) => !(n.classStartIndex != null && String(n.skill) !== String(classStartId)))
      .filter((n) => matchesTranslated(n.name || nodeDisplayName(n), query)
        || matchesTranslated(nodeDisplayName(n), query))
      .sort((a, b) => {
        const rank = (n) => (n.isKeystone ? 0 : n.isNotable ? 1 : 2);
        return rank(a) - rank(b) || a.name.localeCompare(b.name);
      })
      .slice(0, 30);
  }, [search, mainNodes, ascendancyNodes, classStartId, nodeDisplayName]);

  // Busca por teclado: setas movem o destaque (com ciclo), Enter vai
  // direto pro ponto destacado, Esc fecha a lista. Vale tambem em
  // tela cheia (a busca fica dentro da secao da arvore).
  const activeSearchIndex = searchResults.length
    ? Math.min(Math.max(searchIndex, 0), searchResults.length - 1) : -1;
  useEffect(() => {
    if (activeSearchIndex < 0 || !searchListRef.current) return;
    const item = searchListRef.current.children[activeSearchIndex];
    if (item && typeof item.scrollIntoView === 'function') {
      item.scrollIntoView({ block: 'nearest' });
    }
  }, [activeSearchIndex]);
  const chooseSearchResult = useCallback((node) => {
    if (!node) return;
    centerNode(node.skill);
    setSearch('');
    setSearchIndex(0);
  }, [centerNode]);
  const onSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!searchResults.length) return;
      e.preventDefault();
      setSearchIndex((cur) => moveSearchIndex(
        Math.min(Math.max(cur, 0), searchResults.length - 1),
        e.key === 'ArrowDown' ? 1 : -1,
        searchResults.length,
      ));
    } else if (e.key === 'Enter') {
      if (activeSearchIndex < 0) return;
      e.preventDefault();
      chooseSearchResult(searchResults[activeSearchIndex]);
    } else if (e.key === 'Escape') {
      if (!search) return;
      e.preventDefault();
      e.stopPropagation();
      setSearch('');
      setSearchIndex(0);
    }
  };

  // Referencias consideradas: mesmo criterio da logica
  // (referenceStagesFor): mesma ascendencia e faixa da referencia
  // sobrepondo a faixa do nivel, so referencias decodificadas.
  const usedReferences = useMemo(() => {
    if (!build || !Array.isArray(refs)) return [];
    const band = bandForLevel(level);
    return refs.filter((ref) => {
      if (!ref.build || !ref.build.specs || !ref.build.specs.length) return false;
      if (build.ascendancyName && ref.ascendancyName
        && ref.ascendancyName !== build.ascendancyName) return false;
      const refMin = ref.bandMin != null ? ref.bandMin : 1;
      const refMax = ref.bandMax != null ? ref.bandMax : 100;
      return refMin <= band.max && refMax >= band.min;
    });
  }, [build, level, refs]);

  // Referencias da mesma ascendencia fora da faixa atual: futuras (geram os
  // faixas futuras) e demais (faixa passada ou sem codigo de arvore).
  const { futureReferences, otherReferences } = useMemo(() => {
    if (!build || !Array.isArray(refs)) return { futureReferences: [], otherReferences: [] };
    const band = bandForLevel(level);
    const usedIds = new Set(usedReferences.map((r) => String(r.id)));
    const sameAsc = (ref) => !build.ascendancyName || !ref.ascendancyName
      || ref.ascendancyName === build.ascendancyName;
    const future = refs.filter((ref) => {
      if (usedIds.has(String(ref.id)) || !sameAsc(ref)) return false;
      if (!ref.build || !ref.build.specs || !ref.build.specs.length) return false;
      return (ref.bandMin != null ? ref.bandMin : 1) > band.max;
    });
    const futureIds = new Set(future.map((r) => String(r.id)));
    const other = refs.filter((ref) => !usedIds.has(String(ref.id))
      && !futureIds.has(String(ref.id)) && sameAsc(ref)
      && build.ascendancyName && ref.ascendancyName === build.ascendancyName);
    return { futureReferences: future, otherReferences: other };
  }, [build, level, refs, usedReferences]);

  const similarityReference = useMemo(() => {
    if (!result || !result.similarity || result.similarity.referenceId == null) return null;
    const pool = [...(Array.isArray(refs) ? refs : []), ...(referencias.references || [])];
    return pool.find(
      (ref) => String(ref.id) === String(result.similarity.referenceId),
    ) || null;
  }, [result, refs]);

  const manualClass = (CLASSES || []).find((c) => c.name === manual.className) || null;
  const manualAscendancies = manualClass
    ? (manualClass.ascendancies || []).filter((a) => a.name)
    : [];
  const manualWeapons = WEAPON_TYPES || [];

  const updateManual = (patch) => {
    setManual((prev) => {
      const next = { ...prev, ...patch };
      if (patch.className && patch.className !== prev.className) {
        next.ascendancyName = '';
        next.weaponType = '';
      }
      return next;
    });
    // Combinacao nova: volta para a build mais comum dela e limpa o
    // texto de importacao (nada de codigo antigo colando no novo).
    setSelectedReferenceId('');
    setMode('manual');
    resetProgress();
    clearImportFields();
    setImportPanelOpen(false);
  };

  // Um clique numa build sugerida. Se ela e de outra combinacao (mais
  // proxima), a selecao acompanha a build para a arvore fazer sentido.
  const chooseSuggestion = (item) => {
    const selection = suggestionSelection(item);
    if (!selection) return;
    setSelectedReferenceId(selection.selectedReferenceId);
    setMode('manual');
    // Os filtros acompanham a build escolhida (exata ou mais proxima).
    setManual(selection.manual);
    resetProgress();
    clearImportFields();
    setImportPanelOpen(false);
  };

  const points = progressionState
    ? {
      main: allocatedMain.size,
      weaponSet1: weapon1Set.size,
      weaponSet2: weapon2Set.size,
      ascendancy: allocatedAsc.size,
    }
    : (result && !result.error ? result.points || {} : {});
  const issues = result && !result.error && Array.isArray(result.issues) ? result.issues : [];
  const issueGroups = ['erro', 'aviso', 'info']
    .map((severity) => ({ severity, items: issues.filter((i) => i.severity === severity) }))
    .filter((group) => group.items.length);
  const severityLabel = { erro: 'Erro', aviso: 'Aviso', info: 'Info' };
  const buildKey = build && spec
    ? `${mode}|${build.className}|${build.ascendancyName || ''}|${effectiveSpecIndex}|${toIdArray(spec.nodes).join(',')}`
    : null;

  const diffList = (title, entries) => (
    <div className="build-diff-col">
      <h4>{title} ({(entries || []).length})</h4>
      {(entries || []).length ? (
        <ChipList entries={entries} nodeById={nodeById} onCenter={centerNode} initial={60} />
      ) : <span className="build-muted">Nenhum nó.</span>}
    </div>
  );

  const referenceItem = (ref) => (
    <li key={ref.id || ref.title}>
      {ref.url ? (
        <a href={ref.url} target="_blank" rel="noreferrer">{translateText(ref.title)}</a>
      ) : <b>{translateText(ref.title)}</b>}
      <span className="build-muted">
        {ref.author ? ` · por ${ref.author}` : ''}
        {ref.patch ? ` · patch ${ref.patch}` : ''}
        {ref.bandMin != null || ref.bandMax != null
          ? ` · níveis ${ref.bandMin ?? '?'}–${ref.bandMax ?? '?'}` : ''}
        {!ref.build ? ' · sem código de árvore (não entra na comparação de nós)' : ''}
      </span>
      {ref.pobUrl ? (
        <div className="build-muted">
          Código PoB público: <a href={ref.pobUrl} target="_blank" rel="noreferrer">{ref.pobUrl}</a>
        </div>
      ) : null}
      {ref.notes ? <div className="build-muted">{translateText(ref.notes)}</div> : null}
    </li>
  );


  // Rotulo do que bate/difere do filtro, para card de build proxima.
  const filterMatchLabel = (item) => {
    const parts = [];
    for (const check of [...(item.matches || []), ...(item.mismatches || [])]) {
      const value = check.field === 'weaponType'
        ? weaponLabel(check.referenceValue) : tr(check.referenceValue);
      if (check.match) {
        parts.push(check.field === 'className' ? 'mesma classe'
          : check.field === 'ascendancyName' ? 'mesma ascendência' : 'mesma arma');
      } else {
        parts.push(`${check.label} diferente (${value || '—'})`);
      }
    }
    return parts.join(' · ');
  };

  const suggestionCard = (item, { showMatchLabel = false } = {}) => {
    const ref = item.reference;
    const hasCode = referenceHasTreeCode(ref);
    const applied = selectedReference && String(selectedReference.id) === String(ref.id) && !!filled;
    const chosen = selectedReference && String(selectedReference.id) === String(ref.id);
    return (
      <div key={ref.id} className={`build-suggestion${chosen ? ' build-suggestion-chosen' : ''}`}>
        <b>{translateText(ref.title)}</b>
        <span className="build-muted">
          {tr(ref.className)}{ref.ascendancyName ? ` · ${tr(ref.ascendancyName)}` : ''}
          {ref.weaponType ? ` · ${weaponLabel(ref.weaponType)}` : ''}
          {ref.mainSkill ? ` · habilidade principal: ${tr(ref.mainSkill)}` : ''}
        </span>
        {showMatchLabel && (
          <span className="build-suggestion-match">{filterMatchLabel(item)}</span>
        )}
        {ref.why && <span>{translateText(ref.why)}</span>}
        <SourcesToggle>
          <ul className="build-references">{referenceItem(ref)}</ul>
        </SourcesToggle>
        <div className="build-row">
          <button
            type="button"
            className={`build-btn build-btn-small${applied || (chosen && !hasCode) ? '' : ' build-btn-primary'}`}
            disabled={applied || (chosen && !hasCode)}
            onClick={() => chooseSuggestion(item)}
          >
            {hasCode
              ? (applied ? 'Build aplicada na árvore' : 'Usar esta build')
              : (chosen ? 'Guia selecionado abaixo' : 'Ver guia e habilidades')}
          </button>
        </div>
      </div>
    );
  };

  const detectedInput = detectImportSource(input);

  // Colar substitui o campo inteiro, nunca concatena com texto antigo.
  const pasteReplacing = (setter) => (event) => {
    const text = event.clipboardData ? event.clipboardData.getData('text') : '';
    if (!text) return;
    event.preventDefault();
    setter(text);
  };

  // Passo unico no painel do guia: colar codigo/link direto ja importa,
  // sem segundo clique. Link da pagina do guia ou desconhecido explica
  // o que copiar, sem fechar o passo.
  const submitGuideImport = (text) => {
    if (!guidePanel) return;
    const { action, detected } = pastedImportAction(text);
    if (action === 'import') {
      importBuild(text, {
        guideStep: true,
        source: { site: 'guia', label: guidePanel.title, url: guidePanel.url },
      });
    } else if (action === 'guide-link') {
      setGuideImportError(
        `Esse é o link da página do ${detected.label}, e o site do guia não entrega o código direto para o app. Abra o guia, copie o código da build lá e cole aqui — ou baixe o arquivo pelo “Export Planner” e importe ele no botão abaixo.`,
      );
    } else if (action === 'unsupported') {
      setGuideImportError(unsupportedLinkMessage());
    }
  };
  const handleGuidePaste = (event) => {
    const text = event.clipboardData ? event.clipboardData.getData('text') : '';
    if (!text) return;
    event.preventDefault();
    setGuideImportText(text);
    setGuideImportError(null);
    submitGuideImport(text);
  };
  // Um clique em "Importar código da build": com link publico validado o
  // app busca e importa direto; sem link, abre o passo de colar aqui
  // mesmo, com campo vazio e focado (sem subir a tela).
  const startGuideImport = () => {
    if (!guidePanel || importing) return;
    clearImportFields();
    setImportPanelOpen(false);
    if (guidePanel.pobUrl) {
      importBuild(guidePanel.pobUrl, { guidePanel: true });
    } else {
      setGuideImportOpen(true);
    }
  };
  // Build da sub-aba de equipamentos: a importada ativa ou a referencia
  // selecionada (quando tem codigo com skills/itens).
  const gearBuild = importedActive ? importedBuild : (selectedReference?.build || null);
  // Principio: so aparece o que agrega. Sub-aba de equipamentos so existe
  // com itens/gemas de verdade (importada ou referencia com codigo);
  // referencia so-guia mostra as skills da fase no painel do guia.
  const hasGearContent = !!gearBuild
    && ((gearBuild.items || []).length > 0 || (gearBuild.skills || []).length > 0);
  const effectiveSubTab = subTab === 'gear' && hasGearContent ? 'gear' : 'tree';
  // Sem itens/gemas, a sub-aba some — mas com uma explicacaozinha discreta
  // no resumo, para a pessoa entender que a build nao trouxe a informacao
  // (e nao achar que importou e "sumiu tudo"). Parcial (so itens ou so
  // gemas) e explicado dentro da propria sub-aba.
  const gearNote = !hasGearContent && gearBuild
    ? missingGearNote(gearBuild, importedActive ? 'imported' : 'reference')
    : null;
  // Contadores/arvore/validacao/comparacao so com build de verdade
  // (importada ou sugerida preenchida); selecao manual vazia nao mostra
  // bloco zerado nenhum.
  const hasTreeContent = importedActive || !!filled;
  // Barrinha de nivel so junto da arvore: logo embaixo do mapa (fora
  // do canvas, mesma janela, inclusive em tela cheia) para ajustar o
  // nivel vendo a arvore preencher em tempo real. Sem arvore na tela
  // (formulario inicial, so-guia, ainda carregando), nada de barrinha:
  // fica so o campo de nivel ao lado de Classe/Ascendencia/Arma.
  const showTreeSection = !!(treeData && hasTreeContent);
  // Uma barrinha so, embaixo do mapa: na referencia ela anda pelo
  // nivel; na importada, anda passo a passo pela progressao do guia
  // (etapas/pontos), movendo as bolinhas para frente e para tras.
  const levelSlider = importedActive && progression ? (
    <label className="build-field build-level-slider">
      {progressionStage
        ? `${translateText(progressionStage.title)} · ${allocatedAll.size} pontos`
        : `${allocatedAll.size} pontos`}
      {' '}— arraste para ir e voltar pela progressão da build
      <input
        type="range"
        min={0}
        max={progression.totalSteps}
        step={1}
        value={progressionStep}
        onChange={(e) => {
          const step = Number(e.target.value);
          setImportedStep(step);
          setSpecIndex(progressionStageAt(progression, step));
        }}
      />
    </label>
  ) : (!importedActive ? (
    <label className="build-field build-level-slider">
      Nível {level} — arraste para ver a árvore preencher até cada nível
      <input
        type="range"
        min={1}
        max={100}
        value={level}
        onChange={(e) => { setLevel(Number(e.target.value)); resetProgress(); setMode('manual'); }}
      />
    </label>
  ) : null);
  const gearTitle = importedActive
    ? [importedBuild.className, importedBuild.ascendancyName].filter(Boolean).map((n) => tr(n)).join(' · ')
    : (selectedReference?.title || '');

  // Build ativa (titulo + itens) para a aba Meu equipamento comparar
  // no clique explicito: so na memoria da sessao. Sem itens, guarda
  // vazio: a comparacao explica o que falta.
  useEffect(() => {
    activeBuildGearSession.current = {
        title: gearTitle,
        // Nivel informado aqui: a comparacao usa para o tom
        // (subindo de nivel x endgame) e para nao cobrar peca futura.
        level: Number(level) > 0 ? Number(level) : null,
        items: (gearBuild?.items || []).map((item) => ({
          slot: item.slot || '', text: item.text || '',
          name: item.name, baseType: item.baseType, rarity: item.rarity,
          properties: item.properties || [], requirements: item.requirements || [],
          implicits: item.implicits || [], runeMods: item.runeMods || [], mods: item.mods || [],
        })),
        // Nos alocados no nivel atual + campanha/resistencias que o
        // codigo da build traz: a conta de resistencias do Meu
        // equipamento usa as parcelas de arvore e campanha.
        specNodes: [...allocatedAll],
        campaignResistances: gearBuild?.campaignResistances || null,
        playerResistances: gearBuild?.playerResistances || null,
    };
  }, [gearBuild, gearTitle, level, allocatedAll]);

  return (
    <div className="tab-panel build-tab">
      <p className="tab-description">
        {importedActive
          ? (hasGearContent
            ? 'Build importada de fonte externa: abaixo estão os pontos, as habilidades, os equipamentos e a árvore dela, do jeito que veio.'
            : 'Build importada de fonte externa: abaixo estão os pontos e a árvore dela, do jeito que veio.')
          : 'Começando agora? Diga classe, ascendência, arma e nível que o app sugere uma build comum e já preenche a árvore até o seu nível. Já tem build? Cole o código do Path of Building 2 ou um link de build (pobb.in, Maxroll, poe.ninja, Mobalytics) para ver a árvore dela.'}
      </p>

      {treeLoading && <div className="build-banner build-banner-info">Carregando a árvore de passivas…</div>}
      {treeError && (
        <div className="build-banner build-banner-erro">
          <span>{treeError}</span>
          <button type="button" className="build-btn build-btn-small" onClick={loadTree}>
            Tentar de novo
          </button>
        </div>
      )}
      {treeData && treeMeta && treeMeta.stale && (
        <div className="build-banner build-banner-aviso">
          Sem conexão com o servidor da árvore: usando a cópia salva
          {treeMeta.fetchedAt ? ` de ${new Date(treeMeta.fetchedAt).toLocaleString('pt-BR')}` : ''}
          {' '}(pode estar desatualizada).
        </div>
      )}
      {!importedActive && refsError && <div className="build-banner build-banner-aviso">{refsError}</div>}

      {hasGearContent && (
      <div className="build-subtabs" role="tablist" aria-label="Partes de Builds">
        <button
          type="button"
          role="tab"
          aria-selected={effectiveSubTab === 'tree'}
          className={`build-subtab${effectiveSubTab === 'tree' ? ' build-subtab-active' : ''}`}
          onClick={() => setSubTab('tree')}
        >
          Árvore
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={effectiveSubTab === 'gear'}
          className={`build-subtab${effectiveSubTab === 'gear' ? ' build-subtab-active' : ''}`}
          onClick={() => setSubTab('gear')}
        >
          Habilidades e Equipamentos
        </button>
      </div>
      )}

      {effectiveSubTab === 'gear' ? (
        <GearPanel build={gearBuild} buildTitle={gearTitle} active />
      ) : (
      <>
      <section className="build-card">
        {pendingDownload && (
          <div className="build-banner build-banner-info" role="status">
            <span>
              Build baixada detectada: <b>{pendingDownload.name}</b>
              {' '}— quer importar ela aqui?
            </span>
            <button
              type="button"
              className="build-btn build-btn-small build-btn-primary"
              disabled={importing}
              onClick={importPendingDownload}
            >
              {importing ? 'Importando…' : 'Importar agora'}
            </button>
            <button
              type="button"
              className="build-btn build-btn-small"
              onClick={() => onConsumePendingDownload && onConsumePendingDownload()}
            >
              Ignorar
            </button>
          </div>
        )}
        <div className="build-row build-import-head">
          {mode === 'import' && importedBuild ? (
            <span className="build-muted">
              Build importada ativa: <b>{tr(importedBuild.className) || 'Build'}</b>
              {importedBuild.ascendancyName ? ` · ${tr(importedBuild.ascendancyName)}` : ''}
              {` · nível ${level}`}
              {importedSource ? ` · fonte: ${importedSource.label}` : ''}
            </span>
          ) : (
            <span className="build-muted">Já tem uma build pronta?</span>
          )}
          <button
            type="button"
            className="build-btn build-btn-small"
            aria-expanded={importPanelOpen}
            onClick={() => {
              clearImportFields();
              setImportPanelOpen((open) => !open);
            }}
          >
            {importPanelOpen ? 'Ocultar importação'
              : (mode === 'import' && importedBuild ? 'Importar outra build' : 'Importar build')}
          </button>
          {mode === 'import' && importedBuild && (
            <button type="button" className="build-btn build-btn-small" onClick={() => setMode('manual')}>
              Início
            </button>
          )}
        </div>
        {importPanelOpen && (
        <>
        <h3>Importar build</h3>
        <ul className="build-import-sources">
          {IMPORT_SOURCES.map((source) => (
            <li key={source.id}>
              <b>{source.label}</b>
              <span>{source.hint}</span>
            </li>
          ))}
        </ul>
        <textarea
          className="build-textarea"
          rows={4}
          placeholder="Cole aqui o código do Path of Building ou o link da build (pobb.in, Maxroll, poe.ninja, Mobalytics) — ou arraste o arquivo baixado do guia (.build/.zip)…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPaste={pasteReplacing(setInput)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={dropFile({})}
        />
        {detectedInput.kind === 'build-file' && (
          <p className="build-muted build-detected">
            Reconhecido: conteúdo de arquivo de build (.build) — é só clicar em Importar.
          </p>
        )}
        {detectedInput.kind === 'link' && (
          <p className="build-muted build-detected">
            Reconhecido: link do <b>{detectedInput.label}</b>
            {detectedInput.direct
              ? ' — esse importa direto, é só clicar em Importar.'
              : ' — esse é link de guia: clique em Importar que eu te mostro onde copiar o código.'}
          </p>
        )}
        {detectedInput.kind === 'unsupported' && (
          <p className="build-error-text build-detected">{unsupportedLinkMessage()}</p>
        )}
        <div className="build-row">
          <button
            type="button"
            className="build-btn build-btn-primary"
            disabled={importing || !input.trim()}
            onClick={() => importBuild(input)}
          >
            {importing ? 'Importando…' : 'Importar'}
          </button>
          <button
            type="button"
            className="build-btn"
            disabled={importing}
            onClick={() => generalFileRef.current && generalFileRef.current.click()}
          >
            Importar arquivo baixado
          </button>
          <input
            ref={generalFileRef}
            type="file"
            accept=".build,.zip,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files && e.target.files[0];
              e.target.value = '';
              if (file) importBuildFile(file, {});
            }}
          />
          {importedBuild && mode === 'manual' && (
            <button type="button" className="build-btn" onClick={() => setMode('import')}>
              Voltar para a build importada
            </button>
          )}
          {importError && <span className="build-error-text">{importError}</span>}
        </div>
        {importGuide && (
          <div className="build-banner build-banner-info build-import-guide">
            <div>
              <b>Link do {importGuide.label} reconhecido.</b>
              {' '}Página de guia o app não lê sozinho — mas o código que o site
              oferece importa igual. É rapidinho:
              <ol>
                {importGuide.instructions.map((step) => <li key={step}>{step}</li>)}
              </ol>
              Fonte guardada:{' '}
              <a href={importGuide.url} target="_blank" rel="noreferrer">{importGuide.url}</a>
              {' '}— quando você colar o código, a build fica atribuída a ela.
            </div>
          </div>
        )}
        {importedBuild && importedSource && (
          <p className="build-muted build-detected">
            Build importada de <b>{importedSource.label}</b>
            {importedSource.url && (
              <>
                {': '}
                <a href={importedSource.url} target="_blank" rel="noreferrer">
                  {importedSource.url}
                </a>
              </>
            )}
          </p>
        )}

        </>
        )}

        {!importedActive && (
        <>
        <h3 className="build-subtitle">Sou iniciante: montar pra mim</h3>
        <p className="build-muted">
          Diga sua classe, ascendência, arma e nível: o app sugere as builds mais comuns
          dessa combinação (com a fonte de cada uma) e já mostra a árvore preenchida até
          o seu nível. Você não precisa clicar ponto a ponto — clique num nó só para ver
          o que ele faz.
        </p>
        <div className="build-form-grid">
          <label className="build-field">
            Classe
            <select
              value={manual.className}
              onChange={(e) => updateManual({ className: e.target.value })}
            >
              <option value="">Selecione…</option>
              {(CLASSES || []).map((cls) => (
                <option key={cls.name} value={cls.name}>{tr(cls.name)}</option>
              ))}
            </select>
          </label>
          <label className="build-field">
            Ascendência
            <select
              value={manual.ascendancyName}
              disabled={!manualClass}
              onChange={(e) => updateManual({ ascendancyName: e.target.value })}
            >
              <option value="">Ainda sem ascendência</option>
              {manualAscendancies.map((asc) => (
                <option key={asc.id || asc.name} value={asc.name}>{tr(asc.name)}</option>
              ))}
            </select>
          </label>
          <label className="build-field">
            Arma
            <select
              value={manual.weaponType}
              onChange={(e) => updateManual({ weaponType: e.target.value })}
            >
              <option value="">Selecione…</option>
              {manualWeapons.map((weapon) => (
                <option key={weapon.id} value={weapon.id}>{tr(weapon.label)}</option>
              ))}
            </select>
          </label>
          <label className="build-field">
            Nível
            <input
              type="number"
              min={1}
              max={100}
              value={level}
              onChange={(e) => {
                const value = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                setLevel(value);
                resetProgress();
                setMode('manual');
              }}
            />
          </label>
        </div>

        {(manual.className || manual.ascendancyName || manual.weaponType) && (
          <div className="build-suggestions">
            {refs === null && (
              <>
                <h4>Builds sugeridas para você</h4>
                <p className="build-muted">Preparando as builds de referência…</p>
              </>
            )}
            {refs !== null && suggestionResult.exact.length > 0 && (
              <>
                <h4>
                  Builds para {[tr(manual.className), tr(manual.ascendancyName),
                    manual.weaponType ? weaponLabel(manual.weaponType) : null]
                    .filter(Boolean).join(' · ')}
                </h4>
                <div className="build-suggestion-grid">
                  {suggestionResult.exact.map((item) => suggestionCard(item))}
                </div>
              </>
            )}
            {refs !== null && suggestionResult.exact.length === 0 && (
              <>
                <h4>Builds sugeridas para você</h4>
                <div className="build-banner build-banner-aviso">
                  <span>
                  Não encontramos nenhuma build de referência de
                  {' '}<b>{tr(manual.ascendancyName || manual.className) || 'essa classe'}</b>
                  {manual.weaponType ? <> com <b>{weaponLabel(manual.weaponType)}</b></> : null}
                  {' '}nas fontes que acompanhamos. Essa combinação pode não existir
                  nas referências atuais (ou ainda não entrou no pacote do app) —
                  não quer dizer que seja impossível no jogo. Você pode importar o
                  código da sua build acima, ou trocar a arma/ascendência.
                  </span>
                </div>
                {suggestionResult.closest.length > 0 && (
                  <>
                    <h4>O que há de mais próximo do seu filtro</h4>
                    <p className="build-muted">
                      Nenhuma é exatamente a combinação pedida — cada card diz o que
                      bate e o que difere. Clicar numa delas ajusta a seleção para a
                      combinação dela:
                    </p>
                    <div className="build-suggestion-grid">
                      {suggestionResult.closest.map((item) => suggestionCard(item, { showMatchLabel: true }))}
                    </div>
                  </>
                )}
                {suggestionResult.closest.length === 0 && (
                  <p className="build-muted">
                    Também não há nada parecido nas referências (nenhuma build com a
                    mesma classe, ascendência ou arma). Tente outra combinação ou
                    importe um código do Path of Building acima.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {mode === 'manual' && filled && selectedReference && (
          <div className="build-filled">
            <h4>Build sugerida aplicada: {translateText(selectedReference.title)}</h4>
            {selectedReference.why && (
              <p><b>Por que essa build:</b> {translateText(selectedReference.why)}</p>
            )}
            <p className="build-muted">
              Árvore preenchida até o nível {level}: {filled.allocatedMain.length} pontos
              principais (nível + pontos de campanha estimados)
              {filled.allocatedAscendancy.length
                ? ` e ${filled.allocatedAscendancy.length} de ascendência`
                : ' e nenhum de ascendência ainda'}
              . Os pontos acesos são os seus{filled.nextNotable
                ? '; o anel laranja-marrom marca seu próximo ponto notável' : ''}.
            </p>
            <SourcesToggle>
              <ul className="build-references">{referenceItem(selectedReference)}</ul>
            </SourcesToggle>
            {filled.phaseSkills.skills.length > 0 && (
              <p>
                <b>Habilidades da sua fase:</b> {filled.phaseSkills.skills.map((sk) => tr(sk)).join(' · ')}
                {filled.phaseSkills.note && (
                  <span className="build-muted"> — {translateText(filled.phaseSkills.note)}</span>
                )}
                {filled.phaseSkills.next && (
                  <span className="build-muted">
                    {' '}A partir do nível ~{filled.phaseSkills.next.fromLevel}:{' '}
                    {(filled.phaseSkills.next.skills || []).map((sk) => tr(sk)).join(' · ')}.
                  </span>
                )}
              </p>
            )}
            {(filled.nextNotable || progressStack.length > 0) && (
              <>
                <h4>Seu próximo passo</h4>
                {filled.nextNotable && (
                  <>
                    <p>
                      <button
                        type="button"
                        className="build-issue-link build-next-notable-btn"
                        onClick={takeNextNotable}
                        title="Já peguei esse ponto — marcar e avançar"
                      >
                        {tr(filled.nextNotable.name)}
                      </button>
                      <span className="build-muted">
                        {filled.nextNotable.pointsUntil <= 1
                          ? ' — é o próximo ponto notável da sua build.'
                          : ` — faltam ${filled.nextNotable.pointsUntil} pontos até esse ponto notável.`}
                      </span>
                      {' '}
                      <button
                        type="button"
                        className="build-issue-link"
                        onClick={() => centerNode(filled.nextNotable.nodeId)}
                        title="Centralizar na árvore"
                      >
                        Ver na árvore
                      </button>
                    </p>
                    <p className="build-muted">
                      Pegou no jogo? Clique no ponto — na árvore, na legenda ou
                      aqui no nome — para marcar aqui: o app aloca o caminho,
                      sobe o nível e mostra o próximo.
                    </p>
                  </>
                )}
                {progressStack.length > 0 && (
                  <p>
                    <button
                      type="button"
                      className="build-btn build-btn-small"
                      onClick={undoProgress}
                    >
                      Desfazer último ponto
                    </button>
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {guidePanel && (
          <div className="build-filled build-guide-only">
            <h4>Guia selecionado: {translateText(guidePanel.title)}</h4>
            <p className="build-missing-note">{translateText(guidePanel.message)}</p>
            {guidePanel.phaseSkills.skills.length > 0 && (
              <p>
                <b>Habilidades da sua fase (nível {level}):</b>{' '}
                {guidePanel.phaseSkills.skills.map((sk) => tr(sk)).join(' · ')}
                {guidePanel.phaseSkills.note && (
                  <span className="build-muted"> — {translateText(guidePanel.phaseSkills.note)}</span>
                )}
                {guidePanel.phaseSkills.next && (
                  <span className="build-muted">
                    {' '}A partir do nível ~{guidePanel.phaseSkills.next.fromLevel}:{' '}
                    {(guidePanel.phaseSkills.next.skills || []).map((sk) => tr(sk)).join(' · ')}.
                  </span>
                )}
              </p>
            )}
            {guidePanel.ascendancyOrder.length > 0 && (
              <p>
                <b>Ordem de ascendência do guia:</b> {guidePanel.ascendancyOrder.map((n) => tr(n)).join(' → ')}
              </p>
            )}
            <div className="build-row">
              {guidePanel.url && (
                <a className="build-btn build-btn-small build-btn-primary" href={guidePanel.url} target="_blank" rel="noreferrer">
                  Abrir o guia
                </a>
              )}
              <button
                type="button"
                className="build-btn build-btn-small"
                aria-expanded={guidePanel.pobUrl ? undefined : guideImportOpen}
                disabled={importing}
                onClick={startGuideImport}
              >
                {importing ? 'Importando…' : 'Importar a build'}
              </button>
            </div>
            <p className="build-muted">
              <b>Abrir o guia</b> leva ao guia original, para montar os pontos por lá.
              {' '}<b>Importar a build</b>{' '}
              {guidePanel.pobUrl
                ? 'busca a build no link público do guia e já importa aqui, sem você copiar nada — a árvore, as habilidades e os equipamentos preenchem no app.'
                : 'é para trazer a build para cá: se o guia tiver código para copiar, você cola aqui uma vez; se só tiver “Export Planner”, baixa o arquivo lá e importa ele aqui. A árvore, as habilidades e os equipamentos preenchem no app.'}
            </p>
            {guideImportError && <p className="build-error-text">{guideImportError}</p>}
            {guideImportOpen && !guidePanel.pobUrl && (
              <div className="build-guide-import-step">
                <p className="build-muted">
                  {guidePanel.url && guidePanel.url.includes('mobalytics')
                    ? 'No guia, procure a caixa “Build Planner Export”: se tiver “Copy Code”, copie o código da build; se só tiver “Export Planner” / “Download Build File”, baixe o arquivo da build (vem .build ou .zip).'
                    : 'No guia, procure o código da build (Path of Building), um link pobb.in, Maxroll ou poe.ninja dela, ou o arquivo para baixar (“Export Planner”) — copie ou baixe.'}
                  {' '}Código copiado, cole aqui embaixo: <b>colar já importa</b>.
                  Arquivo baixado, use o botão <b>Importar arquivo baixado</b> ou
                  arraste o arquivo para este campo.
                </p>
                <textarea
                  className="build-textarea"
                  rows={3}
                  autoFocus
                  placeholder="Cole aqui o código ou link copiado do guia — ou arraste o arquivo baixado (.build/.zip)…"
                  value={guideImportText}
                  onChange={(e) => setGuideImportText(e.target.value)}
                  onPaste={handleGuidePaste}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={dropFile({
                    guideStep: true,
                    source: { site: 'guia', label: guidePanel.title, url: guidePanel.url },
                  })}
                />
                <div className="build-row">
                  <button
                    type="button"
                    className="build-btn build-btn-small"
                    disabled={importing || !guideImportText.trim()}
                    onClick={() => submitGuideImport(guideImportText)}
                  >
                    {importing ? 'Importando…' : 'Importar o que colei'}
                  </button>
                  <button
                    type="button"
                    className="build-btn build-btn-small"
                    disabled={importing}
                    onClick={() => guideFileRef.current && guideFileRef.current.click()}
                  >
                    Importar arquivo baixado
                  </button>
                  <input
                    ref={guideFileRef}
                    type="file"
                    accept=".build,.zip,.json"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files && e.target.files[0];
                      e.target.value = '';
                      if (file) {
                        importBuildFile(file, {
                          guideStep: true,
                          source: { site: 'guia', label: guidePanel.title, url: guidePanel.url },
                        });
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="build-btn build-btn-small"
                    onClick={() => { setGuideImportOpen(false); setGuideImportText(''); setGuideImportError(null); }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        </>
        )}
      </section>

      {build && hasTreeContent && (
        <section className="build-card">
          <div className="build-summary-head">
            <h3>
              {mode === 'import' ? 'Build importada: ' : ''}
              {tr(build.className) || 'Build'}
              {build.ascendancyName ? ` · ${tr(build.ascendancyName)}` : ''}
              {build.weaponType ? ` · ${weaponLabel(build.weaponType)}` : ' · arma não identificada no código'}
              {` · nível ${level}`}
              {!importedActive && bandLabel(result?.band, level) ? ` (${bandLabel(result?.band, level)})` : ''}
              {mode === 'import' && importedSource
                ? <span className="build-muted">{` — fonte: ${importedSource.label}`}</span>
                : null}
            </h3>
            <div className="build-row">
              {build.specs.length > 1 && (
                <label className="build-field build-field-inline">
                  Etapa
                  <select
                    value={effectiveSpecIndex}
                    onChange={(e) => {
                      const stage = Number(e.target.value);
                      setSpecIndex(stage);
                      if (progression) setImportedStep(progressionStepForStage(progression, stage));
                    }}
                  >
                    {build.specs.map((s, i) => (
                      <option key={i} value={i}>{s.title ? translateText(s.title) : `Etapa ${i + 1}`}</option>
                    ))}
                  </select>
                </label>
              )}
              {mode === 'import' && (
                <label className="build-field build-field-inline">
                  Arma
                  <select
                    value={weaponOverride}
                    onChange={(e) => setWeaponOverride(e.target.value)}
                  >
                    <option value="">
                      {`Detectada: ${weaponLabel(baseBuild.weaponType)}`}
                    </option>
                    {(WEAPON_TYPES || []).map((weapon) => (
                      <option key={weapon.id} value={weapon.id}>{tr(weapon.label)}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="build-field build-field-inline">
                Nível
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={level}
                  onChange={(e) => setLevel(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                />
              </label>
            </div>
          </div>

          {gearNote && <p className="build-missing-note">{gearNote}</p>}
          {importedActive && (importedBuild.unresolvedPassives || []).length > 0 && (
            <p className="build-missing-note">
              {importedBuild.unresolvedPassives.length} ponto(s) do arquivo não
              foram reconhecidos na árvore atual (o guia pode ser de outra
              versão do jogo) e ficaram de fora — o resto da build entrou normal.
            </p>
          )}
          {importedActive && progression && (nextNotable || importedUndo.length > 0) && (
            <>
              <h4>Seu próximo passo</h4>
              {nextNotable && (
                <>
                  <p>
                    <button
                      type="button"
                      className="build-issue-link build-next-notable-btn"
                      onClick={takeNextNotable}
                      title="Já peguei esse ponto — marcar e avançar"
                    >
                      {tr(nextNotable.name)}
                    </button>
                    <span className="build-muted">
                      {nextNotable.pointsUntil <= 1
                        ? ' — é o próximo ponto notável da sua build.'
                        : ` — faltam ${nextNotable.pointsUntil} pontos até esse ponto notável.`}
                    </span>
                    {' '}
                    <button
                      type="button"
                      className="build-issue-link"
                      onClick={() => centerNode(nextNotable.nodeId)}
                      title="Centralizar na árvore"
                    >
                      Ver na árvore
                    </button>
                  </p>
                  <p className="build-muted">
                    Pegou no jogo? Clique no ponto — na árvore, na legenda ou
                    aqui no nome — para marcar aqui: o app avança pela
                    progressão do guia e mostra o próximo. A barrinha embaixo
                    da árvore vai e volta pelos pontos quando você quiser.
                  </p>
                </>
              )}
              {importedUndo.length > 0 && (
                <p>
                  <button
                    type="button"
                    className="build-btn build-btn-small"
                    onClick={undoImportedProgress}
                  >
                    Desfazer último ponto
                  </button>
                </p>
              )}
            </>
          )}
          {!importedActive && refs === null && <p className="build-muted">Preparando as builds de referência…</p>}
          {!importedActive && !guideOnlySelected && result && result.error && <div className="build-banner build-banner-erro">{result.error}</div>}
          {!guideOnlySelected && result && !result.error && (
            <>
              <div className="build-points-grid">
                <div className="build-point-card">
                  <span className="build-point-label">Pontos principais</span>
                  <span className="build-point-value">
                    {points.main ?? allocatedMain.size}
                    {!importedActive && expectedRange(points, level)
                      ? ` / ~${expectedRange(points, level).totalMin}–${expectedRange(points, level).totalMax}` : ''}
                  </span>
                  <span className="build-muted">{importedActive ? 'pontos principais alocados' : 'usados / esperado no nível (com campanha)'}</span>
                </div>
                <div className="build-point-card">
                  <span className="build-point-label">Conjunto de Armas 1</span>
                  <span className="build-point-value">
                    {points.weaponSet1 ?? weapon1Set.size} / 24
                  </span>
                  <span className="build-muted">pontos do conjunto 1</span>
                </div>
                <div className="build-point-card">
                  <span className="build-point-label">Conjunto de Armas 2</span>
                  <span className="build-point-value">
                    {points.weaponSet2 ?? weapon2Set.size} / 24
                  </span>
                  <span className="build-muted">pontos do conjunto 2</span>
                </div>
                <div className="build-point-card">
                  <span className="build-point-label">Ascendência</span>
                  <span className="build-point-value">
                    {points.ascendancy ?? allocatedAsc.size} / 8
                  </span>
                  <span className="build-muted">pontos de ascendência</span>
                </div>
                {!importedActive && (
                <div className="build-point-card">
                  <span className="build-point-label">Similaridade</span>
                  <span className="build-point-value">
                    {result.similarity ? fmtPercent(result.similarity.percent) : '—'}
                  </span>
                  <span className="build-muted">
                    {similarityReference
                      ? `com “${translateText(similarityReference.title)}”`
                      : 'com a referência mais parecida'}
                  </span>
                </div>
                )}
              </div>

              {!importedActive && issueGroups.length > 0 && (
                <div className="build-issues">
                  {issueGroups.map((group) => (
                    <div key={group.severity} className={`build-issue-group build-issue-${group.severity}`}>
                      <h4>{severityLabel[group.severity]}s ({group.items.length})</h4>
                      <ul>
                        {group.items.map((issue, i) => (
                          <li key={`${issue.code || group.severity}-${i}`}>
                            {issue.nodeId != null && nodeById.get(String(issue.nodeId)) ? (
                              <button
                                type="button"
                                className="build-issue-link"
                                onClick={() => centerNode(issue.nodeId)}
                                title="Centralizar na árvore"
                              >
                                {translateText(issue.message)}
                              </button>
                            ) : translateText(issue.message)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              {!importedActive && issueGroups.length === 0 && (
                <p className="build-ok">Nenhum problema encontrado nessa etapa para o seu nível.</p>
              )}
            </>
          )}

        </section>
      )}

      {showTreeSection && (
        <section
          className={`build-card${treeFullscreen ? ' build-tree-fullscreen' : ''}`}
          ref={canvasSectionRef}
          role={treeFullscreen ? 'dialog' : undefined}
          aria-modal={treeFullscreen ? 'true' : undefined}
          aria-label={treeFullscreen ? 'Árvore de passivas em tela cheia' : undefined}
        >
          <div className="build-canvas-head">
            <h3>Árvore de passivas</h3>
            <div className="build-canvas-actions">
            <div className="build-search">
              <input
                type="text"
                placeholder="Buscar nó pelo nome…"
                value={search}
                role="combobox"
                aria-expanded={searchResults.length > 0}
                aria-controls="build-search-listbox"
                aria-activedescendant={activeSearchIndex >= 0
                  ? `build-search-option-${searchResults[activeSearchIndex].skill}` : undefined}
                aria-autocomplete="list"
                onChange={(e) => { setSearch(e.target.value); setSearchIndex(0); }}
                onKeyDown={onSearchKeyDown}
              />
              {searchResults.length > 0 && (
                <ul
                  className="build-search-results"
                  id="build-search-listbox"
                  role="listbox"
                  ref={searchListRef}
                >
                  {searchResults.map((node, i) => (
                    <li
                      key={node.skill}
                      id={`build-search-option-${node.skill}`}
                      role="option"
                      aria-selected={i === activeSearchIndex}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        className={i === activeSearchIndex ? 'build-search-active' : undefined}
                        onMouseEnter={() => setSearchIndex(i)}
                        onClick={() => chooseSearchResult(node)}
                      >
                        {nodeDisplayName(node)}
                        <span className="build-muted">{` · ${nodeTypeLabel(node)}`}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            </div>
          </div>
          <p className="build-muted">
            {importedActive
              ? 'Arraste para mover, roda do mouse para zoom. A barrinha embaixo do mapa vai e volta pela progressão da build; clicar no próximo ponto notável (anel laranja-marrom) marca ele como pego.'
              : 'Arraste para mover, roda do mouse para zoom. Clicar num nó mostra os detalhes — e clicar no próximo ponto notável (anel laranja-marrom) marca ele como pego.'}
            {treeFullscreen ? ' Aperte Esc para voltar.' : ''}
          </p>
          <TreeLegend
            allocated={allocatedAll.size > 0}
            weapon1={weapon1Set.size > 0}
            weapon2={weapon2Set.size > 0}
            nextNotableName={nextNotable ? nextNotable.name : null}
            onNextNotableClick={nextNotable ? takeNextNotable : null}
          />
          <div className="build-canvas-grid">
            <TreeCanvas
              nodes={unified.nodes}
              edges={unifiedEdges}
              nodeById={canvasNodeById}
              className={playerClassName}
              classStartId={classStartId}
              displayName={nodeDisplayName}
              art={art}
              centerCircle={unified.center}
              allocated={allocatedAll}
              weapon1={weapon1Set}
              weapon2={weapon2Set}
              nextNotableId={nextNotable ? nextNotable.nodeId : null}
              highlightId={highlightId}
              focusRequest={focusRequest}
              buildKey={buildKey}
              interactive
              heightClass="build-canvas-main"
              ariaLabel="Árvore de passivas do Path of Exile 2 com a ascendência no centro"
              onSelect={selectNode}
              treeFullscreen={treeFullscreen}
              onToggleFullscreen={treeFullscreen ? closeTreeFullscreen : openTreeFullscreen}
              fullscreenBtnRef={fullscreenBtnRef}
            />
          </div>
          {levelSlider}
          {selectedNode && (
            <div className="build-selected">
              <b>{nodeDisplayName(selectedNode)}</b>
              <span className="build-muted">{` · ${nodeTypeLabel(selectedNode)}`}</span>
              {(selectedNode.stats || []).map((stat, i) => (
                <div key={i} className="build-selected-stat">
                  {translateText(cleanStat(stat)).split('\n').map((line, j) => <div key={j}>{line}</div>)}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {!importedActive && hasTreeContent && build && result && !result.error && (
        <section className="build-card">
          <SourcesToggle label={`Builds de referência usadas${result.referenceCount != null ? ` (${result.referenceCount})` : ''}`}>
          {!build.ascendancyName && usedReferences.length > 0 && (
            <p className="build-muted">
              Sem ascendência definida, as referências de todas as ascendências da faixa
              entram na conta. Escolha a ascendência para filtrar.
            </p>
          )}
          {selectedReference
            && ![...usedReferences, ...futureReferences, ...otherReferences]
              .some((r) => String(r.id) === String(selectedReference.id)) && (
            <>
              <h4 className="build-subtitle">Build selecionada</h4>
              <ul className="build-references">{referenceItem(selectedReference)}</ul>
            </>
          )}
          {usedReferences.length > 0 ? (
            <ul className="build-references">
              {usedReferences.map(referenceItem)}
            </ul>
          ) : (
            <p className="build-muted">
              Nenhuma build de referência da faixa atual para essa ascendência por enquanto.
            </p>
          )}
          {futureReferences.length > 0 && (
            <>
              <h4 className="build-subtitle">Referências de faixas futuras</h4>
              <p className="build-muted">
                Referências de faixas acima do seu nível atual.
              </p>
              <ul className="build-references">
                {futureReferences.map(referenceItem)}
              </ul>
            </>
          )}
          {otherReferences.length > 0 && (
            <>
              <h4 className="build-subtitle">Outras referências da ascendência</h4>
              <ul className="build-references">
                {otherReferences.map(referenceItem)}
              </ul>
            </>
          )}
                    <p className="build-muted">{TRANSLATION_NOTE}</p>
          <ul className="build-references">
            {TRANSLATION_SOURCES.map((source) => (
              <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>
            ))}
          </ul>
</SourcesToggle>
        </section>
      )}

      {build && hasTreeContent && (
        <section className="build-card">
          <h3>Comparar com outra build</h3>
          <textarea
            className="build-textarea"
            rows={3}
            placeholder="Cole o código ou link (pobb.in, Maxroll, poe.ninja) da outra build para ver o que muda na árvore…"
            value={compareInput}
            onChange={(e) => setCompareInput(e.target.value)}
            onPaste={pasteReplacing(setCompareInput)}
          />
          <div className="build-row">
            <button
              type="button"
              className="build-btn"
              disabled={comparing || !compareInput.trim()}
              onClick={runCompare}
            >
              {comparing ? 'Comparando…' : 'Comparar'}
            </button>
            {compareBuild && compareBuild.specs.length > 1 && (
              <label className="build-field build-field-inline">
                Etapa da outra
                <select
                  value={Math.min(compareSpecIndex, compareBuild.specs.length - 1)}
                  onChange={(e) => setCompareSpecIndex(Number(e.target.value))}
                >
                  {compareBuild.specs.map((s, i) => (
                    <option key={i} value={i}>{s.title || `Etapa ${i + 1}`}</option>
                  ))}
                </select>
              </label>
            )}
            {compareError && <span className="build-error-text">{compareError}</span>}
          </div>
          {compareBuild && compareResult && !compareResult.error && (
            <>
              <p>
                Similaridade entre as árvores:{' '}
                <b>
                  {fmtPercent(
                    compareResult.similarity && typeof compareResult.similarity === 'object'
                      ? compareResult.similarity.percent
                      : compareResult.similarity,
                  )}
                </b>
                {compareBuild.className
                  ? <span className="build-muted">{` · outra build: ${compareBuild.className}${compareBuild.ascendancyName ? ` / ${compareBuild.ascendancyName}` : ''}`}</span>
                  : null}
              </p>
              <p className="build-muted">
                {typeof compareResult.common === 'number'
                  ? `${compareResult.common} nós em comum entre as duas árvores.`
                  : ''}
              </p>
              <div className="build-diff-grid">
                {diffList('Só na sua build', compareResult.onlyA)}
                {diffList('Só na outra build', compareResult.onlyB)}
                {Array.isArray(compareResult.common)
                  ? diffList('Em comum', compareResult.common) : null}
              </div>
            </>
          )}
          {compareResult && compareResult.error && (
            <div className="build-banner build-banner-erro">{compareResult.error}</div>
          )}
        </section>
      )}

      </>
      )}

      <SourcesToggle>
      <footer className="build-attribution">
        Dados e imagem da classe/ascendência: Grinding Gear Games (poe2-skilltree-export), baixados em tempo de uso. App de fã, não afiliado à GGG.
        {referencias.patch ? ` Builds de referência do patch ${referencias.patch}.` : ''}
        {treeMeta && treeMeta.fetchedAt
          ? ` Árvore ${treeMeta.fromCache ? 'em cache' : 'baixada'} de ${new Date(treeMeta.fetchedAt).toLocaleString('pt-BR')}.`
          : ''}
      </footer>
      </SourcesToggle>
    </div>
  );
}
