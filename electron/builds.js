// Validador de Builds: busca da arvore passiva oficial do PoE2 e importacao
// de links pobb.in.
//
// A arvore vem do repositorio oficial da GGG
// (grindinggear/poe2-skilltree-export, data.json). O download e cacheado em
// userData (poe2-tree-cache.json, ja na versao enxuta que a UI usa, +
// poe2-tree-cache.meta.json com etag/fetchedAt) e revalidado com
// If-None-Match quando o cache passa de 24h. Sem rede, o cache antigo e
// devolvido com stale:true; sem cache e sem rede, devolve { error } em pt-BR.
//
// Personagem pelo link da pagina do poe.ninja: conta e nome vem no
// link, e o app tenta buscar o personagem direto na fonte oficial
// da GGG (character-window, realm=poe2), sem cookie e sem login.
// Em 2026-12-24 essa rota recusava com 403 generico ate para perfil
// publico e conta inexistente (o PoB2 so importa com login OAuth
// da propria conta); se recusar, o erro diz isso sem culpar o
// perfil, o nome do link fica guardado e o codigo colado no mesmo
// campo entra ja com nome.
//
// Links de compartilhamento PoB: pobb.in, maxroll.gg/poe2/pob/<id> e
// poe.ninja/poe2/pob/<id> (poe2.ninja/pob/<id> tambem). Sao os links que o
// proprio Path of Building importa, cada um com rota publica de codigo cru
// (pobb.in/<id>/raw, maxroll.gg/poe2/api/pob/<id>,
// poe.ninja/poe2/pob/raw/<id>). Paginas de guia/planner/personagem nao sao
// buscadas (nada de scraping nem API interna): a UI guia o usuario a copiar
// o codigo que o site oferece. Validamos que a resposta parece um codigo
// do PoB antes de devolver.
//
// Fora do Electron (testes em node), require('electron') devolve o caminho
// do binario; o guard permite importar as funcoes puras nos testes.
let electron = {};
if (process.versions.electron) {
  try { const e = require('electron'); if (e && typeof e === 'object') electron = e; } catch (e) { /* sem electron */ }
}
const { app } = electron;
const path = require('path');
const fs = require('fs');
const { touchCacheFile } = require('./cacheCleanup');

// Idioma ativo da interface: o preload avisa o main a partir do
// localStorage da tela (central_idioma) e ele guarda em
// global.__centralLanguage. Padrao portugues (testes em node e
// qualquer falha do aviso). t(pt, en) espelha o t() de src/i18n.mjs,
// que nao e importavel aqui (CommonJS x ESM).
const idiomaAtual = () => (global.__centralLanguage === 'en' ? 'en' : 'pt');
const t = (pt, en) => (idiomaAtual() === 'en' ? en : pt);

const TREE_URL = 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/data.json';
const ASSETS_BASE_URL = 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/assets/';
const ART_TIMEOUT_MS = 30000;
const ART_MAX_BYTES = 8 * 1024 * 1024;
// So a arte de classe/ascendencia (background-<classe>), baixada em
// runtime e cacheada em userData: nenhuma arte do jogo vai embutida.
const CLASS_ART = {
  Warrior: 'background-warrior', Mercenary: 'background-mercenary',
  Ranger: 'background-ranger', Huntress: 'background-huntress',
  Monk: 'background-monk', Sorceress: 'background-sorceress',
  Witch: 'background-witch', Druid: 'background-druid',
  Duelist: 'background-duelist', Shadow: 'background-shadow',
};
const USER_AGENT = 'central-do-exilado/1.0.0 (Validador de Builds; Electron)';
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TREE_TIMEOUT_MS = 30000;
const TREE_MAX_BYTES = 32 * 1024 * 1024;
const POBB_TIMEOUT_MS = 15000;
const POBB_MAX_BYTES = 2 * 1024 * 1024;

function userDataDir() {
  return app ? app.getPath('userData') : __dirname;
}
function cachePath() { return path.join(userDataDir(), 'poe2-tree-cache.json'); }
function metaPath() { return path.join(userDataDir(), 'poe2-tree-cache.meta.json'); }

