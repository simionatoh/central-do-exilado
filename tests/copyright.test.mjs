// Copyright discreto em todas as abas: rodape global fora do
// conteudo da aba (e fora do TabErrorBoundary), sem botao de ocultar.
// Rodar: node tests/copyright.test.mjs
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
let AppFooter;
let copyrightText;

before(async () => {
  server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  ({ AppFooter, copyrightText } = await server.ssrLoadModule('/src/App.jsx'));
});

after(async () => { await server.close(); });

test('texto exato SimionatoH, tudo junto e H maiusculo no final', () => {
  assert.equal(
    copyrightText(2026),
    '© 2026 SimionatoH — Central do Exilado. Todos os direitos reservados.',
  );
  // Ano dinamico por padrao.
  assert.match(copyrightText(), new RegExp(`^© ${new Date().getFullYear()} SimionatoH —`));
});

test('rodape renderiza o copyright sem botao de ocultar', () => {
  const html = renderToString(React.createElement(AppFooter));
  assert.match(html, /<footer class="app-footer">/);
  assert.match(html, /SimionatoH — Central do Exilado\. Todos os direitos reservados\./);
  assert.doesNotMatch(html, /<button|Ocultar|aria-expanded/);
});

test('rodape e global: fora das abas, aparece em todas', () => {
  const jsx = fs.readFileSync(path.join(root, 'src', 'App.jsx'), 'utf8');
  // Todas as abas existem na navegacao...
  for (const label of [
    'Visão Geral', 'Baú', 'Dicas de Farm', 'Builds',
    'Meu equipamento', 'Guia da Campanha',
  ]) {
    assert.match(jsx, new RegExp(`label=\\{t\\('${label}'`), label);
  }
  assert.match(jsx, /aria-label=\{t\('Configurações', 'Settings'\)\}/);
  // ...e o rodape fica depois do </main> (fora do TabErrorBoundary e
  // de qualquer condicional de aba), entao nenhuma aba escapa dele.
  const mainEnd = jsx.indexOf('</main>');
  const footer = jsx.indexOf('<AppFooter />');
  assert.ok(mainEnd > -1 && footer > mainEnd, 'rodape fora do main');
  assert.equal(jsx.split('<AppFooter />').length - 1, 1);
  // Configuracoes tambem mostra a linha de copyright.
  assert.match(jsx, /\{copyrightText\(\)\}/);
});

test('package.json leva autor e copyright', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.author, 'SimionatoH');
  assert.match(pkg.copyright, /SimionatoH/);
  // O copyright do instalador mora no electron-builder.yml.
  const yml = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  assert.match(yml, /copyright:.*SimionatoH/);
});
