// Integridade das Dicas de Farm: toda mecanica completa, fontes e
// render da grade/detalhe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FARM_ATLAS_INTRO, FARM_GOALS, FARM_GOAL_STARTERS, FARM_MECHANICS,
  FARM_MINOR_CONTENT,
} from '../src/farmGuide.mjs';

test('mecanicas da liga completas: primeiro passo, fluxo, atlas, fontes', () => {
  const ids = new Set();
  for (const id of ['breach', 'abyss', 'delirium', 'ritual', 'expedition', 'temple', 'conquerors']) {
    assert.ok(FARM_MECHANICS.some((m) => m.id === id), `faltando mecanica ${id}`);
  }
  for (const m of FARM_MECHANICS) {
    assert.ok(m.id && !ids.has(m.id), `id duplicado ${m.id}`);
    ids.add(m.id);
    assert.ok(m.name && m.tagline && m.hub && m.boss && m.tabletItem, `meta incompleta ${m.id}`);
    assert.ok(m.firstStep.length > 40, `primeiro passo curto ${m.id}`);
    assert.ok(Array.isArray(m.flow) && m.flow.length >= 5, `fluxo curto ${m.id}`);
    assert.ok(m.repeat.length > 30, `repetir curto ${m.id}`);
    assert.ok(m.drops.length >= 3 && m.drops.every((d) => d.item && d.use), `drops ${m.id}`);
    for (const level of ['basic', 'intermediate', 'advanced']) {
      assert.ok(m.levels[level].length > 30, `nivel ${level} ${m.id}`);
    }
    assert.ok(m.atlas.points && m.atlas.start.length >= 1 && m.atlas.nodes.length >= 1, `atlas ${m.id}`);
    for (const goal of FARM_GOALS) {
      assert.ok(m.goals[goal.id] && m.goals[goal.id].length > 20, `objetivo ${goal.id} ${m.id}`);
    }
    assert.ok(m.sources.length >= 2, `fontes insuficientes ${m.id}`);
    for (const s of m.sources) {
      assert.match(s.url, /^https:\/\//, `url fonte ${m.id}`);
      assert.doesNotMatch(s.url, /maxroll|mobalytics|poe\.ninja/, `fonte proibida ${m.id}`);
    }
  }
  // Objetivos apontam para mecanicas existentes.
  for (const goal of FARM_GOALS) {
    assert.ok(FARM_GOAL_STARTERS[goal.id].length >= 3, `starters ${goal.id}`);
    for (const s of FARM_GOAL_STARTERS[goal.id]) {
      assert.ok(ids.has(s.mechanicId), `starter invalido ${s.mechanicId}`);
      assert.ok(s.why.length > 20);
    }
  }
  assert.ok(FARM_ATLAS_INTRO.steps.length >= 4 && FARM_ATLAS_INTRO.sources.length >= 2);
  assert.ok(FARM_MINOR_CONTENT.length >= 5);
  for (const c of FARM_MINOR_CONTENT) assert.ok(c.name && c.what && c.drops);
  // Sem promessa de lucro/hora.
  const all = JSON.stringify(FARM_MECHANICS);
  assert.doesNotMatch(all, /div\/h|divine por hora|lucro garantido/i);
});

test('aba Dicas de Farm renderiza grade e detalhe, tooltip na aba', async () => {
  const React = (await import('react')).default;
  const { renderToString } = await import('react-dom/server');
  const { createServer } = await import('vite');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const server = await createServer({
    root, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom',
  });
  try {
    const FarmGuideTab = (await server.ssrLoadModule('/src/FarmGuideTab.jsx')).default;
    const html = renderToString(React.createElement(FarmGuideTab));
    for (const m of FARM_MECHANICS) {
      assert.ok(html.replace(/&#x27;/g, "'").includes(m.name), `grade sem ${m.name}`);
    }
    assert.match(html, /Quero farmar:/);
    assert.match(html, /tab-description/);
    assert.doesNotMatch(html, /<h2>/);
  } finally {
    await server.close();
  }
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /label=\{t\('Dicas de Farm', 'Farm Tips'\)\}/);
  assert.doesNotMatch(app, /FarmTipsTab/);
});