// Versao enxuta da arvore: so os campos que a UI/logica usam. O data.json
// oficial tem ~5 MB (icones, textos de sabor, grupos/orbitas...); o que
// sobra aqui e bem menor e e o que fica no cache e atravessa o IPC.
function slimTree(data) {
  if (!data || typeof data !== 'object' || !data.nodes || typeof data.nodes !== 'object') {
    throw new Error('formato inesperado');
  }
  const classes = (Array.isArray(data.classes) ? data.classes : []).map((c) => ({
    name: c.name,
    base_str: c.base_str,
    base_dex: c.base_dex,
    base_int: c.base_int,
    image: c.image || null,
    image_offset_x: c.image_offset_x ?? null,
    image_offset_y: c.image_offset_y ?? null,
    ascendancies: (Array.isArray(c.ascendancies) ? c.ascendancies : []).map((a) => ({
      id: a.id,
      name: a.name,
      image: a.image || null,
      offsetX: a.offsetX ?? null,
      offsetY: a.offsetY ?? null,
    })),
  }));
  const nodes = {};
  for (const [key, n] of Object.entries(data.nodes)) {
    if (!n || typeof n !== 'object') continue;
    const node = {
      out: Array.isArray(n.out) ? n.out : [],
      in: Array.isArray(n.in) ? n.in : [],
    };
    if (n.skill != null) node.skill = n.skill;
    // Id de texto da passiva ("strength89"): o arquivo .build oficial
    // aponta as passivas por ele, entao ele fica na versao enxuta.
    if (typeof n.id === 'string') node.passiveId = n.id;
    if (n.name != null) node.name = n.name;
    if (Array.isArray(n.stats) && n.stats.length) node.stats = n.stats;
    if (typeof n.x === 'number') node.x = n.x;
    if (typeof n.y === 'number') node.y = n.y;
    if (n.isNotable) node.isNotable = true;
    if (n.isKeystone) node.isKeystone = true;
    if (n.isJewelSocket) node.isJewelSocket = true;
    if (n.isMastery) node.isMastery = true;
    if (n.isAscendancyStart) node.isAscendancyStart = true;
    if (n.isFree) node.isFree = true;
    if (n.grantedPassivePoints) node.grantedPassivePoints = n.grantedPassivePoints;
    if (n.ascendancyId) node.ascendancyId = n.ascendancyId;
    if (n.classStartIndex != null) node.classStartIndex = n.classStartIndex;
    // Geometria das conexoes curvas: grupo+orbita dao o arco do cluster.
    if (n.group != null) node.group = n.group;
    if (n.orbit != null) node.orbit = n.orbit;
    if (n.isMultipleChoice) node.isMultipleChoice = true;
    if (n.isMultipleChoiceOption) node.isMultipleChoiceOption = true;
    nodes[key] = node;
  }
  const groups = {};
  for (const [key, g] of Object.entries(data.groups || {})) {
    if (!g || typeof g.x !== 'number' || typeof g.y !== 'number') continue;
    groups[key] = { x: g.x, y: g.y, orbits: Array.isArray(g.orbits) ? g.orbits : [] };
  }
  return {
    classes,
    nodes,
    groups,
    min_x: data.min_x,
    max_x: data.max_x,
    min_y: data.min_y,
    max_y: data.max_y,
  };
}

// Cache de versao antiga do app: sem grupos (conexoes) ou sem os ids
// de texto das passivas (passiveId, que o arquivo .build usa). Esse
// cache nao serve como esta — precisa baixar a arvore de novo e
// remontar a versao enxuta, mesmo que o data.json do servidor nao
// tenha mudado nada.
function isOutdatedTreeCache(tree) {
  if (!tree || !tree.nodes || typeof tree.nodes !== 'object') return true;
  const sample = Object.values(tree.nodes).find((n) => n && n.skill != null);
  return !tree.groups || !sample || sample.group == null
    || !Object.values(tree.nodes).some((n) => n && typeof n.passiveId === 'string');
}

function readCache() {
  try {
    const tree = JSON.parse(fs.readFileSync(cachePath(), 'utf-8'));
    if (!tree || !tree.nodes || typeof tree.nodes !== 'object' || !Array.isArray(tree.classes)) return null;
    const outdated = isOutdatedTreeCache(tree);
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(metaPath(), 'utf-8')) || {}; } catch (e) { meta = {}; }
    return {
      tree,
      outdated,
      // Cache antigo NAO manda o ETag: o data.json do servidor pode
      // estar igualzinho (304), mas a nossa versao enxuta guardada e
      // que esta velha. Com If-None-Match, o 304 renovava o cache
      // antigo para sempre e a arvore nova nunca chegava.
      etag: outdated ? null : (meta.etag || null),
      fetchedAt: outdated ? null : (meta.fetchedAt || null),
    };
  } catch (e) {
    return null;
  }
}

