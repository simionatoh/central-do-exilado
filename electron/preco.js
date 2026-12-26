// Fora do Electron (testes em node), require('electron') devolve o
// caminho do binario; o guard permite importar as funcoes puras.
let electron = {};
if (process.versions.electron) {
  try { const e = require('electron'); if (e && typeof e === 'object') electron = e; } catch (e) { /* sem electron */ }
}
const { app, BrowserWindow, clipboard, globalShortcut, net, screen } = electron;
const fs = require('fs');
const path = require('path');

const BASE = 'https://br.pathofexile.com';

// Idioma ativo da interface: o preload avisa o main a partir do
// localStorage da tela (central_idioma) e ele guarda em
// global.__centralLanguage. Padrao portugues (testes em node e
// qualquer falha do aviso). t(pt, en) espelha o t() de src/i18n.mjs,
// que nao e importavel aqui (CommonJS x ESM). A busca de preco
// continua no endpoint brasileiro (casa com o texto do item copiado
// do cliente pt-BR); so a exibicao do overlay muda de idioma.
const idiomaAtual = () => (global.__centralLanguage === 'en' ? 'en' : 'pt');
const t = (pt, en) => (idiomaAtual() === 'en' ? en : pt);

// Liga ativa do app (a mesma do seletor nas telas): fica gravada no
// estado do bau, que a interface atualiza a cada troca de liga e na
// abertura (validacao da liga atual). Solo Self-Found nao tem
// mercado, entao o preco de referencia vem da liga de troca da
// mesma familia. O mapeamento e dinamico (vale para qualquer liga
// atual validada, nao so a embutida); quem chama confere o id na
// lista do trade e cai para a primeira liga se nao existir.
// Manter em sincronia com src/leagues.mjs.
const CURRENT_LEAGUE = 'Conquerors of Wraeclast';
const tradeLeagueFor = (league) => {
  const normalized = String(league || '')
    .replace(/^HC SSF /, 'Hardcore Solo Self-Found ')
    .replace(/^Hardcore SSF /, 'Hardcore Solo Self-Found ')
    .replace(/^HC /, 'Hardcore ')
    .replace(/^SSF /, 'Solo Self-Found ');
  if (!normalized) return null;
  if (normalized === 'Standard' || normalized === 'Solo Self-Found') return 'Standard';
  if (normalized === 'Hardcore' || normalized === 'Hardcore Solo Self-Found') return 'Hardcore';
  if (normalized.startsWith('Hardcore Solo Self-Found ')) {
    return 'HC ' + normalized.slice('Hardcore Solo Self-Found '.length);
  }
  if (normalized.startsWith('Solo Self-Found ')) {
    return normalized.slice('Solo Self-Found '.length);
  }
  if (normalized.startsWith('Hardcore ')) return 'HC ' + normalized.slice('Hardcore '.length);
  return normalized;
};
const isSsfLeague = (league) => /^(Solo Self-Found|Hardcore Solo Self-Found|SSF |HC SSF )/.test(league || '')
  || league === 'Hardcore SSF';

function activeLeague() {
  try {
    const statePath = path.join(app.getPath('userData'), 'poe-stash.json');
    const state = JSON.parse(fs.readFileSync(statePath, 'utf-8'));
    return state.league || 'Standard';
  } catch (e) {
    return 'Standard';
  }
}
const HEADERS = { 'Content-Type': 'application/json', 'User-Agent': 'central-do-exilado/1.0 (uso pessoal)' };

let popup = null, timer = null, ocupado = false, pendente = false, catalogo = null, ligasCache = null;

