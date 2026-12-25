// Origens de importacao de build reconhecidas pelo Validador.
//
// Caminhos legitimos apenas:
// - Links de compartilhamento PoB (pobb.in, maxroll.gg/poe2/pob/<id>,
//   poe.ninja/poe2/pob/<id>, poe2db.tw/pob/<id>, pob.codes/b/<id>)
//   resolvem direto: sao os links que o proprio
//   Path of Building importa, com rota publica de codigo cru. A busca em
//   si acontece no processo principal (electron/builds.js, allowlist).
// - Paginas de guia/planner/personagem (Mobalytics, Maxroll, poe.ninja)
//   nao sao lidas pelo app (nada de scraping nem API interna): o app
//   reconhece o link, guarda a fonte e guia o usuario a copiar o codigo
//   PoB que o proprio site oferece e colar no mesmo campo.

import { t } from './i18n.mjs';

// label/hint com getter: lidos na exibicao, acompanham a troca de
// idioma sem precisar remontar a lista. Nomes de site sao proprios.
export const IMPORT_SOURCES = [
  {
    id: 'pob',
    label: 'Path of Building',
    get hint() {
      return t('Cole o código longo gerado em Import/Export Build → Generate (ou o XML da build).',
        'Paste the long code generated in Import/Export Build → Generate (or the build XML).');
    },
  },
  {
    id: 'pobb',
    label: 'pobb.in',
    get hint() {
      return t('Cole o link https://pobb.in/… que o app busca o código sozinho.',
        'Paste the https://pobb.in/… link and the app fetches the code by itself.');
    },
  },
  {
    id: 'maxroll',
    label: 'Maxroll',
    get hint() {
      return t('Link maxroll.gg/poe2/pob/… importa direto. Link do guia/planner: o app te mostra onde copiar o código.',
        'A maxroll.gg/poe2/pob/… link imports directly. A guide/planner link: the app shows you where to copy the code.');
    },
  },
  {
    id: 'poeninja',
    label: 'poe.ninja',
    get hint() {
      return t('No Meu equipamento, cole o link da página do seu personagem no passo 1 (o nome vem do próprio endereço) e o código no passo 2. Link poe.ninja/poe2/pob/… importa direto.',
        'In My Gear, paste your character page link in step 1 (the name comes from the address itself) and the code in step 2. A poe.ninja/poe2/pob/… link imports directly.');
    },
  },
  {
    id: 'mobalytics',
    label: 'Mobalytics',
    get hint() {
      return t('Cole o link do guia que o app te mostra onde copiar o código — ou baixar o arquivo da build, quando o guia só tem “Export Planner”.',
        'Paste the guide link and the app shows you where to copy the code — or download the build file, when the guide only has “Export Planner”.');
    },
  },
  {
    id: 'arquivo',
    get label() { return t('Arquivo baixado (.build / .zip)', 'Downloaded file (.build / .zip)'); },
    get hint() {
      return t('Guia sem código para copiar? Baixe pelo “Export Planner” / “Download Build File” e importe o arquivo aqui, pelo botão ou arrastando.',
        'Guide with no code to copy? Download it via “Export Planner” / “Download Build File” and import the file here, with the button or by dragging it in.');
    },
  },
];