function writeCache(tree, etag) {
  const fetchedAt = new Date().toISOString();
  // Escrita atomica (tmp + rename) para nao deixar cache pela metade se o
  // app fechar no meio.
  const tmp = cachePath() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(tree));
  fs.renameSync(tmp, cachePath());
  fs.writeFileSync(metaPath(), JSON.stringify({ etag: etag || null, fetchedAt }, null, 2));
  return fetchedAt;
}

function touchMeta(etag, fetchedAt) {
  try {
    fs.writeFileSync(metaPath(), JSON.stringify({ etag: etag || null, fetchedAt }, null, 2));
  } catch (e) { /* cache continua utilizavel sem o meta atualizado */ }
}

// Le o corpo com teto de tamanho (streaming quando disponivel) para uma
// resposta gigante nao travar o processo principal.
async function readBodyLimited(res, maxBytes) {
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch (e) { /* ja era */ }
        throw new Error('resposta grande demais');
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString('utf-8');
  }
  const text = await res.text();
  if (Buffer.byteLength(text, 'utf-8') > maxBytes) throw new Error('resposta grande demais');
  return text;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getTree() {
  const cache = readCache();
  const cacheAge = cache && cache.fetchedAt ? Date.now() - Date.parse(cache.fetchedAt) : Infinity;
  if (cache && cacheAge < CACHE_MAX_AGE_MS) {
    touchCacheFile(cachePath()); touchCacheFile(metaPath());
    return { ...cache.tree, fetchedAt: cache.fetchedAt, fromCache: true, stale: false };
  }

  try {
    const headers = { 'User-Agent': USER_AGENT, Accept: 'application/json' };
    if (cache && cache.etag) headers['If-None-Match'] = cache.etag;
    const res = await fetchWithTimeout(TREE_URL, { headers }, TREE_TIMEOUT_MS);

    if (res.status === 304 && cache && !cache.outdated) {
      // Nada mudou no servidor e o cache esta no formato atual:
      // renova o fetchedAt e segue com o cache. Cache antigo nunca
      // entra aqui (ele nem manda ETag, entao nem recebe 304).
      const fetchedAt = new Date().toISOString();
      touchMeta(cache.etag, fetchedAt);
      return { ...cache.tree, fetchedAt, fromCache: true, stale: false };
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);

    const text = await readBodyLimited(res, TREE_MAX_BYTES);
    const tree = slimTree(JSON.parse(text));
    const fetchedAt = writeCache(tree, res.headers.get('etag'));
    return { ...tree, fetchedAt, fromCache: false, stale: false };
  } catch (e) {
    if (cache) {
      // Offline (ou servidor fora) com cache: usa o que tem, avisando.
      touchCacheFile(cachePath()); touchCacheFile(metaPath());
      return { ...cache.tree, fetchedAt: cache.fetchedAt, fromCache: true, stale: true };
    }
    return {
      error: t(
        'Não foi possível baixar a árvore de passivas do PoE2. '
          + 'Verifique sua conexão com a internet e tente de novo.',
        'Could not download the PoE2 passive tree. '
          + 'Check your internet connection and try again.',
      ),
    };
  }
}

// Um codigo do PoB e base64url (com - e _) de um XML comprimido, sem
// espacos; tambem aceitamos o XML cru, caso a rota devolva isso um dia.
function looksLikePobCode(text) {
  if (typeof text !== 'string') return false;
  const code = text.trim();
  if (code.length < 100) return false;
  if (code.startsWith('<')) return code.includes('<PathOfBuilding');
  return /^[A-Za-z0-9+/=_-]+$/.test(code);
}

// URLs candidatas do codigo cru para um link pobb.in, ou null se o link nao
// for um https://pobb.in/... valido.
function pobbRawUrls(rawUrl) {
  let url;
  try { url = new URL(String(rawUrl || '').trim()); } catch (e) { return null; }
  if (url.protocol !== 'https:' || url.hostname !== 'pobb.in') return null;
  const segments = url.pathname.split('/').filter(Boolean);
  if (!segments.length) return null;
  // Segmentos simples apenas (id, ou u/<usuario>/<id>): nada de travessia
  // ou caracteres estranhos repassados para a requisicao.
  if (!segments.every((s) => /^[A-Za-z0-9._~-]+$/.test(s) && s !== '.' && s !== '..')) return null;
  const pathPart = '/' + segments.join('/');
  if (segments[0] === 'pob') return ['https://pobb.in' + pathPart];
  if (segments[segments.length - 1] === 'raw') return ['https://pobb.in' + pathPart];
  return [
    'https://pobb.in' + pathPart + '/raw',
    'https://pobb.in/pob' + pathPart,
  ];
}