// Limite oficial da API de comercio (trade2), lido dos headers
// X-Rate-Limit-* de cada resposta (formato hits:periodo:restricao,
// em segundos). Conferido ao vivo em 2026-12-24:
//   busca: 5/10s, 15/60s, 30/300s, 600/6h
//   fetch: 12/4s, 16/12s, 50/300s, 1000/6h
// O app agenda cada consulta dentro dessas janelas, com espacamento
// minimo entre buscas de 2s (o que a janela de 5/10s permite), em vez
// do cooldown fixo de 5s de antes. Se a GGG mudar os numeros, os
// headers novos mandam. 429 respeita o Retry-After, sem martelar.
const ESPACAMENTO_MS = { 'trade-search-request-limit': 2000, 'trade-fetch-request-limit': 400 };
const politicas = new Map(); // politica -> { regras, tempos: [], bloqueadoAte, ultima }
function parseRateLimit(valor) {
  return String(valor || '').split(',').map((parte) => {
    const [hits, periodo, restricao] = parte.split(':').map(Number);
    return { hits, periodo, restricao };
  }).filter((r) => r.hits > 0 && r.periodo > 0);
}
function esperaRateLimit(regras, tempos, agora, espacamento = 0) {
  let esperaMs = 0;
  if (espacamento && tempos.length) {
    esperaMs = Math.max(esperaMs, tempos[tempos.length - 1] + espacamento - agora);
  }
  for (const regra of regras || []) {
    const janela = tempos.filter((t) => agora - t < regra.periodo * 1000);
    if (janela.length >= regra.hits) {
      // Espera a consulta mais antiga da janela sair, com 100ms de margem.
      esperaMs = Math.max(esperaMs, janela[janela.length - regra.hits] + regra.periodo * 1000 + 100 - agora);
    }
  }
  return Math.max(0, esperaMs);
}
function politicaDe(caminho) {
  if (caminho.startsWith('search/')) return 'trade-search-request-limit';
  if (caminho.startsWith('fetch/')) return 'trade-fetch-request-limit';
  return null;
}
async function aguardarLimite(caminho) {
  const nome = politicaDe(caminho);
  if (!nome) return;
  let pol = politicas.get(nome);
  if (!pol) { pol = { regras: [], tempos: [], bloqueadoAte: 0 }; politicas.set(nome, pol); }
  for (;;) {
    const agora = Date.now();
    const esperaMs = Math.max(pol.bloqueadoAte - agora,
      esperaRateLimit(pol.regras, pol.tempos, agora, ESPACAMENTO_MS[nome] || 0));
    if (esperaMs <= 0) break;
    await espera(Math.min(esperaMs, 30000));
    if (Date.now() < pol.bloqueadoAte && pol.bloqueadoAte - Date.now() > 30000) {
      throw new Error(t('Limite de consultas. Aguarde ', 'Query limit reached. Wait ') + Math.ceil((pol.bloqueadoAte - Date.now()) / 1000) + ' s');
    }
  }
  pol.tempos.push(Date.now());
  const corte = Date.now() - 21600000;
  pol.tempos = pol.tempos.filter((t) => t > corte);
}
function observarLimite(caminho, headers) {
  const nome = headers.get('x-rate-limit-policy') || politicaDe(caminho);
  if (!nome) return;
  let pol = politicas.get(nome);
  if (!pol) { pol = { regras: [], tempos: [], bloqueadoAte: 0 }; politicas.set(nome, pol); }
  const regras = parseRateLimit(headers.get('x-rate-limit-ip'));
  if (regras.length) pol.regras = regras;
  const estado = parseRateLimit(headers.get('x-rate-limit-ip-state'));
  const restricao = Math.max(0, ...estado.map((e) => e.restricao || 0));
  if (restricao > 0) pol.bloqueadoAte = Math.max(pol.bloqueadoAte, Date.now() + restricao * 1000);
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtNum = (n) => Number(n).toLocaleString(idiomaAtual() === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 2 });
const escapar = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const ehItem = (t) => /^(Classe do Item|Item Class):/.test(t || '');
const normalizar = (s) => s.replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1').toLowerCase()
  .replace(/\+/g, '').replace(/\s+/g, ' ').trim();

let moedas = null;
let moedasEn = null;

let origem = null, vigia = null;
const TOLERANCIA = 30; // pixels que o mouse pode mexer sem fechar

function vigiar() {
  origem = screen.getCursorScreenPoint();
  clearInterval(vigia);
  vigia = setInterval(() => {
    const p = screen.getCursorScreenPoint();
    if (Math.hypot(p.x - origem.x, p.y - origem.y) <= TOLERANCIA) return;
    clearInterval(vigia);
    origem = null;
    if (popup && !popup.isDestroyed()) popup.hide();
  }, 80);
}

