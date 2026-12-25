import React, { useEffect, useState } from 'react';
import SourcesToggle from './SourcesToggle.jsx';
import { t, tr, translateText, TRANSLATION_NOTE, TRANSLATION_SOURCES } from './i18n.mjs';
import {
  gearView, skillGroups, slimGearCatalog, itemIconPath, gemInfo, RARITY_LABELS,
  missingGearNote, dedupeAffixes,
} from './gearLogic.mjs';

// Sub-aba Skills e Equipamentos: slots como no jogo/poe.ninja, itens e
// gemas com imagem e tooltip completo no hover/foco. Imagens e descricoes
// vem do catalogo RePoE (dados da GGG), baixado em runtime com cache pelo
// Electron; fora dele, busca direto da mesma fonte. Sem imagem, fallback
// discreto (so a inicial, sem icone generico) — nunca quebra a tela.


// Rotulos que chegam prontos de outros modulos (gearLogic/i18n) em
// portugues: a exibicao volta para o ingles no modo English e, se o
// modulo passar a entregar o texto ja no idioma atual, o mapa nao
// casa e o texto segue como veio. Nada de dado salvo muda.
const SLOT_LABEL_EN = {
  'Arma 1': 'Weapon 1', 'Arma 2': 'Weapon 2',
  'Arma 1 (reserva)': 'Weapon 1 Swap', 'Arma 2 (reserva)': 'Weapon 2 Swap',
  Elmo: 'Helmet', Amuleto: 'Amulet', 'Armadura de Corpo': 'Body Armour',
  'Anel 1': 'Ring 1', 'Anel 2': 'Ring 2', Luvas: 'Gloves', Botas: 'Boots',
  Cinto: 'Belt', 'Patuá 1': 'Charm 1', 'Patuá 2': 'Charm 2', 'Patuá 3': 'Charm 3',
  'Frasco 1': 'Flask 1', 'Frasco 2': 'Flask 2', Joia: 'Jewel', Item: 'Item',
};

function slotLabel(label) {
  if (!label) return label;
  return t(tr(label), SLOT_LABEL_EN[label] || label);
}

const RARITY_LABELS_I18N = {
  normal: ['Normal', 'Normal'], magic: ['Mágico', 'Magic'],
  rare: ['Raro', 'Rare'], unique: ['Único', 'Unique'],
  gem: ['Gema', 'Gem'], currency: ['Moeda', 'Currency'],
};

function rarityLabel(rarity) {
  const pair = RARITY_LABELS_I18N[rarity];
  if (pair) return t(pair[0], pair[1]);
  return RARITY_LABELS[rarity] || rarity;
}

// Notas de build sem itens/gemas (missingGearNote, em gearLogic) e
// rotulos das fontes de traducao (i18n.mjs): texto conhecido nos dois
// idiomas, para a tela acompanhar a troca sem depender do modulo.
const EXTERNAL_TEXT_EN = {
  'O código desta build de referência veio sem informações de itens e gemas, por isso a aba Habilidades e Equipamentos não aparece aqui.':
    'The code for this reference build came without item and gem information, so the Skills and Equipment tab does not show up here.',
  'Esta build veio sem informações de itens e gemas, por isso a aba Habilidades e Equipamentos não aparece aqui. Se o guia tiver um código completo da build, importe ele para ver os itens e as gemas nesta tela.':
    'This build came without item and gem information, so the Skills and Equipment tab does not show up here. If the guide has a complete build code, import it to see the items and gems on this screen.',
  'Esta build veio com os itens, mas sem as gemas de habilidade. Por isso você vê os equipamentos aqui, mas não a parte das habilidades.':
    'This build came with the items, but without the skill gems. That is why you see the equipment here, but not the skills part.',
  'Esta build veio com as gemas de habilidade, mas sem os itens. Por isso você vê as habilidades aqui, mas não os equipamentos.':
    'This build came with the skill gems, but without the items. That is why you see the skills here, but not the equipment.',
  'GGG — notas oficiais em português (br.pathofexile.com)':
    'GGG — official notes in Portuguese (br.pathofexile.com)',
  'GGG — lançamento 1.0 em português (br.pathofexile2.com)':
    'GGG — 1.0 launch in Portuguese (br.pathofexile2.com)',
  'PoE2DB em português (texto do cliente pt-BR)':
    'PoE2DB in Portuguese (pt-BR client text)',
  'Guia de moedas em português (nomes do cliente)':
    'Currency guide in Portuguese (client names)',
  'Glossário em português': 'Glossary in Portuguese',
  'GGG — Protetores da Chama (Ordem dos Protetores da Chama)':
    'GGG — Keepers of the Flame (Order of the Keepers of the Flame)',
  'PoE2DB em português — Consequência Sombria':
    'PoE2DB in Portuguese — Dark Consequence',
  'PoE2DB em português — Espírito do Urso':
    'PoE2DB in Portuguese — Spirit of the Bear',
  'PoE2DB em português — árvore de passivas (nós e estatísticas)':
    'PoE2DB in Portuguese — passive skill tree (nodes and stats)',
  'PoE2DB em português — gemas de habilidade e reforço':
    'PoE2DB in Portuguese — skill and support gems',
  'PoE2DB em português — itens únicos e bases':
    'PoE2DB in Portuguese — unique items and bases',
};

const EXTERNAL_TEXT_PT = Object.fromEntries(
  Object.entries(EXTERNAL_TEXT_EN).map(([pt, en]) => [en, pt]),
);