// Rota publica de codigo cru para um link de compartilhamento PoB do
// Maxroll ou do poe.ninja, ou null se nao for esse tipo de link.
function shareLinkRawUrls(rawUrl) {
  let url;
  try { url = new URL(String(rawUrl || '').trim()); } catch (e) { return null; }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const segments = url.pathname.split('/').filter(Boolean);
  const idOk = (s) => /^[A-Za-z0-9._~-]+$/.test(s || '') && s !== '.' && s !== '..';
  if (host === 'maxroll.gg' && segments[0] === 'poe2' && segments[1] === 'pob'
    && idOk(segments[2])) {
    return { label: 'Maxroll', hosts: ['maxroll.gg'], urls: [`https://maxroll.gg/poe2/api/pob/${segments[2]}`] };
  }
  if (host === 'poe.ninja' && segments[0] === 'poe2' && segments[1] === 'pob'
    && idOk(segments[2])) {
    return { label: 'poe.ninja', hosts: ['poe.ninja'], urls: [`https://poe.ninja/poe2/pob/raw/${segments[2]}`] };
  }
  if (host === 'poe2.ninja' && segments[0] === 'pob' && idOk(segments[1])) {
    return { label: 'poe.ninja', hosts: ['poe.ninja', 'poe2.ninja'], urls: [`https://poe.ninja/poe2/pob/raw/${segments[1]}`] };
  }
  // poe2db e pob.codes: pastebins oficiais do PoB2, raw publico
  // documentado (poe2db.tw/pob/<id>/raw, api.pob.codes/<id>/raw).
  if (host === 'poe2db.tw' && segments[0] === 'pob' && idOk(segments[1])) {
    return { label: 'poe2db', hosts: ['poe2db.tw'], urls: [`https://poe2db.tw/pob/${segments[1]}/raw`] };
  }
  if (host === 'pob.codes' && segments[0] === 'b' && idOk(segments[1])) {
    return { label: 'pob.codes', hosts: ['api.pob.codes', 'pob.codes'], urls: [`https://api.pob.codes/${segments[1]}/raw`] };
  }
  return null;
}

// Resolve um link de compartilhamento PoB (pobb.in, Maxroll, poe.ninja)
// para o codigo cru, so nas rotas publicas acima (allowlist de host).
async function fetchPobLink(rawUrl) {
  const pobb = pobbRawUrls(rawUrl);
  const share = pobb ? { label: 'pobb.in', hosts: ['pobb.in'], urls: pobb } : shareLinkRawUrls(rawUrl);
  if (!share) {
    return {
      error: t(
        'Link inválido: cole um link do pobb.in, do Maxroll '
          + '(maxroll.gg/poe2/pob/…), do poe.ninja (poe.ninja/poe2/pob/…), '
          + 'do poe2db (poe2db.tw/pob/…), do pob.codes (pob.codes/b/…) '
          + 'ou o código do Path of Building.',
        'Invalid link: paste a pobb.in link, a Maxroll link '
          + '(maxroll.gg/poe2/pob/…), a poe.ninja link (poe.ninja/poe2/pob/…), '
          + 'a poe2db link (poe2db.tw/pob/…), a pob.codes link (pob.codes/b/…) '
          + 'or the Path of Building code.',
      ),
    };
  }
  for (const url of share.urls) {
    try {
      const res = await fetchWithTimeout(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/plain' },
        redirect: 'follow',
      }, POBB_TIMEOUT_MS);
      // Redirect para fora dos hosts permitidos nao e aceito.
      let finalHost = null;
      try { finalHost = new URL(res.url).hostname; } catch (e) { finalHost = null; }
      if (!share.hosts.includes(finalHost)) throw new Error('redirect inesperado');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const code = (await readBodyLimited(res, POBB_MAX_BYTES)).trim();
      if (!looksLikePobCode(code)) throw new Error('resposta nao parece codigo do PoB');
      return { code };
    } catch (e) {
      // Tenta a proxima rota candidata; o erro final e generico em pt-BR.
    }
  }
  return {
    error: t(
      `Não foi possível buscar a build nesse link do ${share.label}. `
        + 'Confira se o link está certo e se você está conectado à internet, '
        + 'ou cole o código do Path of Building diretamente.',
      `Could not fetch the build from that ${share.label} link. `
        + 'Check that the link is right and that you are connected to the internet, '
        + 'or paste the Path of Building code directly.',
    ),
  };
}

