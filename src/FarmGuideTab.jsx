import React, { useMemo, useState } from 'react';
import SourcesToggle from './SourcesToggle.jsx';
import { tr, translateText, TRANSLATION_NOTE, TRANSLATION_SOURCES } from './i18n.mjs';
import { GearImage, useGearCatalog } from './GearPanel.jsx';
import {
  FARM_ATLAS_INTRO, FARM_GOALS, FARM_GOAL_STARTERS, FARM_LEAGUE,
  FARM_MECHANICS, FARM_MINOR_CONTENT, FARM_SOURCES_NOTE,
} from './farmGuide.mjs';

// Dicas de Farm: grade de mecanicas da liga atual com imagem (icone da
// Tablet/item, baixado em runtime do catalogo RePoE como nas outras
// abas; sem imagem, fallback desenhado). Clicar abre a tela da
// mecanica: primeiro passo, fluxo da quest, como repetir, drops,
// basico -> avancado, arvore do Atlas e por objetivo. Fontes atras do
// botao Fontes, padrao do app.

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
        ← Todas as mecânicas
      </button>
      <div className="farm-detail-head">
        <span className="farm-detail-img">
          <GearImage iconPath={iconPath} label={tr(mechanic.name)} />
        </span>
        <div>
          <h3 title={mechanic.name}>{tr(mechanic.name)}</h3>
          <p className="farm-tagline">{translateText(mechanic.tagline)}</p>
          <p className="farm-hub">Onde fica: {translateText(mechanic.hub)} · Chefão: {translateText(mechanic.boss)}</p>
        </div>
      </div>

      <div className="farm-first-step">
        <b>Primeiro passo:</b> {translateText(mechanic.firstStep)}
      </div>

      <Section title="Como funciona, passo a passo" defaultOpen>
        <ol className="farm-steps">
          {mechanic.flow.map((step, i) => <li key={i}>{translateText(step)}</li>)}
        </ol>
        <p><b>Como repetir:</b> {translateText(mechanic.repeat)}</p>
      </Section>

      <Section title="O que dropa e para que serve" defaultOpen>
        <ul className="farm-drops">
          {mechanic.drops.map((d) => (
            <li key={d.item}><b title={d.item}>{translateText(d.item)}</b> — {translateText(d.use)}</li>
          ))}
        </ul>
      </Section>

      <Section title="Do básico ao avançado">
        <p><b>Básico:</b> {translateText(mechanic.levels.basic)}</p>
        <p><b>Intermediário:</b> {translateText(mechanic.levels.intermediate)}</p>
        <p><b>Avançado:</b> {translateText(mechanic.levels.advanced)}</p>
      </Section>

      <Section title="Árvore do Atlas: por onde começar">
        <p>{translateText(mechanic.atlas.points)}</p>
        <p><b>Primeiros pontos:</b></p>
        <ul>{mechanic.atlas.start.map((n) => <li key={n}>{translateText(n)}</li>)}</ul>
        <p><b>Depois, conforme o objetivo:</b></p>
        <ul>{mechanic.atlas.nodes.map((n) => <li key={n}>{translateText(n)}</li>)}</ul>
      </Section>

      <Section title="Por objetivo: onde começar aqui">
        {FARM_GOALS.map((goal) => (
          <p key={goal.id}><b>{translateText(goal.label)}:</b> {translateText(mechanic.goals[goal.id])}</p>
        ))}
      </Section>

      {mechanic.uncertain && (
        <p className="farm-uncertain">Confirmar no jogo: {translateText(mechanic.uncertain)}</p>
      )}

      <SourcesToggle>
        <ul className="farm-sources">
          {mechanic.sources.map((s) => (
            <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></li>
          ))}
        </ul>
        <p>{FARM_SOURCES_NOTE}</p>
        <p>{TRANSLATION_NOTE}</p>
        <ul className="farm-sources">
          {TRANSLATION_SOURCES.map((src) => (
            <li key={src.url}><a href={src.url} target="_blank" rel="noreferrer">{src.label}</a></li>
          ))}
        </ul>
      </SourcesToggle>
    </div>
  );
}

export default function FarmGuideTab() {
  const [selectedId, setSelectedId] = useState(null);
  const [goal, setGoal] = useState('currency');
  const { catalog } = useGearCatalog(true);
  const selected = FARM_MECHANICS.find((m) => m.id === selectedId) || null;
  const starters = FARM_GOAL_STARTERS[goal] || [];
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
        Os farms da liga atual ({translateText(FARM_LEAGUE)}), explicados do primeiro passo ao chefão.
        Escolha seu objetivo e clique numa mecânica para ver o passo a passo.
      </p>

      <div className="farm-goals" role="group" aria-label="Seu objetivo de farm">
        <span className="farm-goals-label">Quero farmar:</span>
        {FARM_GOALS.map((g) => (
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
          const m = FARM_MECHANICS.find((x) => x.id === s.mechanicId);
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
        {FARM_MECHANICS.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`farm-card${starterIds.has(m.id) ? ' farm-card-recommended' : ''}`}
            onClick={() => setSelectedId(m.id)}
            aria-label={`Abrir guia de farm: ${tr(m.name)}`}
          >
            <span className="farm-card-img">
              <GearImage iconPath={mechanicIconPath(catalog, m)} label={tr(m.name)} />
            </span>
            <span className="farm-card-name" title={m.name}>{tr(m.name)}</span>
            <span className="farm-card-tagline">{translateText(m.tagline)}</span>
            {starterIds.has(m.id) && <span className="farm-card-badge">Bom começo p/ seu objetivo</span>}
          </button>
        ))}
      </div>

      <Section title={FARM_ATLAS_INTRO.title}>
        <ol className="farm-steps">
          {FARM_ATLAS_INTRO.steps.map((step, i) => <li key={i}>{translateText(step)}</li>)}
        </ol>
        <SourcesToggle>
          <ul className="farm-sources">
            {FARM_ATLAS_INTRO.sources.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></li>
            ))}
          </ul>
          <p>{FARM_SOURCES_NOTE}</p>
        <p>{TRANSLATION_NOTE}</p>
        <ul className="farm-sources">
          {TRANSLATION_SOURCES.map((src) => (
            <li key={src.url}><a href={src.url} target="_blank" rel="noreferrer">{src.label}</a></li>
          ))}
        </ul>
        </SourcesToggle>
      </Section>

      <Section title="Conteúdo que aparece sozinho no mapa">
        {FARM_MINOR_CONTENT.map((c) => (
          <p key={c.name}><b title={c.name}>{tr(c.name)}:</b> {translateText(c.what)} <span className="farm-minor-drops">{translateText(c.drops)}</span></p>
        ))}
      </Section>
    </div>
  );
}
