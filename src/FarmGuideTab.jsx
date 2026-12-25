import React, { useMemo, useState } from 'react';
import SourcesToggle from './SourcesToggle.jsx';
import { t, tr, translateText, TRANSLATION_NOTE, TRANSLATION_SOURCES } from './i18n.mjs';
import { GearImage, useGearCatalog } from './GearPanel.jsx';
import {
  FARM_LEAGUE, getFarmAtlasIntro, getFarmGoals, getFarmGoalStarters,
  getFarmMechanics, getFarmMinorContent, getFarmSourcesNote,
} from './farmGuide.mjs';

// Dicas de Farm: grade de mecanicas da liga atual com imagem (icone da
// Tablet/item, baixado em runtime do catalogo RePoE como nas outras
// abas; sem imagem, fallback desenhado). Clicar abre a tela da
// mecanica: primeiro passo, fluxo da quest, como repetir, drops,
// basico -> avancado, arvore do Atlas e por objetivo. Fontes atras do
// botao Fontes, padrao do app. Dados via getFarm*() (farmGuide.mjs),
// ja no idioma atual; ids sao os mesmos nos dois idiomas.

// Rotulos EN das fontes de traducao (i18n.mjs guarda os rotulos PT).
const TRANSLATION_SOURCE_LABELS_EN = {
  'https://br.pathofexile.com/forum/view-thread/3740802': 'GGG — official notes in Portuguese (br.pathofexile.com)',
  'https://pathofexile2.com/community/post/1216': 'GGG — 1.0 launch in Portuguese (br.pathofexile2.com)',
  'https://poe2db.tw/pt/Abyssal_Modifiers': 'PoE2DB in Portuguese (pt-BR client text)',
  'https://metabot.gg/pt_BR/path-of-exile-2/guides/currency-guide': 'Currency guide in Portuguese (client names)',
  'https://metabot.gg/pt_BR/path-of-exile-2/glossary': 'Glossary in Portuguese',
  'https://br.pathofexile.com/keepers': 'GGG — Keepers of the Flame (Order of the Keepers of the Flame)',
  'http://Poe2db.tw/pt/Dark_Consequence': 'PoE2DB in Portuguese — Dark Consequence',
  'http://Poe2db.tw/pt/Spirit_of_the_Bear': 'PoE2DB in Portuguese — Spirit of the Bear',
  'https://poe2db.tw/pt/passive-skill-tree/': 'PoE2DB in Portuguese — passive tree (nodes and stats)',
  'https://poe2db.tw/pt/Skill_Gems': 'PoE2DB in Portuguese — skill and support gems',
  'https://poe2db.tw/pt/Unique_item': 'PoE2DB in Portuguese — unique items and bases',
};

function translationNote() {
  return t(
    TRANSLATION_NOTE,
    'Game names are shown in their original English. Switch to Português in Settings to see the Brazilian client names; search accepts both languages.',
  );
}

function TranslationSources() {
  return (
    <ul className="farm-sources">
      {TRANSLATION_SOURCES.map((src) => (
        <li key={src.url}>
          <a href={src.url} target="_blank" rel="noreferrer">
            {t(src.label, TRANSLATION_SOURCE_LABELS_EN[src.url] || src.label)}
          </a>
        </li>
      ))}
    </ul>
  );
}

function mechanicIconPath(catalog, mechanic) {
  if (!catalog || !mechanic.tabletItem) return null;
  return catalog.items?.[mechanic.tabletItem]
    || catalog.uniques?.[mechanic.tabletItem]
    || null;
}

function Section({ title, children, defaultOpen = false }) {
  return (
    <details className="farm-section" open={defaultOpen || undefined}>
      <summary>{title}</summary>
      <div className="farm-section-body">{children}</div>
    </details>
  );
}

function MechanicDetail({ mechanic, catalog, onBack }) {
  const iconPath = mechanicIconPath(catalog, mechanic);
  return (
    <div className="farm-detail">
      <button type="button" className="build-btn farm-back" onClick={onBack}>
        {t('← Todas as mecânicas', '← All mechanics')}
      </button>
      <div className="farm-detail-head">
        <span className="farm-detail-img">
          <GearImage iconPath={iconPath} label={tr(mechanic.name)} />
        </span>
        <div>
          <h3 title={mechanic.name}>{tr(mechanic.name)}</h3>
          <p className="farm-tagline">{translateText(mechanic.tagline)}</p>
          <p className="farm-hub">
            {t('Onde fica:', 'Where it is:')} {translateText(mechanic.hub)}
            {' · '}{t('Chefão:', 'Boss:')} {translateText(mechanic.boss)}
          </p>
        </div>
      </div>

      <div className="farm-first-step">
        <b>{t('Primeiro passo:', 'First step:')}</b> {translateText(mechanic.firstStep)}
      </div>

      <Section title={t('Como funciona, passo a passo', 'How it works, step by step')} defaultOpen>
        <ol className="farm-steps">
          {mechanic.flow.map((step, i) => <li key={i}>{translateText(step)}</li>)}
        </ol>
        <p><b>{t('Como repetir:', 'How to repeat:')}</b> {translateText(mechanic.repeat)}</p>
      </Section>

      <Section title={t('O que dropa e para que serve', 'What drops and what it is for')} defaultOpen>
        <ul className="farm-drops">
          {mechanic.drops.map((d) => (
            <li key={d.item}><b title={d.item}>{translateText(d.item)}</b> — {translateText(d.use)}</li>
          ))}
        </ul>
      </Section>

      <Section title={t('Do básico ao avançado', 'From basic to advanced')}>
        <p><b>{t('Básico:', 'Basic:')}</b> {translateText(mechanic.levels.basic)}</p>
        <p><b>{t('Intermediário:', 'Intermediate:')}</b> {translateText(mechanic.levels.intermediate)}</p>
        <p><b>{t('Avançado:', 'Advanced:')}</b> {translateText(mechanic.levels.advanced)}</p>
      </Section>

      <Section title={t('Árvore do Atlas: por onde começar', 'Atlas tree: where to start')}>
        <p>{translateText(mechanic.atlas.points)}</p>
        <p><b>{t('Primeiros pontos:', 'First points:')}</b></p>
        <ul>{mechanic.atlas.start.map((n) => <li key={n}>{translateText(n)}</li>)}</ul>
        <p><b>{t('Depois, conforme o objetivo:', 'Then, depending on your goal:')}</b></p>
        <ul>{mechanic.atlas.nodes.map((n) => <li key={n}>{translateText(n)}</li>)}</ul>
      </Section>

      <Section title={t('Por objetivo: onde começar aqui', 'By goal: where to start here')}>
        {getFarmGoals().map((goal) => (
          <p key={goal.id}><b>{translateText(goal.label)}:</b> {translateText(mechanic.goals[goal.id])}</p>
        ))}
      </Section>

      {mechanic.uncertain && (
        <p className="farm-uncertain">
          {t('Confirmar no jogo:', 'Check in game:')} {translateText(mechanic.uncertain)}
        </p>
      )}

      <SourcesToggle>
        <ul className="farm-sources">
          {mechanic.sources.map((s) => (
            <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></li>
          ))}
        </ul>
        <p>{getFarmSourcesNote()}</p>
        <p>{translationNote()}</p>
        <TranslationSources />
      </SourcesToggle>
    </div>
  );
}