function mostrar(dados) {
  if (!origem) return;
  if (!popup || popup.isDestroyed()) {
    popup = new BrowserWindow({ width: 330, height: 120, frame: false, transparent: false, backgroundColor: "#121214",
      resizable: true, show: false, alwaysOnTop: true, focusable: false, skipTaskbar: true });
    require('./controle').attach(popup);
    popup.setAlwaysOnTop(true, 'screen-saver');
    popup.setContentProtection(false); // captura de tela liberada
  }
  const janela = popup;
  const css = '<meta charset="utf-8"><style>'
    + 'body{margin:0;font:13px "Segoe UI",sans-serif;color:#ddd;overflow:hidden;cursor:pointer;user-select:none}'
    + '.c{background:#121214;border:1px solid #4a5296;border-radius:10px;padding:12px 14px}'
    + '.t{font-weight:600;font-size:14px;margin-bottom:8px}'
    + '.p{display:flex;align-items:center;gap:8px;font-size:38px;font-weight:700;color:#fff;line-height:1.1}'
    + '.p img{width:36px;height:36px}.m{color:#99a1f8;font-weight:600}'
    + '.s{color:#999;font-size:12px;margin-top:4px}'
    + '.ch{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}'
    + '.ch span{background:#222226;border-radius:5px;padding:2px 8px}'
    + '.a{margin-top:8px;background:#22264a;color:#c3c8fb;border-radius:5px;padding:5px 8px;font-size:12px}'
    + '.r{border-top:1px solid #2c2c30;margin-top:8px;padding-top:6px;color:#777;font-size:11px}'
    + '.dps-row{display:flex;justify-content:space-between;gap:16px;margin-top:6px;color:#c3c8fb}'
    + '.dps-row b{color:#fff;font-size:15px}'
    + '</style>';

  let corpo;
  if (dados && dados.tipo === 'dps') {
    // Alt+Q: DPS geral em destaque, fisico/elemental (e caos, se
    // houver) em linhas, APS/critico como contexto discreto. Os
    // rotulos e numeros ja vem formatados da interface, no idioma
    // ativo (src/weaponDps.mjs + App.jsx).
    corpo = '<div class="t" style="color:#aeb6fa">' + escapar(dados.titulo) + '</div>'
      + '<div class="p">' + escapar(dados.geral) + '</div>'
      + '<div class="m">' + escapar(dados.rotuloGeral) + '</div>'
      + dados.linhas.map((l) => '<div class="dps-row"><span>' + escapar(l.rotulo)
        + '</span><b>' + escapar(l.valor) + '</b></div>').join('')
      + (dados.contexto ? '<div class="s">' + escapar(dados.contexto) + '</div>' : '')
      + '<div class="r">' + escapar(t('tire o mouse para fechar', 'move the mouse away to close')) + '</div>';
  } else if (Array.isArray(dados)) {
    corpo = '<div class="t">' + escapar(dados[0]) + '</div>'
      + dados.slice(1).map((l) => '<div class="s">' + escapar(l) + '</div>').join('');
  } else {
    const [principal, ...outras] = dados.linhas;
    corpo = '<div class="t" style="color:' + dados.cor + '">' + escapar(dados.titulo) + '</div>'
      + '<div class="p">' + (principal.icone ? '<img src="' + principal.icone + '" onerror="this.remove()">' : '')
       + fmtNum(principal.mediana) + '</div>'
      + '<div class="m">' + escapar(principal.nome) + '</div>'
      + '<div class="s">' + t(
        'de ' + principal.min + ' a ' + principal.max + ' · mediana de ' + principal.qtd + ' anúncios',
        'from ' + principal.min + ' to ' + principal.max + ' · median of ' + principal.qtd + ' listings',
      ) + '</div>'
      + '<div class="ch">' + principal.valores.slice(0, 6).map((v) => '<span>' + fmtNum(v) + '</span>').join('') + '</div>'
      + outras.map((o) => '<div class="s">' + t(
        'Também: ' + o.qtd + ' anúncio(s) por volta de ' + fmtNum(o.mediana) + ' ' + escapar(o.nome),
        'Also: ' + o.qtd + ' listing(s) around ' + fmtNum(o.mediana) + ' ' + escapar(o.nome),
      ) + '</div>').join('')
      + dados.avisos.map((a) => '<div class="a">⚠ ' + escapar(a) + '</div>').join('')
      + '<div class="r">' + escapar(dados.rodape) + '</div>';
  }

  const html = css + '<body onclick="window.close()"><div class="c">' + corpo + '</div>';
  clearTimeout(timer);
  janela.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(async () => {
    if (!origem || janela.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    const saved = null;
    const {width,height,area} = await require('./controle').measure(janela, 330, saved || cursor);
    if (janela.isDestroyed() || !origem) return;
    const left = cursor.x + 30 + width > area.x + area.width ? cursor.x-width-30 : cursor.x+30;
    const destino = {
      x: Math.max(area.x, Math.min(saved ? saved.x : left, area.x+area.width-width)),
      y: Math.max(area.y, Math.min(saved ? saved.y : cursor.y-40, area.y+area.height-height))
    };

    janela.setBounds({...destino,width,height});
    require('./controle').present(janela);
    janela.refreshPaging(true);
  }).catch(() => {});
  
}

async function api(caminho, corpo) {
  await aguardarLimite(caminho);
  const r = await net.fetch(BASE + '/api/trade2/' + caminho, {
    method: corpo ? 'POST' : 'GET', headers: HEADERS, body: corpo && JSON.stringify(corpo) });
  observarLimite(caminho, r.headers);
  if (r.status === 429) {
    const s = Number(r.headers.get('retry-after')) || 60;
    const nome = r.headers.get('x-rate-limit-policy') || politicaDe(caminho);
    if (nome) {
      const pol = politicas.get(nome) || { regras: [], tempos: [], bloqueadoAte: 0 };
      pol.bloqueadoAte = Math.max(pol.bloqueadoAte, Date.now() + s * 1000);
      politicas.set(nome, pol);
    }
    throw new Error(t('Limite de consultas. Aguarde ', 'Query limit reached. Wait ') + s + ' s');
  }
  if (!r.ok) throw new Error(t('Mercado respondeu ', 'Market responded ') + r.status + ': ' + (await r.text()).slice(0, 120));
  return r.json();
}

async function carregarCatalogo() {
  if (catalogo) return catalogo;
  const itens = await api('data/items');
  const stats = await api('data/stats');
  const bases = itens.result.flatMap((g) => g.entries.map((e) => e.type))
    .sort((a, b) => b.length - a.length);
  const mods = new Map();
  for (const g of stats.result) for (const e of g.entries) {
    const tipo = e.id.split('.')[0];
    const local = / \(local\)$/i.test(e.text);
    const chave = tipo + '|' + normalizar(e.text.replace(/ \(local\)$/i, ''));
    const atual = mods.get(chave) || {};
    atual[local ? 'local' : 'global'] = e.id;
    mods.set(chave, atual);
  }
  catalogo = { bases, mods };
  return catalogo;
}

function interpretar(texto, { bases, mods }) {
  const todas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const corte = todas.findIndex((l) => l.startsWith('----'));
  const cabecalho = todas.slice(0, corte < 0 ? todas.length : corte);
  const raridade = cabecalho.find((l) => /^(Rarity|Raridade):/i.test(l)) || '';
  const classe = cabecalho[0] || '';
  const nomes = cabecalho.filter((l) => !l.includes(':'));
  if (!nomes.length) throw new Error(t('Nome do item não encontrado', 'Item name not found'));
  const ultimo = nomes[nomes.length - 1];

  if (/[uú]nic/i.test(raridade) && nomes.length > 1) {
    return { titulo: nomes[0], query: { name: nomes[0], type: ultimo }, filtros: [], faltaram: 0 };
  }
  let base = ultimo;
  if (/m[aá]gic/i.test(raridade)) {
    base = bases.find((b) => ultimo.includes(b));
    if (!base) throw new Error(t('Base não reconhecida: ', 'Unrecognized base: ') + ultimo);
  }

  const acessorio = /Amuleto|Anéis|Cinto|Amulet|Ring|Belt/i.test(classe);
  const filtros = [];
  let faltaram = 0, tipo = null;
  for (const linha of todas) {
    if (linha.startsWith('{')) { tipo = /impl[ií]cit/i.test(linha) ? 'implicit' : 'explicit'; continue; }
    if (linha.startsWith('----')) { tipo = null; continue; }
    if (!tipo || linha.startsWith('(')) continue;
    const limpa = linha.replace(/\([\d.,\-–]+\)/g, '');
    const numeros = (limpa.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    const achado = mods.get(tipo + '|' + normalizar(limpa.replace(/-?\d+(?:\.\d+)?/g, '#')));
    if (!achado) { faltaram++; console.log('Modificador não reconhecido: ' + linha); continue; }
    const id = acessorio ? (achado.global || achado.local) : (achado.local || achado.global);
    const filtro = { id };
    if (numeros.length) {
      const media = numeros.reduce((a, b) => a + b, 0) / numeros.length;
      filtro.value = { min: Math.floor(media * 0.9) };
    }
    filtros.push(filtro);
  }
  return { titulo: nomes.join(' - '), filtros, faltaram,
    query: { type: base, filters: { type_filters: { filters: { rarity: { option: 'nonunique' } } } } } };
}

const { spawn } = require('child_process');
let teclas = null;

// No app empacotado o helper mora fora do asar (asarUnpack no
// electron-builder.yml), porque o powershell.exe -File nao le de
// dentro do app.asar. Em desenvolvimento o caminho nao contem
// "app.asar" e nada muda.
function caminhoCopiarPs1() {
  return path.join(__dirname, 'copiar.ps1').replace('app.asar', 'app.asar.unpacked');
}

function ajudante() {
  if (!teclas || teclas.exitCode !== null) {
    teclas = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'RemoteSigned',
      '-File', caminhoCopiarPs1()], { windowsHide: true });
    teclas.stderr.on('data', (d) => console.log('copiar.ps1: ' + d));
  }
  return teclas;
}
if (app) {
  app.whenReady().then(ajudante);
  app.on('will-quit', () => teclas && teclas.kill());
}

