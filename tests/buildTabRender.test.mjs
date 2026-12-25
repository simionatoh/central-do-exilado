// Regressao da tela preta ao abrir o Validador de Builds: renderiza a
// aba (SSR, sem efeitos) nos estados que quebravam na maquina do usuario
// — selecao manual preenchida com a arvore ainda carregando (result null)
// e estado salvo de formato antigo/corrompido.
// Rodar: node tests/buildTabRender.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let server;
let BuildValidatorTab;
let buildTabSession;

before(async () => {
  server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  BuildValidatorTab = (await server.ssrLoadModule('/src/BuildValidatorTab.jsx')).default;
  buildTabSession = (await server.ssrLoadModule('/src/sessionReset.mjs')).buildTabSession;
});

after(async () => { await server.close(); });

// A aba Builds e so da sessao: o estado vem da memoria, nao do
// localStorage. raw simula o estado da sessao (null = abertura limpa).
function renderWithPersisted(raw) {
  globalThis.window = {
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    electronAPI: undefined,
  };
  let parsed = null;
  try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; }
  buildTabSession.current = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed : null;
  return renderToString(React.createElement(BuildValidatorTab));
}

test('aba monta limpa na abertura e sem Electron', () => {
  const html = renderWithPersisted(null);
  assert.match(html, /Sou iniciante: montar pra mim/);
  assert.doesNotMatch(html, /<h2>Builds<\/h2>/); // titulo ja esta na aba
});

test('selecao manual Shaman nv30 monta antes da arvore carregar (tela preta)', () => {
  const raw = JSON.stringify({
    mode: 'manual',
    manual: { className: 'Druid', ascendancyName: 'Shaman', weaponType: 'talisman' },
    level: 30,
  });
  const html = renderWithPersisted(raw);
  assert.match(html, /Shaman/);
});

test('estado de sessao corrompido nao derruba a aba', () => {
  for (const raw of ['null', '"x"', '42', '[]', '{"manual":"Druid"}', '{"manual":null,"level":"abc"}']) {
    assert.match(renderWithPersisted(raw), /Sou iniciante: montar pra mim/, raw);
  }
});

test('arvore tem botao de tela cheia com sair por botao e Esc', () => {
  // O botao so aparece com a arvore carregada (treeData), que o SSR sem
  // Electron nao tem; confere a fiacao no fonte + overlay no CSS.
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  assert.match(jsx, /Abrir a árvore de passivas em tela cheia/);
  assert.match(jsx, /Sair da tela cheia/);
  assert.match(jsx, /event\.key === 'Escape'/);
  assert.match(jsx, /build-tree-fullscreen/);
  assert.match(css, /\.build-tree-fullscreen \{[^}]*position: fixed/);
});