function localizeExternal(text) {
  if (!text) return text;
  if (EXTERNAL_TEXT_EN[text]) return t(text, EXTERNAL_TEXT_EN[text]);
  if (EXTERNAL_TEXT_PT[text]) return t(EXTERNAL_TEXT_PT[text], text);
  return text;
}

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
    if (!res.ok) throw new Error(t('Catálogo indisponível.', 'Catalog unavailable.'));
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
      <span className="gear-tooltip-rarity">{rarityLabel(item.rarity)}</span>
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
      <div className={`gear-slot gear-slot-${def.id} gear-slot-empty`} aria-label={t(`${slotLabel(def.label)}: vazio`, `${slotLabel(def.label)}: empty`)}>
        <span className="gear-slot-label">{slotLabel(def.label)}</span>
      </div>
    );
  }
  return (
    <div
      className={`gear-slot gear-slot-${def.id} gear-rarity-${item.rarity}`}
      tabIndex={0}
      aria-label={`${slotLabel(def.label)}: ${tr(item.name)}`}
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
            {gem.level != null ? t(`Nv ${gem.level}`, `Lv ${gem.level}`) : ''}
            {gem.quality ? `${gem.level != null ? ' · ' : ''}Q ${gem.quality}%` : ''}
          </span>
        )
      ) : (
        info?.tier != null && <span className="gear-gem-meta">{t('Nv', 'Lv')} {info.tier}</span>
      )}
      <span className="gear-tooltip" role="tooltip">
        <b className="gear-name">{tr(gem.name)}</b>
        <span className="gear-tooltip-rarity">
          {gem.isSupport ? t('Gema de reforço', 'Support gem') : t('Gema de habilidade', 'Skill gem')}
          {gem.isSupport && info?.tier != null ? t(` · nível ${info.tier}`, ` · level ${info.tier}`) : ''}
          {!gem.isSupport && gem.level != null ? t(` · nível ${gem.level}`, ` · level ${gem.level}`) : ''}
          {gem.quality ? t(` · qualidade ${gem.quality}%`, ` · quality ${gem.quality}%`) : ''}
        </span>
        {info?.types?.length > 0 && <span className="gear-tooltip-prop">{info.types.map((type) => translateText(type)).join(', ')}</span>}
        {description
          ? <span className="gear-tooltip-mod">{translateText(description)}</span>
          : <span className="gear-tooltip-prop">{t('Descrição não disponível no catálogo.', 'Description not available in the catalog.')}</span>}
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
      <h3>{t('Habilidades e Equipamentos', 'Skills and Equipment')}{buildTitle ? ` — ${translateText(buildTitle)}` : ''}</h3>
      {missingGearNote(build) && (
        <p className="build-missing-note">{localizeExternal(missingGearNote(build))}</p>
      )}
      {!catalog && !failed && (
        <p className="build-muted">{t('Carregando imagens e descrições do catálogo…', 'Loading catalog images and descriptions…')}</p>
      )}
      {failed && !catalog && (
        <p className="build-muted">
          {t('Sem conexão com o catálogo de imagens/descrições: mostrando os itens e gemas sem imagem, com os modificadores do código da build.',
            'No connection to the image/description catalog: showing the items and gems without images, with the modifiers from the build code.')}
        </p>
      )}

      {hasItems && (
        <>
          <h4 className="build-subtitle">{t('Equipamentos', 'Equipment')}</h4>
          {hasSwap && (
            <div className="gear-weaponset" role="group" aria-label={t('Conjunto de armas', 'Weapon set')}>
              <span className="gear-weaponset-label">{t('Armas', 'Weapons')}</span>
              {[1, 2].map((set) => (
                <button
                  key={set}
                  type="button"
                  className={`gear-weaponset-btn${shownSet === set ? ' gear-weaponset-active' : ''}`}
                  aria-pressed={shownSet === set}
                  title={t(`Mostrar o conjunto de armas ${set === 1 ? 'I' : 'II'}`, `Show weapon set ${set === 1 ? 'I' : 'II'}`)}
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
          <h4 className="build-subtitle">{t('Joias da Árvore', 'Tree Jewels')}</h4>
          <div className="gear-jewels">
            {jewels.map((item, i) => (
              <ItemSlot
                key={`${item.slot}-${i}`}
                def={{ id: 'jewel', label: item.slot || t('Joia', 'Jewel'), item }}
                catalog={catalog}
              />
            ))}
          </div>
        </>
      )}
      {extras.length > 0 && (
        <>
          <h4 className="build-subtitle">{t('Outros itens', 'Other items')}</h4>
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
          <h4 className="build-subtitle">{t('Habilidades', 'Skills')}</h4>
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
          {t('Imagens e descrições: Grinding Gear Games, via catálogo público RePoE, baixados em tempo de uso com cache. Passe o mouse (ou foque) num item ou gema para ver a descrição completa.',
            'Images and descriptions: Grinding Gear Games, via the public RePoE catalog, downloaded at runtime with caching. Hover (or focus) an item or gem to see the full description.')}
        </p>
        <p className="build-muted gear-attribution">
          {t(TRANSLATION_NOTE,
            'In English, game names are shown in their original form. Switch to Português for the Brazilian-client names (official GGG notes and PoE2DB in Portuguese). Search accepts names in Portuguese and English.')}
        </p>
        <ul className="build-references">
          {TRANSLATION_SOURCES.map((source) => (
            <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{localizeExternal(source.label)}</a></li>
          ))}
        </ul>
      </SourcesToggle>
    </section>
  );
}