// Compatibilidade com o canal antigo.
const fetchPobb = fetchPobLink;



async function readBufferLimited(res, maxBytes) {
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch (e) { /* ja era */ }
        throw new Error('resposta grande demais');
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error('resposta grande demais');
  return buf;
}

// Arte da classe em uso: descritor .json (frames) + folha .webp,
// cacheados em userData/poe2-class-art. Cache fresco (<24h) nem vai a
// rede; offline usa o cache que tiver; sem nada, devolve null e a UI
// mostra o fallback limpo com o nome.
async function getClassArt(className) {
  const name = CLASS_ART[className];
  if (!name) return null;
  const dir = path.join(userDataDir(), 'poe2-class-art');
  const jsonPath = path.join(dir, `${name}.json`);
  const webpPath = path.join(dir, `${name}.webp`);
  const metaFile = path.join(dir, `${name}.meta.json`);
  let cached = null;
  try {
    const descriptor = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    const image = fs.readFileSync(webpPath);
    let meta = {};
    try { meta = JSON.parse(fs.readFileSync(metaFile, 'utf-8')) || {}; } catch (e) { meta = {}; }
    if (descriptor && descriptor.frames && image.length > 100) {
      cached = { descriptor, image, etag: meta.etag || null, fetchedAt: meta.fetchedAt || null };
    }
  } catch (e) { cached = null; }
  const pack = (art) => (art ? {
    frames: art.descriptor.frames,
    dataUrl: `data:image/webp;base64,${art.image.toString('base64')}`,
  } : null);

  const age = cached && cached.fetchedAt ? Date.now() - Date.parse(cached.fetchedAt) : Infinity;
  if (cached && age < CACHE_MAX_AGE_MS) {
    touchCacheFile(jsonPath); touchCacheFile(webpPath); touchCacheFile(metaFile);
    return pack(cached);
  }

  try {
    const headers = { 'User-Agent': USER_AGENT };
    if (cached && cached.etag) headers['If-None-Match'] = cached.etag;
    const jsonRes = await fetchWithTimeout(`${ASSETS_BASE_URL}${name}.json`, { headers }, ART_TIMEOUT_MS);
    if (jsonRes.status === 304 && cached) {
      try {
        fs.writeFileSync(metaFile, JSON.stringify({ etag: cached.etag, fetchedAt: new Date().toISOString() }));
      } catch (e) { /* ok */ }
      return pack(cached);
    }
    if (!jsonRes.ok) throw new Error('HTTP ' + jsonRes.status);
    const descriptor = JSON.parse(await readBodyLimited(jsonRes, ART_MAX_BYTES));
    if (!descriptor || !descriptor.frames) throw new Error('descritor inesperado');
    const webpRes = await fetchWithTimeout(`${ASSETS_BASE_URL}${name}.webp`, {
      headers: { 'User-Agent': USER_AGENT },
    }, ART_TIMEOUT_MS);
    if (!webpRes.ok) throw new Error('HTTP ' + webpRes.status);
    const image = await readBufferLimited(webpRes, ART_MAX_BYTES);
    if (image.length < 100 || image.toString('ascii', 0, 4) !== 'RIFF'
      || image.toString('ascii', 8, 12) !== 'WEBP') {
      throw new Error('imagem inesperada');
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(jsonPath + '.tmp', JSON.stringify(descriptor));
    fs.renameSync(jsonPath + '.tmp', jsonPath);
    fs.writeFileSync(webpPath + '.tmp', image);
    fs.renameSync(webpPath + '.tmp', webpPath);
    fs.writeFileSync(metaFile, JSON.stringify({
      etag: jsonRes.headers.get('etag'), fetchedAt: new Date().toISOString(),
    }));
    return pack({ descriptor, image });
  } catch (e) {
    if (cached) { touchCacheFile(jsonPath); touchCacheFile(webpPath); touchCacheFile(metaFile); }
    return pack(cached);
  }
}

// Catalogo de equipamentos/gemas (RePoE, export publico dos dados do
// jogo em repoe-fork.github.io/poe2): nome -> imagem, gema -> imagem,
// descricao e tipos. Baixado em runtime, enxugado e cacheado em
// userData (poe2-gear-catalog.json, ~1 MB) com revalidacao de 24h;
// offline usa o cache que tiver; sem nada, devolve null e a UI mostra
// o fallback desenhado por codigo. Imagens idem: cache em
// userData/poe2-gear-images, so caminhos Art/...png do mesmo host.
const GEAR_BASE_URL = 'https://repoe-fork.github.io/poe2/';
const GEAR_FILES = ['base_items.json', 'uniques.json', 'skill_gems.json', 'skills.json'];
const GEAR_MAX_BYTES = 64 * 1024 * 1024;
const GEAR_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

function cleanGameText(text) {
  return String(text ?? '')
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/\{[^}]*\}/g, '')
    .trim();
}

