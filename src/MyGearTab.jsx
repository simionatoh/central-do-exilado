import React, { useEffect, useMemo, useState } from 'react';
import { itemIconPath } from './gearLogic.mjs';
import { GearImage, ItemTooltip, useGearCatalog } from './GearPanel.jsx';
import SourcesToggle from './SourcesToggle.jsx';
import {
  MY_GEAR_HOTKEY, MY_GEAR_SLOTS,
  RESISTANCE_LABELS, RESISTANCE_PART_LABELS, campaignChecklistResistances,
  analyzeOwnGear, clearCompareBuild, compareGear, treeResistances,
  characterLabel, gearFromBuildItems, gearHasPieces, gearProgress, gearTitle, parseGameItemText,
  priorityLabel, priorityTableRows, setCompareBuild,
  setKnownBases,
} from './myGearLogic.mjs';
import { decodePobCode, parsePobXml, indexTree } from './buildLogic.mjs';
import { leagueDisplayName } from './leagues.mjs';
import { tr, translateText, TRANSLATION_NOTE, TRANSLATION_SOURCES } from './i18n.mjs';
import { ITEM_NAMES_PT } from './i18nGameData.mjs';
import {
  clearPendingCharacterName, detectImportSource, pendingCharacterName,
  rememberPendingCharacterName, unsupportedLinkMessage,
} from './importSources.mjs';
import { buildFromGggCharacter } from './characterImport.mjs';
import { activeBuildGearSession, myGearTabSession } from './sessionReset.mjs';

// Aba "Meu equipamento": as pecas do proprio personagem, importadas
// peca a peca com F8 no jogo (mouse sobre o item), colando o texto do
// Ctrl+C, ou de uma vez por codigo/link de PoB. Guardado por liga
// ativa, separado das outras ligas. Padrao: analise da propria build,
// sem ler a aba Builds. Comparacao com build de la ou importada aqui
// so entra quando a pessoa clica/importa explicitamente.

// Build ativa da aba Builds: so na memoria da sessao, lida apenas
// no clique explicito de comparar.
function loadActiveBuildGear() {
  const build = activeBuildGearSession.current;
  return build && Array.isArray(build.items) ? build : null;
}

