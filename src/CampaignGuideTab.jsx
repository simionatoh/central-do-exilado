import React, { useEffect, useMemo, useState } from 'react';
import { CAMPAIGN_ACTS, getCampaignActs, getCampaignSources } from './campaignGuide.mjs';
import SourcesToggle from './SourcesToggle.jsx';
import { t, translateText, TRANSLATION_NOTE } from './i18n.mjs';

// Guia da Campanha: lista por ato do que é obrigatório pegar (recompensa
// permanente) e do que pode ficar de fora, com checklist marcável salvo
// no localStorage. Dados em campaignGuide.mjs (getCampaignActs devolve
// já no idioma atual; ids do checklist são os mesmos nos dois idiomas).

const STORAGE_KEY = 'central-do-exilado:guia-campanha:v1';

function loadChecked() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch (e) { /* estado corrompido: começa limpo */ }
  return {};
}

function normalize(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Texto PT de cada item, para a busca aceitar os dois idiomas mesmo
// com a interface em English (e vice-versa via translateText).
const PT_ITEM_TEXT = new Map(
  CAMPAIGN_ACTS.flatMap((act) => act.items.map((item) => [
    item.id,
    `${item.zone} ${item.quest} ${item.reward} ${item.note}`,
  ])),
);

export default function CampaignGuideTab() {
  const [checked, setChecked] = useState(loadChecked);
  const [filter, setFilter] = useState('tudo');
  const [search, setSearch] = useState('');
  const acts = getCampaignActs();

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(checked)); } catch (e) { /* sem persistência */ }
  }, [checked]);

  const totals = useMemo(() => {
    let reqTotal = 0; let reqDone = 0; let total = 0; let done = 0;
    for (const act of acts) {
      for (const item of act.items) {
        total += 1;
        if (checked[item.id]) done += 1;
        if (item.kind === 'obrigatorio') {
          reqTotal += 1;
          if (checked[item.id]) reqDone += 1;
        }
      }
    }
    return { reqTotal, reqDone, total, done };
    // acts muda só com o idioma; as contagens não dependem dele.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked]);

  const query = normalize(search.trim());
  const visibleActs = acts.map((act) => ({
    ...act,
    items: act.items.filter((item) => {
      if (filter === 'obrigatorios' && item.kind !== 'obrigatorio') return false;
      if (!query) return true;
      const raw = `${item.zone} ${item.quest} ${item.reward} ${item.note}`;
      const haystack = normalize(`${raw} ${translateText(raw)} ${PT_ITEM_TEXT.get(item.id) || ''}`);
      return haystack.includes(query);
    }),
  })).filter((act) => act.items.length > 0);

  const toggle = (id) => setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  const clearAll = () => {
    if (window.confirm(t(
      'Limpar todas as marcações do Guia da Campanha?',
      'Clear all Campaign Guide checkmarks?',
    ))) setChecked({});
  };

  return (
    <div className="tab-panel campaign-tab">
      <p className="tab-description">
        {t(
          <>
            O que é <b className="campaign-req-label">obrigatório pegar</b> em cada ato
            (recompensa permanente: pontos, Espírito, resistências, desbloqueios) e o que
            pode deixar de fora. Marque o que já pegou — fica salvo neste PC.
            Lembrete: quase toda recompensa chega como item no inventário e precisa de
            botão direito para usar; no mapa, ícone com “+” é recompensa permanente.
          </>,
          <>
            What is <b className="campaign-req-label">mandatory to grab</b> in each act
            (permanent rewards: points, Spirit, resistances, unlocks) and what you can
            leave behind. Check off what you already picked up — it is saved on this PC.
            Reminder: almost every reward arrives as an item in your inventory and needs a
            right-click to use; on the map, an icon with “+” is a permanent reward.
          </>,
        )}
      </p>

      <div className="campaign-toolbar">
        <div className="campaign-filters" role="group" aria-label={t('Filtro do guia', 'Guide filter')}>
          <button
            type="button"
            className={`build-btn${filter === 'tudo' ? ' build-btn-primary' : ''}`}
            aria-pressed={filter === 'tudo'}
            onClick={() => setFilter('tudo')}
          >
            {t('Tudo', 'All')}
          </button>
          <button
            type="button"
            className={`build-btn${filter === 'obrigatorios' ? ' build-btn-primary' : ''}`}
            aria-pressed={filter === 'obrigatorios'}
            onClick={() => setFilter('obrigatorios')}
          >
            {t('Só obrigatórios', 'Mandatory only')}
          </button>
        </div>
        <input
          type="text"
          className="campaign-search"
          placeholder={t('Buscar zona, missão ou recompensa…', 'Search zone, quest or reward…')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="campaign-progress">
          {`${t('Obrigatórios', 'Mandatory')}: ${totals.reqDone}/${totals.reqTotal} · Total: ${totals.done}/${totals.total}`}
        </span>
        <button type="button" className="build-btn" onClick={clearAll}>
          {t('Limpar marcações', 'Clear checkmarks')}
        </button>
      </div>

      {visibleActs.length === 0 && (
        <p className="campaign-empty">
          {t('Nada encontrado com esse filtro/busca.', 'Nothing found with this filter/search.')}
        </p>
      )}

      {visibleActs.map((act) => {
        const actReq = act.items.filter((i) => i.kind === 'obrigatorio');
        const actDone = actReq.filter((i) => checked[i.id]).length;
        return (
          <section key={act.id} className="campaign-act">
            <div className="campaign-act-head">
              <h3>{translateText(act.title)}</h3>
              <span className="campaign-act-progress">
                {actReq.length ? `${t('Obrigatórios', 'Mandatory')} ${actDone}/${actReq.length}` : ''}
              </span>
            </div>
            <p className="campaign-act-meta">{translateText(act.levelRange)}</p>
            <ul className="campaign-list">
              {act.items.map((item) => (
                <li
                  key={item.id}
                  className={`campaign-item campaign-${item.kind}${checked[item.id] ? ' campaign-done' : ''}`}
                >
                  <label className="campaign-check">
                    <input
                      type="checkbox"
                      checked={!!checked[item.id]}
                      onChange={() => toggle(item.id)}
                    />
                    <span className={`campaign-badge campaign-badge-${item.kind}`}>
                      {item.kind === 'obrigatorio' ? t('Obrigatório', 'Mandatory') : t('Opcional', 'Optional')}
                    </span>
                    <span className="campaign-item-main">
                      <b>{translateText(item.reward)}</b>
                      <span className="campaign-item-where">
                        {` — ${translateText(item.zone)} · ${translateText(item.quest)}`}
                      </span>
                      {item.note && <span className="campaign-item-note">{translateText(item.note)}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <SourcesToggle>
      <footer className="campaign-sources">
        <p>
          {t(
            <>
              Estrutura da versão 1.0 (6 atos, sem Interludes/Cruel), pesquisada em
              dezembro de 2026. Guias dos primeiros dias ainda divergem em poucos
              pontos — os itens disputados estão marcados na nota. Confira com
              {' '}<code>/passives</code>{' '}no chat do jogo o que já foi usado.
            </>,
            <>
              Version 1.0 structure (6 acts, no Interludes/Cruel), researched in
              December 2026. Early guides still disagree on a few
              points — disputed items are flagged in the note. Check with
              {' '}<code>/passives</code>{' '}in the game chat what has already been used.
            </>,
          )}
        </p>
        <p>
          {t('Fontes:', 'Sources:')}{' '}
          {getCampaignSources().map((source, i) => (
            <span key={source.url}>
              {i > 0 ? ' · ' : ''}
              <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
            </span>
          ))}
        </p>
        <p>{t(
          TRANSLATION_NOTE,
          'Game names are shown in their original English. Switch to Português in Settings to see the Brazilian client names; search accepts both languages.',
        )}</p>
        <p>{t(
          'App de fã, não afiliado à Grinding Gear Games.',
          'Fan app, not affiliated with Grinding Gear Games.',
        )}</p>
      </footer>
      </SourcesToggle>
    </div>
  );
}
