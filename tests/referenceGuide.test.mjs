// Auditoria das referencias do Validador: cada referencia (com/sem codigo)
// em niveis representativos, clique em sugestao proxima sincronizando os
// filtros e estado so-guia sem tela vazia. Sem rede: usa o pacote real
// src/referencias.json decodificado localmente.
// Rodar: node tests/referenceGuide.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CLASSES, WEAPON_TYPES, prepareReferences, suggestBuilds,
  referenceHasTreeCode, suggestionSelection, guideReferencePanel,
  fillBuildForLevel, indexTree,
} from '../src/buildLogic.mjs';

const data = JSON.parse(readFileSync(new URL('../src/referencias.json', import.meta.url), 'utf8'));
const refs = await prepareReferences(data.references);
const LEVELS = [30, 60, 90];

test('auditoria: toda referencia ou preenche (codigo) ou e so-guia explicita', () => {
  assert.ok(refs.length >= 12);
  for (const ref of refs) {
    const hasCode = referenceHasTreeCode(ref);
    if (hasCode) {
      assert.ok(ref.code, `${ref.id}: build sem code de origem`);
      const spec = ref.build.specs[0];
      assert.ok((spec.nodes || []).length > 0, `${ref.id}: spec sem nos`);
      for (const level of LEVELS) {
        assert.equal(guideReferencePanel(ref, level), null, `${ref.id} lv${level}`);
      }
    } else {
      assert.ok(!ref.code, `${ref.id}: sem build mas com code`);
      for (const level of LEVELS) {
        const panel = guideReferencePanel(ref, level);
        assert.ok(panel && panel.guideOnly, `${ref.id} lv${level}: painel do guia`);
        assert.match(panel.message, /não preenche automaticamente/);
        // Explica tambem por que nao ha aba de equipamentos (sem codigo,
        // sem itens/gemas) — uma frase, sem duplicar.
        assert.match(panel.message, /não há aba de equipamentos/);
        assert.match(panel.message, /não tem os itens e as gemas/);
        assert.ok(panel.url, `${ref.id}: guia sem link da fonte`);
        assert.ok(panel.phaseSkills.skills.length > 0,
          `${ref.id} lv${level}: skills da fase`);
        // Sem codigo, preencher devolve null (nunca inventa pontos).
        assert.equal(fillBuildForLevel(ref, indexTree({ classes: [], nodes: {} }), level), null);
      }
    }
    // A propria combinacao encontra a referencia como exata.
    const exact = suggestBuilds(refs, {
      className: ref.className, ascendancyName: ref.ascendancyName,
      weaponType: ref.weaponType, level: 60,
    });
    assert.ok(exact.exact.some((item) => item.reference.id === ref.id),
      `${ref.id}: nao aparece como exata da propria combinacao`);
  }
});

test('caso Amazon: exata so-guia nao promete preencher e mostra o guia', () => {
  const result = suggestBuilds(refs, {
    className: 'Huntress', ascendancyName: 'Amazon', weaponType: 'spear', level: 60,
  });
  assert.equal(result.exact.length, 1);
  assert.equal(result.exact[0].reference.id, 'amazon-lightning-spear');
  assert.equal(result.hasExactWithCode, false);
  const panel = guideReferencePanel(result.exact[0].reference, 60);
  assert.equal(panel.mainSkill, 'Lightning Spear');
  assert.ok(panel.phaseSkills.skills.includes('Lightning Spear'));
  assert.match(panel.url, /^https:\/\//);
});

test('caso Ritualist/traps: sem exata, Amazon e a mais proxima e o clique sincroniza filtros', () => {
  const result = suggestBuilds(refs, {
    className: 'Huntress', ascendancyName: 'Ritualist', weaponType: 'traps', level: 60,
  });
  assert.equal(result.exact.length, 0);
  assert.ok(result.closest.length > 0);
  assert.equal(result.closest[0].reference.id, 'amazon-lightning-spear');
  const selection = suggestionSelection(result.closest[0]);
  assert.deepEqual(selection.manual, {
    className: 'Huntress', ascendancyName: 'Amazon', weaponType: 'spear',
  });
  assert.equal(selection.selectedReferenceId, 'amazon-lightning-spear');
  assert.equal(selection.guideOnly, true);
  // Depois do clique, a combinacao nova e exata (tela coerente).
  const after = suggestBuilds(refs, { ...selection.manual, level: 60 });
  assert.ok(after.exact.some((item) => item.reference.id === 'amazon-lightning-spear'));
});

test('clique em sugestao com codigo tambem sincroniza filtros', () => {
  const result = suggestBuilds(refs, {
    className: 'Mercenary', ascendancyName: 'Witchhunter', weaponType: 'bow', level: 75,
  });
  assert.equal(result.exact.length, 0);
  const tactician = result.closest.find((item) => item.reference.id === 'tactician-glacial-lance');
  assert.ok(tactician);
  const selection = suggestionSelection(tactician);
  assert.deepEqual(selection.manual, {
    className: 'Mercenary', ascendancyName: 'Tactician', weaponType: 'spear',
  });
  assert.equal(selection.guideOnly, false);
});

test('Witchhunter so-guia oferece o pobb publico do guia para importar', () => {
  const ref = refs.find((r) => r.id === 'witchhunter-permafrost-pohx');
  const panel = guideReferencePanel(ref, 60);
  assert.match(panel.pobUrl, /^https:\/\/pobb\.in\//);
});

test('nenhuma combinacao classe x ascendencia x arma quebra a sugestao', () => {
  let combos = 0;
  for (const cls of CLASSES) {
    for (const asc of cls.ascendancies) {
      for (const weapon of WEAPON_TYPES) {
        combos += 1;
        for (const level of LEVELS) {
          const result = suggestBuilds(refs, {
            className: cls.name, ascendancyName: asc.name,
            weaponType: weapon.id, level,
          });
          assert.ok(Array.isArray(result.exact) && Array.isArray(result.closest));
          // Exata e closest nunca coexistem; closest no maximo 4.
          if (result.exact.length) assert.equal(result.closest.length, 0);
          assert.ok(result.closest.length <= 4);
          for (const item of result.suggestions) {
            const selection = suggestionSelection(item);
            assert.equal(selection.manual.className, item.reference.className);
            assert.equal(selection.manual.ascendancyName, item.reference.ascendancyName);
            assert.equal(selection.manual.weaponType, item.reference.weaponType);
            if (!referenceHasTreeCode(item.reference)) {
              assert.ok(guideReferencePanel(item.reference, level));
            }
          }
        }
      }
    }
  }
  assert.ok(combos > 400);
});
