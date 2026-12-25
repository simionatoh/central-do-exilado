import React, { useEffect, useState } from 'react';
import SourcesToggle from './SourcesToggle.jsx';
import { tr, translateText, TRANSLATION_NOTE, TRANSLATION_SOURCES } from './i18n.mjs';
import {
  gearView, skillGroups, slimGearCatalog, itemIconPath, gemInfo, RARITY_LABELS,
  missingGearNote, dedupeAffixes,
} from './gearLogic.mjs';

// Sub-aba Skills e Equipamentos: slots como no jogo/poe.ninja, itens e
// gemas com imagem e tooltip completo no hover/foco. Imagens e descricoes
// vem do catalogo RePoE (dados da GGG), baixado em runtime com cache pelo
// Electron; fora dele, busca direto da mesma fonte. Sem imagem, fallback
// discreto (so a inicial, sem icone generico) — nunca quebra a tela.

const GEAR_BASE_URL = 'https://repoe-fork.github.io/poe2/';
const imageCache = new Map();

export async function fetchGearCatalog() {
  const api = typeof window !== 'undefined' ? window.electronAPI : null;
  if (api && typeof api.getGearCatalog === 'function') {
    return api.getGearCatalog();
  }
  const files = {
    baseItems: 'base_items.json', uniques: 'uniques.json',
    skillGems: 'skill_gems.json', skills: 'skills.json',
  };
  const data = {};
  for (const [key, file] of Object.entries(files)) {
    const res = await fetch(GEAR_BASE_URL + file);
    if (!res.ok) throw new Error('catalogo indisponivel');
    data[key] = await res.json();
  }
  return slimGearCatalog(data);
}

export function useGearCatalog(active) {
  const [catalog, setCatalog] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active || catalog) return undefined;
    let cancelled = false;
    fetchGearCatalog()
      .then((result) => { if (!cancelled && result) setCatalog(result); else if (!cancelled) setFailed(true); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [active, catalog]);
  return { catalog, failed };
}

export function GearImage({ iconPath, label, rarity }) {
  const [src, setSrc] = useState(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
    if (!iconPath) { setSrc(null); return undefined; }
    if (imageCache.has(iconPath)) { setSrc(imageCache.get(iconPath)); return undefined; }
    let cancelled = false;
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    const load = api && typeof api.getGearImage === 'function'
      ? api.getGearImage(iconPath)
      : Promise.resolve(GEAR_BASE_URL + iconPath);
    load.then((result) => {
      if (cancelled) return;
      if (result) { imageCache.set(iconPath, result); setSrc(result); }
      else setBroken(true);
    }).catch(() => { if (!cancelled) setBroken(true); });
    return () => { cancelled = true; };
  }, [iconPath]);
  // Carregando: nada (sem piscar letra). Sem imagem no catalogo ou
  // imagem quebrada: icone discreto desenhado + inicial pequena.
  if (iconPath && !broken && !src) return <span className="gear-fallback" aria-hidden="true" />;
  if (!iconPath || broken || !src) {
    return (
      <span className="gear-fallback" aria-hidden="true">
        <span>{(label || '?').trim().charAt(0).toUpperCase() || '?'}</span>
      </span>
    );
  }
  return <img className="gear-img" src={src} alt="" loading="lazy" onError={() => setBroken(true)} />;
}

export function ItemTooltip({ item }) {
  return (
    <span className="gear-tooltip" role="tooltip">
      <b className={`gear-name gear-rarity-text-${item.rarity}`}>{tr(item.name)}</b>
      {item.baseType && item.baseType !== item.name && <span className="gear-tooltip-base">{tr(item.baseType)}</span>}
      <span className="gear-tooltip-rarity">{RARITY_LABELS[item.rarity] || item.rarity}</span>
      {[...new Set(item.properties)].map((line) => <span key={line} className="gear-tooltip-prop">{translateText(line)}</span>)}
      {item.requirements.length > 0 && (
        <span className="gear-tooltip-req">{item.requirements.map((line) => translateText(line)).join(' · ')}</span>
      )}
      {dedupeAffixes(item).map((affix, i) => (
        <span
          key={`affix-${i}`}
          className={affix.kind === 'mod' ? 'gear-tooltip-mod' : 'gear-tooltip-implicit'}
        >
          {translateText(affix.line)}
          {affix.count > 1 ? ` (×${affix.count})` : ''}
        </span>
      ))}
    </span>
  );
}