// Instrucoes geradas na leitura (getter em detectImportSource): se a
// pessoa trocar o idioma com o passo a passo na tela, ele traduz junto.
function guideInstructions(site) {
  if (site === 'mobalytics') {
    return [
      t('Abra o guia no Mobalytics (o link que você colou fica guardado como fonte aqui).',
        'Open the guide on Mobalytics (the link you pasted stays saved as the source here).'),
      t('No guia, procure a caixa "Build Planner Export" (geralmente à direita, no topo). Se tiver "Copy Code", clique e copie o código do Path of Building. Alguns guias também trazem um link pobb.in no texto — ele serve igual.',
        'In the guide, look for the "Build Planner Export" box (usually on the right, at the top). If it has "Copy Code", click it and copy the Path of Building code. Some guides also include a pobb.in link in the text — that works too.'),
      t('Se não tiver "Copy Code" e só tiver "Export Planner" / "Download Build File", baixe o arquivo da build (vem .build ou .zip com os arquivos dentro).',
        'If there is no "Copy Code" and only "Export Planner" / "Download Build File", download the build file (it comes as .build or .zip with the files inside).'),
      t('Volte aqui: cole o código neste mesmo campo e clique em Importar — ou clique em "Importar arquivo baixado" e escolha o arquivo que baixou.',
        'Come back here: paste the code in this same field and click Import — or click "Import downloaded file" and choose the file you downloaded.'),
    ];
  }
  if (site === 'maxroll') {
    return [
      t('Abra o guia no Maxroll (o link que você colou fica guardado como fonte aqui).',
        'Open the guide on Maxroll (the link you pasted stays saved as the source here).'),
      t('No planner/export do guia, copie o link PoB da build (começa com maxroll.gg/poe2/pob/…) ou o código do Path of Building, se o guia mostrar um.',
        'In the guide planner/export, copy the build PoB link (it starts with maxroll.gg/poe2/pob/…) or the Path of Building code, if the guide shows one.'),
      t('Volte aqui, apague o link do guia, cole o link PoB ou o código neste mesmo campo e clique em Importar.',
        'Come back here, delete the guide link, paste the PoB link or the code in this same field and click Import.'),
    ];
  }
  return [
    t('Na página do personagem no poe.ninja, copie o código em "Import Code for Path of Building" (botão de copiar ao lado do código; também aparece como "Copy PoB Code").',
      'On the character page on poe.ninja, copy the code under "Import Code for Path of Building" (the copy button next to the code; it may also appear as "Copy PoB Code").'),
    t('Volte aqui e cole o código no passo 2.',
      'Come back here and paste the code in step 2.'),
    t('Clique em Importar.', 'Click Import.'),
  ];
}

// Anexa as instrucoes como getter: o objeto detectado pode ficar
// guardado no estado da tela enquanto o idioma troca.
function withInstructions(detected, site) {
  Object.defineProperty(detected, 'instructions', {
    enumerable: true,
    get: () => guideInstructions(site),
  });
  return detected;
}

const ID_SEGMENT = /^[A-Za-z0-9._~-]+$/;

function parseUrlLoose(text) {
  let trimmed = String(text || '').trim();
  if (!trimmed) return null;
  // Link colado junto de outro texto (ex.: copiado com legenda):
  // pesca a URL de dentro em vez de tratar tudo como codigo.
  if (/\s/.test(trimmed)) {
    const found = trimmed.match(/(?:https?:\/\/)?(?:www\.)?(?:poe\.ninja|poe2\.ninja|pobb\.in|maxroll\.gg|mobalytics\.gg|poe2db\.tw|pob\.codes)\/\S+/i);
    if (!found) return null;
    trimmed = found[0].replace(/[),.;]+$/, '');
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url;
  try { url = new URL(withScheme); } catch (e) { return null; }
  // Sem ponto no host nao e link (codigo PoB nao tem ponto nem barra).
  if (!url.hostname.includes('.')) return null;
  return url;
}

function segmentsOf(url) {
  // Conta com "#1759" no link vira fragmento da URL e o trecho
  // "/character/<nome>" cai dentro dele: junta caminho + fragmento
  // para o nome nao sumir.
  const hashPath = url.hash ? url.hash.replace(/^#/, '/') : '';
  return `${url.pathname}${hashPath}`.split('/').filter(Boolean)
    .map((seg) => seg.replace(/[),.;]+$/, ''));
}

// Conta como a GGG espera: "ArkHadraniel#1759". No link do poe.ninja
// ela vem "ArkHadraniel-1759" (o # viraria fragmento da URL).
export function normalizeAccountName(raw) {
  const account = String(raw || '').trim();
  if (!account) return null;
  const dashed = account.match(/^(.+)-(\d{4})$/);
  return dashed ? `${dashed[1]}#${dashed[2]}` : account;
}

