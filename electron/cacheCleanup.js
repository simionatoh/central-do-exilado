// Limpeza recorrente (regra dos 3 dias): cache baixado da internet que
// ficar mais de 3 dias sem uso e apagado ao abrir o app, para o app
// ficar leve e nao acumular tranqueira. Se a pessoa voltar a consultar,
// baixa de novo sob demanda (comportamento que ja existia).
//
// So entra na lista o que e recriavel: arvore de passivas, arte de
// classe, catalogo de equipamentos/gemas e imagens/icone baixados.
// NUNCA apaga dado do usuario: poe-stash.json (bau/lucro/historico),
// poe-currencies.json (registros) e poe-current-league.json (liga
// atual conhecida, necessaria offline) estao fora por desenho, com
// trava explicita abaixo.
const path = require('path');
const fs = require('fs');

const EXPIRY_MS = 3 * 24 * 60 * 60 * 1000;
// Teto de trabalho por abertura: limpeza silenciosa nao pode travar o
// app mesmo se houver milhares de imagens velhas.
const MAX_FILES_PER_RUN = 2000;

const NEVER_DELETE = new Set([
  'poe-stash.json',
  'poe-currencies.json',
  'poe-current-league.json',
]);

// Arquivos de cache soltos e pastas de cache (arquivo a arquivo).
const CACHE_FILES = [
  'poe2-tree-cache.json',
  'poe2-tree-cache.meta.json',
  'poe2-gear-catalog.json',
];
const CACHE_DIRS = ['poe2-class-art', 'poe2-gear-images'];

function isExpired(mtimeMs, nowMs = Date.now()) {
  return Number.isFinite(mtimeMs) && nowMs - mtimeMs > EXPIRY_MS;
}

// Marca uso recente num arquivo de cache (renova o prazo de 3 dias).
// Melhor esforco: falhar aqui nunca quebra a consulta.
function touchCacheFile(file) {
  try {
    const now = new Date();
    fs.utimesSync(file, now, now);
  } catch (e) { /* sem touch: expira pelo mtime antigo */ }
}

// Apaga caches parados ha mais de 3 dias. Assincrono e com teto; devolve
// a lista do que apagou (para testes). Qualquer erro e ignorado: abrir
// o app nunca pode falhar por causa da limpeza.
async function cleanupExpiredCaches(userDataDir, nowMs = Date.now()) {
  const removed = [];
  if (!userDataDir) return removed;
  const candidates = CACHE_FILES.map((name) => path.join(userDataDir, name));
  for (const dirName of CACHE_DIRS) {
    const dir = path.join(userDataDir, dirName);
    let entries = [];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (e) { entries = []; }
    for (const entry of entries) {
      if (entry.isFile()) candidates.push(path.join(dir, entry.name));
    }
  }
  for (const file of candidates) {
    if (removed.length >= MAX_FILES_PER_RUN) break;
    // Trava: mesmo se um dia a lista acima mudar, dado do usuario nao sai.
    if (NEVER_DELETE.has(path.basename(file))) continue;
    try {
      const stat = await fs.promises.stat(file);
      if (!stat.isFile() || !isExpired(stat.mtimeMs, nowMs)) continue;
      await fs.promises.unlink(file);
      removed.push(file);
    } catch (e) { /* arquivo sumiu ou sem permissao: segue */ }
  }
  return removed;
}

module.exports = {
  EXPIRY_MS,
  MAX_FILES_PER_RUN,
  NEVER_DELETE,
  CACHE_FILES,
  CACHE_DIRS,
  isExpired,
  touchCacheFile,
  cleanupExpiredCaches,
};