// Slot posicional como no jogo/poe.ninja: so a imagem (tamanho do slot
// varia conforme o item), cor de raridade na borda/fundo e nome/descricao
// completos no tooltip do hover/foco.
function ItemSlot({ def, catalog }) {
  const { item } = def;
  if (!item) {
    return (
      <div className={`gear-slot gear-slot-${def.id} gear-slot-empty`} aria-label={`${tr(def.label)}: vazio`}>
        <span className="gear-slot-label">{tr(def.label)}</span>
      </div>
    );
  }
  return (
    <div
      className={`gear-slot gear-slot-${def.id} gear-rarity-${item.rarity}`}
      tabIndex={0}
      aria-label={`${tr(def.label)}: ${tr(item.name)}`}
      title={item.name !== tr(item.name) ? `${tr(item.name)} (${item.name})` : item.name}
    >
      <GearImage iconPath={itemIconPath(item, catalog)} label={item.name} rarity={item.rarity} />
      <ItemTooltip item={item} />
    </div>
  );
}

function GemChip({ gem, catalog, main }) {
  const info = gemInfo(gem.name, catalog);
  const description = info?.description || info?.supportText || null;
  return (
    <span
      className={`gear-gem${main ? ' gear-gem-main' : ' gear-gem-support'}`}
      tabIndex={0}
      aria-label={tr(gem.name)}
    >
      <GearImage iconPath={info?.icon} label={gem.name} rarity="gem" />
      <span className="gear-gem-name" title={gem.name !== tr(gem.name) ? gem.name : undefined}>{tr(gem.name)}</span>
      {main ? (
        (gem.level != null || gem.quality) && (
          <span className="gear-gem-meta">
            {gem.level != null ? `Nv ${gem.level}` : ''}
            {gem.quality ? `${gem.level != null ? ' · ' : ''}Q ${gem.quality}%` : ''}
          </span>
        )
      ) : (
        info?.tier != null && <span className="gear-gem-meta">Nv {info.tier}</span>
      )}
      <span className="gear-tooltip" role="tooltip">
        <b className="gear-name">{tr(gem.name)}</b>
        <span className="gear-tooltip-rarity">
          {gem.isSupport ? 'Gema de reforço' : 'Gema de habilidade'}
          {gem.isSupport && info?.tier != null ? ` · nível ${info.tier}` : ''}
          {!gem.isSupport && gem.level != null ? ` · nível ${gem.level}` : ''}
          {gem.quality ? ` · qualidade ${gem.quality}%` : ''}
        </span>
        {info?.types?.length > 0 && <span className="gear-tooltip-prop">{info.types.map((t) => translateText(t)).join(', ')}</span>}
        {description
          ? <span className="gear-tooltip-mod">{translateText(description)}</span>
          : <span className="gear-tooltip-prop">Descrição não disponível no catálogo.</span>}
      </span>
    </span>
  );
}

