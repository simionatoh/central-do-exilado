// DPS da arma a partir do texto do item copiado do jogo (Alt+Q).
//
// As linhas de propriedade do item ja trazem o dano final da arma
// (qualidade, modificadores e runas incluidos), entao a conta e a
// classica: media do intervalo de cada tipo de dano x ataques por
// segundo. DPS fisico = media fisica x APS; DPS elemental = soma
// das medias de fogo/gelo/raio x APS; DPS geral soma tambem o caos,
// quando existe. Nada do personagem entra (dano adicional de outros
// itens, arvore, critico): e o DPS da arma sozinha, para comparar
// uma arma com a outra.
//
// Aceita o texto do cliente em portugues e em ingles, como as outras
// capturas (Alt+E/F8). Um unico elemento vem em linha propria
// ("Fire Damage: 39-75"); dois ou mais vem juntos na linha elemental
// ("Elemental Damage: 20-31 (fire), 2-91 (lightning)").

const LABELS = [
  ['physical', /^(?:Physical Damage|Dano F[ií]sico)\s*:\s*(.+)$/i],
  ['fire', /^(?:Fire Damage|Dano de Fogo|Dano [IÍ]gneo)\s*:\s*(.+)$/i],
  ['cold', /^(?:Cold Damage|Dano de Gelo|Dano de Frio|Dano Glacial)\s*:\s*(.+)$/i],
  ['lightning', /^(?:Lightning Damage|Dano de Raio|Dano El[eé]trico|Dano de Rel[aâ]mpago)\s*:\s*(.+)$/i],
  ['chaos', /^(?:Chaos Damage|Dano de Caos)\s*:\s*(.+)$/i],
  ['elemental', /^(?:Elemental Damage|Dano Elemental)\s*:\s*(.+)$/i],
];
const APS_LINE = /^(?:Attacks per Second|Ataques por Segundo)\s*:\s*([\d]+(?:[.,][\d]+)?)/i;
const CRIT_LINE = /^(?:Critical (?:Hit|Strike) Chance|Chance de Acerto Cr[ií]tico|Chance de Cr[ií]tico)\s*:\s*([\d]+(?:[.,][\d]+)?)\s*%/i;

const numero = (s) => Number(String(s).replace(',', '.'));

// Todos os intervalos "min-max" de um trecho, ignorando o "(augmented)"
// e as etiquetas de elemento "(fire)" que vem depois de cada um.
function intervalos(trecho) {
  const achados = [];
  const re = /(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)/g;
  let m;
  while ((m = re.exec(trecho)) !== null) {
    achados.push({ min: numero(m[1]), max: numero(m[2]) });
  }
  return achados;
}

const media = (intervalosDoTipo) =>
  intervalosDoTipo.reduce((soma, i) => soma + (i.min + i.max) / 2, 0);

// Nome e base do cabecalho do item (antes do primeiro "--------"):
// linhas sem ":" sao nome (e base, em raro/unico).
function nomeEBase(linhas) {
  const corte = linhas.findIndex((l) => l.startsWith('----'));
  const cabecalho = linhas.slice(0, corte < 0 ? linhas.length : corte);
  const nomes = cabecalho.filter((l) => l && !l.includes(':'));
  return { name: nomes[0] || '', base: nomes.length > 1 ? nomes[nomes.length - 1] : '' };
}

// Devolve { ok: true, name, base, aps, crit, physicalDps,
// elementalDps, chaosDps, totalDps } ou { ok: false, reason, name }
// com reason 'not-weapon' | 'missing-aps' | 'missing-damage' —
// nunca inventa numero que o texto nao traz.
export function weaponDpsFromText(texto) {
  const linhas = String(texto || '').split(/\r?\n/).map((l) => l.trim());
  const { name, base } = nomeEBase(linhas);
  const dano = { physical: [], fire: [], cold: [], lightning: [], chaos: [], elemental: [] };
  let aps = null;
  let crit = null;
  for (const linha of linhas) {
    if (!linha) continue;
    const apsMatch = linha.match(APS_LINE);
    if (apsMatch) { aps = numero(apsMatch[1]); continue; }
    const critMatch = linha.match(CRIT_LINE);
    if (critMatch) { crit = numero(critMatch[1]); continue; }
    for (const [tipo, re] of LABELS) {
      const m = linha.match(re);
      if (m) { dano[tipo].push(...intervalos(m[1])); break; }
    }
  }
  const temDano = Object.values(dano).some((lista) => lista.length > 0);
  if (!temDano && aps === null) return { ok: false, reason: 'not-weapon', name, base };
  if (!temDano) return { ok: false, reason: 'missing-damage', name, base };
  if (!aps) return { ok: false, reason: 'missing-aps', name, base };

  const physicalDps = media(dano.physical) * aps;
  const elementalDps = (media(dano.fire) + media(dano.cold)
    + media(dano.lightning) + media(dano.elemental)) * aps;
  const chaosDps = media(dano.chaos) * aps;
  return {
    ok: true,
    name,
    base,
    aps,
    crit,
    physicalDps,
    elementalDps,
    chaosDps,
    totalDps: physicalDps + elementalDps + chaosDps,
  };
}