export default function FarmGuideTab() {
  const [selectedId, setSelectedId] = useState(null);
  const [goal, setGoal] = useState('currency');
  const { catalog } = useGearCatalog(true);
  const mechanics = getFarmMechanics();
  const goals = getFarmGoals();
  const atlasIntro = getFarmAtlasIntro();
  const selected = mechanics.find((m) => m.id === selectedId) || null;
  const starters = getFarmGoalStarters()[goal] || [];
  const starterIds = useMemo(() => new Set(starters.map((s) => s.mechanicId)), [starters]);

  if (selected) {
    return (
      <div className="tab-panel farm-tab">
        <MechanicDetail mechanic={selected} catalog={catalog} onBack={() => setSelectedId(null)} />
      </div>
    );
  }

  return (
    <div className="tab-panel farm-tab">
      <p className="tab-description">
        {t(
          `Os farms da liga atual (${translateText(FARM_LEAGUE)}), explicados do primeiro passo ao chefão. Escolha seu objetivo e clique numa mecânica para ver o passo a passo.`,
          `The current league farms (${translateText(FARM_LEAGUE)}), explained from the first step to the boss. Choose your goal and click a mechanic to see the step-by-step.`,
        )}
      </p>

      <div className="farm-goals" role="group" aria-label={t('Seu objetivo de farm', 'Your farming goal')}>
        <span className="farm-goals-label">{t('Quero farmar:', 'I want to farm:')}</span>
        {goals.map((g) => (
          <button
            key={g.id}
            type="button"
            className={`build-btn${goal === g.id ? ' build-btn-primary' : ''}`}
            aria-pressed={goal === g.id}
            title={translateText(g.hint)}
            onClick={() => setGoal(g.id)}
          >
            {translateText(g.label)}
          </button>
        ))}
      </div>
      <ul className="farm-starters">
        {starters.map((s) => {
          const m = mechanics.find((x) => x.id === s.mechanicId);
          return (
            <li key={s.mechanicId}>
              <button type="button" className="farm-starter-link" onClick={() => setSelectedId(s.mechanicId)}>
                {m ? tr(m.name) : s.mechanicId}
              </button>
              {' — '}{translateText(s.why)}
            </li>
          );
        })}
      </ul>

      <div className="farm-grid">
        {mechanics.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`farm-card${starterIds.has(m.id) ? ' farm-card-recommended' : ''}`}
            onClick={() => setSelectedId(m.id)}
            aria-label={t(`Abrir guia de farm: ${tr(m.name)}`, `Open farm guide: ${tr(m.name)}`)}
          >
            <span className="farm-card-img">
              <GearImage iconPath={mechanicIconPath(catalog, m)} label={tr(m.name)} />
            </span>
            <span className="farm-card-name" title={m.name}>{tr(m.name)}</span>
            <span className="farm-card-tagline">{translateText(m.tagline)}</span>
            {starterIds.has(m.id) && (
              <span className="farm-card-badge">
                {t('Bom começo p/ seu objetivo', 'Good start for your goal')}
              </span>
            )}
          </button>
        ))}
      </div>

      <Section title={atlasIntro.title}>
        <ol className="farm-steps">
          {atlasIntro.steps.map((step, i) => <li key={i}>{translateText(step)}</li>)}
        </ol>
        <SourcesToggle>
          <ul className="farm-sources">
            {atlasIntro.sources.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></li>
            ))}
          </ul>
          <p>{getFarmSourcesNote()}</p>
          <p>{translationNote()}</p>
          <TranslationSources />
        </SourcesToggle>
      </Section>

      <Section title={t('Conteúdo que aparece sozinho no mapa', 'Content that shows up on its own in maps')}>
        {getFarmMinorContent().map((c) => (
          <p key={c.name}><b title={c.name}>{tr(c.name)}:</b> {translateText(c.what)} <span className="farm-minor-drops">{translateText(c.drops)}</span></p>
        ))}
      </Section>
    </div>
  );
}
