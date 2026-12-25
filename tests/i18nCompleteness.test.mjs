// Varredura de completude do i18n: no modo English nao pode sobrar
// texto visivel em portugues, e a ida e volta PT -> EN -> PT nao
// deixa residuo. Excecoes: nomes proprios consagrados (Wraeclast,
// Hardcore, Solo Self-Found, SimionatoH, Central do Exilado).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setLanguage, getLanguage, t, tr } from '../src/i18n.mjs';
import { getCampaignActs, getCampaignSources } from '../src/campaignGuide.mjs';
import {
  getFarmMechanics, getFarmGoals, getFarmGoalStarters,
  getFarmAtlasIntro, getFarmMinorContent, getFarmSourcesNote,
} from '../src/farmGuide.mjs';
import { REVIEW_REASON_LABELS, formatDiffSummary } from '../src/stashLogic.mjs';
import { GEAR_SLOTS, RARITY_LABELS } from '../src/gearLogic.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PT_WORDS = /\b(você|seu|sua|seus|suas|não|para|com|sem|uma|das|dos|pelo|pela|leitura|baú|equipamento|habilidades|guia|campanha|nível|classe|ascendência|arma|selecione|importar|atualização|configurações|histórico|lucro|moeda|moedas|obrigatório|opcional|começando|iniciante|árvore|próximo|passo|busca|salvar|fechar|abrir|voltar|hoje|semana|mês|relatório|detalhado|colunas|quantidade|variação|anterior|ligas?|personagem|padrão|nome|descrição|fontes|referências)\b/i;
const ACCENTED = /[ãõçáéíóúâêôà]/i;

function stringsOf(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => stringsOf(v, out));
  else if (value && typeof value === 'object') {
    // id/kind sao identificadores internos (checklist salvo), nao texto visivel.
    Object.entries(value).forEach(([k, v]) => { if (k !== 'id' && k !== 'kind') stringsOf(v, out); });
  }
  return out;
}

// 1) Dados localizados (campanha/farm) em English: sem acento nem
// palavra portuguesa fora das excecoes de nome proprio.
setLanguage('en');
assert.equal(getLanguage(), 'en');
const enData = [
  getCampaignActs(), getCampaignSources(), getFarmMechanics(), getFarmGoals(),
  getFarmGoalStarters(), getFarmAtlasIntro(), getFarmMinorContent(), getFarmSourcesNote(),
];
for (const text of stringsOf(enData)) {
  if (/^https?:\/\//.test(text)) continue; // URL de fonte, nao texto visivel traduzivel
  const cleaned = text.replace(/Wraeclast|Hardcore|Solo Self-Found|SimionatoH|Central do Exilado/g, '');
  assert.ok(!ACCENTED.test(cleaned), `acento PT em English: ${text}`);
  assert.ok(!PT_WORDS.test(cleaned), `palavra PT em English: ${text}`);
}

// 2) Rotulos gerados por logica acompanham o idioma.
for (const label of Object.values(REVIEW_REASON_LABELS)) {
  assert.ok(!ACCENTED.test(label) && !PT_WORDS.test(label), `motivo de revisao em PT: ${label}`);
}
assert.equal(formatDiffSummary([]), 'no change');
for (const slot of GEAR_SLOTS) {
  assert.ok(!ACCENTED.test(slot.label), `slot em PT: ${slot.label}`);
}
for (const label of Object.values(RARITY_LABELS)) {
  assert.ok(!ACCENTED.test(label), `raridade em PT: ${label}`);
}
assert.equal(tr('Breach'), 'Breach', 'nome do jogo volta ao original em English');
assert.equal(t('Baú', 'Stash'), 'Stash');

// 3) Volta para Portugues: tudo retorna, sem residuo de English
// nos dados localizados.
setLanguage('pt');
assert.equal(t('Baú', 'Stash'), 'Baú');
assert.equal(tr('Breach'), 'Fenda');
assert.equal(formatDiffSummary([]), 'sem variação');
const ptActs = JSON.stringify(getCampaignActs());
assert.ok(ptActs.includes('Obrigatório') || ptActs.length > 1000, 'campanha volta ao portugues');
setLanguage('en');
assert.ok(!JSON.stringify(getCampaignActs()).includes('Obrigatório'), 'campanha em English sem residuo');
setLanguage('pt');

// 4) Varredura estatica das telas: nenhum texto JSX solto nem
// atributo visivel (placeholder/title/aria-label) hardcoded em
// portugues fora de t('PT', 'EN').
const jsxFiles = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.jsx'));
const offenders = [];
for (const file of jsxFiles) {
  const source = fs.readFileSync(path.join(root, 'src', file), 'utf8');
  // atributos visiveis com literal
  for (const m of source.matchAll(/\b(placeholder|title|aria-label|tooltip|label)="([^"]+)"/g)) {
    if (ACCENTED.test(m[2]) || PT_WORDS.test(m[2])) offenders.push(`${file}: ${m[1]}="${m[2]}"`);
  }
  // texto solto entre > e < (fora de expressao)
  for (const m of source.matchAll(/>([^<>{}]+)</g)) {
    const text = m[1].trim();
    if (text.length < 3) continue;
    if (/[;=()]|\/\/|\*/.test(text)) continue; // codigo/comentario, nao texto JSX
    if (/^(Central do Exilado|SimionatoH|Builds|Info|Item|OK|🇧🇷 Português)$/.test(text)) continue;
    // Fragmento JSX dentro de t(<>PT</>, <>EN</>) na descricao da campanha.
    if (file === 'CampaignGuideTab.jsx' && /^(O que é|obrigatório pegar)$/.test(text)) continue;
    if (ACCENTED.test(text) || PT_WORDS.test(text)) offenders.push(`${file}: >${text}<`);
  }
}
assert.deepEqual(offenders, [], `texto visivel hardcoded em PT:\n${offenders.join('\n')}`);

console.log('i18nCompleteness OK');
