import React, { useState, useEffect, useCallback } from 'react';

const CURRENCIES = [
  'Chaos Orb', 'Divine Orb', 'Exalted Orb', 'Mirror of Kalandra',
  'Orb of Alchemy', 'Orb of Chance', 'Orb of Scouring', 'Orb of Transmutation',
  'Orb of Augmentation', 'Regal Orb', 'Vaal Orb', 'Chromatic Orb',
  'Jeweller\'s Orb', 'Cartographer\'s Chisel',
  'Orb of Alteration', 'Orb of Fusing', 'Exalted Shard', 'Divine Shard'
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
          <div className="stat-value">{totalHour}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Hoje</div>
          <div className="stat-value">{totalDay}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Esta Semana</div>
          <div className="stat-value">{totalWeek}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Este Mês</div>
          <div className="stat-value">{totalMonth}</div>
        </div>
      </div>
      <div className="info">
        <p>Dica: deixe este app aberto enquanto joga. <b>Alt + E</b> checa o preço do item sob o mouse e <b>Alt + Shift + E</b> registra um drop rapidamente.</p>
        <p>Os dados ficam salvos localmente no seu computador.</p>
      </div>
    </div>
  );
}

function CurrencyTab({ currencies, onAdd, onDelete }) {
  const [filter, setFilter] = useState('');

  const filtered = currencies.filter(c =>
    c.type.toLowerCase().includes(filter.toLowerCase())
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
          placeholder="Filtrar por tipo de currency..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="search-input"
        />
        <button className="btn-add" onClick={onAdd}>+ Adicionar Drop</button>
      </div>

      <table className="currency-table">
        <thead>
          <tr>
            <th>Currency</th>
            <th>Quantidade</th>
            <th>Data / Hora</th>
            <th>Personagem</th>
            <th>League</th>
            <th>Ação</th>
          </tr>
        </thead>
        <tbody>
          {filtered
            .slice()
            .reverse()
            .map(c => (
              <tr key={c.id}>
                <td>{c.type}</td>
                <td>{c.amount}</td>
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
          <h3>Resumo por tipo (filtro atual)</h3>
          <ul>
            {Object.entries(grouped).map(([type, qty]) => (
              <li key={type}>{type}: <b>{qty}</b></li>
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
        <p>Esta aba vai comparar os stats do seu personagem com a build alvo.</p>
        <p>Exemplos de validação:</p>
        <ul>
          <li>Vida máxima (ES / Life)</li>
          <li>Resistências capadas (75%)</li>
          <li>DPS estimado</li>
          <li>Velocidade de ataque / cast</li>
        </ul>
        <p className="note">Em breve: formulário para inserir seu personagem e comparar com guias.</p>
      </div>
    </div>
  );
}

function FarmTipsTab({ currencies }) {
  // Conta o que dropou mais
  const counts = {};
  currencies.forEach(c => { counts[c.type] = (counts[c.type] || 0) + c.amount; });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <div className="tab-panel">
      <h2>Dicas de Farm</h2>
      <div className="placeholder">
        <p>Com base no que você está dropando, aqui vão sugestões:</p>
        {top.length > 0 ? (
          <>
            <p><b>Seu drop mais frequente:</b> {top[0][0]} ({top[0][1]}x)</p>
            <ul>
              <li>Se dropou muita <b>Chaos Orb</b>: foque em mapas de T14-T16 com densidade alta de monstros.</li>
              <li>Se dropou pouca <b>Divine Orb</b>: considere ranchar chefes ou farmar deliriantes.</li>
              <li>Use filtros de loot para ignorar itens de baixo valor e focar em currency.</li>
            </ul>
          </>
        ) : (
          <p>Comece a registrar drops para ver dicas personalizadas.</p>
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
      ['id', 'type', 'amount', 'timestamp', 'league', 'char'].join(','),
      ...currencies.map((c) => [c.id, c.type, c.amount, c.timestamp, c.league || '', c.char || ''].map(esc).join(',')),
    ];
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'poe-currencies.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const clear = () => {
    if (window.confirm('Apagar todos os drops registrados? Isso não tem volta.')) onClear();
  };

  return (
    <div className="tab-panel">
      <h2>Configurações</h2>
      <div className="placeholder">
        <label>
          League padrão:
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
        <button className="btn-add" onClick={exportCsv} disabled={!currencies.length}>Exportar CSV</button>
        <button className="btn-delete" style={{ marginLeft: 10 }} onClick={clear} disabled={!currencies.length}>Limpar dados</button>
        <p className="note">Os dados ficam salvos em: <code>%APPDATA%/poe-currency-tracker/poe-currencies.json</code></p>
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
  const [newChar, setNewChar] = useState(localStorage.getItem('poe_char') || '');

  useEffect(() => {
    const load = async () => {
      const data = await window.electronAPI.readCurrencies();
      setCurrencies(data || []);
    };
    load();
  }, []);

  useEffect(() => {
    const unsub = window.electronAPI.onAddCurrency(() => {
      setModalOpen(true);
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

  return (
    <div className="app">
      <header className="app-header">
        <h1>💎 PoE Currency Tracker</h1>
        <div className="hotkey-hint">
          <b>Alt + E</b> preço do item · <b>Alt + Shift + E</b> registrar drop
        </div>
      </header>

      <nav className="tabs">
        <TabButton active={tab === 'dashboard'} label="Visão Geral" onClick={() => setTab('dashboard')} />
        <TabButton active={tab === 'currency'} label="Currency" onClick={() => setTab('currency')} />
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
            <h3>Adicionar Drop</h3>
            <div className="modal-fields">
              <div className="field">
                <label>Currency</label>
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
                <label>League</label>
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