function supportTier(name, craftingLevel) {
  const roman = String(name || '').match(/ (I|II|III|IV|V)$/);
  if (roman) return { I: 1, II: 2, III: 3, IV: 4, V: 5 }[roman[1]];
  return Number.isFinite(craftingLevel) && craftingLevel > 0 ? craftingLevel : null;
}

function slimGearCatalog({ baseItems, uniques, skillGems, skills } = {}) {
  const items = {};
  for (const value of Object.values(baseItems || {})) {
    const dds = value && value.visual_identity && value.visual_identity.dds_file;
    if (value && value.name && dds && value.release_state === 'released' && !items[value.name]) {
      items[value.name] = dds.replace(/\.dds$/i, '.png');
    }
  }
  const uniqueIcons = {};
  for (const value of Object.values(uniques || {})) {
    const dds = value && value.visual_identity && value.visual_identity.dds_file;
    if (value && value.name && dds) uniqueIcons[value.name] = dds.replace(/\.dds$/i, '.png');
  }
  const gems = {};
  for (const value of Object.values(skillGems || {})) {
    const name = value && value.base_item && value.base_item.display_name;
    if (!name) continue;
    let description = null;
    let types = [];
    for (const grantId of value.grants_skills || []) {
      const active = skills && skills[grantId] && skills[grantId].active_skill;
      if (active && active.description) {
        description = cleanGameText(active.description);
        types = Array.isArray(active.types) ? active.types : [];
        break;
      }
    }
    gems[name] = {
      icon: value.icon_dds_file ? value.icon_dds_file.replace(/\.dds$/i, '.png') : null,
      description,
      supportText: value.support_text ? cleanGameText(value.support_text) : null,
      types,
      color: value.color || null,
      gemType: value.gem_type || null,
      // Nivel/tier da pedra base do suporte: numeral da familia
      // (I/II/III) quando existe — ex.: Duracao Prolongada II e
      // nivel 2 — senao o crafting_level do catalogo RePoE
      // (ex.: Heft nivel 5, Lifetap nivel 2).
      tier: value.gem_type === 'support' ? supportTier(name, value.crafting_level) : null,
    };
  }
  return { items, uniques: uniqueIcons, gems };
}

function gearCatalogPath() { return path.join(userDataDir(), 'poe2-gear-catalog.json'); }

async function getGearCatalog() {
  let cached = null;
  try {
    const parsed = JSON.parse(fs.readFileSync(gearCatalogPath(), 'utf-8'));
    if (parsed && parsed.version === 2 && parsed.catalog && parsed.catalog.items && parsed.catalog.gems) cached = parsed;
  } catch (e) { cached = null; }
  const age = cached && cached.fetchedAt ? Date.now() - Date.parse(cached.fetchedAt) : Infinity;
  if (cached && age < CACHE_MAX_AGE_MS) { touchCacheFile(gearCatalogPath()); return cached.catalog; }
  try {
    const data = {};
    const keys = { 'base_items.json': 'baseItems', 'uniques.json': 'uniques', 'skill_gems.json': 'skillGems', 'skills.json': 'skills' };
    for (const file of GEAR_FILES) {
      const res = await fetchWithTimeout(GEAR_BASE_URL + file, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      }, ART_TIMEOUT_MS);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      data[keys[file]] = JSON.parse(await readBodyLimited(res, GEAR_MAX_BYTES));
    }
    const catalog = slimGearCatalog(data);
    if (!Object.keys(catalog.items).length || !Object.keys(catalog.gems).length) {
      throw new Error('catalogo vazio');
    }
    try {
      const tmp = gearCatalogPath() + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ version: 2, fetchedAt: new Date().toISOString(), catalog }));
      fs.renameSync(tmp, gearCatalogPath());
    } catch (e) { /* catalogo continua utilizavel sem cache */ }
    return catalog;
  } catch (e) {
    if (cached) touchCacheFile(gearCatalogPath());
    return cached ? cached.catalog : null;
  }
}