async function copiar() {
  await clipboard.clear();
  ajudante().stdin.write('c\n');
  for (let i = 0; i < 60; i++) {
    await espera(50);
    const texto = await clipboard.readText();
    if (ehItem(texto)) { console.log('Item copiado:\n' + texto); return texto; }
  }
  console.log('Nada foi copiado');
  return '';
}

function fecharSeAberta() {
  if ((popup && !popup.isDestroyed() && popup.isVisible()) || (ocupado && origem)) {
    pendente = false;
    origem = null;
    clearInterval(vigia);
    clearTimeout(timer);
    if (typeof pararVigiaClique === 'function') pararVigiaClique();
    if (popup && !popup.isDestroyed()) popup.destroy();
    popup = null;
    return true;
  }
  return false;
}

function resumoBau(result) {
  vigiar();
  mostrar(result?.ok ? [t('Baú lido', 'Stash scanned'), t('Confira os valores no Central.', 'Check the values in Central.')]
    : [t('Falha ao ler o baú', 'Stash scan failed'), result?.error || t('Tente novamente.', 'Try again.')]);
}

function alternarPreco() {
  if (fecharSeAberta()) return;
  if (ocupado) { pendente = !pendente; return; }
  return verificar();
}

async function verificar() {
  vigiar();
  if (ocupado) { pendente = true; return; } // fila: roda de novo com o item sob o mouse
  ocupado = true;
  try {
    const tela = require('./leituraTela');
    const rows = process.platform === 'win32' && require('./controle').controllerMode() ? await tela.read() : null;
    if (!origem) return;
    let item;
    if (rows) {
      item = tela.fromScreen(rows, await carregarCatalogo(), interpretar);
      if (!origem) return;
    } else {
      const texto = await copiar();
      if (!texto) return mostrar([t('Nenhum item copiado', 'No item copied'), t('Deixe o mouse sobre o item e tente de novo', 'Hover the mouse over the item and try again')]);
      item = interpretar(texto, await carregarCatalogo());
    }
    mostrar([item.titulo, t('Consultando...', 'Checking prices...')]);

    const ligaAtiva = activeLeague();
    const ligaTrade = tradeLeagueFor(ligaAtiva);
    if (!ligasCache) ligasCache = (await api('data/leagues')).result.map((l) => l.id);
    const ligasTrade = ligasCache;
    const liga = ligasTrade.includes(ligaTrade) ? ligaTrade : ligasTrade[0];
    const buscar = (grupo) => api('search/poe2/' + encodeURIComponent(liga), {
      query: { status: { option: 'online' }, ...item.query, stats: [grupo] }, sort: { price: 'asc' } });
    const total = item.filtros.length;
    let parcial = false;
    let busca = await buscar({ type: 'and', filters: item.filtros });
    if (!busca.result.length && total > 1) {
      busca = await buscar({ type: 'count', value: { min: total - 1 }, filters: item.filtros });
      parcial = true;
    }
    if (!busca.result.length) {
      return mostrar([item.titulo, t(
        'Sem anúncios parecidos em ' + liga + (isSsfLeague(ligaAtiva) ? ' (preço de referência: ' + ligaAtiva + ' não tem mercado)' : ''),
        'No similar listings in ' + liga + (isSsfLeague(ligaAtiva) ? ' (reference price: ' + ligaAtiva + ' has no market)' : ''),
      )]);
    }
    const dados = await api('fetch/' + busca.result.slice(0, 10).join(',') + '?query=' + busca.id);

    if (!moedas) {
      const lista = await api('data/static');
      moedas = new Map(lista.result.flatMap((g) => g.entries).map((e) => [e.id, e]));
    }
    // Nome da moeda no overlay: o catalogo brasileiro traz o nome
    // pt-BR; em English, o mesmo catalogo no endpoint oficial em
    // ingles (so exibicao, cacheado; se falhar, fica o nome pt-BR).
    let moedasExibicao = moedas;
    if (idiomaAtual() === 'en') {
      if (!moedasEn) {
        try {
          const r = await net.fetch('https://www.pathofexile.com/api/trade2/data/static', { headers: HEADERS });
          if (r.ok) {
            const listaEn = await r.json();
            moedasEn = new Map(listaEn.result.flatMap((g) => g.entries).map((e) => [e.id, e]));
          }
        } catch (e) { /* sem nome EN: usa o pt-BR mesmo */ }
      }
      if (moedasEn) moedasExibicao = moedasEn;
    }
    const grupos = {};
    for (const r of dados.result) {
      const p = r && r.listing.price;
      if (p) (grupos[p.currency] = grupos[p.currency] || []).push(p.amount);
    }
    const linhas = Object.entries(grupos).sort((a, b) => b[1].length - a[1].length).map(([id, v]) => {
      v.sort((a, b) => a - b);
      const m = Math.floor(v.length / 2);
      const moeda = moedasExibicao.get(id) || moedas.get(id) || {};
      return { nome: moeda.text || id, icone: moeda.image ? 'https://web.poecdn.com' + moeda.image : '',
        mediana: v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2,
        min: v[0], max: v[v.length - 1], qtd: v.length, valores: v };
    });
    if (!linhas.length) return mostrar([item.titulo, t('Anúncios sem preço', 'Listings without a price')]);
    const avisos = [];
    if (linhas[0].qtd < 4) avisos.push(t('Poucos anúncios: confira antes de vender', 'Few listings: check before selling'));
    if (parcial) {
      avisos.push(t(
        'Comparação parcial: ao menos ' + (total - 1) + ' de ' + total + ' modificadores',
        'Partial comparison: at least ' + (total - 1) + ' of ' + total + ' modifiers',
      ));
    }
    if (item.faltaram) {
      avisos.push(t(
        item.faltaram + ' modificador(es) fora da busca',
        item.faltaram + ' modifier(s) left out of the search',
      ));
    }
    const cor = item.query.name ? '#aeb6fa' : item.titulo.includes(' - ') ? '#8b94f7' : '#c3c8fb';
    mostrar({
      titulo: item.titulo, cor, linhas, avisos,
      rodape: t(
        (isSsfLeague(ligaAtiva) ? ligaAtiva + ' · preço de referência de ' + liga : liga) + ' · tire o mouse para fechar',
        (isSsfLeague(ligaAtiva) ? ligaAtiva + ' · reference price from ' + liga : liga) + ' · move the mouse away to close',
      ),
    });
  } catch (e) {
    console.error(e);
    mostrar([t('Erro', 'Error'), e.message]);
  } finally {
    ocupado = false;
    if (pendente) { pendente = false; verificar(); }
  }
}

