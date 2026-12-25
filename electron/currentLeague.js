// Validacao da liga atual na abertura do app: consulta o endpoint
// publico de ligas do trade2 da GGG (o mesmo que o verificador de
// preco usa), com timeout curto. A ultima liga validada fica em
// cache no userData; offline/erro devolve o cache (ou null, e a
// interface usa o fallback embutido de src/leagues.mjs). Nada de
// scraping, nada de cookie, nada de API fechada.
//
// Fora do Electron (testes em node), require('electron') devolve o
// caminho do binario; o guard permite importar as funcoes puras.
let electron = {};
if (process.versions.electron) {
  try { const e = require('electron'); if (e && typeof e === 'object') electron = e; } catch (e) { /* sem electron */ }
}
const { app, net } = electron;
const fs = require('fs');
const path = require('path');

const LEAGUES_URL = 'https://br.pathofexile.com/api/trade2/data/leagues';
const HEADERS = { 'User-Agent': 'central-do-exilado/1.0 (uso pessoal)' };
const TIMEOUT_MS = 4000;

// Mesma derivacao de src/leagues.mjs (deriveCurrentLeague): a liga
// atual e a primeira que nao e permanente nem variante HC/SSF.
// Manter as duas em sincronia.
function deriveCurrentLeague(payload) {
  const result = payload && Array.isArray(payload.result) ? payload.result : null;
  if (!result) return null;
  for (const entry of result) {
    const id = entry && typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!id || id.length > 80) continue;
    if (id === 'Standard' || id === 'Hardcore') continue;
    if (/^(HC|SSF|Hardcore|Solo Self-Found)\b/.test(id)) continue;
    return id;
  }
  return null;
}

function cachePath() {
  return path.join(app.getPath('userData'), 'poe-current-league.json');
}

function readCache() {
  try {
    const cached = JSON.parse(fs.readFileSync(cachePath(), 'utf-8'));
    if (cached && typeof cached.league === 'string' && cached.league) return cached;
  } catch (e) { /* sem cache */ }
  return null;
}

function writeCache(league) {
  try {
    const tmp = cachePath() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ league, checkedAt: new Date().toISOString() }, null, 2));
    fs.renameSync(tmp, cachePath());
  } catch (e) { /* cache e so fallback; falhar nao quebra a abertura */ }
}

// Consulta de verdade a cada abertura (sem TTL): a virada de liga
// tem que ser percebida na primeira abertura apos a troca. Timeout
// curto para nao travar a tela; qualquer falha cai para o cache.
async function fetchCurrentLeague() {
  const cached = readCache();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try {
      response = await net.fetch(LEAGUES_URL, { headers: HEADERS, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) throw new Error('Ligas responderam ' + response.status);
    const league = deriveCurrentLeague(await response.json());
    if (!league) throw new Error('Resposta de ligas sem liga atual');
    writeCache(league);
    return { league, source: 'online', checkedAt: new Date().toISOString() };
  } catch (e) {
    if (cached) return { league: cached.league, source: 'cache', checkedAt: cached.checkedAt || null };
    return { league: null, source: 'fallback', checkedAt: null };
  }
}

function registerCurrentLeague(ipcMain) {
  ipcMain.handle('leagues:current', () => fetchCurrentLeague());
}

module.exports = { deriveCurrentLeague, fetchCurrentLeague, registerCurrentLeague, LEAGUES_URL };