function gearImagePath(iconPath) {
  // Allowlist estrita: so Art/...png, sem travessia.
  if (typeof iconPath !== 'string' || !/^Art\/[A-Za-z0-9_./-]+\.png$/.test(iconPath)
    || iconPath.includes('..')) return null;
  return iconPath;
}

async function getGearImage(iconPath) {
  const safe = gearImagePath(iconPath);
  if (!safe) return null;
  const dir = path.join(userDataDir(), 'poe2-gear-images');
  const file = path.join(dir, safe.replace(/\//g, '__'));
  try {
    const cached = fs.readFileSync(file);
    if (cached.length > 100) {
      touchCacheFile(file);
      return `data:image/png;base64,${cached.toString('base64')}`;
    }
  } catch (e) { /* baixa abaixo */ }
  try {
    const res = await fetchWithTimeout(GEAR_BASE_URL + safe, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/png' },
    }, ART_TIMEOUT_MS);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const image = await readBufferLimited(res, GEAR_IMAGE_MAX_BYTES);
    // Assinatura PNG.
    if (image.length < 100 || image[0] !== 0x89 || image[1] !== 0x50) throw new Error('imagem inesperada');
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file + '.tmp', image);
      fs.renameSync(file + '.tmp', file);
    } catch (e) { /* ok sem cache */ }
    return `data:image/png;base64,${image.toString('base64')}`;
  } catch (e) {
    return null;
  }
}


// ---------- personagem oficial da GGG (uma colagem so) ----------

const CHARACTER_TIMEOUT_MS = 20000;
const CHARACTER_MAX_BYTES = 4 * 1024 * 1024;
// Conta "Nome#1234" e nome de personagem: sem espaco nem caractere
// de URL, para nada estranho ser repassado a requisicao.
const ACCOUNT_RE = /^[\p{L}\p{N}_.-]{2,64}(#\d{4})?$/u;
const CHARACTER_RE = /^[\p{L}\p{N}_.-]{2,64}$/u;

function characterUrls(accountName, characterName) {
  const account = String(accountName || '').trim();
  const character = String(characterName || '').trim();
  if (!ACCOUNT_RE.test(account) || !CHARACTER_RE.test(character)) return null;
  const q = `accountName=${encodeURIComponent(account)}&realm=poe2`
    + `&character=${encodeURIComponent(character)}`;
  return {
    items: `https://www.pathofexile.com/character-window/get-items?${q}`,
    passives: `https://www.pathofexile.com/character-window/get-passive-skills?${q}`,
  };
}

// Erro em linguagem leiga, com o caminho alternativo no mesmo campo.
// A recusa generica da GGG (403 "Forbidden", codigo 6) acontece ate
// para conta inexistente e perfil publico: ela NAO prova perfil
// privado, entao a mensagem nao culpa o usuario. So afirmamos
// privacidade quando a propria resposta diz isso ('private').
function characterError(status) {
  if (status === 'private') {
    return t(
      'Esse perfil está privado na fonte oficial do jogo. '
        + 'No site do Path of Exile, em privacidade da conta, deixe a aba de '
        + 'personagens pública e cole o link de novo — ou cole aqui o código '
        + 'do Path of Building, que também importa.',
      'That profile is private in the official game source. '
        + 'On the Path of Exile website, under account privacy, set the characters tab '
        + 'to public and paste the link again — or paste the Path of Building code '
        + 'here, which also imports.',
    );
  }
  if (status === 403 || status === 401) {
    return t(
      'A fonte oficial do jogo recusou a consulta desse personagem. '
        + 'Isso não quer dizer que seu perfil esteja privado: hoje ela só '
        + 'entrega o personagem para quem entra com a própria conta. '
        + 'Cole aqui o código do Path of Building, que importa do mesmo jeito.',
      'The official game source refused the lookup for that character. '
        + 'That does not mean your profile is private: today it only '
        + 'hands the character over to whoever logs in with their own account. '
        + 'Paste the Path of Building code here, which imports just the same.',
    );
  }
  if (status === 404) {
    return t(
      'Não encontrei esse personagem nessa conta. Confira se o link é '
        + 'da página do personagem certo, ou cole aqui o código do Path of Building.',
      'I did not find that character on that account. Check that the link is '
        + 'to the right character page, or paste the Path of Building code here.',
    );
  }
  return t(
    'A busca do personagem falhou agora. Confira sua conexão com a '
      + 'internet e cole o link de novo — ou cole aqui o código do Path of Building.',
    'The character lookup failed just now. Check your internet '
      + 'connection and paste the link again — or paste the Path of Building code here.',
  );
}

async function fetchCharacterJson(url) {
  const res = await fetchWithTimeout(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    redirect: 'follow',
  }, CHARACTER_TIMEOUT_MS);
  let finalHost = null;
  try { finalHost = new URL(res.url).hostname; } catch (e) { finalHost = null; }
  if (!/(^|\.)pathofexile\.com$/.test(finalHost || '')) {
    throw Object.assign(new Error('redirect inesperado'), { status: 0 });
  }
  const text = await readBodyLimited(res, CHARACTER_MAX_BYTES);
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  if (data && data.error) {
    const message = String(data.error.message || data.error || '');
    // So "private" na resposta prova perfil privado. O "Forbidden"
    // generico (codigo 6) vem ate para conta inexistente: recusa
    // da fonte, sem culpar a privacidade do usuario.
    const status = /private/i.test(message) ? 'private'
      : (/forbidden|unauthorized/i.test(message) ? 403 : 404);
    throw Object.assign(new Error(message), { status });
  }
  if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
  if (!data) {
    // Resposta HTML (bloqueio/login) nao e personagem: recusa
    // generica da fonte, sem inventar dado nenhum.
    throw Object.assign(new Error('resposta nao e JSON'), { status: 403 });
  }
  return data;
}

