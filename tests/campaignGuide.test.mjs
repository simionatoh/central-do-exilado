// Integridade dos dados do Guia da Campanha.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_ACTS, CAMPAIGN_SOURCES } from '../src/campaignGuide.mjs';

test('atos validos, ids unicos e campos obrigatorios', () => {
  const actIds = new Set();
  const itemIds = new Set();
  assert.ok(CAMPAIGN_ACTS.length >= 6);
  for (const act of CAMPAIGN_ACTS) {
    assert.ok(act.id && !actIds.has(act.id), `ato duplicado: ${act.id}`);
    actIds.add(act.id);
    assert.ok(act.title && act.levelRange, `ato sem titulo/meta: ${act.id}`);
    assert.ok(Array.isArray(act.items) && act.items.length > 0, `ato vazio: ${act.id}`);
    for (const item of act.items) {
      assert.ok(item.id && !itemIds.has(item.id), `item duplicado: ${item.id}`);
      itemIds.add(item.id);
      assert.ok(['obrigatorio', 'opcional'].includes(item.kind), `kind invalido: ${item.id}`);
      assert.ok(item.zone && item.quest && item.reward, `item incompleto: ${item.id}`);
      assert.equal(typeof item.note, 'string');
    }
  }
  // Estrutura 1.0: atos 1-6 presentes.
  for (const id of ['ato-1', 'ato-2', 'ato-3', 'ato-4', 'ato-5', 'ato-6']) {
    assert.ok(actIds.has(id), `faltando ${id}`);
  }
});

test('totais permanentes da campanha batem com o esperado', () => {
  const required = CAMPAIGN_ACTS.flatMap((a) => a.items)
    .filter((i) => i.kind === 'obrigatorio');
  const points = required.filter((i) => i.reward.includes('+2 Passive Skill Points'));
  assert.equal(points.length, 12, '12 fontes x 2 = 24 pontos de passiva');
  const spirit = required.filter((i) => /Spirit/.test(i.reward));
  assert.deepEqual(spirit.map((i) => i.reward), ['+30 Spirit', '+30 Spirit', '+40 Spirit']);
});

test('fontes com URL https', () => {
  assert.ok(CAMPAIGN_SOURCES.length >= 3);
  for (const source of CAMPAIGN_SOURCES) {
    assert.ok(source.label);
    assert.ok(source.url.startsWith('https://'), source.url);
  }
});