function MySlot({ def, item, catalog, onRemove }) {
  if (!item) {
    return (
      <div
        className={`gear-slot gear-slot-${def.id} gear-slot-empty`}
        aria-label={`${def.label}: vazio. Passe o mouse no item no jogo e aperte ${MY_GEAR_HOTKEY}`}
        title={`${def.label} vazio — no jogo, mouse sobre a peça e ${MY_GEAR_HOTKEY}`}
      >
        <span className="gear-slot-label">{def.label}</span>
        <span className="mygear-slot-hint">{MY_GEAR_HOTKEY}</span>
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
      <button
        type="button"
        className="mygear-remove"
        title={`Remover ${tr(item.name)} (${tr(def.label)})`}
        aria-label={`Remover ${def.label}`}
        onClick={() => onRemove(def.id)}
      >
        ×
      </button>
    </div>
  );
}

function ComparisonRow({ row }) {
  const { assessment } = row;
  return (
    <div className={`mygear-compare-row mygear-assess-${assessment.kind}`}>
      <div className="mygear-compare-head">
        <b>{row.label}</b>
        <span className={`mygear-chip mygear-chip-${assessment.kind}`}>{assessment.label}</span>
        {assessment.priority > 0 && (
          <span className="mygear-priority">{priorityLabel(assessment.priority)}</span>
        )}
      </div>
      <p className="mygear-explanation">{translateText(assessment.explanation)}</p>
      <div className="mygear-compare-items">
        <span>
          <span className="mygear-compare-who">O seu: </span>
          {row.mine ? <>{tr(row.mine.name)} <span className="note">({tr(row.mine.baseType)})</span></> : '— nada equipado aqui —'}
        </span>
        <span>
          <span className="mygear-compare-who">O da build: </span>
          {tr(row.build.name)} <span className="note">({tr(row.build.baseType)})</span>
        </span>
      </div>
      {(row.valuePairs.length > 0 || row.missingMods.length > 0 || row.extraMods.length > 0) && (
        <details className="mygear-detail">
          <summary>Ver a diferença modificador a modificador</summary>
          {row.valuePairs.length > 0 && (
            <ul className="mygear-compare-mods">
              {row.valuePairs.map((pair, i) => (
                <li key={i}>Você: {translateText(pair.mineLine)} <span className="note">× build: {translateText(pair.buildLine)}</span></li>
              ))}
            </ul>
          )}
          {row.missingMods.length > 0 && (
            <p className="note mygear-compare-missing">
              Só o da build tem: {row.missingMods.map((line) => translateText(line)).join(' · ')}
            </p>
          )}
          {row.extraMods.length > 0 && (
            <p className="note mygear-compare-missing">
              Só o seu tem: {row.extraMods.slice(0, 4).map((line) => translateText(line)).join(' · ')}
              {row.extraMods.length > 4 ? ` · e mais ${row.extraMods.length - 4}` : ''}
            </p>
          )}
        </details>
      )}
    </div>
  );
}

// Resistencias com a conta completa, parcela a parcela:
// equipamento, joias, runas, arvore da build selecionada e campanha.
// Barra ate o teto (75), traco do total da build, "capado" quando
// atinge e quanto passa do teto. Parcela sem dado aparece como nao
// informada e o total e rotulado parcial — nunca numero inventado.
function ResistanceBlock({ resistances }) {
  if (!resistances?.mineAccount) return null;
  const { mineAccount, buildAccount, cap, advice } = resistances;
  const partKeys = Object.keys(RESISTANCE_PART_LABELS);
  const campaignMissing = mineAccount.missing.includes('campaign') && !mineAccount.finalComplete;
  const anyBelowCap = ['fire', 'cold', 'lightning']
    .some((key) => mineAccount.total[key] < cap);
  return (
    <div className="mygear-resistances">
      <h4 className="build-subtitle">Resistências</h4>
      <div className="mygear-res-layout">
        <div className="mygear-res-bars">
          {Object.keys(RESISTANCE_LABELS).map((key) => {
            const total = mineAccount.total[key];
            const buildTotal = buildAccount ? buildAccount.total[key] : null;
            const capped = total >= cap;
            return (
              <div key={key} className="mygear-res-row">
                <span className="mygear-res-label">{RESISTANCE_LABELS[key]}</span>
                <span className="mygear-res-track">
                  <span
                    className={`mygear-res-fill mygear-res-${key}`}
                    style={{ width: `${Math.max(0, Math.min(100, (total / cap) * 100))}%` }}
                  />
                  {buildTotal != null && (
                    <span
                      className="mygear-res-build-mark"
                      title={`A build soma ${buildTotal} no total`}
                      style={{ left: `${Math.max(0, Math.min(100, (buildTotal / cap) * 100))}%` }}
                    />
                  )}
                </span>
                <span className="mygear-res-value">
                  {mineAccount.effective[key]} / {cap}
                  {capped
                    ? <span className="mygear-res-capped"> capado{mineAccount.overCap[key] > 0 ? ` (+${mineAccount.overCap[key]} acima)` : ''}</span>
                    : <span className="note"> · faltam {cap - total}</span>}
                  {buildTotal != null ? <span className="note"> · build: {buildTotal}</span> : null}
                </span>
              </div>
            );
          })}
          {advice && <p className="mygear-explanation">{advice.text}</p>}
        </div>
        {campaignMissing && anyBelowCap && (
          <p className="mygear-res-alert" role="note">
            Não temos informações sobre os pontos de resistência da campanha —
            confira se você já pegou todos; eles podem fechar essa diferença.
          </p>
        )}
      </div>
      <details className="mygear-detail">
        <summary>Ver a conta parcela a parcela</summary>
        <table className="mygear-res-table">
          <thead>
            <tr>
              <th scope="col">Parcela</th>
              {Object.values(RESISTANCE_LABELS).map((label) => <th key={label} scope="col">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {partKeys.map((partKey) => {
              const minePart = mineAccount.parts[partKey];
              const buildPart = buildAccount?.parts[partKey];
              return (
                <tr key={partKey}>
                  <th scope="row">{RESISTANCE_PART_LABELS[partKey]}</th>
                  {Object.keys(RESISTANCE_LABELS).map((key) => (
                    <td key={key}>
                      {minePart ? minePart[key] : <span className="note">não informado</span>}
                      {buildPart && buildPart[key] !== (minePart ? minePart[key] : null)
                        ? <span className="note"> (build: {buildPart[key]})</span> : null}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr className="mygear-res-total-row">
              <th scope="row">Total{mineAccount.partial ? ' (parcial)' : ''}</th>
              {Object.keys(RESISTANCE_LABELS).map((key) => (
                <td key={key}>
                  {mineAccount.total[key]}
                  {buildAccount && buildAccount.total[key] !== mineAccount.total[key]
                    ? <span className="note"> (build: {buildAccount.total[key]})</span> : null}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p className="note">
          Equipamento, joias e runas vêm das peças importadas; a árvore e a
          campanha entram quando o código importado traz os pontos e a
          configuração de quest, ou pelo checklist do Guia da Campanha.
          Escolha de campanha sem registro de qual opção foi pega não entra
          na conta, e parcela sem dado aparece como não informada.
          {mineAccount.finalResistances
            ? ` O total exibido é a resistência final calculada no código importado (${Object.entries(RESISTANCE_LABELS)
              .filter(([key]) => mineAccount.finalResistances[key])
              .map(([key, label]) => `${label} ${mineAccount.finalResistances[key].total}`).join(' · ')}),`
              + ' igual ao número do personagem. As parcelas acima são a explicação que dá para montar aqui;'
              + ' a diferença entre a soma delas e o final vem de fontes que o código não detalha parcela a parcela (árvore, campanha, runas e afins).'
            : ''}
          {buildAccount ? ' O traço na barra é o total da build comparada.' : ''}
        </p>
      </details>
    </div>
  );
}

export default function MyGearTab({
  league, leaguePicker, gear, message, onSaveParsed, onImportGear,
  onRemoveSlot, onRemoveJewel, onClear, onSetLevel,
  pendingCapture, onConfirmPendingCapture, onCancelPendingCapture,
}) {
  const { catalog, failed } = useGearCatalog(true);
  // So da sessao: abre limpo a cada abertura do app; trocar de aba e
  // voltar dentro da sessao mantem comparacao e campos.
  const [session] = useState(() => myGearTabSession.current || {});
  const [pasteError, setPasteError] = useState('');
  const [pobText, setPobText] = useState(session.pobText || '');
  const [pobBusy, setPobBusy] = useState(false);
  const [pobError, setPobError] = useState('');
  const [pobNotice, setPobNotice] = useState('');
  // Modo da tela: null = analise da propria build (padrao, sem ler a
  // aba Builds). So vira comparacao por clique/importacao explicita.
  const [compareSource, setCompareSource] = useState(session.compareSource || null);
  const [validatorError, setValidatorError] = useState('');
  // Build de comparacao colada manualmente nesta aba: so da sessao,
  // nunca guardada para ressuscitar ao abrir a aba/reiniciar/importar
  // personagem. So entra na tela importando aqui e agora.
  const [compareBuilds, setCompareBuilds] = useState(session.compareBuilds || {});
  const [pobGuide, setPobGuide] = useState(null);
  const [compareOpen, setCompareOpen] = useState(!!session.compareOpen);
  const [compareText, setCompareText] = useState(session.compareText || '');
  const [compareBusy, setCompareBusy] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [compareGuide, setCompareGuide] = useState(null);
  // Tabela de prioridades: padrao mais critica primeiro.
  const [priorityAsc, setPriorityAsc] = useState(!!session.priorityAsc);

  useEffect(() => {
    myGearTabSession.current = {
      league, pobText, compareSource, compareBuilds, compareOpen, compareText, priorityAsc,
    };
  }, [league, pobText, compareSource, compareBuilds, compareOpen, compareText, priorityAsc]);

  useEffect(() => {
    if (catalog?.items) setKnownBases([...Object.keys(catalog.items), ...Object.values(ITEM_NAMES_PT)]);
  }, [catalog]);

  const progress = gearProgress(gear);
  const compareBuild = compareSource?.build || null;
  const compareOrigin = compareSource?.origin || null;
  const compareLevel = compareOrigin === 'manual'
    ? (compareBuild?.level ?? gear.level ?? null)
    : (compareBuild?.level ?? gear.level ?? null);

  // Trocar de liga volta ao padrao: analise propria daquela liga,
  // sem comparacao de outra liga ou de consulta anterior. Voltar
  // para a aba na mesma liga (sessao) nao limpa nada.
  const sessionLeagueRef = React.useRef(session.league || league);
  useEffect(() => {
    if (sessionLeagueRef.current === league) return;
    sessionLeagueRef.current = league;
    setCompareSource(null);
    setCompareBuilds({});
    setCompareOpen(false);
    setCompareText('');
    setCompareError('');
    setCompareGuide(null);
    setValidatorError('');
  }, [league]);

  // Arvore oficial (cache do Electron) para a parcela de resistencias
  // dos nos alocados: do proprio personagem importado na analise
  // propria, ou da build comparada no modo comparacao. Sem nos, a
  // parcela fica nao informada na conta.
  const [treeIndex, setTreeIndex] = useState(null);
  useEffect(() => {
    let cancelled = false;
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (api && typeof api.getBuildTree === 'function') {
      api.getBuildTree()
        .then((res) => { if (!cancelled && res && res.nodes) setTreeIndex(indexTree(res)); })
        .catch(() => { /* parcela da arvore fica nao informada */ });
    }
    return () => { cancelled = true; };
  }, []);
  const treePart = useMemo(() => {
    const nodeIds = compareBuild?.specNodes || gear.specNodes || [];
    if (!treeIndex || !nodeIds.length) return null;
    return treeResistances(nodeIds.map((id) => treeIndex.nodesById.get(Number(id))).filter(Boolean));
  }, [treeIndex, compareBuild, gear.specNodes]);

  // Campanha do meu personagem quando o codigo nao traz: checklist
  // do Guia da Campanha marcado pela pessoa. Sem nenhum dos dois,
  // parcela nao informada (nada assumido).
  const campaignMine = useMemo(() => {
    try {
      const checked = JSON.parse(
        window.localStorage.getItem('central-do-exilado:guia-campanha:v1') || 'null',
      );
      return campaignChecklistResistances(checked)?.totals || null;
    } catch (e) { return null; }
  }, []);

  const selfAnalysis = useMemo(
    () => (compareSource ? null : analyzeOwnGear(gear, {
      level: gear.level,
      tree: treePart,
      campaign: campaignMine,
      playerResistances: gear.playerResistances || null,
    })),
    [compareSource, gear, treePart, campaignMine],
  );

  const comparison = useMemo(
    () => (compareBuild
      ? compareGear(gear, compareBuild.items, {
        level: compareLevel,
        tree: treePart,
        campaignMine,
        campaignBuild: compareBuild.campaignResistances || null,
        playerResistances: compareBuild.playerResistances || null,
      })
      : null),
    [gear, compareBuild, compareLevel, treePart, campaignMine],
  );

  // Encerra qualquer comparacao: ativa, guardada na sessao e o
  // estado salvo de versoes anteriores. Importar o proprio
  // personagem sempre passa por aqui.
  const clearComparison = () => {
    setCompareSource(null);
    setCompareBuilds((current) => clearCompareBuild(current, league));
    setCompareOpen(false);
    setCompareText('');
    setCompareError('');
    setCompareGuide(null);
    setValidatorError('');
  };

  const handlePaste = (event) => {
    const text = event.clipboardData?.getData('text') || '';
    if (!text.trim()) return;
    event.preventDefault();
    if (isCharacterLink(text.trim())) { setPasteError(''); importFromText(text.trim()); return; }
    const parsed = parseGameItemText(text,
      catalog?.items ? [...Object.keys(catalog.items), ...Object.values(ITEM_NAMES_PT)] : []);
    if (!parsed.ok) { setPasteError(parsed.error); return; }
    const iconPath = catalog ? itemIconPath(parsed.item, catalog) : null;
    if (iconPath) parsed.item = { ...parsed.item, iconPath };
    setPasteError('');
    clearComparison();
    onSaveParsed(parsed);
  };

  // Decodifica codigo/link de build nas origens aceitas. Link de guia
  // nao e lido (sem scraping): o erro carrega as instrucoes do fluxo
  // guiado para a tela mostrar onde copiar o codigo.
  const decodeImport = async (text) => {
    const detected = detectImportSource(text);
    if (detected.kind === 'unsupported') throw new Error(unsupportedLinkMessage());
    if (detected.kind === 'link' && !detected.direct) {
      const error = new Error(
        `Esse é o link da página do ${detected.label}, e o site não entrega o código direto. `
        + 'Copie o código do Path of Building lá e cole aqui.',
      );
      error.instructions = detected.instructions || [];
      error.sourceLabel = detected.label;
      throw error;
    }
    let build;
    if (detected.kind === 'link') {
      const api = typeof window !== 'undefined' ? window.electronAPI : null;
      const fetchLink = api && (api.fetchBuildLink || api.fetchPobbCode);
      if (typeof fetchLink !== 'function') {
        throw new Error('Buscar link só funciona dentro do app. Cole o código do Path of Building.');
      }
      const res = await fetchLink(detected.url);
      const code = typeof res === 'string' ? res : res && res.code;
      if (!code) throw new Error((res && res.error) || 'Não foi possível buscar esse link.');
      build = await decodePobCode(code);
    } else {
      build = detected.kind === 'xml' ? parsePobXml(text) : await decodePobCode(text);
    }
    if (!build?.items?.length) {
      throw new Error('Esse código veio sem itens. Confira se é o código completo do personagem no Path of Building.');
    }
    return { build, detected };
  };

  // Link da pagina do personagem no poe.ninja: conta e nome estao
  // no link, entao UMA colagem importa o personagem inteiro direto
  // da fonte oficial da GGG, ja com nome. Nada de colar link e
  // depois codigo -- esse fluxo foi rejeitado por ser horrivel.
  const isCharacterLink = (text) => {
    const detected = detectImportSource(text);
    return detected.site === 'poeninja' && detected.characterName
      && detected.accountName ? detected : null;
  };

  const applyImportedBuild = (build, characterName) => {
    if (progress.filled > 0 && !window.confirm(
      `Substituir o equipamento atual da liga ${leagueDisplayName(league)} pelo desse personagem? O de outras ligas fica.`,
    )) return false;
    // Importar personagem limpa toda consulta anterior: a tela
    // volta para a analise dele com ele mesmo, apenas.
    clearComparison();
    onImportGear(gearFromBuildItems(build.items, {
      characterName: characterName || build.characterName || null,
      level: build.level,
      className: build.className || null,
      ascendancyName: build.ascendancyName || null,
      specNodes: build.specNodes || build.specs?.[0]?.nodes || [],
      campaignResistances: build.campaignResistances || null,
      playerResistances: build.playerResistances || null,
    }));
    clearPendingCharacterName();
    setPobText('');
    return true;
  };

  const importCharacterLink = async (detected) => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (!api || typeof api.fetchCharacter !== 'function') {
      throw new Error('Buscar o personagem pelo link só funciona dentro do app. Cole o código do Path of Building.');
    }
    // O nome ja veio no link: fica guardado na sessao mesmo se a
    // busca for recusada, para o codigo colado na reserva entrar
    // ja com o nome no titulo, sem a pessoa digitar nada.
    rememberPendingCharacterName(detected);
    setPobNotice(`Buscando ${detected.characterName}…`);
    const res = await api.fetchCharacter(detected.accountName, detected.characterName);
    if (!res || res.error) {
      throw new Error(((res && res.error)
        || 'Não consegui buscar esse personagem. Cole aqui o código do Path of Building, que também importa.')
        + ` O nome ${detected.characterName} já ficou guardado: colando o código aqui, ele entra com o nome.`);
    }
    const build = buildFromGggCharacter(res.items, res.passives);
    if (!build.items.length) {
      throw new Error('Esse personagem veio sem itens equipados. Confira se é o personagem certo, ou cole aqui o código do Path of Building.');
    }
    const applied = applyImportedBuild(build, detected.characterName);
    setPobNotice(applied && build.league && build.league !== league
      ? `${detected.characterName} é da liga ${build.league}; as peças entraram aqui em ${leagueDisplayName(league)}.`
      : '');
  };

  // Uma colagem so: link do personagem importa tudo com nome;
  // codigo/link de compartilhamento do PoB importa como alternativa.
  const importFromText = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || pobBusy) return;
    setPobBusy(true);
    setPobError('');
    setPobGuide(null);
    try {
      const characterLink = isCharacterLink(text);
      if (characterLink) {
        await importCharacterLink(characterLink);
        return;
      }
      const preDetected = detectImportSource(text);
      const linkName = rememberPendingCharacterName(preDetected);
      const { build, detected } = await decodeImport(text);
      applyImportedBuild(build,
        build.characterName || detected?.characterName
        || linkName || pendingCharacterName() || null);
      setPobNotice('');
    } catch (e) {
      setPobNotice('');
      setPobError(e.message || 'Não consegui importar. Confira o link ou o código e tente de novo.');
      setPobGuide(e.instructions?.length ? e.instructions : null);
    } finally {
      setPobBusy(false);
    }
  };

  const importPob = () => importFromText(pobText);

  // Importa a build de comparacao manual desta tela. So substitui a
  // consulta anterior depois de importar com sucesso: erro mantem a
  // comparacao atual. A aba Builds nao e tocada.
  const importCompareBuild = async (rawText) => {
    const text = String(rawText ?? compareText).trim();
    if (!text || compareBusy) return;
    setCompareBusy(true);
    setCompareError('');
    try {
      const { build, detected } = await decodeImport(text);
      const next = setCompareBuild(compareBuilds, league, build, detected.label);
      setCompareBuilds(next);
      setCompareSource({ origin: 'manual', build: next[league] });
      setValidatorError('');
      setCompareText('');
      setCompareGuide(null);
      setCompareOpen(false);
    } catch (e) {
      setCompareError(e.message || 'Não consegui ler esse código.');
      setCompareGuide(e.instructions?.length
        ? { label: e.sourceLabel || '', instructions: e.instructions }
        : null);
    } finally {
      setCompareBusy(false);
    }
  };

  // Colar aqui NAO importa: so preenche o campo. A importacao so
  // acontece no clique em "Importar e comparar", para a pessoa saber
  // o que esta fazendo e nao perder a comparacao que esta na tela.
  const handleComparePaste = (event) => {
    const text = event.clipboardData?.getData('text') || '';
    if (!text.trim()) return;
    event.preventDefault();
    rememberPendingCharacterName(detectImportSource(text.trim()));
    setCompareText(text.trim());
    setCompareError('');
    setCompareGuide(null);
  };

  const backToSelfAnalysis = () => {
    clearComparison();
    setCompareError('');
    setCompareGuide(null);
    setCompareText('');
    setCompareOpen(false);
    setValidatorError('');
  };

  // So este clique le a build da aba Builds (sessao). Abrir Meu
  // equipamento ou analisar a propria build nao toca nela.
  const compareWithBuildsTab = () => {
    const build = loadActiveBuildGear();
    if (!build?.items?.length) {
      setValidatorError('Ainda não há build com itens na aba Builds. Escolha uma build com código ou importe uma lá, depois clique aqui de novo — ou importe uma build direto nesta tela.');
      return;
    }
    setValidatorError('');
    setCompareError('');
    setCompareGuide(null);
    setCompareOpen(false);
    setCompareSource({ origin: 'validator', build });
  };


  return (
    <div className="tab-panel">
      <div className="tab-topbar">{leaguePicker}</div>
      <p className="tab-description">
        As peças do seu personagem nesta liga. Por padrão o app analisa só a
        sua build; comparar com outra é opcional, pelos botões abaixo. O
        equipamento de cada liga fica separado:
        o do Hardcore não mistura com o da liga Padrão.
      </p>
      {message && <p className="stash-message">{message}</p>}

      <section className="build-card">
        <h3>Como importar suas peças</h3>
        <ol className="mygear-steps">
          <li>No jogo, abra o inventário e passe o mouse sobre a peça equipada.</li>
          <li>Aperte <b>{MY_GEAR_HOTKEY}</b>. O app lê a peça e encaixa no espaço certo sozinho.</li>
          <li>Repita peça por peça. Progresso: <b>{progress.filled} de {progress.total} peças</b>.</li>
        </ol>
        <p className="note">
          Sem {MY_GEAR_HOTKEY}? No jogo, mouse sobre o item e <b>Ctrl+C</b>, depois cole aqui
          (colar já importa):
        </p>
        <textarea
          className="mygear-paste"
          rows={1}
          placeholder="Cole aqui o texto do item copiado no jogo (Ctrl+C lá, Ctrl+V aqui)"
          aria-label="Colar texto de item copiado no jogo"
          onPaste={handlePaste}
          onChange={() => {}}
          value=""
        />
        {pasteError && <p className="mygear-error">{pasteError}</p>}
        <p className="note">
          Cole o link do seu personagem no poe.ninja e pronto: o equipamento
          inteiro entra de uma vez, já com o nome dele. Se preferir, o código
          do Path of Building também serve, no mesmo campo:
        </p>
        <div className="mygear-pob-row">
          <input
            type="text"
            className="mygear-pob-input"
            placeholder="Link do personagem no poe.ninja (ou código do Path of Building)"
            aria-label="Link do personagem ou código do meu equipamento"
            value={pobText}
            onChange={(e) => setPobText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); importPob(); }
            }}
            onPaste={(e) => {
              const text = e.clipboardData?.getData('text') || '';
              if (!text.trim()) return;
              e.preventDefault();
              // Colou o link do personagem: importa na hora, uma
              // colagem so. Codigo/link de build preenche o campo e
              // o botao confirma, como antes.
              if (isCharacterLink(text.trim())) {
                setPobText(text.trim());
                importFromText(text.trim());
                return;
              }
              setPobText(text.trim());
            }}
          />
          <button type="button" className="build-btn" disabled={pobBusy || !pobText.trim()} onClick={importPob}>
            {pobBusy ? 'Importando…' : 'Importar como meu equipamento'}
          </button>
        </div>
        {pobNotice && <p className="note mygear-pob-notice">{pobNotice}</p>}
        {pobError && <p className="mygear-error">{pobError}</p>}
        {pobGuide && (
          <ol className="mygear-steps">
            {pobGuide.map((step, i) => <li key={i}>{step}</li>)}
          </ol>
        )}
      </section>

      <section className="build-card">
        <h3>{gearTitle(gear)} ({progress.filled}/{progress.total})</h3>
        <p className="note mygear-owner">
          Liga: {leagueDisplayName(league)}
          {characterLabel(gear)
            ? <> · {translateText(characterLabel(gear))}</> : null}
          {gear.character?.source === 'importado'
            ? ' — capturar peça com F8 pede confirmação antes de substituir este setup.'
            : ''}
        </p>
        {!catalog && !failed && <p className="build-muted">Carregando imagens do catálogo…</p>}
        {failed && !catalog && (
          <p className="build-muted">Sem conexão com o catálogo de imagens: mostrando as peças sem imagem, com a descrição no mouse.</p>
        )}
        <div className="gear-grid-wrap">
          <div className="gear-grid">
            {MY_GEAR_SLOTS.map((def) => (
              <MySlot
                key={def.id}
                def={def}
                item={gear.items[def.id] || null}
                catalog={catalog}
                onRemove={onRemoveSlot}
              />
            ))}
          </div>
        </div>
        {gear.jewels.length > 0 && (
          <>
            <h4 className="build-subtitle">Joias</h4>
            <div className="gear-jewels">
              {gear.jewels.map((item, i) => (
                <MySlot
                  key={`${item.name}-${i}`}
                  def={{ id: 'jewel', label: 'Joia' }}
                  item={item}
                  catalog={catalog}
                  onRemove={() => onRemoveJewel(i)}
                />
              ))}
            </div>
          </>
        )}
        {progress.filled === 0 && gear.jewels.length === 0 && (
          <p className="build-missing-note">
            Ainda não há peça nesta liga ({leagueDisplayName(league)}). No jogo, passe o mouse
            numa peça equipada e aperte {MY_GEAR_HOTKEY} — ela aparece aqui no espaço certo.
          </p>
        )}
        {(progress.filled > 0 || gear.jewels.length > 0) && (
          <p>
            <button
              type="button"
              className="build-btn build-btn-small"
              onClick={() => {
                if (window.confirm(`Apagar o equipamento desta liga (${leagueDisplayName(league)})? O de outras ligas fica.`)) { clearComparison(); onClear(); }
              }}
            >
              Limpar equipamento desta liga
            </button>
            {gear.updatedAt && (
              <span className="note"> Última atualização: {new Date(gear.updatedAt).toLocaleString('pt-BR')}.</span>
            )}
          </p>
        )}
      </section>

      <section className="build-card">
        <h3>{compareBuild ? `Comparando com: ${translateText(compareBuild.title || 'Build sem título')}` : 'Análise da sua build'}</h3>
        <p className="note mygear-compare-source">
          {compareBuild ? (
            compareOrigin === 'manual'
              ? 'Build que você importou aqui nesta tela. A aba Builds continua do mesmo jeito lá.'
              : 'Build puxada da aba Builds porque você clicou para comparar.'
          ) : (
            'Por padrão, o app olha só para o seu equipamento e compara sua build com ela mesma, pela faixa do seu nível. Nada da aba Builds entra aqui sem você pedir.'
          )}
        </p>
        <div className="mygear-compare-actions">
          {compareBuild && (
            <button
              type="button"
              className="build-btn build-btn-small"
              title="Voltar a olhar só para o seu equipamento, sem build de comparação"
              onClick={backToSelfAnalysis}
            >
              Voltar para análise da sua build
            </button>
          )}
          {compareOrigin !== 'validator' && (
            <button
              type="button"
              className="build-btn build-btn-small"
              title="Puxar a build selecionada ou importada na aba Builds e comparar peça a peça"
              onClick={compareWithBuildsTab}
            >
              Comparar com a build da aba Builds
            </button>
          )}
          <button
            type="button"
            className="build-btn build-btn-small"
            aria-expanded={compareOpen}
            title="Importar código ou link de outra build para comparar só nesta tela, sem mexer em Builds"
            onClick={() => setCompareOpen((open) => !open)}
          >
            {compareOpen ? 'Fechar' : 'Comparar com outra build'}
          </button>
        </div>
        {validatorError && <p className="build-missing-note">{validatorError}</p>}
        {compareOpen && (
          <div className="mygear-compare-import">
            <p className="note">
              Cole o código ou o link da build que você quer comparar aqui
              (Path of Building, pobb.in, Maxroll ou poe.ninja; link de guia
              do Mobalytics mostra onde copiar o código). Colar só preenche
              o campo: nada muda até você clicar em “Importar e comparar”.
              Ao confirmar, a análise própria sai e entra a comparação só
              nesta tela — a build selecionada em Builds continua do mesmo
              jeito lá.
            </p>
            <div className="mygear-pob-row">
              <input
                type="text"
                className="mygear-pob-input"
                placeholder="Código do Path of Building ou link (pobb.in, Maxroll, poe.ninja)"
                aria-label="Código ou link da build de comparação"
                value={compareText}
                onChange={(e) => setCompareText(e.target.value)}
                onPaste={handleComparePaste}
              />
              <button
                type="button"
                className="build-btn"
                disabled={compareBusy || !compareText.trim()}
                onClick={() => importCompareBuild()}
              >
                {compareBusy ? 'Importando…' : 'Importar e comparar'}
              </button>
            </div>
            {compareText.trim() && !compareBusy && (
              <p className="note">
                Pronto para importar. Ao clicar em “Importar e comparar”, a
                tela passa a comparar com essa build.
              </p>
            )}
            {compareGuide && (
              <ol className="mygear-steps">
                {compareGuide.instructions.map((step, i) => <li key={i}>{step}</li>)}
              </ol>
            )}
          </div>
        )}
        {compareError && <p className="mygear-error">{compareError}</p>}

        {!compareBuild && selfAnalysis && (
          <div className="mygear-self">
            <div className="mygear-self-head">
              <label className="mygear-level-field">
                Seu nível
                <input
                  type="number"
                  min="1"
                  max="100"
                  inputMode="numeric"
                  placeholder="Ex.: 49"
                  aria-label="Seu nível para a análise da sua build"
                  value={gear.level ?? ''}
                  onChange={(e) => {
                    const value = e.target.value === '' ? null : Number(e.target.value);
                    if (onSetLevel) onSetLevel(value);
                  }}
                />
              </label>
              <p className="note">{selfAnalysis.referenceNote}</p>
            </div>
            {progress.filled > 0 && (
              <div className="mygear-self-metrics" aria-label="Resumo dos seus itens">
                <span>Vida nos itens <b>{selfAnalysis.metrics.life}</b></span>
                <span>Escudo de Energia <b>{selfAnalysis.metrics.energyShield}</b></span>
                <span>Mana <b>{selfAnalysis.metrics.mana}</b></span>
                <span>Espírito <b>{selfAnalysis.metrics.spirit}</b></span>
                <span>Dano de feitiço <b>{selfAnalysis.metrics.spellDamage}%</b></span>
                <span>Dano físico <b>{selfAnalysis.metrics.physicalDamage}%</b></span>
                {selfAnalysis.metrics.weaponPhysicalAverage != null && (
                  <span>Arma física média <b>{selfAnalysis.metrics.weaponPhysicalAverage}</b></span>
                )}
                <span>Velocidade nas botas <b>{selfAnalysis.metrics.movementSpeed}%</b></span>
              </div>
            )}
            {progress.filled > 0 && <ResistanceBlock resistances={selfAnalysis.resistances} />}
            <div className="mygear-findings">
              {selfAnalysis.findings.map((finding) => (
                <div key={finding.id} className={`mygear-finding mygear-finding-${finding.kind}`}>
                  <b>{finding.title}</b>
                  <p>{translateText(finding.text)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {compareBuild && (!comparison || comparison.summary.total === 0 ? (
          <p className="build-missing-note">
            Essa build veio sem peças comparáveis. Volte para a análise da
            sua build ou importe outra build com itens.
          </p>
        ) : (
          <>
            <p>
              <b>{comparison.summary.equalOrBetter}</b> peça(s) igual ou melhor que a build ·{' '}
              <b>{comparison.summary.similar}</b> parecida(s) ·{' '}
              <b>{comparison.summary.below}</b> abaixo ·{' '}
              <b>{comparison.summary.missing}</b> faltando
              {' '}(de {comparison.summary.total} que a build usa).
              {comparison.level
                ? ` Comparando no nível ${comparison.level}${compareBuild.level ? (compareOrigin === 'manual' ? ', o da build que você importou aqui' : ', informado em Builds') : ', o seu nível informado aqui'}.`
                : ''}
            </p>
            <ResistanceBlock resistances={comparison.resistances} />
            {priorityTableRows(comparison).length > 0 ? (
              <div className="mygear-priority-table-wrap">
                <div className="mygear-priority-head">
                  <h4 className="build-subtitle">Próximas melhorias</h4>
                  <button
                    type="button"
                    className="build-btn build-btn-small mygear-sort-btn"
                    aria-pressed={priorityAsc}
                    title={priorityAsc
                      ? 'Mostrando da menos crítica para a mais crítica. Clique para voltar à mais crítica primeiro'
                      : 'Mostrando da mais crítica para a menos crítica. Clique para inverter a ordem'}
                    onClick={() => setPriorityAsc((asc) => !asc)}
                  >
                    Prioridade {priorityAsc ? '↑ menos crítica primeiro' : '↓ mais crítica primeiro'}
                  </button>
                </div>
                <div className="mygear-table-scroll">
                  <table className="mygear-priority-table">
                    <thead>
                      <tr>
                        <th scope="col">O que resolver</th>
                        <th scope="col">Como resolver</th>
                        <th scope="col">Prioridade</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priorityTableRows(comparison, priorityAsc ? 'asc' : 'desc').map((row) => (
                        <tr key={row.id}>
                          <td>{translateText(row.problem)}</td>
                          <td>{translateText(row.solution)}</td>
                          <td>
                            <span className={`mygear-chip mygear-priority-chip-${row.priority >= 75 ? 'high' : row.priority >= 45 ? 'mid' : 'low'}`}>
                              {priorityLabel(row.priority)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="note">Nenhuma peça para corrigir: tudo igual ou melhor que a build nos modificadores comparáveis.</p>
            )}
            <div className="mygear-compare">
              {comparison.rows.map((row) => <ComparisonRow key={row.slotId} row={row} />)}
            </div>
          </>
        ))}
      </section>
      {pendingCapture && (
        <div className="mygear-modal-backdrop" role="presentation">
          <div className="mygear-modal" role="alertdialog" aria-modal="true"
            aria-labelledby="mygear-modal-title" aria-describedby="mygear-modal-text">
            <h3 id="mygear-modal-title">Tem certeza que deseja substituir a configuração atual?</h3>
            <p id="mygear-modal-text">
              O equipamento atual é de <b>{translateText(characterLabel(gear, true) || 'personagem importado')}</b>.
              Se confirmar, esse setup inteiro é limpo e entra só a peça
              capturada (<b>{tr(pendingCapture.parsed.item.name)}</b>), como um
              novo setup capturado no jogo. Se cancelar, nada muda.
            </p>
            <div className="mygear-modal-actions">
              <button type="button" className="build-btn" onClick={onCancelPendingCapture}>
                Cancelar, manter atual
              </button>
              <button type="button" className="build-btn build-btn-primary" autoFocus
                onClick={() => { clearComparison(); onConfirmPendingCapture(); }}>
                Sim, substituir
              </button>
            </div>
          </div>
        </div>
      )}
      <SourcesToggle>
        <p className="build-muted gear-attribution">
          Imagens: Grinding Gear Games, via catálogo público RePoE, baixadas em
          tempo de uso com cache. Passe o mouse numa peça para ver a descrição completa.
        </p>
        <p className="build-muted gear-attribution">{TRANSLATION_NOTE}</p>
        <ul className="build-references">
          {TRANSLATION_SOURCES.map((source) => (
            <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>
          ))}
        </ul>
      </SourcesToggle>
    </div>
  );
}
