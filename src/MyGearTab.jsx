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
  setKnownBases, slotLabel,
} from './myGearLogic.mjs';
import { decodePobCode, parsePobXml, indexTree } from './buildLogic.mjs';
import { leagueDisplayName } from './leagues.mjs';
import { tr, t, getLanguage, translateText, TRANSLATION_NOTE, TRANSLATION_SOURCES } from './i18n.mjs';
import { ITEM_NAMES_PT } from './i18nGameData.mjs';
import {
  clearPendingCharacterName, detectImportSource, parseCharacterLink,
  pendingCharacterName, rememberPendingCharacterName, unsupportedLinkMessage,
} from './importSources.mjs';
import { activeBuildGearSession, myGearTabSession } from './sessionReset.mjs';

// Aba "Meu equipamento": as pecas do proprio personagem, importadas
// peca a peca com F8 no jogo (mouse sobre o item), colando o texto do
// Ctrl+C, ou de uma vez por codigo/link de PoB. Guardado por liga
// ativa, separado das outras ligas. Padrao: analise da propria build,
// sem ler a aba Builds. Comparacao com build de la ou importada aqui
// so entra quando a pessoa clica/importa explicitamente.

// Mensagem guardada em estado (erro/aviso): guarda o par {pt, en} e
// exibe no idioma atual, para nao congelar o idioma do momento em
// que o erro aconteceu. String pura (vinda de fora) exibe como veio.
const msgText = (msg) => (msg && typeof msg === 'object' ? t(msg.pt, msg.en) : msg);
const i18nError = (pt, en) => Object.assign(new Error(t(pt, en)), { i18n: { pt, en } });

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
        aria-label={t(`${slotLabel(def.id)}: vazio. Passe o mouse no item no jogo e aperte ${MY_GEAR_HOTKEY}`,
          `${slotLabel(def.id)}: empty. Hover over the item in game and press ${MY_GEAR_HOTKEY}`)}
        title={t(`${slotLabel(def.id)} vazio — no jogo, mouse sobre a peça e ${MY_GEAR_HOTKEY}`,
          `${slotLabel(def.id)} empty — in game, hover over the piece and press ${MY_GEAR_HOTKEY}`)}
      >
        <span className="gear-slot-label">{slotLabel(def.id)}</span>
        <span className="mygear-slot-hint">{MY_GEAR_HOTKEY}</span>
      </div>
    );
  }
  return (
    <div
      className={`gear-slot gear-slot-${def.id} gear-rarity-${item.rarity}`}
      tabIndex={0}
      aria-label={`${slotLabel(def.id)}: ${tr(item.name)}`}
      title={item.name !== tr(item.name) ? `${tr(item.name)} (${item.name})` : item.name}
    >
      <GearImage iconPath={itemIconPath(item, catalog)} label={item.name} rarity={item.rarity} />
      <ItemTooltip item={item} />
      <button
        type="button"
        className="mygear-remove"
        title={t(`Remover ${tr(item.name)} (${slotLabel(def.id)})`,
          `Remove ${tr(item.name)} (${slotLabel(def.id)})`)}
        aria-label={t(`Remover ${slotLabel(def.id)}`, `Remove ${slotLabel(def.id)}`)}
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
        <b>{slotLabel(row.slotId)}</b>
        <span className={`mygear-chip mygear-chip-${assessment.kind}`}>{assessment.label}</span>
        {assessment.priority > 0 && (
          <span className="mygear-priority">{priorityLabel(assessment.priority)}</span>
        )}
      </div>
      <p className="mygear-explanation">{translateText(assessment.explanation)}</p>
      <div className="mygear-compare-items">
        <span>
          <span className="mygear-compare-who">{t('O seu: ', 'Yours: ')}</span>
          {row.mine ? <>{tr(row.mine.name)} <span className="note">({tr(row.mine.baseType)})</span></> : t('— nada equipado aqui —', '— nothing equipped here —')}
        </span>
        <span>
          <span className="mygear-compare-who">{t('O da build: ', "The build's: ")}</span>
          {tr(row.build.name)} <span className="note">({tr(row.build.baseType)})</span>
        </span>
      </div>
      {(row.valuePairs.length > 0 || row.missingMods.length > 0 || row.extraMods.length > 0) && (
        <details className="mygear-detail">
          <summary>{t('Ver a diferença modificador a modificador', 'See the difference modifier by modifier')}</summary>
          {row.valuePairs.length > 0 && (
            <ul className="mygear-compare-mods">
              {row.valuePairs.map((pair, i) => (
                <li key={i}>{t('Você: ', 'You: ')}{translateText(pair.mineLine)} <span className="note">× build: {translateText(pair.buildLine)}</span></li>
              ))}
            </ul>
          )}
          {row.missingMods.length > 0 && (
            <p className="note mygear-compare-missing">
              {t('Só o da build tem: ', "Only the build's has: ")}{row.missingMods.map((line) => translateText(line)).join(' · ')}
            </p>
          )}
          {row.extraMods.length > 0 && (
            <p className="note mygear-compare-missing">
              {t('Só o seu tem: ', 'Only yours has: ')}{row.extraMods.slice(0, 4).map((line) => translateText(line)).join(' · ')}
              {row.extraMods.length > 4 ? t(` · e mais ${row.extraMods.length - 4}`, ` · and ${row.extraMods.length - 4} more`) : ''}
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
      <h4 className="build-subtitle">{t('Resistências', 'Resistances')}</h4>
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
                      title={t(`A build soma ${buildTotal} no total`, `The build adds up to ${buildTotal} in total`)}
                      style={{ left: `${Math.max(0, Math.min(100, (buildTotal / cap) * 100))}%` }}
                    />
                  )}
                </span>
                <span className="mygear-res-value">
                  {mineAccount.effective[key]} / {cap}
                  {capped
                    ? <span className="mygear-res-capped">{t(' capado', ' capped')}{mineAccount.overCap[key] > 0 ? t(` (+${mineAccount.overCap[key]} acima)`, ` (+${mineAccount.overCap[key]} over)`) : ''}</span>
                    : <span className="note">{t(` · faltam ${cap - total}`, ` · ${cap - total} short`)}</span>}
                  {buildTotal != null ? <span className="note"> · build: {buildTotal}</span> : null}
                </span>
              </div>
            );
          })}
          {advice && <p className="mygear-explanation">{advice.text}</p>}
        </div>
        {campaignMissing && anyBelowCap && (
          <p className="mygear-res-alert" role="note">
            {t('Não temos informações sobre os pontos de resistência da campanha — confira se você já pegou todos; eles podem fechar essa diferença.',
              'We have no information about the campaign resistance points — check whether you have picked them all up; they may close this gap.')}
          </p>
        )}
      </div>
      <details className="mygear-detail">
        <summary>{t('Ver a conta parcela a parcela', 'See the account part by part')}</summary>
        <table className="mygear-res-table">
          <thead>
            <tr>
              <th scope="col">{t('Parcela', 'Source')}</th>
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
                      {minePart ? minePart[key] : <span className="note">{t('não informado', 'not provided')}</span>}
                      {buildPart && buildPart[key] !== (minePart ? minePart[key] : null)
                        ? <span className="note"> (build: {buildPart[key]})</span> : null}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr className="mygear-res-total-row">
              <th scope="row">{t('Total', 'Total')}{mineAccount.partial ? t(' (parcial)', ' (partial)') : ''}</th>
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
          {t('Equipamento, joias e runas vêm das peças importadas; a árvore e a campanha entram quando o código importado traz os pontos e a configuração de quest, ou pelo checklist do Guia da Campanha. Escolha de campanha sem registro de qual opção foi pega não entra na conta, e parcela sem dado aparece como não informada.',
            'Equipment, jewels and runes come from the imported pieces; the tree and the campaign come in when the imported code carries the points and the quest configuration, or through the Campaign Guide checklist. A campaign choice with no record of which option was taken does not enter the account, and a part with no data shows as not provided.')}
          {mineAccount.finalResistances
            ? t(` O total exibido é a resistência final calculada no código importado (${Object.entries(RESISTANCE_LABELS)
              .filter(([key]) => mineAccount.finalResistances[key])
              .map(([key, label]) => `${label} ${mineAccount.finalResistances[key].total}`).join(' · ')}),`
              + ' igual ao número do personagem. As parcelas acima são a explicação que dá para montar aqui;'
              + ' a diferença entre a soma delas e o final vem de fontes que o código não detalha parcela a parcela (árvore, campanha, runas e afins).',
            ` The total shown is the final resistance calculated in the imported code (${Object.entries(RESISTANCE_LABELS)
              .filter(([key]) => mineAccount.finalResistances[key])
              .map(([key, label]) => `${label} ${mineAccount.finalResistances[key].total}`).join(' · ')}),`
              + " the same as your character's number. The parts above are the explanation we can build here;"
              + ' the difference between their sum and the final comes from sources the code does not break down part by part (tree, campaign, runes and such).')
            : ''}
          {buildAccount ? t(' O traço na barra é o total da build comparada.', " The mark on the bar is the compared build's total.") : ''}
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
  // Importacao em etapas: passo 1 = link do personagem no poe.ninja
  // (nome e liga lidos do proprio endereco, sem buscar a pagina);
  // passo 2 = codigo/link do PoB, liberado depois do passo 1 ou
  // pelo atalho discreto de importar so o codigo, sem nome.
  const [charLinkText, setCharLinkText] = useState('');
  const [charLink, setCharLink] = useState(null);
  const [charLinkError, setCharLinkError] = useState('');
  const [skipStep1, setSkipStep1] = useState(false);
  const [importStep, setImportStep] = useState(1);
  const step2Enabled = importStep === 2;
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

  // Idioma atual entra nas dependencias dos textos gerados na logica
  // (analise/comparacao): trocar de idioma reavalia e traduz na hora.
  const language = getLanguage();
  const selfAnalysis = useMemo(
    () => (compareSource ? null : analyzeOwnGear(gear, {
      level: gear.level,
      tree: treePart,
      campaign: campaignMine,
      playerResistances: gear.playerResistances || null,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [compareSource, gear, treePart, campaignMine, language],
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gear, compareBuild, compareLevel, treePart, campaignMine, language],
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
    if (parseCharacterLink(text.trim())) { setPasteError(''); applyCharLink(text.trim()); return; }
    const parsed = parseGameItemText(text,
      catalog?.items ? [...Object.keys(catalog.items), ...Object.values(ITEM_NAMES_PT)] : []);
    if (!parsed.ok) { setPasteError(parsed.errorI18n || parsed.error); return; }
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
      const error = i18nError(
        `Esse é o link da página do ${detected.label}, e o site não entrega o código direto. `
        + 'Copie o código do Path of Building lá e cole aqui.',
        `That is the ${detected.label} page link, and the site does not hand over the code directly. `
        + 'Copy the Path of Building code there and paste it here.',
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
        throw i18nError('Buscar link só funciona dentro do app. Cole o código do Path of Building.', 'Fetching a link only works inside the app. Paste the Path of Building code.');
      }
      const res = await fetchLink(detected.url);
      const code = typeof res === 'string' ? res : res && res.code;
      if (!code) throw (res && res.error) ? new Error(res.error) : i18nError('Não foi possível buscar esse link.', 'Could not fetch that link.');
      build = await decodePobCode(code);
    } else {
      build = detected.kind === 'xml' ? parsePobXml(text) : await decodePobCode(text);
    }
    if (!build?.items?.length) {
      throw i18nError('Esse código veio sem itens. Confira se é o código completo do personagem no Path of Building.', 'That code came with no items. Check that it is the full character code from Path of Building.');
    }
    return { build, detected };
  };

  const applyImportedBuild = (build, characterName) => {
    if (progress.filled > 0 && !window.confirm(t(
      `Substituir o equipamento atual da liga ${leagueDisplayName(league)} pelo desse personagem? O de outras ligas fica.`,
      `Replace the current gear in the ${leagueDisplayName(league)} league with this character's? Other leagues stay as they are.`,
    ))) return false;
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
    // Importou: as etapas recomecam limpas para o proximo personagem.
    resetImportSteps();
    return true;
  };

  // Passo 1: link da pagina do personagem no poe.ninja. Nome e liga
  // vem do proprio endereco (ultimo segmento depois da barra), sem
  // buscar a pagina. Valido, libera o passo 2; invalido, explica o
  // que colar, sem culpar perfil de ninguem.
  const applyCharLink = (rawText) => {
    const text = String(rawText || '').trim();
    setCharLinkText(text);
    if (!text) { setCharLink(null); setCharLinkError(''); return null; }
    const parsed = parseCharacterLink(text);
    if (!parsed) {
      setCharLink(null);
      setCharLinkError({
        pt: 'Esse não é o link da página de um personagem no poe.ninja. Abra seu personagem lá, copie o endereço da página (ele termina com /character/NomeDoPersonagem) e cole aqui.',
        en: 'That is not a character page link from poe.ninja. Open your character there, copy the page address (it ends with /character/CharacterName) and paste it here.',
      });
      return null;
    }
    setCharLinkError('');
    setCharLink(parsed);
    setSkipStep1(false);
    rememberPendingCharacterName(parsed);
    return parsed;
  };

  const resetImportSteps = () => {
    setCharLinkText('');
    setCharLink(null);
    setCharLinkError('');
    setSkipStep1(false);
    setImportStep(1);
    setPobText('');
    setPobError('');
    setPobGuide(null);
    clearPendingCharacterName();
  };

  // Passo 2: codigo/link do PoB. O nome do passo 1 entra no titulo;
  // sem passo 1 (atalho de so o codigo), o titulo cai para
  // classe/ascendencia da build.
  const importFromText = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || pobBusy || !step2Enabled) return;
    setPobBusy(true);
    setPobError('');
    setPobGuide(null);
    try {
      const { build, detected } = await decodeImport(text);
      applyImportedBuild(build,
        charLink?.characterName || build.characterName
        || detected?.characterName || pendingCharacterName() || null);
      setPobNotice('');
    } catch (e) {
      setPobNotice('');
      setPobError(e.i18n || e.message || { pt: 'Não consegui importar. Confira o código ou o link e tente de novo.', en: 'I could not import it. Check the code or link and try again.' });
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
      setCompareError(e.i18n || e.message || { pt: 'Não consegui ler esse código.', en: 'I could not read that code.' });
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
      setValidatorError({ pt: 'Ainda não há build com itens na aba Builds. Escolha uma build com código ou importe uma lá, depois clique aqui de novo — ou importe uma build direto nesta tela.', en: 'There is no build with items in the Builds tab yet. Pick a build with a code or import one there, then click here again — or import a build right on this screen.' });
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
        {t('As peças do seu personagem nesta liga. Por padrão o app analisa só a sua build; comparar com outra é opcional, pelos botões abaixo. O equipamento de cada liga fica separado: o do Hardcore não mistura com o da liga Padrão.',
          'Your character pieces in this league. By default the app analyzes only your build; comparing with another one is optional, through the buttons below. Each league gear stays separate: Hardcore gear does not mix with Standard league gear.')}
      </p>
      {message && <p className="stash-message">{message}</p>}

      <section className="build-card">
        <h3>{t('Como importar suas peças', 'How to import your pieces')}</h3>
        <ol className="mygear-steps">
          <li>{t('No jogo, abra o inventário e passe o mouse sobre a peça equipada.', 'In game, open your inventory and hover over the equipped piece.')}</li>
          <li>{t('Aperte ', 'Press ')}<b>{MY_GEAR_HOTKEY}</b>{t('. O app lê a peça e encaixa no espaço certo sozinho.', '. The app reads the piece and fits it into the right slot by itself.')}</li>
          <li>{t('Repita peça por peça. Progresso: ', 'Repeat piece by piece. Progress: ')}<b>{t(`${progress.filled} de ${progress.total} peças`, `${progress.filled} of ${progress.total} pieces`)}</b>.</li>
        </ol>
        <p className="note">
          {t(`Sem ${MY_GEAR_HOTKEY}? No jogo, mouse sobre o item e `, `No ${MY_GEAR_HOTKEY}? In game, hover over the item and `)}<b>Ctrl+C</b>{t(', depois cole aqui (colar já importa):', ', then paste it here (pasting imports right away):')}
        </p>
        <textarea
          className="mygear-paste"
          rows={1}
          placeholder={t('Cole aqui o texto do item copiado no jogo (Ctrl+C lá, Ctrl+V aqui)', 'Paste the item text copied in game here (Ctrl+C there, Ctrl+V here)')}
          aria-label={t('Colar texto de item copiado no jogo', 'Paste item text copied in game')}
          onPaste={handlePaste}
          onChange={() => {}}
          value=""
        />
        {pasteError && <p className="mygear-error">{msgText(pasteError)}</p>}
        <div className="mygear-import-steps">
          <p className="note mygear-step-indicator" aria-live="polite">
            {importStep === 1
              ? t('Importar personagem · etapa 1 de 2', 'Import character · step 1 of 2')
              : t('Importar personagem · etapa 2 de 2', 'Import character · step 2 of 2')}
          </p>
          {importStep === 1 ? (
            <div className="mygear-import-step">
              <span className="mygear-step-number" aria-hidden="true">1</span>
              <div className="mygear-step-body">
                <p className="mygear-step-title">
                  {t('Cole o link do seu personagem no poe.ninja', 'Paste your character link from poe.ninja')}
                </p>
                <p className="note mygear-step-note">
                  {t('O nome e a liga vêm do próprio endereço do link — o app não abre a página.',
                    'The name and league come from the link address itself — the app does not open the page.')}
                </p>
                <div className="mygear-pob-row">
                  <input
                    type="text"
                    className="mygear-pob-input"
                    placeholder={t('Link da página do personagem (poe.ninja/…/character/Nome)', 'Character page link (poe.ninja/…/character/Name)')}
                    aria-label={t('Etapa 1: link do personagem no poe.ninja', 'Step 1: character link from poe.ninja')}
                    value={charLinkText}
                    onChange={(e) => applyCharLink(e.target.value)}
                    onPaste={(e) => {
                      const text = e.clipboardData?.getData('text') || '';
                      if (!text.trim()) return;
                      e.preventDefault();
                      applyCharLink(text.trim());
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && charLink) { e.preventDefault(); setImportStep(2); }
                    }}
                  />
                  <button
                    type="button"
                    className="build-btn"
                    disabled={!charLink}
                    onClick={() => setImportStep(2)}
                  >
                    {t('Salvar e continuar', 'Save and continue')}
                  </button>
                </div>
                {charLink && (
                  <p className="note mygear-pob-notice" role="status">
                    {t(`Personagem: ${charLink.characterName}`, `Character: ${charLink.characterName}`)}
                    {charLink.characterLeague ? ` · ${leagueDisplayName(charLink.characterLeague)}` : ''}
                  </p>
                )}
                {charLinkError && <p className="mygear-error">{msgText(charLinkError)}</p>}
                <p className="note mygear-step-note">
                  <button
                    type="button"
                    className="mygear-step-link"
                    onClick={() => { setSkipStep1(true); setCharLinkError(''); setImportStep(2); }}
                  >
                    {t('Não tenho o link, importar só o código', "I don't have the link, import only the code")}
                  </button>
                </p>
              </div>
            </div>
          ) : (
            <div className="mygear-import-step">
              <span className="mygear-step-number" aria-hidden="true">2</span>
              <div className="mygear-step-body">
                <p className="mygear-step-title">
                  {charLink
                    ? t(`Agora o código de ${charLink.characterName}`, `Now the code for ${charLink.characterName}`)
                    : t('Cole o código do Path of Building', 'Paste the Path of Building code')}
                </p>
                <p className="note mygear-step-note">
                  {t('Na página do seu personagem no poe.ninja, procure o campo “Import Code for Path of Building”, copie o código dele e cole aqui. Link do pobb.in, Maxroll, poe.ninja, poe2db ou pob.codes também serve.',
                    'On your character page on poe.ninja, look for the “Import Code for Path of Building” field, copy its code and paste it here. A pobb.in, Maxroll, poe.ninja, poe2db or pob.codes link also works.')}
                </p>
                <div className="mygear-pob-row">
                  <input
                    type="text"
                    className="mygear-pob-input"
                    placeholder={t('Código do Path of Building (ou link pobb.in, Maxroll, poe2db, pob.codes)', 'Path of Building code (or pobb.in, Maxroll, poe2db, pob.codes link)')}
                    aria-label={t('Etapa 2: código ou link do meu equipamento', 'Step 2: my gear code or link')}
                    value={pobText}
                    onChange={(e) => setPobText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); importPob(); }
                    }}
                    onPaste={(e) => {
                      const text = e.clipboardData?.getData('text') || '';
                      if (!text.trim()) return;
                      e.preventDefault();
                      setPobText(text.trim());
                    }}
                  />
                  <button type="button" className="build-btn" disabled={pobBusy || !pobText.trim()} onClick={importPob}>
                    {pobBusy ? t('Importando…', 'Importing…') : t('Importar como meu equipamento', 'Import as my gear')}
                  </button>
                </div>
                {pobNotice && <p className="note mygear-pob-notice">{msgText(pobNotice)}</p>}
                {pobError && <p className="mygear-error">{msgText(pobError)}</p>}
                {pobGuide && (
                  <ol className="mygear-steps">
                    {pobGuide.map((step, i) => <li key={i}>{step}</li>)}
                  </ol>
                )}
                <p className="note mygear-step-note">
                  <button
                    type="button"
                    className="mygear-step-link"
                    onClick={() => { setImportStep(1); setSkipStep1(false); }}
                  >
                    {t('Voltar ao passo 1', 'Back to step 1')}
                  </button>
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="build-card">
        <h3>{gearTitle(gear)} ({progress.filled}/{progress.total})</h3>
        <p className="note mygear-owner">
          {t('Liga: ', 'League: ')}{leagueDisplayName(league)}
          {characterLabel(gear)
            ? <> · {translateText(characterLabel(gear))}</> : null}
          {gear.character?.source === 'importado'
            ? t(' — capturar peça com F8 pede confirmação antes de substituir este setup.',
              ' — capturing a piece with F8 asks for confirmation before replacing this setup.')
            : ''}
        </p>
        {!catalog && !failed && <p className="build-muted">{t('Carregando imagens do catálogo…', 'Loading catalog images…')}</p>}
        {failed && !catalog && (
          <p className="build-muted">{t('Sem conexão com o catálogo de imagens: mostrando as peças sem imagem, com a descrição no mouse.', 'No connection to the image catalog: showing pieces without images, with the description on hover.')}</p>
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
            <h4 className="build-subtitle">{t('Joias', 'Jewels')}</h4>
            <div className="gear-jewels">
              {gear.jewels.map((item, i) => (
                <MySlot
                  key={`${item.name}-${i}`}
                  def={{ id: 'jewel', label: slotLabel('jewel') }}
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
            {t(`Ainda não há peça nesta liga (${leagueDisplayName(league)}). No jogo, passe o mouse numa peça equipada e aperte ${MY_GEAR_HOTKEY} — ela aparece aqui no espaço certo.`,
              `No pieces in this league yet (${leagueDisplayName(league)}). In game, hover over an equipped piece and press ${MY_GEAR_HOTKEY} — it shows up here in the right slot.`)}
          </p>
        )}
        {(progress.filled > 0 || gear.jewels.length > 0) && (
          <p>
            <button
              type="button"
              className="build-btn build-btn-small"
              onClick={() => {
                if (window.confirm(t(`Apagar o equipamento desta liga (${leagueDisplayName(league)})? O de outras ligas fica.`,
                  `Delete the gear in this league (${leagueDisplayName(league)})? Other leagues stay as they are.`))) { clearComparison(); onClear(); }
              }}
            >
              {t('Limpar equipamento desta liga', 'Clear gear in this league')}
            </button>
            {gear.updatedAt && (
              <span className="note">{t(' Última atualização: ', ' Last updated: ')}{new Date(gear.updatedAt).toLocaleString(t('pt-BR', 'en-US'))}.</span>
            )}
          </p>
        )}
      </section>

      <section className="build-card">
        <h3>{compareBuild
          ? t(`Comparando com: ${translateText(compareBuild.title || (compareOrigin === 'manual' ? 'Build colada aqui' : 'Build sem título'))}`,
            `Comparing with: ${translateText(compareBuild.title) || (compareOrigin === 'manual' ? 'Build pasted here' : 'Untitled build')}`)
          : t('Análise da sua build', 'Analysis of your build')}</h3>
        <p className="note mygear-compare-source">
          {compareBuild ? (
            compareOrigin === 'manual'
              ? t('Build que você importou aqui nesta tela. A aba Builds continua do mesmo jeito lá.',
                'Build you imported right here on this screen. The Builds tab stays exactly as it was there.')
              : t('Build puxada da aba Builds porque você clicou para comparar.',
                'Build pulled from the Builds tab because you clicked to compare.')
          ) : (
            t('Por padrão, o app olha só para o seu equipamento e compara sua build com ela mesma, pela faixa do seu nível. Nada da aba Builds entra aqui sem você pedir.',
              'By default, the app looks only at your gear and compares your build with itself, by your level range. Nothing from the Builds tab comes in here unless you ask.')
          )}
        </p>
        <div className="mygear-compare-actions">
          {compareBuild && (
            <button
              type="button"
              className="build-btn build-btn-small"
              title={t('Voltar a olhar só para o seu equipamento, sem build de comparação', 'Go back to looking only at your gear, with no comparison build')}
              onClick={backToSelfAnalysis}
            >
              {t('Voltar para análise da sua build', 'Back to analyzing your build')}
            </button>
          )}
          {compareOrigin !== 'validator' && (
            <button
              type="button"
              className="build-btn build-btn-small"
              title={t('Puxar a build selecionada ou importada na aba Builds e comparar peça a peça', 'Pull the build selected or imported in the Builds tab and compare piece by piece')}
              onClick={compareWithBuildsTab}
            >
              {t('Comparar com a build da aba Builds', 'Compare with the Builds tab build')}
            </button>
          )}
          <button
            type="button"
            className="build-btn build-btn-small"
            aria-expanded={compareOpen}
            title={t('Importar código ou link de outra build para comparar só nesta tela, sem mexer em Builds', 'Import a code or link from another build to compare only on this screen, without touching Builds')}
            onClick={() => setCompareOpen((open) => !open)}
          >
            {compareOpen ? t('Fechar', 'Close') : t('Comparar com outra build', 'Compare with another build')}
          </button>
        </div>
        {validatorError && <p className="build-missing-note">{msgText(validatorError)}</p>}
        {compareOpen && (
          <div className="mygear-compare-import">
            <p className="note">
              {t('Cole o código ou o link da build que você quer comparar aqui (Path of Building, pobb.in, Maxroll ou poe.ninja; link de guia do Mobalytics mostra onde copiar o código). Colar só preenche o campo: nada muda até você clicar em “Importar e comparar”. Ao confirmar, a análise própria sai e entra a comparação só nesta tela — a build selecionada em Builds continua do mesmo jeito lá.',
                'Paste the code or link of the build you want to compare here (Path of Building, pobb.in, Maxroll or poe.ninja; a Mobalytics guide link shows where to copy the code). Pasting only fills the field: nothing changes until you click “Import and compare”. On confirming, your own analysis goes away and the comparison comes in only on this screen — the build selected in Builds stays exactly as it was there.')}
            </p>
            <div className="mygear-pob-row">
              <input
                type="text"
                className="mygear-pob-input"
                placeholder={t('Código do Path of Building ou link (pobb.in, Maxroll, poe.ninja, poe2db, pob.codes)', 'Path of Building code or link (pobb.in, Maxroll, poe.ninja, poe2db, pob.codes)')}
                aria-label={t('Código ou link da build de comparação', 'Comparison build code or link')}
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
                {compareBusy ? t('Importando…', 'Importing…') : t('Importar e comparar', 'Import and compare')}
              </button>
            </div>
            {compareText.trim() && !compareBusy && (
              <p className="note">
                {t('Pronto para importar. Ao clicar em “Importar e comparar”, a tela passa a comparar com essa build.',
                  'Ready to import. When you click “Import and compare”, the screen switches to comparing with that build.')}
              </p>
            )}
            {compareGuide && (
              <ol className="mygear-steps">
                {compareGuide.instructions.map((step, i) => <li key={i}>{step}</li>)}
              </ol>
            )}
          </div>
        )}
        {compareError && <p className="mygear-error">{msgText(compareError)}</p>}

        {!compareBuild && selfAnalysis && (
          <div className="mygear-self">
            <div className="mygear-self-head">
              <label className="mygear-level-field">
                {t('Seu nível', 'Your level')}
                <input
                  type="number"
                  min="1"
                  max="100"
                  inputMode="numeric"
                  placeholder={t('Ex.: 49', 'E.g. 49')}
                  aria-label={t('Seu nível para a análise da sua build', 'Your level for analyzing your build')}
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
              <div className="mygear-self-metrics" aria-label={t('Resumo dos seus itens', 'Summary of your items')}>
                <span>{t('Vida nos itens', 'Life on items')} <b>{selfAnalysis.metrics.life}</b></span>
                <span>{t('Escudo de Energia', 'Energy Shield')} <b>{selfAnalysis.metrics.energyShield}</b></span>
                <span>{t('Mana', 'Mana')} <b>{selfAnalysis.metrics.mana}</b></span>
                <span>{t('Espírito', 'Spirit')} <b>{selfAnalysis.metrics.spirit}</b></span>
                <span>{t('Dano de feitiço', 'Spell damage')} <b>{selfAnalysis.metrics.spellDamage}%</b></span>
                <span>{t('Dano físico', 'Physical damage')} <b>{selfAnalysis.metrics.physicalDamage}%</b></span>
                {selfAnalysis.metrics.weaponPhysicalAverage != null && (
                  <span>{t('Arma física média', 'Average weapon physical damage')} <b>{selfAnalysis.metrics.weaponPhysicalAverage}</b></span>
                )}
                <span>{t('Velocidade nas botas', 'Movement speed on boots')} <b>{selfAnalysis.metrics.movementSpeed}%</b></span>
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
            {t('Essa build veio sem peças comparáveis. Volte para a análise da sua build ou importe outra build com itens.',
              'That build came with no comparable pieces. Go back to analyzing your build or import another build with items.')}
          </p>
        ) : (
          <>
            <p>
              <b>{comparison.summary.equalOrBetter}</b>{t(' peça(s) igual ou melhor que a build · ', ' piece(s) equal to or better than the build · ')}
              <b>{comparison.summary.similar}</b>{t(' parecida(s) · ', ' similar · ')}
              <b>{comparison.summary.below}</b>{t(' abaixo · ', ' below · ')}
              <b>{comparison.summary.missing}</b>{t(' faltando', ' missing')}
              {t(` (de ${comparison.summary.total} que a build usa).`, ` (of ${comparison.summary.total} the build uses).`)}
              {comparison.level
                ? t(` Comparando no nível ${comparison.level}${compareBuild.level ? (compareOrigin === 'manual' ? ', o da build que você importou aqui' : ', informado em Builds') : ', o seu nível informado aqui'}.`,
                  ` Comparing at level ${comparison.level}${compareBuild.level ? (compareOrigin === 'manual' ? ', from the build you imported here' : ', entered in Builds') : ', your level entered here'}.`)
                : ''}
            </p>
            <ResistanceBlock resistances={comparison.resistances} />
            {priorityTableRows(comparison).length > 0 ? (
              <div className="mygear-priority-table-wrap">
                <div className="mygear-priority-head">
                  <h4 className="build-subtitle">{t('Próximas melhorias', 'Next upgrades')}</h4>
                  <button
                    type="button"
                    className="build-btn build-btn-small mygear-sort-btn"
                    aria-pressed={priorityAsc}
                    title={priorityAsc
                      ? t('Mostrando da menos crítica para a mais crítica. Clique para voltar à mais crítica primeiro', 'Showing least critical to most critical. Click to go back to most critical first')
                      : t('Mostrando da mais crítica para a menos crítica. Clique para inverter a ordem', 'Showing most critical to least critical. Click to reverse the order')}
                    onClick={() => setPriorityAsc((asc) => !asc)}
                  >
                    {priorityAsc ? t('Prioridade ↑ menos crítica primeiro', 'Priority ↑ least critical first') : t('Prioridade ↓ mais crítica primeiro', 'Priority ↓ most critical first')}
                  </button>
                </div>
                <div className="mygear-table-scroll">
                  <table className="mygear-priority-table">
                    <thead>
                      <tr>
                        <th scope="col">{t('O que resolver', 'What to fix')}</th>
                        <th scope="col">{t('Como resolver', 'How to fix it')}</th>
                        <th scope="col">{t('Prioridade', 'Priority')}</th>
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
              <p className="note">{t('Nenhuma peça para corrigir: tudo igual ou melhor que a build nos modificadores comparáveis.', 'No pieces to fix: everything is equal to or better than the build on the comparable modifiers.')}</p>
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
            <h3 id="mygear-modal-title">{t('Tem certeza que deseja substituir a configuração atual?', 'Are you sure you want to replace the current setup?')}</h3>
            <p id="mygear-modal-text">
              {t('O equipamento atual é de ', 'The current gear belongs to ')}<b>{translateText(characterLabel(gear, true) || t('personagem importado', 'imported character'))}</b>
              {t('. Se confirmar, esse setup inteiro é limpo e entra só a peça capturada (', '. If you confirm, this whole setup is cleared and only the captured piece comes in (')}<b>{tr(pendingCapture.parsed.item.name)}</b>{t('), como um novo setup capturado no jogo. Se cancelar, nada muda.', '), as a new setup captured in game. If you cancel, nothing changes.')}
            </p>
            <div className="mygear-modal-actions">
              <button type="button" className="build-btn" onClick={onCancelPendingCapture}>
                {t('Cancelar, manter atual', 'Cancel, keep current')}
              </button>
              <button type="button" className="build-btn build-btn-primary" autoFocus
                onClick={() => { clearComparison(); onConfirmPendingCapture(); }}>
                {t('Sim, substituir', 'Yes, replace')}
              </button>
            </div>
          </div>
        </div>
      )}
      <SourcesToggle>
        <p className="build-muted gear-attribution">
          {t('Imagens: Grinding Gear Games, via catálogo público RePoE, baixadas em tempo de uso com cache. Passe o mouse numa peça para ver a descrição completa.',
            'Images: Grinding Gear Games, via the public RePoE catalog, downloaded at runtime with cache. Hover over a piece to see its full description.')}
        </p>
        <p className="build-muted gear-attribution">{t(TRANSLATION_NOTE,
          'Game names in English, as in the original game client. Hardcore and Solo Self-Found stay as they are; proper names (Xesht, Kulemak, Ailith) too. Search accepts names in Portuguese and English.')}</p>
        <ul className="build-references">
          {TRANSLATION_SOURCES.map((source) => (
            <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>
          ))}
        </ul>
      </SourcesToggle>
    </div>
  );
}
