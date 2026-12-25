import React, { useState, useEffect, useCallback, useRef } from 'react';
import { REVIEW_REASON_LABELS, applyReading, formatDiffSummary, latestReadingView, matchesSearch, migrateLegacyPendingEntries, sortEntriesByValue, undoLastSnapshot } from './stashLogic.mjs';
import BuildValidatorTab from './BuildValidatorTab.jsx';
import CampaignGuideTab from './CampaignGuideTab.jsx';
import FarmGuideTab from './FarmGuideTab.jsx';
import MyGearTab from './MyGearTab.jsx';
import {
  SLOT_LABELS,
  clearLeagueGear, getKnownBases, leagueGear,
  parseGameItemText, removeGearJewel, removeGearSlot,
  characterLabel, needsReplaceConfirmation, saveCapturedItem, setGearCharacterName, setGearLevel,
  setKnownBases,
} from './myGearLogic.mjs';
import { purgeSessionOnlyStorage } from './sessionReset.mjs';
import { itemIconPath } from './gearLogic.mjs';
import { fetchGearCatalog } from './GearPanel.jsx';
import { ITEM_NAMES_PT } from './i18nGameData.mjs';
import { HEADLINE_CURRENCIES, balanceSeries, readingDiffs, snapshotLeagues, snapshotsForLeague, summarizeAllPeriods, summarizePeriod } from './dashboardLogic.mjs';
import { tr, translateText, t, getLanguage, setLanguage, LANGUAGE_EVENT } from './i18n.mjs';
import { CURRENT_LEAGUE, applyLeagueTurnover, countLeagueData, leagueDisplayName, leagueFullDisplayName, leagueOptions, leagueTurnoverPlan, leaguesForCurrent, moveLeagueData, normalizeLeagueName, planLeagueStartup } from './leagues.mjs';

const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');

const CURRENCIES = [
  'Chaos Orb', 'Divine Orb', 'Exalted Orb', 'Mirror of Kalandra',
  'Orb of Alchemy', 'Orb of Chance', 'Orb of Scouring', 'Orb of Transmutation',
  'Orb of Augmentation', 'Regal Orb', 'Vaal Orb', 'Chromatic Orb',
  'Jeweller\'s Orb', 'Cartographer\'s Chisel',
  'Orb of Alteration', 'Orb of Fusing', 'Exalted Shard', 'Divine Shard',
  // Slots dedicados da aba Currency (leitura da stash)
  'Greater Orb of Transmutation', 'Perfect Orb of Transmutation',
  'Greater Orb of Augmentation', 'Perfect Orb of Augmentation',
  'Greater Regal Orb', 'Perfect Regal Orb',
  'Greater Exalted Orb', 'Perfect Exalted Orb',
  'Greater Chaos Orb', 'Perfect Chaos Orb',
  'Orb of Annulment', 'Fracturing Orb', 'Hinekora\'s Lock',
  'Lesser Jeweller\'s Orb', 'Greater Jeweller\'s Orb', 'Perfect Jeweller\'s Orb',
  'Artificer\'s Orb', 'Arcanist\'s Etcher', 'Armourer\'s Scrap',
  'Blacksmith\'s Whetstone', 'Glassblower\'s Bauble', 'Gemcutter\'s Prism',
  'Scroll of Wisdom', 'Transmutation Shard', 'Regal Shard',
  'Chance Shard', 'Artificer\'s Shard'
];

// Descricao curta de cada aba, mostrada so no tooltip do botao da
// navegacao (mouse parado ou foco por teclado), em linguagem de
// leigo.
export const TAB_DESCRIPTIONS_EN = {
  dashboard: 'Your stash profit: what came in, went out and remained in the main currencies.',
  stash: 'Read your stash with F7 and see your currencies and league history.',
  build: 'Build or import a build and see the passive tree filled in.',
  campaign: 'What you must pick up in each campaign act, with a checklist.',
  farm: 'Current league farms explained: first step, quest and Atlas for each mechanic.',
  items: 'Your equipped items, imported and compared with the build you follow.',
  settings: 'League, character, export and moving data between leagues.',
};

export const TAB_DESCRIPTIONS = {
  dashboard: 'Seu lucro do baú: quanto entrou, saiu e sobrou nas moedas principais.',
  stash: 'Leia seu baú com F7 e veja suas moedas e o histórico da liga.',
  build: 'Monte ou importe uma build e veja a árvore de passivas preenchida.',
  campaign: 'O que é obrigatório pegar em cada ato da campanha, com checklist.',
  farm: 'Os farms da liga atual explicados: primeiro passo, quest e Atlas de cada mecânica.',
  items: 'Suas peças equipadas, importadas e comparadas com a build que você segue.',
  settings: 'Liga, personagem, exportação e mover dados entre ligas.',
};

export function TabButton({ active, label, description, onClick }) {
  const wrapRef = useRef(null);
  const tipRef = useRef(null);
  const [tipLeft, setTipLeft] = useState(0);
  const clampTip = () => {
    if (!wrapRef.current || !tipRef.current || typeof window === 'undefined') return;
    setTipLeft(clampTooltipLeft({
      wrapLeft: wrapRef.current.getBoundingClientRect().left,
      tipWidth: tipRef.current.offsetWidth,
      viewportWidth: window.innerWidth,
    }));
  };
  return (
    <span
      ref={wrapRef}
      className="tab-btn-wrap"
      onMouseEnter={clampTip}
    >
      <button
        type="button"
        className={`tab-btn ${active ? 'active' : ''}`}
        aria-current={active ? 'page' : undefined}
        onClick={onClick}
        onFocus={clampTip}
      >
        {label}
      </button>
      {description && (
        <span ref={tipRef} className="build-tree-tool-tip tab-tip" role="tooltip" style={{ left: tipLeft }}>
          {description}
        </span>
      )}
    </span>
  );
}

const fmtSigned = (n) => (n > 0 ? '+' : '') + fmt(n);

const DASHBOARD_PERIODS = [
  ['day', 'Hoje'],
  ['week', 'Esta semana'],
  ['month', 'Este mês'],
];

// Moedas em escala de azul (nada de laranja/roxo fora da arvore):
// intensidade diferencia, nome sempre escrito ao lado.
const HEADLINE_CLASSES = {
  'Exalted Orb': 'dashboard-currency-1',
  'Chaos Orb': 'dashboard-currency-2',
  'Divine Orb': 'dashboard-currency-3',
};

function ProfitValue({ value, className }) {
  const tone = value > 0 ? 'profit-positive' : value < 0 ? 'profit-negative' : 'profit-zero';
  return <span className={`${tone}${className ? ' ' + className : ''}`}>{fmtSigned(value)}</span>;
}

// Seletor da liga ativa: sempre as 5 ligas (atual por extenso nas
// variantes Hardcore/Solo Self-Found, mais Standard), mais qualquer
// liga antiga já salva nos
// dados para nada sumir. É a MESMA liga em todas as telas: trocar
// aqui troca no app inteiro, e tudo que for lido/registrado salva
// nela. Cada liga é separada: números de uma nunca entram na outra.
// Deslocamento horizontal do tooltip da combo para caber inteiro na
// janela: alinhado a esquerda da combo quando ha espaco; perto da
// borda direita, anda para a esquerda ate caber (com margem). Nunca
// sai da vista em janela menor.
export function clampTooltipLeft({ wrapLeft, tipWidth, viewportWidth, margin = 8 }) {
  const maxLeft = viewportWidth - margin - tipWidth - wrapLeft;
  const minLeft = margin - wrapLeft;
  return Math.max(minLeft, Math.min(0, maxLeft));
}

// Maquina de estados do tooltip da combo de liga. Causa do tooltip
// preso: a visibilidade dependia de :hover/:focus-visible do CSS —
// depois de abrir/fechar a lista nativa do <select>, o Chromium pode
// manter o estado de hover/foco visivel mesmo com o mouse fora, e o
// textinho nunca sumia. Agora quem manda e o estado do React:
// visivel so com mouse em cima OU foco por teclado, e some ao tirar
// o mouse, abrir a lista, selecionar, Esc, blur ou janela sem foco.
export const LEAGUE_TIP_INITIAL = { hover: false, keyboardFocus: false, suppressed: false };
export function leagueTipReducer(state, event) {
  switch (event) {
    case 'mouseenter': return { ...state, hover: true };
    case 'mouseleave': return { hover: false, keyboardFocus: state.keyboardFocus, suppressed: false };
    case 'focus-keyboard': return { ...state, keyboardFocus: true };
    case 'focus-pointer': return { ...state, keyboardFocus: false };
    case 'blur': return { hover: state.hover, keyboardFocus: false, suppressed: false };
    case 'open': // pointerdown / tecla que abre a lista
    case 'change': // selecionou: some e so volta num novo hover/foco
    case 'escape':
    case 'window-blur':
      return { ...state, suppressed: true };
    default: return state;
  }
}
export function leagueTipVisible(state) {
  return !state.suppressed && (state.hover || state.keyboardFocus);
}

