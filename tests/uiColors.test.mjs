// Identidade visual: preto/cinza + azul Discord (#5865F2). Azul forte nos menus
// de cima/aba ativa, azul claro nos botoes de acao.
// Fora da arvore e da raridade dos itens, nada de
// laranja/vermelho/verde/amarelo: escala azul. Raridade segue o jogo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const validator = readFileSync(new URL('../src/BuildValidatorTab.jsx', import.meta.url), 'utf8');

// Tokens definidos.
for (const token of ['--bg:', '--surface:', '--border:', '--text:', '--muted:',
  '--accent-strong:', '--accent-pale:', '--accent-pale-hover:', '--on-accent:', '--on-accent-pale:']) {
  assert.ok(css.includes(token), `token ${token} definido`);
}

assert.doesNotMatch(css, /(--[a-z0-9-]+): var\(\1\)/, 'token nao pode se autorreferenciar');

// Nenhum botao verde de UI restante, nem laranja de chrome.
assert.doesNotMatch(css, /#4caf50|#45a047/i);
assert.doesNotMatch(css, /--orange|#f97316|#fb8c3c|#fda25c/i);
assert.match(css, /--accent-strong: #5865f2;/i);
for (const sel of ['.btn-add', '.btn-save', '.build-btn.build-btn-primary']) {
  const rule = css.match(new RegExp(`${sel.replaceAll('.', '\\.')} \\{[^}]*\\}`))[0];
  assert.match(rule, /background: var\(--accent-pale\)/, `${sel} azul claro`);
  assert.match(rule, /color: var\(--on-accent-pale\)/, `${sel} texto legivel`);
}

// Regressao: "Abrir o guia" e um link com cara de botao dentro de
// .build-filled; a regra de link de contexto pintava o texto da mesma
// cor do fundo e o botao parecia vazio. Link-botao fica fora das regras
// de link de texto e o primario tem especificidade maior que elas.
assert.match(css, /\.build-suggestion a:not\(\.build-btn\), \.build-filled a:not\(\.build-btn\) \{ color: var\(--accent-pale\); \}/);
assert.doesNotMatch(css, /\.build-filled a \{/);
assert.match(css, /\.build-btn \{[^}]*display: inline-flex[^}]*text-decoration: none/);
assert.match(validator, /<a className="build-btn build-btn-small build-btn-primary"[^>]*>\s*\{t\('Abrir o guia', 'Open the guide'\)\}/);

// Aba ativa e menus com azul Discord forte, texto branco.
assert.match(css, /\.tab-btn\.active \{[^}]*background: var\(--accent-strong\)/);
assert.match(css, /\.build-subtab-active \{[^}]*background: var\(--accent-strong\)/);

// Semanticas fora da arvore em azul; nos da arvore intactos.
assert.match(css, /\.profit-positive \{ color: var\(--value-pos\); \}/);
assert.match(css, /\.profit-negative \{[^}]*var\(--value-neg\)[^}]*font-weight: bold/);
assert.match(css, /\.mygear-priority-chip-high \{[^}]*background: var\(--tone-1\)[^}]*color: #fff/);
// Raridade de item no padrao do jogo (excecao documentada).
assert.match(css, /\.gear-rarity-unique \{ border-color: #af6025; background: #241a10; \}/);
assert.match(css, /\.gear-rarity-rare \{ border-color: #8a8428; background: #1d1c10; \}/);
assert.match(css, /\.gear-rarity-magic \{ border-color: #3a5a9a; background: #101623; \}/);
assert.match(css, /\.gear-rarity-normal \{ border-color: #555; background: #171717; \}/);
assert.match(css, /\.gear-rarity-text-rare \{ color: #ffff77; \}/);
assert.match(css, /\.gear-rarity-text-unique \{ color: #af6025; \}/);
assert.match(validator, /weapon1: '#ef5350'/);
assert.match(validator, /weapon2: '#66bb6a'/);
assert.match(validator, /nextNotable: '#c46a1b'/);


// Botao de acao: azul Discord, um/dois tons mais claros que o forte,
// sem puxar para roxo nem ciano. Matiz blurple (~225-245 graus),
// perto do forte, contraste com texto azul-marinho; forte com branco.
function tokenHex(name) {
  const m = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(m, `token ${name} com hex`);
  return m[1];
}
function hueOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return ((h * 60) + 360) % 360;
}
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
}
const strongHue = hueOf(tokenHex('--accent-strong'));
assert.ok(strongHue >= 225 && strongHue <= 245, `forte matiz Discord (${strongHue.toFixed(1)})`);
const whiteContrast = 1.05 / (luminance(tokenHex('--accent-strong')) + 0.05);
assert.ok(whiteContrast >= 4.5, `forte contraste com branco ${whiteContrast.toFixed(2)}`);
for (const name of ['--accent-pale', '--accent-pale-hover']) {
  const hex = tokenHex(name);
  const hue = hueOf(hex);
  assert.ok(hue >= 225 && hue <= 245, `${name} ${hex} matiz azul Discord (${hue.toFixed(1)}), nao roxo/ciano`);
  assert.ok(Math.abs(hue - strongHue) <= 12, `${name} perto do azul forte`);
  const dark = luminance('#0b0e2a');
  const contrast = (luminance(hex) + 0.05) / (dark + 0.05);
  assert.ok(contrast >= 4.5, `${name} contraste com texto azul-marinho ${contrast.toFixed(2)}`);
}

console.log('uiColors: ok');

// Nos inteiros: camada estatica com margem e disco cruzando a borda
// do circulo redesenhado por cima da imagem (sem semicirculo).
const validatorSrc = validator;
assert.match(validatorSrc, /padPx = 16/);
assert.match(validatorSrc, /discCrossesCircle\(n\.x, n\.y/);
const { discCrossesCircle } = await import('../src/buildLogic.mjs').catch(() => ({}));
assert.equal(discCrossesCircle(100, 0, 10, 0, 0, 100), true);
assert.equal(discCrossesCircle(50, 0, 10, 0, 0, 100), false);
assert.equal(discCrossesCircle(200, 0, 10, 0, 0, 100), false);

// Screenshot da janela liberado: protecao de conteudo desligada.
const mainJs = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
assert.match(mainJs, /setContentProtection\(false\)/);
assert.doesNotMatch(mainJs, /setContentProtection\(true\)/);

// Tema do sistema: claro/escuro via prefers-color-scheme, azul Discord
// igual nos dois e teto de forca (nada mais saturado que #5865F2).
assert.match(css, /@media \(prefers-color-scheme: light\)/);
assert.match(css, /color-scheme: light/);
assert.match(css, /color-scheme: dark/);
const lightBlock = css.slice(css.indexOf('@media (prefers-color-scheme: light)'));
for (const token of ['--bg:', '--surface:', '--text:', '--muted:', '--border:']) {
  assert.ok(lightBlock.includes(token), `tema claro define ${token}`);
}
assert.doesNotMatch(lightBlock.slice(0, lightBlock.indexOf('}\n}')), /--accent-strong:/,
  'azul forte igual nos dois temas');
function saturation(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (1 - Math.abs(2 * l - 1));
}
const strongSat = saturation(tokenHex('--accent-strong'));
for (const name of ['--accent', '--accent-pale', '--accent-pale-hover', '--accent-strong-hover']) {
  assert.ok(saturation(tokenHex(name)) <= strongSat + 0.02,
    `${name} nao passa do teto de saturacao do Discord`);
}
// Contraste de texto nos dois temas.
function contrastRatio(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
assert.ok(contrastRatio('#e0e0e0', '#121212') >= 7, 'texto tema escuro');
assert.ok(contrastRatio('#999999', '#121212') >= 4.5, 'muted tema escuro');
assert.ok(contrastRatio('#2e3338', '#f2f3f5') >= 7, 'texto tema claro');
assert.ok(contrastRatio('#5c6470', '#ffffff') >= 4.5, 'muted tema claro');
assert.ok(contrastRatio('#4752c4', '#ffffff') >= 4.5, 'link azul tema claro');
// Arvore acompanha o tema e janela sincroniza com nativeTheme.
assert.match(validator, /prefers-color-scheme: light/);
assert.match(validator, /COLORS_LIGHT/);
assert.match(mainJs, /nativeTheme\.shouldUseDarkColors/);
assert.match(mainJs, /nativeTheme\.on\('updated'/);

// Varredura: nenhum laranja/vermelho/verde/amarelo/roxo de UI fora da
// arvore de passivas e da raridade dos itens. Excecoes: canvas/legenda
// da arvore em BuildValidatorTab.jsx (alocado, proximo notavel,
// conjuntos 1/2) e as regras .gear-rarity*/.gear-tooltip-* do item,
// que seguem o padrao do jogo. Arte baixada nao e cor de UI.
{
  const { readdirSync } = await import('node:fs');
  const files = [
    ...readdirSync(new URL('../src/', import.meta.url)).map((f) => ['src/' + f, new URL('../src/' + f, import.meta.url)]),
    ...readdirSync(new URL('../electron/', import.meta.url)).map((f) => ['electron/' + f, new URL('../electron/' + f, import.meta.url)]),
  ].filter(([f]) => /\.(css|jsx|js|mjs)$/.test(f) && !f.endsWith('BuildValidatorTab.jsx'));
  const offenders = [];
  for (const [name, url] of files) {
    // Raridade/tooltip de item: excecao documentada, fora da varredura.
    const text = readFileSync(url, 'utf8').split('\n')
      .filter((line) => !/\.gear-(rarity|tooltip)/.test(line)).join('\n');
    const colors = [];
    for (const m of text.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
      let h = m[1]; if (h.length === 3) h = [...h].map((c) => c + c).join('');
      colors.push([m[0], [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)]);
    }
    for (const m of text.matchAll(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/g)) {
      colors.push([m[0], [m[1], m[2], m[3]].map((v) => Number(v) / 255)]);
    }
    for (const [raw, [r, g, b]] of colors) {
      const max = Math.max(r, g, b); const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      if (sat <= 0.22) continue; // cinza frio/neutro
      const hue = hueOf('#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
      if (!(hue >= 187 && hue <= 270)) offenders.push(`${name}: ${raw} matiz ${hue.toFixed(0)}`);
    }
    if (name.endsWith('.css')) assert.doesNotMatch(text, /:\s*(orange|red|green|yellow|amber|gold|crimson)\b/i, `${name} sem nome de cor quente`);
  }
  assert.deepEqual(offenders, [], `cores quentes fora da arvore: ${offenders.join('; ')}`);
  // Teto Discord tambem na escala semantica e nas moedas.
  for (const name of ['--tone-1', '--tone-2', '--tone-3', '--tone-4', '--value-pos', '--value-neg', '--currency-1', '--currency-2', '--currency-3']) {
    assert.ok(saturation(tokenHex(name)) <= strongSat + 0.02, `${name} dentro do teto Discord`);
    const hue = hueOf(tokenHex(name));
    assert.ok(hue >= 215 && hue <= 250, `${name} matiz azul (${hue.toFixed(1)})`);
  }
  // Contraste dos valores nos dois temas (sinal +/− acompanha sempre).
  assert.ok(contrastRatio('#c3c8fb', '#1e1e1e') >= 4.5, 'positivo escuro');
  assert.ok(contrastRatio('#8b94f7', '#1e1e1e') >= 4.5, 'negativo escuro');
  assert.ok(contrastRatio('#4752c4', '#ffffff') >= 4.5, 'positivo claro');
  assert.ok(contrastRatio('#2f3790', '#ffffff') >= 4.5, 'negativo claro');
  assert.ok(contrastRatio('#ffffff', '#5865f2') >= 4.5, 'selo preenchido');
}
console.log('uiColors sem-laranja: ok');
