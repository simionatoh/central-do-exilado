// Apoio voluntario (donate): botaozinho visivel em todas as
// telas, ao lado da engrenagem; painelzinho com QR code, nome e
// chave Pix para copiar; destino unico em src/apoio.mjs, ja
// preenchido com a chave Pix do Hugo. So nome e chave aleatoria:
// nada de CPF, telefone ou outro dado pessoal. Placeholder
// continua caindo em "em breve". App gratis, sem funcao paga.
// PT/EN completos.
// Rodar: node tests/apoio.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { APOIO_DESTINO, APOIO_NOME, apoioDisponivel } from '../src/apoio.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let server;
let SupportButton;
let setLanguage;

before(async () => {
  server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  ({ SupportButton } = await server.ssrLoadModule('/src/App.jsx'));
  // Mesma instancia de i18n que o App.jsx usa via SSR.
  ({ setLanguage } = await server.ssrLoadModule('/src/i18n.mjs'));
});

after(async () => { setLanguage('pt'); await server.close(); });

test('placeholder nao conta como destino: null, vazio e exemplo sao "em breve"', () => {
  assert.equal(apoioDisponivel(null), false);
  assert.equal(apoioDisponivel(''), false);
  assert.equal(apoioDisponivel('   '), false);
  assert.equal(apoioDisponivel('sua-chave-pix-aqui'), false);
});

test('chave Pix de verdade conta como destino', () => {
  assert.equal(apoioDisponivel('chave-pix-de-verdade'), true);
  // A chave do Hugo ja esta preenchida (aleatoria, formato UUID)
  // e o botao nasce disponivel, sem cair no "em breve".
  assert.match(APOIO_DESTINO, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  assert.equal(apoioDisponivel(), true);
});

test('botao discreto fechado por padrao, sem pop-up, PT e EN', () => {
  setLanguage('pt');
  const pt = renderToString(React.createElement(SupportButton));
  assert.match(pt, /Gostou do app\? Apoia o projeto/);
  assert.match(pt, /aria-expanded="false"/);
  assert.doesNotMatch(pt, /support-panel|href=/);

  setLanguage('en');
  const en = renderToString(React.createElement(SupportButton));
  assert.match(en, /Enjoying the app\? Support the project/);
  assert.doesNotMatch(en, /Gostou|projeto/);
  setLanguage('pt');
});

test('botao no cabecalho, ao lado da engrenagem, visivel em todas as telas', () => {
  const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  // No cabecalho (fora das abas), imediatamente antes da engrenagem.
  const header = app.slice(app.indexOf('app-header-side'), app.indexOf('<nav className="tabs">'));
  assert.match(header, /<SupportButton \/>[\s\S]*settings-gear/);
  assert.doesNotMatch(app, /SupportSection/);
  assert.match(app, /from '\.\/apoio\.mjs'/);
  // Textos novos nos dois idiomas, sem residuo.
  assert.match(app, /em breve aparece aqui/);
  assert.match(app, /it will show up here soon/);
  assert.match(app, /Chave Pix:/);
  assert.match(app, /Pix key:/);
  const apoio = fs.readFileSync(path.join(root, 'src/apoio.mjs'), 'utf8');
  assert.match(apoio, /export const APOIO_DESTINO = '[0-9a-f-]{36}';/i);
});

test('painel com QR, nome certinho e chave, sem dado pessoal alem disso', () => {
  assert.equal(APOIO_NOME, 'Hugo Simionato');
  const app = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
  assert.match(app, /from '\.\/apoio-qr\.png'/);
  assert.match(app, /className="support-qr"/);
  assert.match(app, /QR code Pix de/);
  assert.match(app, /Pix QR code for/);
  assert.match(app, /support-name/);
  // QR presente e PNG de verdade.
  const qr = fs.readFileSync(path.join(root, 'src/apoio-qr.png'));
  assert.deepEqual([...qr.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.ok(qr.length > 500);
  // Nenhum dado pessoal alem de nome e chave aleatoria no painel.
  const panel = app.slice(app.indexOf('export function SupportButton'), app.indexOf('export function SettingsTab'));
  assert.doesNotMatch(panel, /CPF|telefone|WhatsApp|Nubank/i);
});