export default function GearPanel({ build, buildTitle, active }) {
  const { catalog, failed } = useGearCatalog(active);
  // Weapon set exibido nos slots de arma: I (principal) ou II (swap).
  const [weaponSet, setWeaponSet] = useState(1);
  const hasItems = (build?.items || []).length > 0;
  const hasSkills = (build?.skills || []).length > 0;
  // Sem conteudo de verdade, nada aparece (a sub-aba nem e oferecida).
  if (!hasItems && !hasSkills) return null;
  const { slots, jewels, extras } = gearView(build.items);
  const byId = Object.fromEntries(slots.map((def) => [def.id, def]));
  const hasSwap = !!(byId.weapon1swap?.item || byId.weapon2swap?.item);
  const shownSet = hasSwap ? weaponSet : 1;
  const shownSlots = slots
    .filter((def) => !def.id.endsWith('swap'))
    .map((def) => {
      if (shownSet === 2 && (def.id === 'weapon1' || def.id === 'weapon2')) {
        const swap = byId[`${def.id}swap`];
        return { ...def, item: swap ? swap.item : null };
      }
      return def;
    });
  const groups = skillGroups(build.skills);
  return (
    <section className="build-card gear-panel">
      <h3>Habilidades e Equipamentos{buildTitle ? ` — ${translateText(buildTitle)}` : ''}</h3>
      {missingGearNote(build) && (
        <p className="build-missing-note">{missingGearNote(build)}</p>
      )}
      {!catalog && !failed && (
        <p className="build-muted">Carregando imagens e descrições do catálogo…</p>
      )}
      {failed && !catalog && (
        <p className="build-muted">
          Sem conexão com o catálogo de imagens/descrições: mostrando os itens e
          gemas sem imagem, com os modificadores do código da build.
        </p>
      )}

      {hasItems && (
        <>
          <h4 className="build-subtitle">Equipamentos</h4>
          {hasSwap && (
            <div className="gear-weaponset" role="group" aria-label="Conjunto de armas">
              <span className="gear-weaponset-label">Armas</span>
              {[1, 2].map((set) => (
                <button
                  key={set}
                  type="button"
                  className={`gear-weaponset-btn${shownSet === set ? ' gear-weaponset-active' : ''}`}
                  aria-pressed={shownSet === set}
                  title={`Mostrar o conjunto de armas ${set === 1 ? 'I' : 'II'}`}
                  onClick={() => setWeaponSet(set)}
                >
                  {set === 1 ? 'I' : 'II'}
                </button>
              ))}
            </div>
          )}
          <div className="gear-grid-wrap">
            <div className="gear-grid">
              {shownSlots.map((def) => <ItemSlot key={def.id} def={def} catalog={catalog} />)}
            </div>
          </div>
        </>
      )}
      {jewels.length > 0 && (
        <>
          <h4 className="build-subtitle">Joias da Árvore</h4>
          <div className="gear-jewels">
            {jewels.map((item, i) => (
              <ItemSlot
                key={`${item.slot}-${i}`}
                def={{ id: 'jewel', label: item.slot || 'Joia', item }}
                catalog={catalog}
              />
            ))}
          </div>
        </>
      )}
      {extras.length > 0 && (
        <>
          <h4 className="build-subtitle">Outros itens</h4>
          <div className="gear-jewels">
            {extras.map((item, i) => (
              <ItemSlot
                key={`${item.slot}-${i}`}
                def={{ id: 'extra', label: item.slot || 'Item', item }}
                catalog={catalog}
              />
            ))}
          </div>
        </>
      )}

      {hasSkills && groups.length > 0 && (
        <>
          <h4 className="build-subtitle">Habilidades</h4>
          <div className="gear-skills">
            {groups.map((group, i) => (
              <div key={`${group.name}-${i}`} className="gear-skill-group">
                <div className="gear-skill-head">
                  <GemChip gem={group.main} catalog={catalog} main />
                  {group.slot && <span className="gear-skill-slot">{tr(group.slot)}</span>}
                </div>
                {group.supports.length > 0 && (
                  <div className="gear-supports">
                    {group.supports.map((support, j) => (
                      <GemChip key={`${support.name}-${j}`} gem={support} catalog={catalog} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <SourcesToggle>
        <p className="build-muted gear-attribution">
          Imagens e descrições: Grinding Gear Games, via catálogo público RePoE,
          baixados em tempo de uso com cache. Passe o mouse (ou foque) num item ou
          gema para ver a descrição completa.
        </p>
        <p className="build-muted gear-attribution">{TRANSLATION_NOTE}</p>
        <ul className="build-references">
          {TRANSLATION_SOURCES.map((source) => (
            <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>
          ))}
        </ul>
      </SourcesToggle>
    </section>
  );
}