if (app) {
  app.whenReady().then(() => {
    require('./controle').register('Alt+E', alternarPreco);
  });
}

// F8: captura a peca sob o mouse para a aba "Meu equipamento". Mesmo
// mecanismo do Alt+E (copiar.ps1 manda Ctrl+C no jogo), sem letra que
// ande com o personagem e sem conflito com F7 (bau) e Alt+E (preco).
// O texto vai para a interface, que interpreta, encaixa no slot da
// liga ativa e devolve o recado ("Capacete salvo: ...") pelo IPC
// gear:capture-feedback, mostrado aqui no overlay.
//
// Alt+Q: DPS da arma sob o mouse, para saber se a arma nova e melhor
// que a atual. Mesmo caminho: o texto vai para a interface
// (weapon:dps-item), que calcula em src/weaponDps.mjs — DPS geral,
// fisico e elemental — e devolve o resultado formatado pelo IPC
// weapon:dps-feedback, mostrado aqui no overlay. F8 e Alt+Q dividem
// a mesma trava de captura para nao disputarem a area de
// transferencia.
let capturandoItem = false;
function registrarCapturaEquipamento(getWindow, ipcMain) {
  if (!app) return;
  const capturarEEnviar = (canal, semItem, semJanela) => async () => {
    if (fecharSeAberta()) return;
    if (capturandoItem) { origem = null; clearInterval(vigia); return; }
    capturandoItem = true;
    vigiar();
    try {
      const reader = require('./leituraTela');
      const rows = process.platform === 'win32' && require('./controle').controllerMode() ? await reader.read() : null;
      if (!origem) return;
      if (rows && canal !== 'weapon:dps-item') {
        mostrar(['Captura de equipamento','Feche o baú para salvar a peça pelo inventário.']);
        return;
      }
      if (rows) {
        const card = await reader.dpsNaTela(rows);
        if (origem) mostrar(card);
        return;
      }
      const texto = await copiar();
      if (!origem) return;
      if (!texto) {
        mostrar(semItem);
        return;
      }
      const win = getWindow && getWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(canal, texto);
      } else {
        mostrar(semJanela);
      }
    } catch (e) {
      mostrar([t('Erro ao ler o item', 'Error reading the item'), e.message]);
    } finally {
      capturandoItem = false;
    }
  };
  app.whenReady().then(() => {
    require('./controle').register('F8', capturarEEnviar(
      'gear:capture-item',
      [t('Nenhum item copiado', 'No item copied'), t('Deixe o mouse sobre a peça equipada e aperte F8 de novo', 'Hover the mouse over the equipped piece and press F8 again')],
      [t('Item lido', 'Item read'), t('Abra a aba Meu equipamento para conferir', 'Open the My Gear tab to check')],
    ));
    require('./controle').register('Alt+Q', capturarEEnviar(
      'weapon:dps-item',
      [t('Nenhum item copiado', 'No item copied'), t('Deixe o mouse sobre a arma e aperte Alt+Q de novo', 'Hover the mouse over the weapon and press Alt+Q again')],
      [t('Item lido', 'Item read'), t('Abra o Central do Exilado para ver o DPS', 'Open Central do Exilado to see the DPS')],
    ));
  });
  if (ipcMain) {
    ipcMain.handle('gear:capture-feedback', (event, linhas) => {
      const lista = (Array.isArray(linhas) ? linhas : [linhas])
        .filter((l) => typeof l === 'string' && l);
      if (lista.length) mostrar(lista);
      return { ok: true };
    });
    ipcMain.handle('weapon:dps-feedback', (event, dados) => {
      if (Array.isArray(dados)) {
        const lista = dados.filter((l) => typeof l === 'string' && l);
        if (lista.length) mostrar(lista);
      } else if (dados && dados.tipo === 'dps' && dados.titulo && dados.geral) {
        mostrar(dados);
      }
      return { ok: true };
    });
  }
}

module.exports = { interpretar, fecharSeAberta, resumoBau,  CURRENT_LEAGUE, tradeLeagueFor, isSsfLeague, registrarCapturaEquipamento, parseRateLimit, esperaRateLimit, ESPACAMENTO_MS, t, idiomaAtual };