// Slug de liga do endereco (ex.: "conquerors-of-wraeclast") vira o
// nome por extenso que o app ja conhece ("Conquerors of Wraeclast").
// Slug desconhecido devolve null: a tela mostra so o nome, sem inventar.
export function leagueNameFromSlug(slug) {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return null;
  const words = clean.replace(/[-_]+/g, ' ').split(' ').filter(Boolean);
  if (!words.length) return null;
  return words.map((w, i) => (i > 0 && ['of', 'the', 'and'].includes(w)
    ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}

// Passo 1 da importacao em etapas do Meu equipamento: le nome e liga
// do proprio endereco do link do personagem no poe.ninja, sem buscar
// a pagina. Devolve { characterName, accountName, characterLeague }
// ou null quando o texto nao e um link de personagem.
export function parseCharacterLink(text) {
  const detected = detectImportSource(text);
  if (detected.site !== 'poeninja' || !detected.characterName) return null;
  return {
    characterName: detected.characterName,
    accountName: detected.accountName || null,
    characterLeague: detected.characterLeague || null,
  };
}

// Detecta o que foi colado. Retorna um de:
// { kind: 'empty' }
// { kind: 'code' } | { kind: 'xml' }
// { kind: 'link', site, label, url, direct: true }   -> busca automatica
// { kind: 'link', site, label, url, direct: false, instructions: [...] }
// { kind: 'unsupported', url }
export function detectImportSource(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return { kind: 'empty' };
  if (trimmed.startsWith('<')) return { kind: 'xml', site: 'pob', label: 'Path of Building' };
  // Conteudo de um arquivo .build colado direto (JSON do Build
  // Planner oficial): importa igual ao arquivo escolhido.
  if (trimmed.startsWith('{')) return { kind: 'build-file', site: 'arquivo', get label() { return t('Arquivo de build (.build)', 'Build file (.build)'); } };

  const url = parseUrlLoose(trimmed);
  if (!url) return { kind: 'code', site: 'pob', label: 'Path of Building' };

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const segments = segmentsOf(url);
  const cleanUrl = `https://${host}${url.pathname}`;

  if (host === 'pobb.in') {
    if (segments.length && segments.every((s) => ID_SEGMENT.test(s))) {
      return { kind: 'link', site: 'pobb', label: 'pobb.in', url: cleanUrl, direct: true };
    }
    return { kind: 'unsupported', url: cleanUrl };
  }

  if (host === 'poe2db.tw') {
    if (segments[0] === 'pob' && segments[1] && ID_SEGMENT.test(segments[1])) {
      return { kind: 'link', site: 'poe2db', label: 'poe2db', url: cleanUrl, direct: true };
    }
    return { kind: 'unsupported', url: cleanUrl };
  }

  if (host === 'pob.codes') {
    if (segments[0] === 'b' && segments[1] && ID_SEGMENT.test(segments[1])) {
      return { kind: 'link', site: 'pobcodes', label: 'pob.codes', url: cleanUrl, direct: true };
    }
    return { kind: 'unsupported', url: cleanUrl };
  }

  if (host === 'maxroll.gg') {
    if (segments[0] === 'poe2' && segments[1] === 'pob' && segments[2]
      && ID_SEGMENT.test(segments[2])) {
      return { kind: 'link', site: 'maxroll', label: 'Maxroll', url: cleanUrl, direct: true };
    }
    return withInstructions({
      kind: 'link', site: 'maxroll', label: 'Maxroll', url: cleanUrl,
      direct: false,
    }, 'maxroll');
  }

  if (host === 'poe.ninja' || host === 'poe2.ninja') {
    const pobIndex = segments.indexOf('pob');
    const id = pobIndex >= 0 ? segments[pobIndex + 1] : null;
    const pobPath = (host === 'poe.ninja' && segments[0] === 'poe2' && segments[1] === 'pob')
      || (host === 'poe2.ninja' && segments[0] === 'pob');
    if (pobPath && id && ID_SEGMENT.test(id)) {
      return { kind: 'link', site: 'poeninja', label: 'poe.ninja', url: cleanUrl, direct: true };
    }
    // Pagina de personagem: o nome vem no proprio link, em dois
    // formatos reais do poe.ninja:
    //   /poe2/profile/<conta>[/<liga>]/character/<nome>
    //   /poe2/builds/<liga>/character/<conta>/<nome>
    // No segundo, o segmento logo apos "character" e a conta, nao o
    // nome — era um dos furos: o nome nao vinha (ou vinha a conta).
    const charIndex = segments.indexOf('character');
    let characterName = null;
    let accountName = null;
    let characterLeague = null;
    if (charIndex >= 0) {
      const buildsForm = segments.slice(0, charIndex).includes('builds')
        && !segments.slice(0, charIndex).includes('profile');
      const decode = (seg) => {
        if (!seg) return null;
        try { return decodeURIComponent(seg); } catch (e) { return seg; }
      };
      characterName = decode(segments[charIndex + (buildsForm ? 2 : 1)]);
      // A conta tambem esta no link: builds/<liga>/character/<conta>/<nome>
      // ou profile/<conta>[/<liga>]/character/<nome>. Com conta + nome,
      // o Meu equipamento busca o personagem direto na GGG numa
      // colagem so, sem pedir codigo depois.
      const profileIndex = segments.indexOf('profile');
      let rawAccount = buildsForm
        ? segments[charIndex + 1]
        : (profileIndex >= 0 ? segments[profileIndex + 1] : null);
      // Conta colada com "#1759" literal: o fragmento quebra a conta
      // em dois segmentos ("ArkHadraniel" + "1759"); junta de volta.
      const accountIndex = buildsForm ? charIndex + 1 : profileIndex + 1;
      if (rawAccount && /^\d{4}$/.test(segments[accountIndex + 1] || '')
        && !rawAccount.includes('#') && !/-\d{4}$/.test(rawAccount)) {
        rawAccount = `${rawAccount}#${segments[accountIndex + 1]}`;
      }
      accountName = normalizeAccountName(decode(rawAccount));
      // Liga tambem esta no endereco: builds/<liga>/character/... ou
      // profile/<conta>/<liga>/character/... Leitura local do texto
      // colado, sem buscar a pagina.
      const buildsIndex = segments.indexOf('builds');
      const rawLeague = buildsForm
        ? (buildsIndex >= 0 ? segments[buildsIndex + 1] : null)
        : (profileIndex >= 0 && charIndex > profileIndex + 2
          ? segments[profileIndex + 2] : null);
      characterLeague = leagueNameFromSlug(decode(rawLeague));
    }
    return withInstructions({
      kind: 'link', site: 'poeninja', label: 'poe.ninja', url: cleanUrl,
      direct: false,
      characterName, accountName, characterLeague,
    }, 'poeninja');
  }

  if (host === 'mobalytics.gg') {
    return withInstructions({
      kind: 'link', site: 'mobalytics', label: 'Mobalytics', url: cleanUrl,
      direct: false,
    }, 'mobalytics');
  }

  return { kind: 'unsupported', url: cleanUrl };
}

// O que fazer com um texto recem-colado no passo de importacao do guia:
// colar substitui o campo inteiro (nunca concatena com o que ja estava la)
// e, se for codigo/link direto, ja importa sem segundo clique. Link de
// pagina de guia e link desconhecido nao importam: a UI explica o passo.
export function pastedImportAction(text) {
  const detected = detectImportSource(text);
  if (detected.kind === 'empty') return { action: 'empty', detected };
  if (detected.kind === 'unsupported') return { action: 'unsupported', detected };
  if (detected.kind === 'link' && !detected.direct) {
    return { action: 'guide-link', detected };
  }
  return { action: 'import', detected };
}

export function unsupportedLinkMessage() {
  return t(
    'Esse link eu não reconheço. Aceito código do Path of Building, '
      + 'links do pobb.in, do Maxroll (maxroll.gg/poe2/pob/…), do poe.ninja '
      + '(poe.ninja/poe2/pob/…), do poe2db (poe2db.tw/pob/…) e do pob.codes '
      + '(pob.codes/b/…), links de guia do Mobalytics, Maxroll e poe.ninja '
      + 'e o arquivo baixado do guia (.build ou .zip, pelo botão “Importar arquivo baixado”).',
    'I do not recognize that link. I accept a Path of Building code, '
      + 'links from pobb.in, Maxroll (maxroll.gg/poe2/pob/…), poe.ninja '
      + '(poe.ninja/poe2/pob/…), poe2db (poe2db.tw/pob/…) and pob.codes '
      + '(pob.codes/b/…), guide links from Mobalytics, Maxroll and poe.ninja, '
      + 'and the file downloaded from the guide (.build or .zip, via the “Import downloaded file” button).',
  );
}

// Nome do personagem vindo do link de pagina (poe.ninja
// .../character/<nome>). No Meu equipamento o link importa o
// personagem inteiro numa colagem so (busca oficial na GGG); o nome
// pendente abaixo so serve de reserva quando a pessoa prefere colar
// o codigo do PoB depois do link. Fica so na memoria da sessao.
// A chave antiga continua conhecida so para a limpeza de abertura
// apagar o que versoes anteriores guardaram.
export const PENDING_CHARACTER_NAME_KEY = 'central-do-exilado:pending-character-name:v1';

let pendingName = null;

export function rememberPendingCharacterName(detected) {
  const name = typeof detected?.characterName === 'string' && detected.characterName.trim()
    ? detected.characterName.trim().slice(0, 64) : null;
  if (!name) return null;
  pendingName = name;
  return name;
}

export function pendingCharacterName() {
  return pendingName;
}

export function clearPendingCharacterName() {
  pendingName = null;
}