export function LeagueSelect({ leagues, value, onChange, hint, currentLeague }) {
  const options = leagueOptions(leagues, value, currentLeague);
  const knownLeagues = leaguesForCurrent(currentLeague);
  const [tipState, setTipState] = useState(LEAGUE_TIP_INITIAL);
  const tipEvent = (event) => setTipState((prev) => leagueTipReducer(prev, event));
  const wrapRef = useRef(null);
  const tipRef = useRef(null);
  const [tipLeft, setTipLeft] = useState(0);
  const clampTip = () => {
    if (!wrapRef.current || !tipRef.current || typeof window === 'undefined') return;
    setTipLeft(clampTooltipLeft({
      wrapLeft: wrapRef.current.getBoundingClientRect().left,
      tipWidth: tipRef.current.offsetWidth,
      viewportWidth: window.innerWidth,
    }));
  };
  useEffect(() => {
    const onWindowBlur = () => tipEvent('window-blur');
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onWindowBlur);
    return () => {
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onWindowBlur);
    };
  }, []);
  const visible = leagueTipVisible(tipState);
  return (
    <span
      ref={wrapRef}
      className={`league-select-wrap${visible ? ' tip-visible' : ''}`}
      onMouseEnter={() => { tipEvent('mouseenter'); clampTip(); }}
      onMouseLeave={() => tipEvent('mouseleave')}
    >
      <label className="dashboard-league">
        Liga:
        <select
          value={value}
          aria-label="Liga ativa"
          onPointerDown={() => tipEvent('open')}
          onKeyDown={(e) => {
            if (e.key === 'Escape') tipEvent('escape');
            else if ([' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) tipEvent('open');
          }}
          onChange={(e) => { tipEvent('change'); onChange(e.target.value); }}
          onFocus={(e) => {
            // Foco visivel de verdade so quando veio do teclado.
            let keyboard = false;
            try { keyboard = e.currentTarget.matches(':focus-visible'); } catch (err) { keyboard = false; }
            tipEvent(keyboard ? 'focus-keyboard' : 'focus-pointer');
            clampTip();
          }}
          onBlur={() => tipEvent('blur')}
        >
          {options.map((l) => (
            <option key={l} value={l}>{knownLeagues.includes(l) ? leagueDisplayName(l) : leagueDisplayName(l) + ' (leituras salvas)'}</option>
          ))}
        </select>
      </label>
      {hint && visible && <span ref={tipRef} className="build-tree-tool-tip league-tip" role="tooltip" style={{ left: tipLeft }}>{hint}</span>}
    </span>
  );
}

// Aviso unico e discreto de virada de liga: aparece na primeira
// abertura apos a liga atual trocar, sem banner gigante. Mover para
// Standard (substituindo o historico antigo) so com confirmacao
// aqui; manter como esta nao apaga nem move nada, e os dados da
// liga antiga continuam acessiveis pela combo.
export function LeagueTurnoverNotice({ endedLeague, newLeague, plan, onConfirm, onKeep }) {
  const hasData = plan && plan.movingTotal > 0;
  return (
    <div className="league-turnover-notice" role="status">
      <p>
        <b>Nova liga: {leagueDisplayName(newLeague)}.</b>{' '}
        A liga {leagueDisplayName(endedLeague)} acabou, e o app já abriu na liga nova.
        {hasData
          ? <> Suas leituras de {leagueDisplayName(endedLeague)} podem ir para <b>{leagueDisplayName('Standard')}</b>, como no jogo
            {plan.replacingTotal > 0
              ? <>, substituindo o histórico antigo da liga Padrão</>
              : null}. Quer mover agora?</>
          : <> Não há leituras salvas da liga antiga para mover.</>}
      </p>
      <div className="league-turnover-actions">
        {hasData && (
          <button className="btn-add" onClick={onConfirm}>Mover para a liga Padrão e continuar</button>
        )}
        <button className="btn-cancel" onClick={onKeep}>
          {hasData ? 'Manter como está' : 'Entendi'}
        </button>
      </div>
    </div>
  );
}

// Pop-up discreto de atualizacao: aparece quando o app instalado
// encontra versao nova no GitHub Releases. Nada baixa nem instala
// sem o clique da pessoa; "Depois" esconde ate a proxima abertura
// (ou ate procurar de novo em Configuracoes).
export function UpdateNotice({ update, onUpdate, onRestart, onLater }) {
  if (!update) return null;
  const { status, version, percent } = update;
  if (status === 'available') {
    return (
      <div className="update-notice" role="status">
        <p>
          <b>{t('Tem atualização nova', 'A new update is available')}{version ? <>: {version}</> : null}.</b>{' '}
          {t('Quer atualizar agora? Seu baú, seu lucro e suas configurações ficam como estão.',
            'Update now? Your stash, profit and settings stay as they are.')}
        </p>
        <div className="league-turnover-actions">
          <button className="btn-add" onClick={onUpdate}>{t('Atualizar agora', 'Update now')}</button>
          <button className="btn-cancel" onClick={onLater}>{t('Depois', 'Later')}</button>
        </div>
      </div>
    );
  }
  if (status === 'downloading') {
    const pct = typeof percent === 'number' ? percent : 0;
    return (
      <div className="update-notice" role="status">
        <p>
          <b>{t('Baixando a atualização', 'Downloading the update')}{version ? <> {version}</> : null}… {pct}%</b>{' '}
          {t('Pode continuar usando o app.', 'You can keep using the app.')}
        </p>
        <div className="update-progress" aria-hidden="true">
          <div className="update-progress-bar" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  }
  if (status === 'downloaded') {
    return (
      <div className="update-notice" role="status">
        <p>
          <b>{t('Atualização baixada', 'Update downloaded')}{version ? <>: {version}</> : null}.</b>{' '}
          {t('Reinicie para concluir — o app faz o resto sozinho.',
            'Restart to finish — the app does the rest on its own.')}
        </p>
        <div className="league-turnover-actions">
          <button className="btn-add" onClick={onRestart}>{t('Reiniciar agora', 'Restart now')}</button>
          <button className="btn-cancel" onClick={onLater}>{t('Depois', 'Later')}</button>
        </div>
      </div>
    );
  }
  return null;
}

// Ultima liga atual conhecida (validada online numa abertura
// anterior). E nela que o app abre enquanto a validacao nova nao
// responde; consultar Standard numa sessao nao muda a abertura
// seguinte, que volta para a liga atual.
export const KNOWN_CURRENT_LEAGUE_KEY = 'central_liga_atual_conhecida';
export function loadKnownCurrentLeague(storage) {
  try {
    const known = storage && normalizeLeagueName(storage.getItem(KNOWN_CURRENT_LEAGUE_KEY));
    return known || null;
  } catch (e) { return null; }
}

const LEAGUE_HINT = 'Tudo que você ler do baú é salvo nesta liga. Troque aqui quando mudar de personagem/liga no jogo.';

// Grafico de evolucao do saldo de uma moeda ao longo das leituras.
// Cada moeda tem seu painel e sua escala (Divine ~11 e Exalted ~70 nao
// cabem bem no mesmo eixo).
function BalanceChart({ series, currency }) {
  const values = series.map((p) => p.counts[currency] || 0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(1, Math.round((max - min) * 0.15));
  const lo = Math.max(0, min - pad);
  const hi = max + pad;
  const t0 = Date.parse(series[0].timestamp);
  const t1 = Date.parse(series[series.length - 1].timestamp);
  const x = (p, i) => (t1 > t0
    ? 8 + ((Date.parse(p.timestamp) - t0) / (t1 - t0)) * 304
    : 8 + (series.length > 1 ? (i / (series.length - 1)) * 304 : 152));
  const y = (v) => 78 - ((v - lo) / Math.max(1, hi - lo)) * 66;
  const points = series.map((p, i) => `${x(p, i)},${y(p.counts[currency] || 0)}`).join(' ');
  const colorClass = HEADLINE_CLASSES[currency] || 'dashboard-currency-1';
  return (
    <div className="dashboard-chart">
      <div className="dashboard-chart-head">
        <span className={colorClass} title={currency}>{tr(currency)}</span>
        <span className="note">saldo atual {fmt(values[values.length - 1])} · mínimo {fmt(min)} · máximo {fmt(max)}</span>
      </div>
      <svg viewBox="0 0 320 90" className={`dashboard-chart-svg ${colorClass}`} role="img" aria-label={`Evolução do saldo de ${tr(currency)}`}>
        {series.length > 1 && <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" />}
        {series.map((p, i) => (
          <circle key={p.id || i} cx={x(p, i)} cy={y(p.counts[currency] || 0)} r="3" fill="currentColor">
            <title>{new Date(p.timestamp).toLocaleString('pt-BR')}: {fmt(p.counts[currency] || 0)}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

function DashboardReport({ stashState, league, leagues, onLeagueChange, onBack, currentLeague }) {
  const [period, setPeriod] = useState('day');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('desc'); // maior lucro primeiro
  const snapshots = snapshotsForLeague(stashState.snapshots, league);
  const rows = Object.values(summarizePeriod(stashState.snapshots, league, period))
    .filter((r) => matchesSearch(r.type, search));
  const diffs = readingDiffs(stashState.snapshots, league).slice().reverse();
  const series = balanceSeries(stashState.snapshots, league);
  const periodLabel = DASHBOARD_PERIODS.find(([key]) => key === period)[1];

  const exportCsv = () => {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [
      ['moeda', 'entrou', 'saiu', 'lucro', 'saldo_atual', 'liga', 'periodo'].join(','),
      ...sortEntriesByValue(rows.map((r) => [r.type, r.profit, r]), sortOrder)
        .map(([, , r]) => [r.type, r.in, r.out, r.profit, r.balance, league, periodLabel].map(esc).join(',')),
    ];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'central-do-exilado-relatorio-bau-' + league.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="tab-panel">
      <div className="tab-topbar">
        <LeagueSelect leagues={leagues} value={league} onChange={onLeagueChange} currentLeague={currentLeague} />
        <button className="btn-cancel stash-top-btn" onClick={onBack}>← Voltar para a Visão Geral</button>
      </div>
      <p className="tab-description">
        Relatório detalhado do baú — {leagueDisplayName(league)}: entrou, saiu, lucro e saldo por moeda.
      </p>

      {snapshots.length === 0 ? (
        <div className="info">
          <p>Nenhuma leitura salva na liga <b>{leagueDisplayName(league)}</b> ainda. Abra o baú no jogo e aperte <b>F7</b> — a leitura salva sozinha.</p>
        </div>
      ) : (
        <>
          <div className="tab-header" style={{ marginTop: 16 }}>
            {DASHBOARD_PERIODS.map(([key, label]) => (
              <button
                key={key}
                className={`dashboard-period-btn ${period === key ? 'active' : ''}`}
                onClick={() => setPeriod(key)}
              >
                {label}
              </button>
            ))}
            <input
              type="text"
              placeholder="Pesquisar moeda pelo nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="search-input"
            />
            <button className="btn-add" onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}>
              Lucro: {sortOrder === 'desc' ? 'maior → menor' : 'menor → maior'}
            </button>
            <button className="btn-add" onClick={exportCsv} disabled={!rows.length}>Exportar CSV</button>
          </div>
          <p className="note" style={{ marginTop: 0 }}>
            Entrou e saiu são a soma das variações entre leituras salvas cuja leitura de destino caiu no período ({periodLabel.toLowerCase()}). Lucro = entrou − saiu, na própria moeda, sem conversão.
          </p>
          <table className="currency-table">
            <thead>
              <tr><th>Moeda</th><th>Entrou</th><th>Saiu</th><th>Lucro</th><th>Saldo atual</th></tr>
            </thead>
            <tbody>
              {sortEntriesByValue(rows.map((r) => [r.type, r.profit, r]), sortOrder).map(([, , r]) => (
                <tr key={r.type}>
                  <td title={r.type}>{tr(r.type)}</td>
                  <td>{r.in ? '+' + fmt(r.in) : '0'}</td>
                  <td>{r.out ? '−' + fmt(r.out) : '0'}</td>
                  <td><ProfitValue value={r.profit} /></td>
                  <td>{fmt(r.balance)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan="5">Nenhuma moeda bate com a pesquisa.</td></tr>
              )}
            </tbody>
          </table>

          <div className="summary">
            <h3>Evolução dos saldos</h3>
            {series.length < 2 && (
              <p className="note">Só há a leitura base por enquanto — o gráfico ganha forma a partir da próxima leitura.</p>
            )}
            <div className="dashboard-charts">
              {HEADLINE_CURRENCIES.map((currency) => (
                <BalanceChart key={currency} series={series} currency={currency} />
              ))}
            </div>
          </div>

          <div className="summary">
            <h3>Histórico de leituras ({leagueDisplayName(league)})</h3>
            <ul className="dashboard-history">
              {diffs.map((diff) => (
                <li key={diff.id || diff.timestamp}>
                  <div>
                    <b>{new Date(diff.timestamp).toLocaleString('pt-BR')}</b>
                    <span className="note"> · variação desde {new Date(diff.previousTimestamp).toLocaleString('pt-BR')}</span>
                  </div>
                  <div className="dashboard-changes">
                    {diff.changes.length === 0 && <span className="note">sem variação</span>}
                    {diff.changes.map((c) => (
                      <span key={c.type} className="dashboard-change">
                        <ProfitValue value={c.delta} /> <span title={c.type}>{tr(c.type)}</span>
                      </span>
                    ))}
                  </div>
                </li>
              ))}
              <li>
                <div>
                  <b>{new Date(snapshots[0].timestamp).toLocaleString('pt-BR')}</b>
                  <span className="note"> · leitura base (não gera lucro; a próxima leitura é que vira variação)</span>
                </div>
              </li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function DashboardTab({ stashState, league, onLeagueChange, currentLeague }) {
  const [view, setView] = useState('resumo');
  const leagues = snapshotLeagues(stashState.snapshots);
  const effectiveLeague = league;
  const snapshots = snapshotsForLeague(stashState.snapshots, effectiveLeague);
  const summaries = summarizeAllPeriods(stashState.snapshots, effectiveLeague);
  const last = snapshots.length ? snapshots[snapshots.length - 1] : null;

  if (view === 'relatorio') {
    return (
      <DashboardReport
        stashState={stashState}
        league={effectiveLeague}
        leagues={leagues}
        onLeagueChange={onLeagueChange}
        onBack={() => setView('resumo')}
        currentLeague={currentLeague}
      />
    );
  }

  return (
    <div className="tab-panel">
      <div className="tab-topbar">
        <LeagueSelect leagues={leagues} value={effectiveLeague} onChange={onLeagueChange} hint={LEAGUE_HINT} currentLeague={currentLeague} />
        <button className="btn-add stash-top-btn" onClick={() => setView('relatorio')}>
          Relatório detalhado
        </button>
      </div>
      <p className="tab-description">
        Lucro do baú (entrou − saiu entre leituras salvas, na própria moeda)
      </p>

      {snapshots.length === 0 ? (
        <div className="info">
          <p>Nenhuma leitura salva na liga <b>{leagueDisplayName(effectiveLeague)}</b> ainda{leagues.length > 0 ? ' (há leituras em outra liga — troque no seletor acima)' : ''}.</p>
          <p>Abra o baú no jogo na aba de moedas, aperte <b>F7</b> e pronto: a leitura salva sozinha. A primeira vira a base; da segunda em diante o lucro aparece aqui.</p>
        </div>
      ) : (
        <>
          <div className="stats-grid">
            {HEADLINE_CURRENCIES.map((currency) => (
              <div className="stat-card dashboard-profit-card" key={currency}>
                <div className={`stat-label ${HEADLINE_CLASSES[currency] || ''}`} title={currency}>{tr(currency)}</div>
                {DASHBOARD_PERIODS.map(([key, label]) => (
                  <div className="dashboard-profit-row" key={key}>
                    <span>{label}</span>
                    <ProfitValue
                      value={(summaries[key][currency] || {}).profit || 0}
                      className="dashboard-profit-value"
                    />
                  </div>
                ))}
                <div className="note">saldo no baú: {fmt((summaries.day[currency] || {}).balance || 0)}</div>
              </div>
            ))}
          </div>
          {snapshots.length === 1 && (
            <p className="note">Só a leitura base por enquanto: o lucro fica em zero até a próxima leitura gerar a primeira variação.</p>
          )}
          {stashState.pendingReading && stashState.pendingReading.league === effectiveLeague && (
            <p className="note">Há uma leitura aguardando revisão na aba Baú — ela só entra na conta depois de você conferir e salvar.</p>
          )}
        </>
      )}

      {last && (
        <p className="note last-reading-footer">
          Última leitura em {leagueDisplayName(effectiveLeague)}: {new Date(last.timestamp).toLocaleString('pt-BR')}
        </p>
      )}
    </div>
  );
}

// Histórico de moedas: era a aba Moedas; virou painel dentro do Baú,
// aberto pelo ícone de relógio. Registros manuais e lançamentos das
// leituras, só da liga ativa, com busca, ordenação e exportação.
function CurrencyHistoryPanel({ currencies, league, onAdd, onDelete }) {
  const [filter, setFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('desc'); // maior quantidade primeiro

  // Só registros da liga ativa: moeda de uma liga não mistura com a
  // de outra, nem na tabela nem no resumo.
  const filtered = currencies.filter(c =>
    (c.league || 'Standard') === league && matchesSearch(c.type, filter)
  );

  // Agrupa por tipo
  const grouped = {};
  filtered.forEach(c => {
    if (!grouped[c.type]) grouped[c.type] = 0;
    grouped[c.type] += c.amount;
  });

  const exportCsv = () => {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [
      ['id', 'tipo', 'quantidade', 'data_hora', 'liga', 'personagem'].join(','),
      ...currencies.filter((c) => (c.league || 'Standard') === league)
        .map((c) => [c.id, c.type, c.amount, c.timestamp, c.league || '', c.char || ''].map(esc).join(',')),
    ];
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'central-do-exilado-moedas-' + league.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <h3>Histórico de moedas — {leagueDisplayName(league)}</h3>
      <p className="note">Registros e movimentações das moedas nesta liga. Para ver outra liga, troque no seletor acima.</p>
      <div className="tab-header">
        <input
          type="text"
          placeholder="Pesquisar moeda pelo nome..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="search-input"
        />
        <button className="btn-add" onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}>
          Quantidade: {sortOrder === 'desc' ? 'maior → menor' : 'menor → maior'}
        </button>
        <button className="btn-add" onClick={onAdd}>+ Registrar item</button>
        <button className="btn-add" onClick={exportCsv} disabled={!filtered.length}>Exportar CSV</button>
      </div>

      <table className="currency-table">
        <thead>
          <tr>
            <th>Moeda</th>
            <th>Quantidade</th>
            <th>Data / Hora</th>
            <th>Personagem</th>
            <th>Liga</th>
            <th>Ação</th>
          </tr>
        </thead>
        <tbody>
          {sortEntriesByValue(filtered.map((c) => [c.id, c.amount, c]), sortOrder)
            .map(([, , c]) => (
              <tr key={c.id}>
                <td title={c.type}>{tr(c.type)}</td>
                <td>{fmt(c.amount)}</td>
                <td>{new Date(c.timestamp).toLocaleString('pt-BR')}</td>
                <td>{c.char || '—'}</td>
                <td>{c.league ? leagueDisplayName(c.league) : '—'}</td>
                <td>
                  <button className="btn-delete" onClick={() => onDelete(c.id)}>Remover</button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>

      {Object.keys(grouped).length > 0 && (
        <div className="summary">
          <h3>Resumo por tipo (pesquisa atual)</h3>
          <ul>
            {sortEntriesByValue(Object.entries(grouped), sortOrder).map(([type, qty]) => (
              <li key={type}><span title={type}>{tr(type)}</span>: <b>{fmt(qty)}</b></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export const DOWNLOADS_WATCH_KEY = 'central_vigiar_downloads';

export function SettingsTab({ currencies, league, leagues, setLeague, char, setChar, onClear, stashState, myGear, onMoveLeague, currentLeague }) {
  // Vigiar Downloads: desligado por padrao, so com consentimento.
  const [watchDownloads, setWatchDownloads] = useState(() => {
    try { return localStorage.getItem(DOWNLOADS_WATCH_KEY) === '1'; } catch (e) { return false; }
  });
  const toggleWatchDownloads = (enabled) => {
    setWatchDownloads(enabled);
    try {
      if (enabled) localStorage.setItem(DOWNLOADS_WATCH_KEY, '1');
      else localStorage.removeItem(DOWNLOADS_WATCH_KEY);
    } catch (e) { /* sem persistir */ }
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (api && typeof api.setDownloadsWatch === 'function') api.setDownloadsWatch(enabled);
  };
  // Atualizacao do app: o app instalado procura sozinho ao abrir e
  // avisa no pop-up; aqui fica o botao manual, com resposta discreta.
  const [updateMessage, setUpdateMessage] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const checkUpdate = async () => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (!api || typeof api.checkForUpdate !== 'function') {
      setUpdateMessage(t('A atualização automática funciona no app instalado.', 'Automatic updates work in the installed app.'));
      return;
    }
    setCheckingUpdate(true);
    setUpdateMessage(t('Procurando atualização…', 'Checking for updates…'));
    try {
      const result = await api.checkForUpdate();
      if (result && result.status === 'available') {
        setUpdateMessage(t('Achou versão nova', 'Found a new version') + (result.version ? `: ${result.version}` : '')
          + t('. É só clicar em "Atualizar agora" no aviso.', '. Just click "Update now" in the notice.'));
      } else if (result && (result.status === 'downloading' || result.status === 'downloaded')) {
        setUpdateMessage(t('A atualização já está a caminho — veja o aviso na tela.', 'The update is already on its way — see the notice on screen.'));
      } else if (result && result.status === 'dev') {
        setUpdateMessage(t('A atualização automática funciona no app instalado.', 'Automatic updates work in the installed app.'));
      } else if (result && result.status === 'error') {
        setUpdateMessage(t('Não deu para procurar agora. Confira sua conexão e tente de novo.', 'Could not check right now. Check your connection and try again.'));
      } else {
        setUpdateMessage(t('Você já está na versão mais nova', 'You are already on the newest version')
          + (result && result.currentVersion ? ` (${result.currentVersion})` : '') + '.');
      }
    } catch (e) {
      setUpdateMessage(t('Não deu para procurar agora. Confira sua conexão e tente de novo.', 'Could not check right now. Check your connection and try again.'));
    } finally {
      setCheckingUpdate(false);
    }
  };
  const leagueCurrencies = currencies.filter((c) => (c.league || 'Standard') === league);
  const exportCsv = () => {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [
      ['id', 'tipo', 'quantidade', 'data_hora', 'liga', 'personagem'].join(','),
      ...leagueCurrencies.map((c) => [c.id, c.type, c.amount, c.timestamp, c.league || '', c.char || ''].map(esc).join(',')),
    ];
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'central-do-exilado-moedas-' + league.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const clear = () => {
    if (window.confirm('Apagar os itens registrados na liga ' + leagueFullDisplayName(league) + '? Os de outras ligas ficam. Isso não tem volta.')) onClear();
  };

  // Mover dados de uma liga para outra: para quem leu o bau na liga
  // errada. Manual e com confirmacao, nunca automatico.
  const [moveFrom, setMoveFrom] = useState(league);
  const current = currentLeague || CURRENT_LEAGUE;
  const [moveTo, setMoveTo] = useState(
    league !== current ? current : leaguesForCurrent(current).find((l) => l !== league),
  );
  const [moveMessage, setMoveMessage] = useState('');
  const moveData = { stashState: stashState || {}, currencies, myGear: myGear || {} };
  const moveOptions = leagueOptions(
    [...(leagues || []), ...Object.keys(myGear || {}), ...currencies.map((c) => c.league)],
    moveFrom,
    current,
  );
  if (!moveOptions.includes(moveTo)) moveOptions.push(moveTo);
  const fromCount = countLeagueData(moveData, moveFrom);
  const toCount = countLeagueData(moveData, moveTo);
  const sameLeague = moveFrom === moveTo;
  const moveDisabled = sameLeague || fromCount.total === 0;
  const moveLeague = async () => {
    // Confirmacao com nome completo: encurtar aqui poderia confundir.
    const fromName = leagueFullDisplayName(moveFrom);
    const toName = leagueFullDisplayName(moveTo);
    let text = 'Mover os dados de ' + fromName + ' para ' + toName + '? '
      + 'As leituras do baú, o histórico e o equipamento passam para ' + toName
      + ', a liga ativa vira ' + toName + ' e ' + fromName + ' fica vazia.';
    if (toCount.total > 0) {
      text += ' ' + toName + ' já tem dados: eles ficam e os de ' + fromName
        + ' entram junto, sem apagar nada. No equipamento, a peça que já está em '
        + toName + ' prevalece.';
    }
    if (!window.confirm(text)) return;
    const result = await onMoveLeague(moveFrom, moveTo);
    if (result && result.ok) {
      setMoveMessage('Pronto: os dados de ' + fromName + ' agora estão em ' + toName + '.');
      setMoveFrom(moveTo);
    } else {
      setMoveMessage('Não deu para mover. Confira as ligas escolhidas e tente de novo.');
    }
  };

  return (
    <div className="tab-panel">
      <div className="tab-topbar">
        <LeagueSelect leagues={leagues} value={league} onChange={setLeague} hint={LEAGUE_HINT} currentLeague={current} />
        <select
          className="language-select"
          aria-label={t('Idioma', 'Language')}
          value={getLanguage()}
          onChange={(e) => setLanguage(e.target.value)}
        >
          <option value="pt">🇧🇷 Português</option>
          <option value="en">🇺🇸 English</option>
        </select>
      </div>
      <div className="placeholder">
        <label>
          {t('Nome do personagem padrão:', 'Default character name:')}
          <input
            type="text"
            value={char}
            onChange={(e) => { setChar(e.target.value); localStorage.setItem('poe_char', e.target.value); }}
          />
        </label>
        <br /><br />
        <button className="btn-add" onClick={exportCsv} disabled={!leagueCurrencies.length}>{t('Exportar planilha da liga', 'Export league spreadsheet')} {leagueDisplayName(league)} (CSV)</button>
        <button className="btn-delete" style={{ marginLeft: 10 }} onClick={clear} disabled={!leagueCurrencies.length}>{t('Limpar dados da liga', 'Clear league data')} {leagueDisplayName(league)}</button>
        <div className="settings-move-league">
          <h3>{t('Mover dados de uma liga para outra', 'Move data from one league to another')}</h3>
          <p>{t('Use se você leu o baú na liga errada: as leituras, o histórico e o equipamento passam para a liga certa.', 'Use this if you read the stash in the wrong league: readings, history and gear move to the right league.')}</p>
          <div className="settings-move-row">
            <label>
              {t('De:', 'From:')}
              <select value={moveFrom} onChange={(e) => { setMoveFrom(e.target.value); setMoveMessage(''); }} aria-label={t('Liga de origem', 'Source league')}>
                {moveOptions.map((l) => (
                  <option key={l} value={l}>{leagueDisplayName(l)}</option>
                ))}
              </select>
            </label>
            <label>
              {t('Para:', 'To:')}
              <select value={moveTo} onChange={(e) => { setMoveTo(e.target.value); setMoveMessage(''); }} aria-label={t('Liga de destino', 'Target league')}>
                {moveOptions.map((l) => (
                  <option key={l} value={l}>{leagueDisplayName(l)}</option>
                ))}
              </select>
            </label>
            <button className="btn-add" onClick={moveLeague} disabled={moveDisabled}>{t('Mover dados', 'Move data')}</button>
          </div>
          {sameLeague
            ? <p className="note">Escolha ligas diferentes: a origem e o destino estão iguais.</p>
            : fromCount.total === 0
              ? <p className="note">Não há dados em {leagueDisplayName(moveFrom)} para mover.</p>
              : <p className="note">Em {leagueDisplayName(moveFrom)}: {fromCount.snapshots} leitura(s) do baú, {fromCount.records} registro(s) e {fromCount.gearItems} peça(s) de equipamento.</p>}
          {moveMessage && <p className="note">{moveMessage}</p>}
        </div>
        <div className="settings-move-league">
          <h3>{t('Reconhecer build baixada', 'Detect downloaded build')}</h3>
          <p>{t('Se você ligar, o app fica de olho na sua pasta Downloads só para reconhecer arquivo de build recém-baixado do guia (.build ou .zip de build) e te avisar com um clique para importar. Ele não lê nenhum outro arquivo, não importa nada sozinho e você pode desligar quando quiser.', 'If you turn this on, the app watches your Downloads folder only to spot a build file you just downloaded from a guide (.build or build .zip) and offers one-click import. It reads no other files, imports nothing on its own, and you can turn it off anytime.')}</p>
          <label>
            <input
              type="checkbox"
              checked={watchDownloads}
              onChange={(e) => toggleWatchDownloads(e.target.checked)}
            />
            {' '}{t('Avisar quando eu baixar uma build', 'Tell me when I download a build')}
          </label>
        </div>
        <div className="settings-move-league">
          <h3>{t('Atualização do app', 'App update')}</h3>
          <p>{t('Ao abrir, o app instalado procura versão nova sozinho e avisa com um pop-up — nada baixa nem instala sem você clicar. Seu baú, seu lucro e suas configurações ficam como estão.', 'When it opens, the installed app checks for a new version on its own and shows a pop-up — nothing downloads or installs without your click. Your stash, profit and settings stay as they are.')}</p>
          <button className="btn-add" onClick={checkUpdate} disabled={checkingUpdate}>
            {checkingUpdate ? t('Procurando…', 'Checking…') : t('Procurar atualização', 'Check for updates')}
          </button>
          {updateMessage && <p className="note">{updateMessage}</p>}
        </div>
        <p className="note">Para o app ficar leve: arquivos baixados da internet (árvore, imagens, catálogo) que ficarem mais de 3 dias sem uso são apagados ao abrir o app — se você voltar a consultar, baixa de novo. As abas Builds e Meu equipamento começam limpas a cada abertura, sem histórico: é só colar o link/código ou procurar a build de novo. Seu baú, seu lucro e suas marcações do Guia da Campanha ficam salvos.</p>
        <p className="note">Os dados ficam salvos em: <code>%APPDATA%/poe-currency-tracker/poe-currencies.json</code></p>
        <p className="note">{copyrightText()}</p>
      </div>
    </div>
  );
}

// Copyright do autor: rodape global discreto, visivel em todas as
// abas e sem botao de ocultar — acompanha o app onde ele for
// compartilhado. Nao confundir com a atribuicao de terceiros
// (GGG/RePoE/autores), que continua no botao Fontes.
export function copyrightText(year = new Date().getFullYear()) {
  return `© ${year} SimionatoH — Central do Exilado. ${t('Todos os direitos reservados.', 'All rights reserved.')}`;
}

export function AppFooter() {
  return <footer className="app-footer">{copyrightText()}</footer>;
}

// Ícones do Baú: mesmo esquema dos controles da árvore de passivas —
// SVG inline, só o ícone na tela e a descrição no tooltip ao passar o
// mouse (ou focar pelo teclado). Cada um abre/fecha um painel escondido.
const STASH_ICONS = {
  historico: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  leituras: (<><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /></>),
  ajuste: (<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" /></>),
  ajuda: (<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.3A2.6 2.6 0 1 1 12 12.6V14" /><path d="M12 17.2h.01" /></>),
};

// Instrucao do F7: visivel na primeira vez, ocultavel pelo botao na
// propria faixa. A escolha persiste (localStorage) e o icone "?" da
// barra do topo reabre a faixa para quem ocultou sem querer.
export const STASH_HELP_HIDDEN_KEY = 'central_bau_instrucao_oculta';
export function loadStashHelpHidden(storage) {
  try { return !!(storage && storage.getItem(STASH_HELP_HIDDEN_KEY) === '1'); } catch (e) { return false; }
}
export function saveStashHelpHidden(storage, hidden) {
  try {
    if (!storage) return;
    if (hidden) storage.setItem(STASH_HELP_HIDDEN_KEY, '1');
    else storage.removeItem(STASH_HELP_HIDDEN_KEY);
  } catch (e) { /* sem persistir */ }
}

function StashToolButton({ icon, label, tooltip, pressed, onClick }) {
  return (
    <button
      type="button"
      className="build-tree-tool"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {STASH_ICONS[icon]}
      </svg>
      <span className="build-tree-tool-tip" role="tooltip">{tooltip}</span>
    </button>
  );
}

// Aba Baú: a tabela da última leitura fica SEMPRE visível para consulta
// (moeda, quantidade, leitura anterior e variação, com busca e
// ordenação). Leitura limpa salva sozinha — nada de confirmar, aceitar
// ou negar. Erro só aparece quando há erro: leitura duvidosa mostra um
// aviso acima da tabela e fica editável nela, com um único botão de
// salvar a revisão.
export function StashTab({ stashState, league, leagues, onLeagueChange, message, capturing, onCapture, onConfirmReading, onSaveCalibration, onUndoLast, currencies, onAdd, onDelete, currentLeague }) {
  const view = latestReadingView(stashState, league);
  const leagueSnapshots = stashState.snapshots.filter((snap) => snap.league === league);
  const [edited, setEdited] = useState({});
  const [sortOrder, setSortOrder] = useState('desc'); // maior quantidade primeiro
  const [search, setSearch] = useState('');
  const cal = stashState.calibration || { dx: 0, dy: 0, scale: 1 };
  const [calForm, setCalForm] = useState(cal);
  // Painel escondido aberto: null (tela limpa), 'historico',
  // 'leituras' ou 'ajuste'. Só um por vez, clicar de novo fecha e
  // Esc fecha. Não persiste: reabrir o app volta para a tela limpa.
  const [panel, setPanel] = useState(null);
  const [helpHidden, setHelpHidden] = useState(() => loadStashHelpHidden(typeof localStorage !== 'undefined' ? localStorage : null));
  const setHelp = (hidden) => {
    setHelpHidden(hidden);
    saveStashHelpHidden(typeof localStorage !== 'undefined' ? localStorage : null, hidden);
  };
  const togglePanel = (name) => setPanel((cur) => (cur === name ? null : name));
  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setPanel(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel]);

  useEffect(() => {
    if (view && view.editable) {
      const counts = {};
      view.rows.forEach((row) => { counts[row.name] = row.count; });
      setEdited(counts);
    }
  }, [view && view.editable, view && view.timestamp]);

  useEffect(() => { setCalForm(cal); }, [cal.dx, cal.dy, cal.scale]);

  const rows = view
    ? sortEntriesByValue(
      view.rows
        .filter((row) => matchesSearch(row.name, search))
        .map((row) => [row.name, view.editable ? (edited[row.name] ?? row.count) : row.count, row]),
      sortOrder,
    ).map(([, , row]) => row)
    : [];

  return (
    <div className="tab-panel">
      <div className="stash-topbar">
        <LeagueSelect leagues={leagues} value={league} onChange={onLeagueChange} hint={LEAGUE_HINT} currentLeague={currentLeague} />
        <button className="btn-add stash-top-btn" onClick={onCapture} disabled={capturing}>
          {capturing ? 'Lendo o baú...' : 'Ler o baú agora'}
        </button>
        <button
          className="btn-cancel stash-top-btn"
          onClick={onUndoLast}
          disabled={capturing || leagueSnapshots.length === 0}
          title={leagueSnapshots.length === 0
            ? 'Ainda não há leitura salva nesta liga para desfazer'
            : 'Apaga a leitura mais recente desta liga (pede confirmação)'}
        >
          Desfazer última leitura
        </button>
        <div className="stash-tools" role="toolbar" aria-label="Painéis do baú">
          <StashToolButton
            icon="ajuda" label="Como ler o baú"
            tooltip={helpHidden ? 'Como ler o baú — mostrar a instrução do F7' : 'Como ler o baú — ocultar a instrução do F7'}
            pressed={!helpHidden} onClick={() => setHelp(!helpHidden)}
          />
          <StashToolButton
            icon="historico" label="Histórico"
            tooltip="Histórico — registros e movimentações das moedas"
            pressed={panel === 'historico'} onClick={() => togglePanel('historico')}
          />
          <StashToolButton
            icon="leituras" label="Leituras salvas"
            tooltip="Leituras salvas — leituras anteriores do baú"
            pressed={panel === 'leituras'} onClick={() => togglePanel('leituras')}
          />
          <StashToolButton
            icon="ajuste" label="Ajuste fino"
            tooltip="Ajuste fino — só se a leitura vier errada"
            pressed={panel === 'ajuste'} onClick={() => togglePanel('ajuste')}
          />
        </div>
      </div>
      {panel === 'historico' && (
        <div className="summary stash-panel">
          <CurrencyHistoryPanel currencies={currencies} league={league} onAdd={onAdd} onDelete={onDelete} />
        </div>
      )}
      {panel === 'leituras' && (
        <div className="summary stash-panel">
          <h3>Leituras salvas — {leagueDisplayName(league)}</h3>
          {leagueSnapshots.length > 0 ? (
            <>
              <ul>
                {leagueSnapshots.slice(-8).reverse().map((snap) => (
                  <li key={snap.id}>
                    {new Date(snap.timestamp).toLocaleString('pt-BR')} · {leagueDisplayName(snap.league)} ·{' '}
                    {fmt(Object.values(snap.counts).reduce((a, b) => a + b, 0))} itens contados
                  </li>
                ))}
              </ul>
              <button className="btn-cancel" onClick={onUndoLast} disabled={capturing}>
                Desfazer última leitura
              </button>
            </>
          ) : (
            <p className="note">Ainda não há leitura salva nesta liga. Abra o baú no jogo na aba de moedas e aperte F7: a primeira leitura vira a base e aparece aqui.</p>
          )}
        </div>
      )}
      {panel === 'ajuste' && (
        <div className="summary stash-panel">
          <h3>Ajuste fino da leitura (opcional)</h3>
          <p className="note">A posição e a escala do baú são detectadas automaticamente a cada leitura, em qualquer resolução — normalmente não precisa mexer aqui. Só use se os números vierem sistematicamente deslocados: dx/dy em pixels da referência 1920×1080 e escala como multiplicador sobre a detecção. O padrão é dx 0, dy 0, escala 1. Alterações salvam sozinhas ao sair do campo.</p>
          <div className="stash-calibration">
            <label>dx <input type="number" value={calForm.dx} onChange={(e) => setCalForm({ ...calForm, dx: parseInt(e.target.value) || 0 })} onBlur={() => onSaveCalibration(calForm)} /></label>
            <label>dy <input type="number" value={calForm.dy} onChange={(e) => setCalForm({ ...calForm, dy: parseInt(e.target.value) || 0 })} onBlur={() => onSaveCalibration(calForm)} /></label>
            <label>escala <input type="number" step="0.01" min="0.5" max="2" value={calForm.scale} onChange={(e) => setCalForm({ ...calForm, scale: parseFloat(e.target.value) || 1 })} onBlur={() => onSaveCalibration(calForm)} /></label>
          </div>
        </div>
      )}
      {!helpHidden && (
        <div className="info stash-help">
          <div className="stash-help-text">
            <p>Abra o baú no jogo, na aba de moedas, e aperte <b>F7</b> (ou o botão Ler o baú agora, com o jogo em foco no monitor do cursor).</p>
            <p>O app tira <b>um</b> print, detecta sozinho onde o baú está na tela (qualquer resolução), lê os números e descarta a imagem na hora — nada é salvo em disco. A leitura <b>salva sozinha</b> e a tabela abaixo é só para você consultar as informações do seu baú.</p>
          </div>
          <button type="button" className="btn-cancel stash-help-hide" onClick={() => setHelp(true)}>
            Ocultar
          </button>
        </div>
      )}

      {message && <p className="stash-message">{message}</p>}

      {view ? (
        <div className="summary">
          {view.editable && (
            <p className="stash-error" role="alert">
              <b>Erro na leitura:</b>{' '}
              {view.reviewReasons.length > 0
                ? view.reviewReasons.map((r) => REVIEW_REASON_LABELS[r] || r).join('; ') + '.'
                : 'a leitura veio duvidosa.'}
              {' '}Corrija os valores destacados em azul na tabela e salve a revisão, ou leia de novo com F7.
            </p>
          )}
          <div className="tab-header">
            <input
              type="text"
              placeholder="Pesquisar moeda pelo nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="search-input"
            />
            <button className="btn-add" onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}>
              Quantidade: {sortOrder === 'desc' ? 'maior → menor' : 'menor → maior'}
            </button>
          </div>
          <table className="currency-table">
            <thead>
              <tr>
                <th>Moeda</th>
                <th>Quantidade atual</th>
                <th>Leitura anterior</th>
                <th>Variação</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const count = view.editable ? (edited[row.name] ?? row.count) : row.count;
                const delta = row.previous == null ? null : count - row.previous;
                return (
                  <tr key={row.name} className={row.status === 'ilegível' ? 'stash-unread' : ''}>
                    <td title={row.name}>{tr(row.name)}</td>
                    <td>
                      {view.editable ? (
                        <input
                          type="number" min="0" className="stash-count-input"
                          value={count}
                          onChange={(e) => setEdited({ ...edited, [row.name]: Math.max(0, parseInt(e.target.value) || 0) })}
                        />
                      ) : fmt(count)}
                    </td>
                    <td>{row.previous == null ? '—' : fmt(row.previous)}</td>
                    <td>{delta == null ? 'base' : (delta > 0 ? '+' + fmt(delta) : fmt(delta))}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan="4">Nenhuma moeda bate com a pesquisa.</td></tr>
              )}
            </tbody>
          </table>
          {view.editable && (
            <div className="modal-actions" style={{ marginTop: 12 }}>
              <button className="btn-save" onClick={() => onConfirmReading(edited)}>Salvar leitura revisada</button>
            </div>
          )}
        </div>
      ) : (
        <div className="summary">
          <p className="note">Ainda não há leitura nesta liga. Abra o baú no jogo na aba de moedas e aperte F7: a leitura salva nesta liga ({leagueDisplayName(league)}) e a tabela completa das moedas aparece aqui. Leituras de outras ligas ficam guardadas nelas — troque no seletor acima para ver.</p>
        </div>
      )}
      {view && (
        <p className="note last-reading-footer">
          {view.editable ? 'Leitura aguardando revisão em ' : 'Última leitura em '}
          {leagueDisplayName(league)}: {new Date(view.timestamp).toLocaleString('pt-BR')}
        </p>
      )}
    </div>
  );
}

// Barreira de erro das abas: um erro de renderizacao numa aba mostra uma
// mensagem com saida (tentar de novo / recarregar) em vez de derrubar o
// app inteiro numa tela preta. A chave por aba reseta ao trocar de aba.
class TabErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    // So console local, nada sai da maquina.
    console.error('Erro ao mostrar a aba:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="tab-panel">
        <div className="tab-error" role="alert">
          <h2>Algo deu errado nesta tela</h2>
          <p>
            O app continua aberto — o erro ficou só nesta aba. Tente de novo;
            se continuar, recarregue o app. Seus dados salvos não foram apagados.
          </p>
          <div className="tab-error-actions">
            <button
              type="button"
              className="btn-add"
              onClick={() => this.setState({ error: null })}
            >
              Tentar de novo
            </button>
            <button
              type="button"
              className="btn-cancel"
              onClick={() => window.location.reload()}
            >
              Recarregar o app
            </button>
          </div>
        </div>
      </div>
    );
  }
}

// Reset ao abrir: Builds e Meu equipamento comecam zerados, sem
// historico. O estado guardado dessas duas abas por versoes
// anteriores sai na abertura e nunca ressuscita. Bau, lucro,
// checklist da campanha, liga, idioma e configuracoes nunca sao
// tocados aqui. Silencioso, sem banner.
export function resetSessionTabs(storage) {
  purgeSessionOnlyStorage(storage);
}

export default function App() {
  // Idioma: portugues por padrao; troca na combo de Configuracoes
  // remonta as telas na hora, sem reiniciar e sem perder dados.
  const [lang, setLang] = useState(getLanguage());
  useEffect(() => {
    const onLang = () => setLang(getLanguage());
    window.addEventListener(LANGUAGE_EVENT, onLang);
    return () => window.removeEventListener(LANGUAGE_EVENT, onLang);
  }, []);
  const [currencies, setCurrencies] = useState([]);
  const [tab, setTab] = useState('dashboard');
  // Build recem-baixada detectada (vigia de Downloads, so se a pessoa
  // ligou em Configuracoes): fica esperando um clique, nunca importa
  // sozinha por cima do que ela esta vendo.
  const [pendingBuildDownload, setPendingBuildDownload] = useState(null);
  useEffect(() => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (!api) return undefined;
    let enabled = false;
    try { enabled = localStorage.getItem(DOWNLOADS_WATCH_KEY) === '1'; } catch (e) { enabled = false; }
    if (enabled && typeof api.setDownloadsWatch === 'function') api.setDownloadsWatch(true);
    if (typeof api.onBuildDownload !== 'function') return undefined;
    return api.onBuildDownload((file) => {
      if (file && file.name && file.data) setPendingBuildDownload(file);
    });
  }, []);
  // Atualizacao automatica: o processo principal avisa quando acha
  // versao nova (verificacao da abertura ou botao em Configuracoes).
  // O pop-up espera o clique; "Depois" esconde nesta sessao, mas uma
  // procura manual nova mostra de novo.
  const [updateState, setUpdateState] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  useEffect(() => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (!api || typeof api.onUpdateStatus !== 'function') return undefined;
    return api.onUpdateStatus((state) => {
      if (!state) return;
      if (state.status === 'available' || state.status === 'downloading' || state.status === 'downloaded') {
        setUpdateState(state);
        if (state.status !== 'downloading') setUpdateDismissed(false);
      } else if (state.status === 'uptodate' || state.status === 'error') {
        // Resposta da procura manual fica em Configuracoes; aqui nao
        // aparece nada (silencio na abertura, como combinado).
        setUpdateState((cur) => (cur && cur.status === 'downloading' ? cur : null));
      }
    });
  }, []);
  const startUpdateDownload = () => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (api && typeof api.downloadUpdate === 'function') api.downloadUpdate();
  };
  const restartToUpdate = () => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (api && typeof api.restartToUpdate === 'function') api.restartToUpdate();
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [newType, setNewType] = useState('Chaos Orb');
  const [newAmount, setNewAmount] = useState('1');
  // Liga ativa única do app: vale para Visão Geral, Baú (e o histórico dele),
  // Configurações, leitura F7 e verificador de preço. O app sempre
  // abre na liga atual: comeca na ultima liga atual conhecida (ou no
  // fallback embutido) e a validacao online da abertura confirma ou
  // atualiza. Consultar Standard/outra liga vale so para a sessao.
  const [currentLeague, setCurrentLeague] = useState(
    () => loadKnownCurrentLeague(localStorage) || CURRENT_LEAGUE,
  );
  const [activeLeague, setActiveLeagueState] = useState(
    () => loadKnownCurrentLeague(localStorage) || CURRENT_LEAGUE,
  );
  const activeLeagueRef = useRef(activeLeague);
  // Troca manual na sessao: a validacao de abertura (assincrona) nao
  // pode sobrescrever a liga que a pessoa escolheu na combo.
  const manualLeagueRef = useRef(false);
  const setActiveLeague = (league) => {
    activeLeagueRef.current = league;
    setActiveLeagueState(league);
  };
  // Aviso de virada de liga aguardando decisao da pessoa (ou null).
  const [leagueNotice, setLeagueNotice] = useState(null);
  const [stashState, setStashState] = useState({ snapshots: [], pendingReading: null, lastReading: null, calibration: { dx: 0, dy: 0, scale: 1 }, league: 'Standard' });
  const [stashMessage, setStashMessage] = useState('');
  const [stashCapturing, setStashCapturing] = useState(false);
  const [newChar, setNewChar] = useState(localStorage.getItem('poe_char') || '');
  // Meu equipamento por liga (aba Meu equipamento): pecas capturadas
  // com F8/coladas/importadas, separadas por liga ativa. So da
  // sessao: abre vazio a cada abertura do app, sem historico — e a
  // abertura apaga o estado guardado das abas Builds/Meu equipamento
  // por versoes anteriores.
  const [myGearAll, setMyGearAll] = useState(() => {
    resetSessionTabs(localStorage);
    return {};
  });
  const [gearMessage, setGearMessage] = useState('');
  // Captura aguardando confirmacao: setup vinculado a personagem
  // importado nao e substituido sem o sim no pop-up da janela.
  const [pendingGearCapture, setPendingGearCapture] = useState(null);
  // Catalogo de imagens pre-carregado na abertura: o F8 resolve o
  // icone na hora da captura, sem depender de abrir a aba antes.
  const gearCatalogRef = useRef(null);
  const gearCatalogPromiseRef = useRef(null);
  const ensureGearCatalog = useCallback(() => {
    if (gearCatalogRef.current) return Promise.resolve(gearCatalogRef.current);
    if (!gearCatalogPromiseRef.current) {
      gearCatalogPromiseRef.current = fetchGearCatalog()
        .then((catalog) => {
          gearCatalogRef.current = catalog;
          if (catalog?.items) {
            setKnownBases([...Object.keys(catalog.items), ...Object.values(ITEM_NAMES_PT)]);
          }
          return catalog;
        })
        .catch(() => { gearCatalogPromiseRef.current = null; return null; });
    }
    return gearCatalogPromiseRef.current;
  }, []);
  useEffect(() => { ensureGearCatalog(); }, [ensureGearCatalog]);

  useEffect(() => {
    validateCurrentLeagueOnStartup().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Abertura: carrega os dados e valida a liga atual de verdade no
  // endpoint publico da GGG (via Electron, com cache e timeout).
  // Online: abre na liga validada; se ela trocou desde a ultima
  // abertura, mostra o aviso discreto de virada (mover para Standard
  // so com confirmacao). Offline/erro: abre na ultima liga atual
  // conhecida e nenhum dado e tocado.
  const validateCurrentLeagueOnStartup = async () => {
    const { state, currencies: current } = await loadAndMigrate();
    let result = null;
    try {
      result = window.electronAPI.getCurrentLeague
        ? await window.electronAPI.getCurrentLeague() : null;
    } catch (e) { result = null; }
    const known = loadKnownCurrentLeague(localStorage);
    if (!result || result.source !== 'online' || !result.league) {
      // Cache de uma validacao anterior ainda informa a liga atual
      // para a combo/abertura, mas sem aviso nem mexida em dados.
      if (result && result.league) {
        setCurrentLeague(result.league);
        if (manualLeagueRef.current) return;
        setActiveLeague(result.league);
        localStorage.setItem('poe_league', result.league);
        await persistStash({ ...state, league: result.league });
      }
      return;
    }
    const plan = planLeagueStartup({ validatedLeague: result.league, lastKnownLeague: known });
    setCurrentLeague(plan.currentLeague);
    if (manualLeagueRef.current) {
      localStorage.setItem(KNOWN_CURRENT_LEAGUE_KEY, plan.currentLeague);
      return;
    }
    setActiveLeague(plan.openLeague);
    localStorage.setItem('poe_league', plan.openLeague);
    await persistStash({ ...state, league: plan.openLeague });
    if (plan.isTurnover) {
      setLeagueNotice({
        endedLeague: plan.endedLeague,
        newLeague: plan.newLeague,
        plan: leagueTurnoverPlan(
          { stashState: state, currencies: current, myGear: myGearAll },
          plan.endedLeague,
        ),
      });
    } else {
      localStorage.setItem(KNOWN_CURRENT_LEAGUE_KEY, plan.currentLeague);
    }
  };

  // Virada confirmada: dados da liga encerrada vao para Standard
  // (substituindo o historico antigo), liga ativa = nova liga.
  const confirmLeagueTurnover = async () => {
    if (!leagueNotice) return;
    const { state, currencies: current } = await loadAndMigrate();
    const result = applyLeagueTurnover(
      { stashState: state, currencies: current, myGear: myGearAll },
      leagueNotice.endedLeague,
      leagueNotice.newLeague,
    );
    setCurrencies(result.currencies);
    await window.electronAPI.writeCurrencies(result.currencies);
    persistMyGear(result.myGear);
    setActiveLeague(result.activeLeague);
    localStorage.setItem('poe_league', result.activeLeague);
    localStorage.setItem(KNOWN_CURRENT_LEAGUE_KEY, leagueNotice.newLeague);
    setLeagueNotice(null);
    await persistStash(result.stashState);
    setStashMessage('Pronto: as leituras de ' + leagueDisplayName(leagueNotice.endedLeague)
      + ' agora estão na liga Padrão, e a liga ativa é ' + leagueDisplayName(leagueNotice.newLeague) + '.');
  };

  // Manter como esta: nada move nem apaga; os dados da liga antiga
  // continuam na combo. Registra a liga nova para nao repetir o aviso.
  const keepLeagueTurnover = () => {
    if (!leagueNotice) return;
    localStorage.setItem(KNOWN_CURRENT_LEAGUE_KEY, leagueNotice.newLeague);
    setLeagueNotice(null);
  };

  useEffect(() => {
    const unsub = window.electronAPI.onAddCurrency(() => {
      setModalOpen(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = window.electronAPI.onStashCaptureResult(async (result) => {
      if (result && result.ok) {
        await applyCaptureResult(result);
      } else {
        setTab('stash');
        setStashMessage((result && result.error) || 'A leitura do baú falhou.');
      }
    });
    return unsub;
  }, []);

  // So sessao: nada do Meu equipamento vai para o disco.
  const persistMyGear = (next) => {
    setMyGearAll(next);
  };

  // Encaixa peca capturada (F8) ou colada no slot certo da liga ativa
  // e devolve o recado simples ("Elmo salvo: ..."). Se o setup atual
  // esta vinculado a um personagem importado, nada e substituido:
  // a captura fica pendente e o pop-up na janela pede confirmacao.
  const saveParsedGear = (parsed, options = {}) => {
    const result = saveCapturedItem(myGearAll, activeLeague, parsed,
      new Date().toISOString(), options);
    if (result.needsConfirmation) {
      setPendingGearCapture({ parsed, league: activeLeague });
      setTab('items');
      const who = characterLabel(leagueGear(myGearAll, activeLeague));
      const msg = `Nada foi substituído: o equipamento atual é de ${who}. `
        + 'Confirme no pop-up do Central do Exilado se quer trocar a configuração atual.';
      setGearMessage(msg);
      return msg;
    }
    const { state: next, slotId, replaced } = result;
    if (!slotId) return 'Não consegui encaixar essa peça num slot.';
    persistMyGear(next);
    const label = slotId === 'jewel' ? 'Joia' : (SLOT_LABELS[slotId] || slotId);
    const msg = `${label} salvo: ${parsed.item.name} (liga ${leagueDisplayName(activeLeague)})`
      + (replaced ? ` — substituiu ${replaced.name}.` : '.');
    setGearMessage(msg);
    return msg;
  };

  const confirmPendingGearCapture = () => {
    if (!pendingGearCapture) return;
    const { parsed } = pendingGearCapture;
    setPendingGearCapture(null);
    saveParsedGear(parsed, { replaceSetup: true });
  };

  const cancelPendingGearCapture = () => {
    setPendingGearCapture(null);
    setGearMessage('Captura cancelada: a configuração atual continua como estava.');
  };

  // F8 no jogo: o Electron manda o texto do item sob o mouse. Antes
  // de salvar, garante o catalogo (baixa se ainda nao baixou) e ja
  // resolve o icone da peca — ela nasce com imagem no slot. O recado
  // volta para o overlay; se precisar de confirmacao, o overlay
  // avisa e o pop-up espera na janela do app.
  useEffect(() => {
    if (!window.electronAPI.onGearCapture) return undefined;
    const unsub = window.electronAPI.onGearCapture(async (texto) => {
      const catalog = await ensureGearCatalog();
      const parsed = parseGameItemText(texto, getKnownBases());
      if (parsed.ok && catalog) {
        const iconPath = itemIconPath(parsed.item, catalog);
        if (iconPath) parsed.item = { ...parsed.item, iconPath };
      }
      const msg = parsed.ok ? saveParsedGear(parsed) : parsed.error;
      if (window.electronAPI.gearCaptureFeedback) {
        window.electronAPI.gearCaptureFeedback([msg]).catch(() => {});
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLeague, myGearAll]);

  const handleAdd = async () => {
    const entry = {
      id: Date.now().toString() + Math.random().toString(36).slice(2),
      type: newType,
      amount: parseInt(newAmount) || 1,
      timestamp: new Date().toISOString(),
      league: activeLeague,
      char: newChar,
    };
    localStorage.setItem('poe_league', activeLeague);
    localStorage.setItem('poe_char', newChar);

    const next = [...currencies, entry];
    setCurrencies(next);
    await window.electronAPI.writeCurrencies(next);
    setModalOpen(false);
    setNewAmount('1');
  };

  const handleDelete = async (id) => {
    const next = currencies.filter((c) => c.id !== id);
    setCurrencies(next);
    await window.electronAPI.writeCurrencies(next);
  };

  const handleClear = async () => {
    // Limpa só os registros da liga ativa; os de outras ligas ficam.
    const next = currencies.filter((c) => (c.league || 'Standard') !== activeLeague);
    setCurrencies(next);
    await window.electronAPI.writeCurrencies(next);
  };

  // Mover dados entre ligas (Configuracoes): relabel/mescla tudo da
  // origem no destino e a liga ativa vira o destino. Manual, com
  // confirmacao na tela; nunca acontece sozinho.
  const handleMoveLeague = async (from, to) => {
    const { state, currencies: current } = await loadAndMigrate();
    const result = moveLeagueData(
      { stashState: state, currencies: current, myGear: myGearAll }, from, to,
    );
    if (!result.ok) return result;
    setCurrencies(result.currencies);
    await window.electronAPI.writeCurrencies(result.currencies);
    persistMyGear(result.myGear);
    setActiveLeague(result.activeLeague);
    localStorage.setItem('poe_league', result.activeLeague);
    setStashMessage('');
    await persistStash(result.stashState);
    return result;
  };

  const persistStash = async (next) => {
    setStashState(next);
    await window.electronAPI.writeStashState(next);
  };

  // Trocar a liga em qualquer tela troca no app inteiro e grava no
  // estado do baú, para o F7 (que lê de lá) salvar na liga certa.
  const changeLeague = async (rawLeague) => {
    const league = normalizeLeagueName(rawLeague);
    if (!league || league === activeLeague) return;
    manualLeagueRef.current = true;
    setActiveLeague(league);
    localStorage.setItem('poe_league', league);
    setStashMessage('');
    const { state } = await loadAndMigrate();
    await persistStash({ ...state, league });
  };

  // Carrega moedas + estado do bau migrando a fila legada de
  // lancamentos pendentes (aprovar/rejeitar nao existe mais): os
  // lancamentos antigos sao aplicados sozinhos como registros e a
  // fila some, sem perder dado. Retorna { state, currencies } ja
  // persistidos quando houve migracao.
  const loadAndMigrate = async () => {
    const [data, rawState] = await Promise.all([
      window.electronAPI.readCurrencies(),
      window.electronAPI.readStashState(),
    ]);
    // Nomes antigos de liga (com sigla) viram o nome por extenso em
    // tudo que ja estava salvo, sem perder leitura nem registro.
    const current = (data || []).map((c) => (c && c.league
      ? { ...c, league: normalizeLeagueName(c.league) } : c));
    const leagueMigrated = current.some((c, i) => c !== (data || [])[i]);
    const migrated = migrateLegacyPendingEntries(rawState, current);
    migrated.state = {
      ...migrated.state,
      league: normalizeLeagueName(migrated.state.league),
      snapshots: (migrated.state.snapshots || []).map((snap) => (
        snap && snap.league ? { ...snap, league: normalizeLeagueName(snap.league) } : snap)),
      pendingReading: migrated.state.pendingReading
        ? { ...migrated.state.pendingReading, league: normalizeLeagueName(migrated.state.pendingReading.league) }
        : migrated.state.pendingReading,
    };
    let nextCurrencies = current;
    if (migrated.records.length) {
      nextCurrencies = [...current, ...migrated.records];
      await window.electronAPI.writeCurrencies(nextCurrencies);
    }
    setCurrencies(nextCurrencies);
    // Liga ativa da sessao manda (na abertura, a liga atual; depois,
    // a que a pessoa trocar na combo). O estado e regravado com ela
    // para F7/Alt+E nunca salvarem numa liga velha.
    const league = activeLeagueRef.current || migrated.state.league || CURRENT_LEAGUE;
    localStorage.setItem('poe_league', league);
    if (league !== activeLeague) setActiveLeague(league);
    const state = { ...migrated.state, league };
    if (migrated.migrated > 0 || leagueMigrated || state.league !== migrated.state.league
      || (rawState && ('pendingEntries' in rawState || 'autoSaveReading' in rawState))) {
      if (leagueMigrated && !migrated.records.length) {
        await window.electronAPI.writeCurrencies(current);
      }
      await persistStash(state);
    } else {
      setStashState(state);
    }
    return { state, currencies: nextCurrencies };
  };

  // Aplica uma leitura recem-capturada: limpa salva direto (snapshot +
  // lancamentos ja aplicados como registros de moeda), sem confirmar
  // nada; duvidosa fica editavel na tabela para revisao. Nos dois
  // casos a interface cai na aba Bau, com a tabela completa da leitura.
  const applyCaptureResult = async (result) => {
    const { state: fresh } = await loadAndMigrate();
    const applied = applyReading(fresh, result.reading);
    await persistStash(applied.state);
    if (applied.entries.length) {
      const current = await window.electronAPI.readCurrencies();
      const records = applied.entries.map((e) => ({
        id: e.id,
        type: e.type,
        amount: e.delta,
        timestamp: e.timestamp,
        league: e.league,
        char: localStorage.getItem('poe_char') || '',
        source: 'bau',
        snapshotId: e.snapshotId,
      }));
      const nextCurrencies = [...(current || []), ...records];
      setCurrencies(nextCurrencies);
      await window.electronAPI.writeCurrencies(nextCurrencies);
    }
    if (applied.outcome === 'pending') {
      setTab('stash');
      const reasons = applied.assessment.reasons
        .map((r) => REVIEW_REASON_LABELS[r] || r).join('; ');
      setStashMessage('Leitura não salva automaticamente: ' + reasons + '. Confira na tabela e salve a revisão, ou leia de novo com F7.');
    } else if (applied.outcome === 'base') {
      setTab('stash');
      setStashMessage('Leitura salva como base da liga ' + leagueDisplayName(result.reading.league) + '. A próxima leitura já mostra a variação.');
    } else if (applied.outcome === 'unchanged') {
      setTab('stash');
      setStashMessage('Leitura feita: sem variação desde a última leitura. Nada foi duplicado.');
    } else {
      setTab('stash');
      setStashMessage('Leitura salva: ' + formatDiffSummary(applied.diff) + ' desde a última leitura.');
    }
    return applied;
  };

  const handleCaptureStash = async () => {
    setStashCapturing(true);
    setStashMessage('');
    try {
      const result = await window.electronAPI.captureStash(activeLeague);
      if (result && result.ok) {
        await applyCaptureResult(result);
      } else {
        setStashMessage((result && result.error) || 'A leitura do baú falhou.');
      }
    } finally {
      setStashCapturing(false);
    }
  };

  // Salvar leitura revisada (ou pendente antiga): o usuario conferiu,
  // entao salva e aplica os lancamentos direto, sem fila de aprovacao.
  const handleConfirmReading = async (editedCounts) => {
    const pending = stashState.pendingReading;
    if (!pending) return;
    const applied = applyReading(stashState, pending, {
      confirmed: true,
      editedCounts,
    });
    await persistStash(applied.state);
    if (applied.entries.length) {
      const records = applied.entries.map((e) => ({
        id: e.id,
        type: e.type,
        amount: e.delta,
        timestamp: e.timestamp,
        league: e.league,
        char: newChar,
        source: 'bau',
        snapshotId: e.snapshotId,
      }));
      const nextCurrencies = [...currencies, ...records];
      setCurrencies(nextCurrencies);
      await window.electronAPI.writeCurrencies(nextCurrencies);
    }
    setStashMessage(applied.outcome === 'base'
      ? 'Leitura salva como base da liga ' + leagueDisplayName(pending.league) + '.'
      : applied.outcome === 'unchanged'
        ? 'Leitura salva: sem variação desde a última leitura.'
        : 'Leitura salva: ' + formatDiffSummary(applied.diff) + ' desde a última leitura.');
  };

  const handleUndoLast = async () => {
    const { state: next, removed } = undoLastSnapshot(stashState, activeLeague);
    if (!removed) return;
    const when = new Date(removed.timestamp).toLocaleString('pt-BR');
    if (!window.confirm('Desfazer a última leitura (' + when + ', liga ' + leagueDisplayName(removed.league) + ')? O registro e os lançamentos dela serão removidos.')) return;
    await persistStash(next);
    const nextCurrencies = currencies.filter((c) => c.snapshotId !== removed.id);
    if (nextCurrencies.length !== currencies.length) {
      setCurrencies(nextCurrencies);
      await window.electronAPI.writeCurrencies(nextCurrencies);
    }
    setStashMessage('Leitura de ' + when + ' desfeita. Os números voltaram ao registro anterior.');
  };

  const handleSaveCalibration = async (calibration) => {
    await persistStash({ ...stashState, calibration });
    setStashMessage('Calibração salva. Vale pra próxima leitura.');
  };

  return (
    <div className="app" key={lang}>
      <header className="app-header">
        <div>
          <h1>Central do Exilado</h1>
          <div className="app-subtitle">{t('Companheiro para Path of Exile 2', 'Companion for Path of Exile 2')}</div>
        </div>
        <div className="app-header-side">
          <div className="hotkey-hint">
            <b>Alt + E</b> {t('preço', 'price')} · <b>Alt + Shift + E</b> {t('registrar item', 'log item')} · <b>F7</b> {t('ler o baú', 'read stash')} · <b>F8</b> {t('salvar peça do equipamento', 'save gear piece')}
          </div>
          <button
            type="button"
            className={`build-tree-tool settings-gear ${tab === 'settings' ? 'active' : ''}`}
            aria-label={t('Configurações', 'Settings')}
            aria-current={tab === 'settings' ? 'page' : undefined}
            onClick={() => setTab('settings')}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span className="build-tree-tool-tip" role="tooltip">{t('Configurações', 'Settings')}</span>
          </button>
        </div>
      </header>

      <nav className="tabs">
        <TabButton active={tab === 'dashboard'} label={t('Visão Geral', 'Overview')} description={getLanguage() === 'en' ? TAB_DESCRIPTIONS_EN.dashboard : TAB_DESCRIPTIONS.dashboard} onClick={() => setTab('dashboard')} />
        <TabButton active={tab === 'stash'} label={t('Baú', 'Stash')} description={getLanguage() === 'en' ? TAB_DESCRIPTIONS_EN.stash : TAB_DESCRIPTIONS.stash} onClick={() => setTab('stash')} />
        <TabButton active={tab === 'farm'} label={t('Dicas de Farm', 'Farm Tips')} description={getLanguage() === 'en' ? TAB_DESCRIPTIONS_EN.farm : TAB_DESCRIPTIONS.farm} onClick={() => setTab('farm')} />
        <TabButton active={tab === 'build'} label={t('Builds', 'Builds')} description={getLanguage() === 'en' ? TAB_DESCRIPTIONS_EN.build : TAB_DESCRIPTIONS.build} onClick={() => setTab('build')} />
        <TabButton active={tab === 'items'} label={t('Meu equipamento', 'My Gear')} description={getLanguage() === 'en' ? TAB_DESCRIPTIONS_EN.items : TAB_DESCRIPTIONS.items} onClick={() => setTab('items')} />
        <TabButton active={tab === 'campaign'} label={t('Guia da Campanha', 'Campaign Guide')} description={getLanguage() === 'en' ? TAB_DESCRIPTIONS_EN.campaign : TAB_DESCRIPTIONS.campaign} onClick={() => setTab('campaign')} />
      </nav>

      {updateState && !updateDismissed && (
        <UpdateNotice
          update={updateState}
          onUpdate={startUpdateDownload}
          onRestart={restartToUpdate}
          onLater={() => setUpdateDismissed(true)}
        />
      )}

      {leagueNotice && (
        <LeagueTurnoverNotice
          endedLeague={leagueNotice.endedLeague}
          newLeague={leagueNotice.newLeague}
          plan={leagueNotice.plan}
          onConfirm={confirmLeagueTurnover}
          onKeep={keepLeagueTurnover}
        />
      )}

      {stashMessage && tab !== 'stash' && (
        <p className="stash-message" style={{ margin: '12px 20px 0' }}>{stashMessage}</p>
      )}

      <main className="content">
        <TabErrorBoundary key={tab}>
        {tab === 'dashboard' && <DashboardTab stashState={stashState} league={activeLeague} onLeagueChange={changeLeague} currentLeague={currentLeague} />}
        {tab === 'stash' && (
          <StashTab
            stashState={stashState}
            league={activeLeague}
            leagues={snapshotLeagues(stashState.snapshots)}
            onLeagueChange={changeLeague}
            message={stashMessage}
            capturing={stashCapturing}
            onCapture={handleCaptureStash}
            onConfirmReading={handleConfirmReading}
            onSaveCalibration={handleSaveCalibration}
            onUndoLast={handleUndoLast}
            currencies={currencies}
            currentLeague={currentLeague}
            onAdd={() => setModalOpen(true)}
            onDelete={handleDelete}
          />
        )}
        {pendingBuildDownload && tab !== 'build' && (
          <div className="build-banner build-banner-info" role="status">
            <span>
              Build baixada detectada: <b>{pendingBuildDownload.name}</b>
            </span>
            <button type="button" className="btn-add" onClick={() => setTab('build')}>
              Ver e importar
            </button>
            <button type="button" className="btn-cancel" onClick={() => setPendingBuildDownload(null)}>
              Ignorar
            </button>
          </div>
        )}
        {tab === 'build' && (
          <BuildValidatorTab
            pendingDownload={pendingBuildDownload}
            onConsumePendingDownload={() => setPendingBuildDownload(null)}
          />
        )}
        {tab === 'campaign' && <CampaignGuideTab />}
        {tab === 'farm' && <FarmGuideTab />}
        {tab === 'items' && (
          <MyGearTab
            league={activeLeague}
            leaguePicker={(
              <LeagueSelect
                leagues={snapshotLeagues(stashState.snapshots)}
                value={activeLeague}
                onChange={changeLeague}
                hint="O equipamento fica nesta liga enquanto o app estiver aberto. Troque aqui quando mudar de personagem/liga no jogo."
                currentLeague={currentLeague}
              />
            )}
            gear={leagueGear(myGearAll, activeLeague)}
            message={gearMessage}
            onSaveParsed={saveParsedGear}
            onImportGear={(gear) => {
              persistMyGear({ ...myGearAll, [activeLeague]: gear });
              setGearMessage('Equipamento importado para a liga ' + leagueDisplayName(activeLeague) + '.');
            }}
            onRemoveSlot={(slotId) => persistMyGear(removeGearSlot(myGearAll, activeLeague, slotId))}
            onRemoveJewel={(index) => persistMyGear(removeGearJewel(myGearAll, activeLeague, index))}
            onClear={() => { persistMyGear(clearLeagueGear(myGearAll, activeLeague)); setGearMessage(''); }}
            onSetLevel={(level) => persistMyGear(setGearLevel(myGearAll, activeLeague, level))}
            onSetCharacterName={(name) => persistMyGear(setGearCharacterName(myGearAll, activeLeague, name))}
            pendingCapture={pendingGearCapture?.league === activeLeague ? pendingGearCapture : null}
            onConfirmPendingCapture={confirmPendingGearCapture}
            onCancelPendingCapture={cancelPendingGearCapture}
          />
        )}
        {tab === 'settings' && (
          <SettingsTab
            currencies={currencies}
            league={activeLeague}
            leagues={snapshotLeagues(stashState.snapshots)}
            setLeague={changeLeague}
            char={newChar}
            setChar={setNewChar}
            onClear={handleClear}
            stashState={stashState}
            myGear={myGearAll}
            onMoveLeague={handleMoveLeague}
            currentLeague={currentLeague}
          />
        )}
        </TabErrorBoundary>
      </main>

      <AppFooter />

      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Registrar item</h3>
            <div className="modal-fields">
              <div className="field">
                <label>Moeda</label>
                <select value={newType} onChange={(e) => setNewType(e.target.value)}>
                  {CURRENCIES.map((t) => (
                    <option key={t} value={t}>{tr(t)}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Quantidade</label>
                <input type="number" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} min="1" />
              </div>
              <div className="field">
                <LeagueSelect
                  leagues={snapshotLeagues(stashState.snapshots)}
                  value={activeLeague}
                  onChange={changeLeague}
                  currentLeague={currentLeague}
                />
              </div>
              <div className="field">
                <label>Personagem</label>
                <input type="text" value={newChar} onChange={(e) => setNewChar(e.target.value)} />
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setModalOpen(false)}>Cancelar</button>
              <button className="btn-save" onClick={handleAdd}>Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}