// Busca o personagem na GGG. Devolve { items, passives } crus (a
// conversao fica na UI, testavel) ou { error } em pt-BR.
async function fetchCharacter(accountName, characterName) {
  const urls = characterUrls(accountName, characterName);
  if (!urls) {
    return { error: t(
      'Esse link não traz conta e personagem reconhecíveis. '
        + 'Cole o link da página do personagem no poe.ninja, ou o código do Path of Building.',
      'That link does not carry a recognizable account and character. '
        + 'Paste the link to the character page on poe.ninja, or the Path of Building code.',
    ) };
  }
  try {
    const items = await fetchCharacterJson(urls.items);
    if (!items || !Array.isArray(items.items)) {
      return { error: characterError(403) };
    }
    // Passivas/joias sao complemento: se essa parte falhar, o
    // equipamento entra mesmo assim e a conta de resistencias
    // mostra a parcela da arvore como nao informada.
    let passives = null;
    try { passives = await fetchCharacterJson(urls.passives); } catch (e) { passives = null; }
    return { items, passives };
  } catch (e) {
    return { error: characterError(e.status || 0) };
  }
}

function registerBuilds(ipcMain) {
  ipcMain.handle('builds:get-tree', () => getTree());
  ipcMain.handle('builds:fetch-pobb', (event, url) => fetchPobb(url));
  ipcMain.handle('builds:fetch-build-link', (event, url) => fetchPobLink(url));
  ipcMain.handle('builds:fetch-character', (event, account, character) => fetchCharacter(account, character));
  ipcMain.handle('builds:get-class-art', (event, className) => getClassArt(className));
  ipcMain.handle('builds:get-gear-catalog', () => getGearCatalog());
  ipcMain.handle('builds:get-gear-image', (event, iconPath) => getGearImage(iconPath));
}

module.exports = {
  registerBuilds,
  // Exportadas para testes; a UI so usa o IPC acima.
  slimTree,
  isOutdatedTreeCache,
  getClassArt,
  CLASS_ART,
  looksLikePobCode,
  pobbRawUrls,
  shareLinkRawUrls,
  fetchPobLink,
  characterUrls,
  characterError,
  fetchCharacter,
  slimGearCatalog,
  gearImagePath,
  getGearCatalog,
  getGearImage,
  t,
  idiomaAtual,
};
