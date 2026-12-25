import React, { useEffect, useMemo, useState } from 'react';
import { CAMPAIGN_ACTS, CAMPAIGN_SOURCES } from './campaignGuide.mjs';
import SourcesToggle from './SourcesToggle.jsx';
import { translateText, TRANSLATION_NOTE } from './i18n.mjs';

// Guia da Campanha: lista por ato do que é obrigatório pegar (recompensa
// permanente) e do que pode ficar de fora, com checklist marcável salvo
// no localStorage. Dados em campaignGuide.mjs.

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

export default function CampaignGuideTab() {
  const [checked, setChecked] = useState(loadChecked);
  const [filter, setFilter] = useState('tudo');
  const [search, setSearch] = useState('');

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(checked)); } catch (e) { /* sem persistência */ }
  }, [checked]);

  const totals = useMemo(() => {
    let reqTotal = 0; let reqDone = 0; let total = 0; let done = 0;
    for (const act of CAMPAIGN_ACTS) {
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
  }, [checked]);

  const query = normalize(search.trim());
  const visibleActs = CAMPAIGN_ACTS.map((act) => ({
    ...act,
    items: act.items.filter((item) => {
      if (filter === 'obrigatorios' && item.kind !== 'obrigatorio') return false;
      if (!query) return true;
      const raw = `${item.zone} ${item.quest} ${item.reward} ${item.note}`;
      const haystack = normalize(`${raw} ${translateText(raw)}`);
      return haystack.includes(query);
    }),
  })).filter((act) => act.items.length > 0);

  const toggle = (id) => setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  const clearAll = () => {
    if (window.confirm('Limpar todas as marcações do Guia da Campanha?')) setChecked({});
  };

  return (
    <div className="tab-panel campaign-tab">
      <p className="tab-description">
        O que é <b className="campaign-req-label">obrigatório pegar</b> em cada ato
        (recompensa permanente: pontos, Espírito, resistências, desbloqueios) e o que
        pode deixar de fora. Marque o que já pegou — fica salvo neste PC.
        Lembrete: quase toda recompensa chega como item no inventário e precisa de
        botão direito para usar; no mapa, ícone com “+” é recompensa permanente.
      </p>

      <div className="campaign-toolbar">
        <div className="campaign-filters" role="group" aria-label="Filtro do guia">
          <button
            type="button"
            className={`build-btn${filter === 'tudo' ? ' build-btn-primary' : ''}`}
            aria-pressed={filter === 'tudo'}
            onClick={() => setFilter('tudo')}
          >
            Tudo
          </button>
          <button
            type="button"
            className={`build-btn${filter === 'obrigatorios' ? ' build-btn-primary' : ''}`}
            aria-pressed={filter === 'obrigatorios'}
            onClick={() => setFilter('obrigatorios')}
          >
            Só obrigatórios
          </button>
        </div>
        <input
          type="text"
          className="campaign-search"
          placeholder="Buscar zona, missão ou recompensa…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="campaign-progress">
          {`Obrigatórios: ${totals.reqDone}/${totals.reqTotal} · Total: ${totals.done}/${totals.total}`}
        </span>
        <button type="button" className="build-btn" onClick={clearAll}>
          Limpar marcações
        </button>
      </div>

      {visibleActs.length === 0 && (
        <p className="campaign-empty">Nada encontrado com esse filtro/busca.</p>
      )}

      {visibleActs.map((act) => {
        const actReq = act.items.filter((i) => i.kind === 'obrigatorio');
        const actDone = actReq.filter((i) => checked[i.id]).length;
        return (
          <section key={act.id} className="campaign-act">
            <div className="campaign-act-head">
              <h3>{translateText(act.title)}</h3>
              <span className="campaign-act-progress">
                {actReq.length ? `Obrigatórios ${actDone}/${actReq.length}` : ''}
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
                      {item.kind === 'obrigatorio' ? 'Obrigatório' : 'Opcional'}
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
          Estrutura da versão 1.0 (6 atos, sem Interludes/Cruel), pesquisada em
          dezembro de 2026. Guias dos primeiros dias ainda divergem em poucos
          pontos — os itens disputados estão marcados na nota. Confira com
          {' '}<code>/passives</code>{' '}no chat do jogo o que já foi usado.
        </p>
        <p>
          Fontes:{' '}
          {CAMPAIGN_SOURCES.map((source, i) => (
            <span key={source.url}>
              {i > 0 ? ' · ' : ''}
              <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
            </span>
          ))}
        </p>
        <p>{TRANSLATION_NOTE}</p>
        <p>App de fã, não afiliado à Grinding Gear Games.</p>
      </footer>
      </SourcesToggle>
    </div>
  );
}