test('aba abre no iniciante, importacao recolhida atras do botao', () => {
  const html = renderWithPersisted(null);
  assert.match(html, /Sou iniciante: montar pra mim/);
  assert.match(html, /Importar build/);
  assert.match(html, /aria-expanded="false"/);
  // Painel fechado: origens e campo de codigo nao aparecem de inicio.
  assert.doesNotMatch(html, /build-import-sources/);
  assert.doesNotMatch(html, /build-textarea/);
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  assert.match(jsx, /importPanelOpen && \(/);
  assert.match(jsx, /Ocultar importação/);
  assert.match(jsx, /Importar outra build/);
  assert.match(jsx, /Início/);
  for (const label of ['Path of Building', 'pobb.in', 'Maxroll', 'poe.ninja', 'Mobalytics']) {
    assert.match(jsx + fs.readFileSync(path.join(root, 'src/importSources.mjs'), 'utf8'),
      new RegExp(label.replace('.', '\\.')), label);
  }
});

test('sugestoes respeitam os 3 filtros: exata, mensagem honesta e mais proximas', () => {
  // SSR nao roda efeitos (refs nao carregam); confere a fiacao no fonte.
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  assert.match(jsx, /suggestionResult\.exact\.length > 0/);
  assert.match(jsx, /t\('Builds para', 'Builds for'\)/);
  assert.match(jsx, /Não encontramos nenhuma build de referência de/);
  assert.match(jsx, /pode não existir/);
  assert.match(jsx, /O que há de mais próximo do seu filtro/);
  assert.match(jsx, /showMatchLabel: true/);
  assert.match(jsx, /mesma classe/);
  assert.match(jsx, /diferente \(/);
  // Selecao salva do caso do print monta sem quebrar.
  const raw = JSON.stringify({
    mode: 'manual',
    manual: { className: 'Mercenary', ascendancyName: 'Witchhunter', weaponType: 'bow' },
    level: 75,
  });
  assert.match(renderWithPersisted(raw), /Witchhunter/);
});

test('importacao sincroniza filtros e limpa estado da build anterior', () => {
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  assert.match(jsx, /setManual\(importedBuildSelection\(build\)\)/);
  assert.match(jsx, /setSelectedReferenceId\(''\)/);
  assert.match(jsx, /setCompareBuild\(null\)/);
  assert.match(jsx, /Build importada: /);
});

test('controles da arvore sao 3 icones dentro do canvas com tooltip', () => {
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  // Grupo overlay dentro do wrap do canvas, depois do elemento canvas.
  assert.match(jsx, /className="build-tree-tools" role="toolbar"/);
  assert.ok(jsx.indexOf('className="build-canvas"') < jsx.indexOf('build-tree-tools'));
  for (const label of ['Centralizar na build', 'Ver árvore toda',
    'Abrir a árvore de passivas em tela cheia', 'Sair da tela cheia da árvore de passivas']) {
    assert.ok(jsx.includes(`label="${label}"`) || jsx.includes(`'${label}'`), label);
  }
  for (const tip of ['enquadra os pontos alocados', 'mostra a árvore inteira',
    'abre a árvore em tela cheia (Esc para sair)']) {
    assert.ok(jsx.includes(tip), tip);
  }
  assert.match(jsx, /role="tooltip"/);
  assert.match(jsx, /aria-label=\{label\}/);
  // Botoes de texto antigos fora do canvas sumiram.
  assert.doesNotMatch(jsx, /build-canvas-tools/);
  assert.doesNotMatch(jsx, />\s*Centralizar na build\s*</);
  assert.doesNotMatch(jsx, />\s*Ver árvore toda\s*</);
  assert.doesNotMatch(jsx, /\{treeFullscreen \? 'Sair da tela cheia' : 'Tela cheia'\}/);
  assert.match(css, /\.build-tree-tools \{[^}]*position: absolute/);
  assert.match(css, /\.build-tree-tool:hover \.build-tree-tool-tip/);
  assert.match(css, /\.build-tree-tool:focus-visible \.build-tree-tool-tip/);
});

test('build importada ativa: sem erros/avisos, sem comparacao com sugerida, sem secao iniciante', () => {
  // SSR nao roda a importacao (efeitos); confere a fiacao no fonte.
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  assert.match(jsx, /const importedActive = mode === 'import' && !!importedBuild;/);
  // Validacao da importada roda sem referencias: nada de similaridade/populares.
  assert.match(jsx, /validateBuild\(build, effectiveSpecIndex, treeIndex, importedActive \? \[\] : refs\)/);
  // Secao do iniciante/sugestoes escondida com importada ativa.
  assert.match(jsx, /\{!importedActive && \(\s*<>\s*<h3 className="build-subtitle">\{t\(\'Sou iniciante/);
  // Erros/avisos e "nenhum problema" nao aparecem para importada.
  assert.match(jsx, /\{!importedActive && issueGroups\.length > 0 && \(/);
  assert.match(jsx, /\{!importedActive && issueGroups\.length === 0 && \(/);
  assert.match(jsx, /\{!importedActive && !guideOnlySelected && result && result\.error &&/);
  // Card de similaridade so no modo iniciante.
  assert.match(jsx, /\{!importedActive && \(\s*<div className="build-point-card">\s*<span className=\"build-point-label\">\{t\('Similaridade', 'Similarity'\)\}/);
  assert.match(jsx, /\{!importedActive && hasTreeContent && build && result && !result\.error && \(/);
  // Arvore simplificada: sem destaque de popular/futuro/sem referencia;
  // unico proximo passo e o proximo notavel — na importada, o da
  // progressao do guia (mesmo padrao manipulavel, sem foto estatica).
  assert.doesNotMatch(jsx, /result\.missingPopular|result\.futureNodes|result\.unreferenced/);
  assert.match(jsx, /const nextNotable = importedActive/);
  assert.match(jsx, /progressionNextNotable\(progression, progressionStep, treeIndex\)/);
  // Erro de importacao em si continua visivel; voltar ao iniciante existe.
  assert.match(jsx, /importError && <span className="build-error-text">/);
  assert.match(jsx, /Início/);
  // Comparacao manual pedida pelo usuario continua existindo.
  assert.match(jsx, /Comparar com outra build/);
  // Modo iniciante continua com sugestoes e validacao.
  const html = renderWithPersisted(null);
  assert.match(html, /Sou iniciante: montar pra mim/);
});

test('referencia so-guia (Amazon): card enxuto, painel unico, nada embaixo', () => {
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  // Card so descreve: rotulo proprio, sem botao Abrir guia (fica no painel).
  assert.match(jsx, /Ver guia e habilidades/);
  assert.match(jsx, /Guia selecionado abaixo/);
  assert.doesNotMatch(jsx, />\s*Abrir guia\s*</);
  assert.equal((jsx.match(/Abrir o guia/g) || []).length, 2); // botao + explicacao
  // Painel unico: aviso curto, skills da fase, botoes e explicacao do importar.
  assert.match(jsx, /t\('Guia selecionado:', 'Selected guide:'\)\} \{translateText\(guidePanel\.title\)\}/);
  assert.match(jsx, /guidePanel\.message/);
  assert.match(jsx, /Habilidades da sua fase/);
  assert.match(jsx, /Importar a build/);
  assert.match(jsx, /Importar arquivo baixado/);
  assert.match(jsx, /busca a build no link público do guia e já importa/);
  assert.match(jsx, /se só tiver “Export Planner”, baixa o arquivo lá e importa ele aqui/);
  assert.match(jsx, /a árvore, as habilidades e os equipamentos preenchem/);
  // Sem duplicacao: painel nao repete why/fonte/classe do card.
  assert.doesNotMatch(jsx, /guidePanel\.why/);
  assert.doesNotMatch(jsx, /guidePanel\.author/);
  assert.doesNotMatch(jsx, /a árvore abaixo fica sem pontos/);
  // Nada embaixo: sem resumo/contadores, sem arvore vazia, sem populares/comparacao.
  assert.match(jsx, /\{build && hasTreeContent && \(\s*<section className="build-card">\s*<div className="build-summary-head">/);
  assert.match(jsx, /const showTreeSection = !!\(treeData && hasTreeContent\);/);
  assert.match(jsx, /\{showTreeSection && \(/);
  assert.match(jsx, /hasTreeContent && build && result/);
  assert.match(jsx, /const hasTreeContent = importedActive \|\| !!filled;/);
  // Clique em sugestao sincroniza os filtros com a build escolhida.
  assert.match(jsx, /const selection = suggestionSelection\(item\);/);
  assert.match(jsx, /setManual\(selection\.manual\);/);
  // Selecao salva do caso Amazon monta sem quebrar.
  const raw = JSON.stringify({
    mode: 'manual',
    manual: { className: 'Huntress', ascendancyName: 'Amazon', weaponType: 'spear' },
    level: 60,
    selectedReferenceId: 'amazon-lightning-spear',
  });
  assert.match(renderWithPersisted(raw), /Amazon/);
});

test('importar pelo painel do guia: um clique, campo limpo, sem importar duas vezes', () => {
  const jsx = fs.readFileSync(path.join(root, 'src/BuildValidatorTab.jsx'), 'utf8');
  // Trocar classe/ascendencia/arma e clicar em sugestao limpa o texto.
  assert.match(jsx, /const clearImportFields = useCallback/);
  assert.equal((jsx.match(/clearImportFields\(\);\r?\n    setImportPanelOpen\(false\);/g) || []).length, 3); // updateManual, chooseSuggestion, startGuideImport
  // Painel da tela inicial sempre abre limpo, atras do botao.
  assert.match(jsx, /clearImportFields\(\);\r?\n              setImportPanelOpen\(\(open\) => !open\);/);
  // Colar substitui o campo inteiro (nunca concatena com texto antigo).
  assert.match(jsx, /const pasteReplacing = \(setter\) => \(event\) => \{/);
  assert.match(jsx, /onPaste=\{pasteReplacing\(setInput\)\}/);
  assert.match(jsx, /onPaste=\{pasteReplacing\(setCompareInput\)\}/);
  assert.match(jsx, /setGuideImportText\(text\);/);
  // Com link publico (Witchhunter): um clique importa direto, com estado.
  assert.match(jsx, /if \(guidePanel\.pobUrl\) \{\r?\n      importBuild\(guidePanel\.pobUrl, \{ guidePanel: true \}\);/);
  assert.match(jsx, /importing \? t\('Importando…', 'Importing…'\) : t\('Importar a build', 'Import the build'\)/);
  // Sem link (Amazon): passo unico no painel, campo vazio focado,
  // colar ja importa; botao so como reserva discreta.
  assert.match(jsx, /setGuideImportOpen\(true\);/);
  assert.match(jsx, /build-guide-import-step/);
  assert.match(jsx, /autoFocus/);
  assert.match(jsx, /onPaste=\{handleGuidePaste\}/);
  assert.match(jsx, /colar já importa/);
  assert.match(jsx, /Importar o que colei/);
  assert.match(jsx, /pastedImportAction\(text\)/);
  // Nao abre o painel de cima nem sobe a tela a partir do guia.
  assert.doesNotMatch(jsx, /aria-expanded=\{importPanelOpen\}\r?\n                onClick=\{\(\) => setImportPanelOpen\(true\)\}/);
  // Erro fica no painel, sem fechar o passo; sucesso limpa o passo.
  assert.match(jsx, /setGuideImportError\(e && e\.guide/);
  assert.match(jsx, /guideImportError && <p className="build-error-text">/);
  assert.match(jsx, /setGuideImportOpen\(false\);\r?\n    setGuideImportText\(''\);/);
  // Explicacao simples do limite (sem scraping da pagina do guia).
  assert.match(jsx, /se só tiver “Export Planner”, baixa o arquivo lá e importa ele aqui/);
  assert.match(jsx, /Build Planner Export/);
});
