import React, { useState, useEffect, useCallback } from 'react';
import { diffCounts, entriesFromDiff, lastSnapshotFor, matchesSearch, normalizeCounts, sortEntriesByValue } from './stashLogic.mjs';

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

function TabButton({ active, label, onClick }) {
  return (
    <button
      className={`tab-btn ${active ? 'active' : ''}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function DashboardTab({ currencies }) {
  const now = new Date();
  const startOfHour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours());
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const inRange = (from) => currencies.filter(c => new Date(c.timestamp) >= from);

  const totalHour = inRange(startOfHour).reduce((s, c) => s + c.amount, 0);
  const totalDay = inRange(startOfDay).reduce((s, c) => s + c.amount, 0);
  const totalWeek = inRange(startOfWeek).reduce((s, c) => s + c.amount, 0);
  const totalMonth = inRange(startOfMonth).reduce((s, c) => s + c.amount, 0);

  return (
    <div className="tab-panel">
      <h2>Visão Geral</h2>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Última Hora</div>
          <div className="stat-value">{fmt(totalHour)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Hoje</div>
          <div className="stat-value">{fmt(totalDay)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Esta Semana</div>
          <div className="stat-value">{fmt(totalWeek)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Este Mês</div>
          <div className="stat-value">{fmt(totalMonth)}</div>
        </div>
      </div>
      <div className="info">
        <p>Dica: deixe este app aberto enquanto joga. <b>Alt + E</b> checa o preço do item sob o mouse e <b>Alt + Shift + E</b> registra um item rapidamente.</p>
        <p>Os dados ficam salvos localmente no seu computador.</p>
      </div>
    </div>
  );
}

function CurrencyTab({ currencies, onAdd, onDelete }) {
  const [filter, setFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('desc'); // maior quantidade primeiro

  const filtered = currencies.filter(c =>
    matchesSearch(c.type, filter)
  );

  // Agrupa por tipo
  const grouped = {};
  filtered.forEach(c => {
    if (!grouped[c.type]) grouped[c.type] = 0;
    grouped[c.type] += c.amount;
  });

  return (
    <div className="tab-panel">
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
                <td>{c.type}</td>
                <td>{fmt(c.amount)}</td>
                <td>{new Date(c.timestamp).toLocaleString('pt-BR')}</td>
                <td>{c.char || '—'}</td>
                <td>{c.league || '—'}</td>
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
              <li key={type}>{type}: <b>{fmt(qty)}</b></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function BuildValidatorTab() {
  return (
    <div className="tab-panel">
      <h2>Validador de Builds</h2>
      <div className="placeholder">
        <p>Esta aba vai comparar os atributos do seu personagem com a build alvo.</p>
        <p>Exemplos de validação:</p>
        <ul>
          <li>Vida e Escudo de Energia máximos</li>
          <li>Resistências capadas (75%)</li>
          <li>DPS estimado</li>
          <li>Velocidade de ataque / conjuração</li>
        </ul>
        <p className="note">Em breve: formulário para inserir seu personagem e comparar com guias.</p>
      </div>
    </div>
  );
}

function FarmTipsTab({ currencies }) {
  // Conta o que caiu mais
  const counts = {};
  currencies.forEach(c => { counts[c.type] = (counts[c.type] || 0) + c.amount; });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <div className="tab-panel">
      <h2>Dicas de Farm</h2>
      <div className="placeholder">
        <p>Com base no que você está encontrando, aqui vão sugestões:</p>
        {top.length > 0 ? (
          <>
            <p><b>Seu item mais frequente:</b> {top[0][0]} ({fmt(top[0][1])}x)</p>
            <ul>
              <li>Se caiu muita <b>Chaos Orb</b>: foque em mapas de T14-T16 com densidade alta de monstros.</li>
              <li>Se caiu pouca <b>Divine Orb</b>: considere enfrentar chefes ou farmar conteúdo delirante.</li>
              <li>Use filtros de loot para ignorar itens de baixo valor e focar em currency.</li>
            </ul>
          </>
        ) : (
          <p>Comece a registrar itens para ver dicas personalizadas.</p>
        )}
      </div>
    </div>
  );
}

function ItemsTab() {
  return (
    <div className="tab-panel">
      <h2>Equipamentos</h2>
      <div className="placeholder">
        <p>Lista de itens para craftar, comprar ou vender.</p>
        <p className="note">Nenhum item cadastrado ainda.</p>
        <p className="note">Em breve: integração com sites de preços (poe.trade / poe.ninja).</p>
      </div>
    </div>
  );
}

function SettingsTab({ currencies, league, setLeague, char, setChar, onClear }) {
  const exportCsv = () => {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [
      ['id', 'tipo', 'quantidade', 'data_hora', 'liga', 'personagem'].join(','),
      ...currencies.map((c) => [c.id, c.type, c.amount, c.timestamp, c.league || '', c.char || ''].map(esc).join(',')),
    ];
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'poe-moedas.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const clear = () => {
    if (window.confirm('Apagar todos os itens registrados? Isso não tem volta.')) onClear();
  };

  return (
    <div className="tab-panel">
      <h2>Configurações</h2>
      <div className="placeholder">
        <label>
          Liga padrão:
          <input
            type="text"
            value={league}
            onChange={(e) => { setLeague(e.target.value); localStorage.setItem('poe_league', e.target.value); }}
          />
        </label>
        <br /><br />
        <label>
          Nome do personagem padrão:
          <input
            type="text"
            value={char}
            onChange={(e) => { setChar(e.target.value); localStorage.setItem('poe_char', e.target.value); }}
          />
        </label>
        <br /><br />
        <button className="btn-add" onClick={exportCsv} disabled={!currencies.length}>Exportar planilha (CSV)</button>
        <button className="btn-delete" style={{ marginLeft: 10 }} onClick={clear} disabled={!currencies.length}>Limpar dados</button>
        <p className="note">Os dados ficam salvos em: <code>%APPDATA%/poe-currency-tracker/poe-currencies.json</code></p>
      </div>
    </div>
  );
}

function StashTab({ stashState, league, message, capturing, onCapture, onConfirmReading, onDiscardReading, onApproveEntry, onRejectEntry, onSaveCalibration }) {
  const pending = stashState.pendingReading;
  const last = lastSnapshotFor(stashState.snapshots, pending ? pending.league : league);
  const [edited, setEdited] = useState({});
  const [entryQty, setEntryQty] = useState({});
  const [sortOrder, setSortOrder] = useState('desc'); // maior quantidade primeiro
  const [search, setSearch] = useState('');
  const cal = stashState.calibration || { dx: 0, dy: 0, scale: 1 };
  const [calForm, setCalForm] = useState(cal);

  useEffect(() => {
    if (pending) setEdited({ ...pending.counts });
  }, [pending && pending.timestamp]);

  useEffect(() => { setCalForm(cal); }, [cal.dx, cal.dy, cal.scale]);

  const diff = pending ? diffCounts(last ? last.counts : {}, edited) : [];
  const diffByType = {};
  diff.forEach((d) => { diffByType[d.type] = d.delta; });

  return (
    <div className="tab-panel">
      <h2>Baú</h2>
      <div className="info">
        <p>Abra o baú no jogo, na aba de moedas (<b>Currency</b>), e aperte <b>F7</b> (ou o botão abaixo com o jogo em foco no monitor do cursor).</p>
        <p>O app tira <b>um</b> print, detecta sozinho onde o baú está na tela (qualquer resolução), lê os números e descarta a imagem na hora — nada é salvo em disco. A leitura fica pendente aqui pra você validar antes de virar registro.</p>
      </div>

      <div className="tab-header" style={{ marginTop: 16 }}>
        <button className="btn-add" onClick={onCapture} disabled={capturing}>
          {capturing ? 'Lendo o baú...' : 'Ler o baú agora'}
        </button>
        <span className="note">
          Liga: <b>{league}</b>
          {last
            ? ' · último registro: ' + new Date(last.timestamp).toLocaleString('pt-BR')
            : ' · nenhum registro ainda (a primeira leitura vira só a base)'}
        </span>
      </div>
      {message && <p className="stash-message">{message}</p>}

      {pending && (
        <div className="summary">
          <h3>Leitura pendente de {new Date(pending.timestamp).toLocaleString('pt-BR')} ({pending.league})</h3>
          <p className="note">Confira as quantidades. Slots marcados como “vazio” não tinham número na stash. Só os marcados como “não lido — confira” (em laranja) tinham algo que o reconhecimento não leu com confiança — corrija esses se tiver algo lá. Ao confirmar, a diferença contra o último registro vira lançamentos pendentes.</p>
          {pending.detection && (
            <p className="note">
              Detecção: {pending.detection.detected ? 'painel localizado automaticamente' : 'não localizado (escala pela altura)'}
              {' · escala ' + pending.detection.scale + ' · deslocamento ' + pending.detection.offsetX + ',' + pending.detection.offsetY}
              {' · confiança ' + Math.round(pending.detection.score * 100) + '%'}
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
              <tr><th>Moeda</th><th>Registro anterior</th><th>Lido (editável)</th><th>Diferença</th><th>Leitura (diagnóstico)</th></tr>
            </thead>
            <tbody>
              {sortEntriesByValue(Object.entries(edited).filter(([name]) => matchesSearch(name, search)), sortOrder).map(([name]) => {
                const unread = (pending.unread || []).includes(name);
                const empty = unread && (pending.emptySlots || []).includes(name);
                const illegible = unread && !empty;
                const delta = diffByType[name] || 0;
                const diag = (pending.diagnostics || {})[name];
                const diagText = empty
                  ? 'slot vazio'
                  : diag
                    ? (diag.text || '(nenhum dígito)') + (diag.scores && diag.scores.length
                      ? ' · confiança ' + diag.scores.map((v) => Math.round(v * 100) + '%').join('/')
                      : (diag.bestScore ? ' · melhor tentativa ' + Math.round(diag.bestScore * 100) + '%' : ''))
                      + (illegible && diag.runnerUp && diag.runnerUp.digit
                        ? ' · alternativa ' + diag.runnerUp.digit + ' (' + Math.round(diag.runnerUp.score * 100) + '%)'
                        : '')
                      + (illegible && diag.incomplete ? ' · leitura incompleta' : '')
                      + (illegible && diag.ambiguous ? ' · dígito ambíguo' : '')
                    : '';
                return (
                  <tr key={name} className={illegible ? 'stash-unread' : ''}>
                    <td title={diagText || undefined}>{name}{empty ? ' (vazio)' : illegible ? ' (não lido — confira)' : ''}</td>
                    <td>{last ? fmt(last.counts[name] || 0) : '—'}</td>
                    <td>
                      <input
                        type="number" min="0" className="stash-count-input"
                        value={edited[name]}
                        onChange={(e) => setEdited({ ...edited, [name]: Math.max(0, parseInt(e.target.value) || 0) })}
                      />
                    </td>
                    <td>{last ? (delta > 0 ? '+' + delta : delta) : 'base'}</td>
                    <td className="note" title={diagText || undefined}>{diagText || (illegible ? 'ilegível' : '')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="modal-actions" style={{ marginTop: 12 }}>
            <button className="btn-cancel" onClick={onDiscardReading}>Descartar leitura</button>
            <button className="btn-save" onClick={() => onConfirmReading(edited)}>Confirmar leitura</button>
          </div>
        </div>
      )}

      {stashState.pendingEntries.length > 0 && (
        <div className="summary">
          <h3>Lançamentos pendentes de validação</h3>
          <table className="currency-table">
            <thead>
              <tr><th>Data / Hora</th><th>Moeda</th><th>Tipo</th><th>Quantidade</th><th>Ação</th></tr>
            </thead>
            <tbody>
              {stashState.pendingEntries.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.timestamp).toLocaleString('pt-BR')}</td>
                  <td>{entry.type}</td>
                  <td>{entry.kind === 'gain' ? 'Ganho' : 'Saída'}</td>
                  <td>
                    <input
                      type="number" min="1" className="stash-count-input"
                      value={entryQty[entry.id] ?? Math.abs(entry.delta)}
                      onChange={(e) => setEntryQty({ ...entryQty, [entry.id]: e.target.value })}
                    />
                  </td>
                  <td>
                    <button className="btn-add" onClick={() => onApproveEntry(entry, parseInt(entryQty[entry.id] ?? Math.abs(entry.delta)) || 0)}>Aprovar</button>
                    <button className="btn-delete" style={{ marginLeft: 8 }} onClick={() => onRejectEntry(entry.id)}>Rejeitar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {stashState.snapshots.length > 0 && (
        <div className="summary">
          <h3>Registros confirmados</h3>
          <ul>
            {stashState.snapshots.slice(-8).reverse().map((s) => (
              <li key={s.id}>
                {new Date(s.timestamp).toLocaleString('pt-BR')} · {s.league} ·{' '}
                {fmt(Object.values(s.counts).reduce((a, b) => a + b, 0))} itens contados
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="summary">
        <h3>Ajuste fino da leitura (opcional)</h3>
        <p className="note">A posição e a escala do baú são detectadas automaticamente a cada leitura, em qualquer resolução — normalmente não precisa mexer aqui. Só use se os números vierem sistematicamente deslocados: dx/dy em pixels da referência 1920×1080 e escala como multiplicador sobre a detecção. O padrão é dx 0, dy 0, escala 1.</p>
        <div className="stash-calibration">
          <label>dx <input type="number" value={calForm.dx} onChange={(e) => setCalForm({ ...calForm, dx: parseInt(e.target.value) || 0 })} /></label>
          <label>dy <input type="number" value={calForm.dy} onChange={(e) => setCalForm({ ...calForm, dy: parseInt(e.target.value) || 0 })} /></label>
          <label>escala <input type="number" step="0.01" min="0.5" max="2" value={calForm.scale} onChange={(e) => setCalForm({ ...calForm, scale: parseFloat(e.target.value) || 1 })} /></label>
          <button className="btn-save" onClick={() => onSaveCalibration(calForm)}>Salvar calibração</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [currencies, setCurrencies] = useState([]);
  const [tab, setTab] = useState('dashboard');
  const [modalOpen, setModalOpen] = useState(false);
  const [newType, setNewType] = useState('Chaos Orb');
  const [newAmount, setNewAmount] = useState('1');
  const [newLeague, setNewLeague] = useState(localStorage.getItem('poe_league') || 'Standard');
  const [stashState, setStashState] = useState({ snapshots: [], pendingReading: null, pendingEntries: [], calibration: { dx: 0, dy: 0, scale: 1 }, league: 'Standard' });
  const [stashMessage, setStashMessage] = useState('');
  const [stashCapturing, setStashCapturing] = useState(false);
  const [newChar, setNewChar] = useState(localStorage.getItem('poe_char') || '');

  useEffect(() => {
    const load = async () => {
      const data = await window.electronAPI.readCurrencies();
      setCurrencies(data || []);
    };
    load();
    window.electronAPI.readStashState().then(setStashState).catch(() => {});
  }, []);

  useEffect(() => {
    const unsub = window.electronAPI.onAddCurrency(() => {
      setModalOpen(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = window.electronAPI.onStashCaptureResult(async (result) => {
      setTab('stash');
      if (result && result.ok) {
        setStashState(await window.electronAPI.readStashState());
        setStashMessage('Leitura feita: ' + result.matched + ' slots lidos' + (result.empty ? ', ' + result.empty + ' vazios' : '') + (result.total - result.matched - (result.empty || 0) > 0 ? ', ' + (result.total - result.matched - (result.empty || 0)) + ' não lidos' : '') + (result.detection && result.detection.detected ? ' (painel detectado automaticamente)' : '') + '. Valide abaixo.');
      } else {
        setStashMessage((result && result.error) || 'A leitura do baú falhou.');
      }
    });
    return unsub;
  }, []);

  const handleAdd = async () => {
    const entry = {
      id: Date.now().toString() + Math.random().toString(36).slice(2),
      type: newType,
      amount: parseInt(newAmount) || 1,
      timestamp: new Date().toISOString(),
      league: newLeague,
      char: newChar,
    };
    localStorage.setItem('poe_league', newLeague);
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
    setCurrencies([]);
    await window.electronAPI.writeCurrencies([]);
  };

  const persistStash = async (next) => {
    setStashState(next);
    await window.electronAPI.writeStashState(next);
  };

  const handleCaptureStash = async () => {
    setStashCapturing(true);
    setStashMessage('');
    try {
      const result = await window.electronAPI.captureStash(newLeague);
      if (result && result.ok) {
        setStashState(await window.electronAPI.readStashState());
        setStashMessage('Leitura feita: ' + result.matched + ' slots lidos' + (result.empty ? ', ' + result.empty + ' vazios' : '') + (result.total - result.matched - (result.empty || 0) > 0 ? ', ' + (result.total - result.matched - (result.empty || 0)) + ' não lidos' : '') + (result.detection && result.detection.detected ? ' (painel detectado automaticamente)' : '') + '. Valide abaixo.');
      } else {
        setStashMessage((result && result.error) || 'A leitura do baú falhou.');
      }
    } finally {
      setStashCapturing(false);
    }
  };

  const handleConfirmReading = async (editedCounts) => {
    const pending = stashState.pendingReading;
    if (!pending) return;
    const counts = normalizeCounts(editedCounts);
    const last = lastSnapshotFor(stashState.snapshots, pending.league);
    const entries = entriesFromDiff(last ? last.counts : null, counts, pending.timestamp)
      .map((e) => ({ ...e, league: pending.league }));
    const snapshot = {
      id: Date.now().toString() + Math.random().toString(36).slice(2),
      timestamp: pending.timestamp,
      league: pending.league,
      counts,
    };
    await persistStash({
      ...stashState,
      snapshots: [...stashState.snapshots, snapshot],
      pendingReading: null,
      pendingEntries: [...stashState.pendingEntries, ...entries],
    });
    setStashMessage(last
      ? 'Registro confirmado. ' + entries.length + ' lançamento(s) pendente(s) de validação.'
      : 'Primeiro registro salvo como base. A próxima leitura gera os lançamentos.');
  };

  const handleDiscardReading = async () => {
    await persistStash({ ...stashState, pendingReading: null });
    setStashMessage('Leitura descartada. Nenhum registro foi alterado.');
  };

  const handleApproveEntry = async (entry, qty) => {
    if (!qty || qty <= 0) { setStashMessage('Quantidade inválida para aprovar.'); return; }
    const record = {
      id: Date.now().toString() + Math.random().toString(36).slice(2),
      type: entry.type,
      amount: entry.kind === 'gain' ? qty : -qty,
      timestamp: entry.timestamp,
      league: entry.league || newLeague,
      char: newChar,
    };
    const nextCurrencies = [...currencies, record];
    setCurrencies(nextCurrencies);
    await window.electronAPI.writeCurrencies(nextCurrencies);
    await persistStash({
      ...stashState,
      pendingEntries: stashState.pendingEntries.filter((e) => e.id !== entry.id),
    });
  };

  const handleRejectEntry = async (id) => {
    await persistStash({
      ...stashState,
      pendingEntries: stashState.pendingEntries.filter((e) => e.id !== id),
    });
  };

  const handleSaveCalibration = async (calibration) => {
    await persistStash({ ...stashState, calibration });
    setStashMessage('Calibração salva. Vale pra próxima leitura.');
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>💎 Rastreador de Moedas do PoE</h1>
        <div className="hotkey-hint">
          <b>Alt + E</b> preço · <b>Alt + Shift + E</b> registrar item · <b>F7</b> ler o baú
        </div>
      </header>

      <nav className="tabs">
        <TabButton active={tab === 'dashboard'} label="Visão Geral" onClick={() => setTab('dashboard')} />
        <TabButton active={tab === 'currency'} label="Moedas" onClick={() => setTab('currency')} />
        <TabButton active={tab === 'stash'} label="Baú" onClick={() => setTab('stash')} />
        <TabButton active={tab === 'build'} label="Validador de Builds" onClick={() => setTab('build')} />
        <TabButton active={tab === 'farm'} label="Dicas de Farm" onClick={() => setTab('farm')} />
        <TabButton active={tab === 'items'} label="Equipamentos" onClick={() => setTab('items')} />
        <TabButton active={tab === 'settings'} label="Configurações" onClick={() => setTab('settings')} />
      </nav>

      <main className="content">
        {tab === 'dashboard' && <DashboardTab currencies={currencies} />}
        {tab === 'currency' && (
          <CurrencyTab
            currencies={currencies}
            onAdd={() => setModalOpen(true)}
            onDelete={handleDelete}
          />
        )}
        {tab === 'stash' && (
          <StashTab
            stashState={stashState}
            league={newLeague}
            message={stashMessage}
            capturing={stashCapturing}
            onCapture={handleCaptureStash}
            onConfirmReading={handleConfirmReading}
            onDiscardReading={handleDiscardReading}
            onApproveEntry={handleApproveEntry}
            onRejectEntry={handleRejectEntry}
            onSaveCalibration={handleSaveCalibration}
          />
        )}
        {tab === 'build' && <BuildValidatorTab />}
        {tab === 'farm' && <FarmTipsTab currencies={currencies} />}
        {tab === 'items' && <ItemsTab />}
        {tab === 'settings' && (
          <SettingsTab
            currencies={currencies}
            league={newLeague}
            setLeague={setNewLeague}
            char={newChar}
            setChar={setNewChar}
            onClear={handleClear}
          />
        )}
      </main>

      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Registrar item</h3>
            <div className="modal-fields">
              <div className="field">
                <label>Moeda</label>
                <select value={newType} onChange={(e) => setNewType(e.target.value)}>
                  {CURRENCIES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Quantidade</label>
                <input type="number" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} min="1" />
              </div>
              <div className="field">
                <label>Liga</label>
                <input type="text" value={newLeague} onChange={(e) => setNewLeague(e.target.value)} />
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