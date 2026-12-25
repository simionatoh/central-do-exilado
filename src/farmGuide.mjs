import { getLanguage, t } from './i18n.mjs';

// Dicas de Farm: guia das mecanicas de farm da liga atual
// (Conquerors of Wraeclast, 1.0), pesquisado em 2026-12-24 em fontes
// publicas (ver sources de cada mecanica). Sem scraping de
// Maxroll/Mobalytics, sem API fechada do poe.ninja. Onde as fontes dos
// primeiros dias da 1.0 divergem, o campo `uncertain` marca para
// confirmar no jogo em vez de inventar. Nenhum lucro/hora e afirmado:
// retorno depende de preco, build e velocidade.

export const FARM_GUIDE_DATE = '24/12/2026';
export const FARM_LEAGUE = 'Conquerors of Wraeclast (1.0)';

export const FARM_GOALS = [
  { id: 'currency', label: 'Currency', hint: 'moedas para comprar e craftar' },
  { id: 'item', label: 'Item específico', hint: 'uma peça ou base que você quer' },
  { id: 'xp', label: 'XP / nível', hint: 'subir de nível com segurança' },
  { id: 'boss', label: 'Boss', hint: 'chegar e farmar o chefão da mecânica' },
];

// Por onde comecar conforme o objetivo (resumo honesto, sem prometer
// lucro: e o caminho que as fontes descrevem para cada objetivo).
export const FARM_GOAL_STARTERS = {
  currency: [
    { mechanicId: 'expedition', why: 'Grand Expedition é a recomendação de entrada mais citada no começo da 1.0: baús de currency, mesmo sem Tablet no começo.' },
    { mechanicId: 'ritual', why: 'Omens de craft são o prêmio clássico: você escolhe na loja do altar e defere o caro.' },
    { mechanicId: 'abyss', why: 'Omens e Bones vendáveis; com Ulaman, baús de currency e o raro final do Depths.' },
    { mechanicId: 'breach', why: 'Lavish Wombgifts viram currency e Catalysts na Genesis Tree, em volume.' },
  ],
  item: [
    { mechanicId: 'breach', why: 'Anel, amuleto ou cinto: você escolhe o tipo na Genesis Tree e direciona os mods.' },
    { mechanicId: 'abyss', why: 'Desecration adiciona um mod escolhido (1 de 3) numa peça rara que você já tem.' },
    { mechanicId: 'delirium', why: 'Liquid Emotions instilam um Notable no amuleto e craftam mods em jewels.' },
    { mechanicId: 'expedition', why: 'Remnants deixam você escolher a recompensa; Verisium e runes melhoram a peça.' },
  ],
  xp: [
    { mechanicId: 'breach', why: 'Horda densa de monstros raros em pouco tempo. Para XP, some Shrines (Enlightening Shrine) e 1 Irradiated Tablet por mapa para subir o nível da área.' },
    { mechanicId: 'delirium', why: 'Névoa deixa o mapa inteiro mais denso e recompensador conforme você avança.' },
    { mechanicId: 'abyss', why: 'Muitas fissuras = muitos monstros raros por mapa, sem cronômetro te expulsando.' },
  ],
  boss: [
    { mechanicId: 'abyss', why: 'Kulemak\'s Invitation cai garantido dos comandantes do Depths: chave direta.' },
    { mechanicId: 'ritual', why: 'Audience with the King enche com o Tribute que sobra; depois o Rite abre o Bodach.' },
    { mechanicId: 'breach', why: '300 Splinters viram Breachstone, o Stronghold dá o Sac e o Sac abre o Xesht.' },
  ],
};

export const FARM_ATLAS_INTRO = {
  title: 'Antes de farmar: o Atlas em 1 minuto',
  steps: [
    'Terminou o Ato VI? Vá ao Ziggurat Refuge, fale com Doryani, pegue a primeira Waystone e abra o primeiro mapa no Map Device.',
    'Complete a primeira Precursor Tower perto do Refuge: a Precursor Fortress surge. Mapas com ícone dentro dela dão pontos da árvore principal do Atlas (75 pontos para encher; há mais pontos disponíveis do que a árvore pede).',
    'Cada mecânica tem árvore própria, com pontos próprios: mapas perto do hub dela, Books of Knowledge da quest (2 pontos cada) e o boss pinnacle (3 pontos por kill quando a área é sua). Ponto de uma árvore não vai para outra.',
    'Para forçar uma mecânica num mapa, coloque a Tablet dela no Map Device junto da Waystone. Tablet tem 10 usos. Waystone com mais modificadores abre mais slots de Tablet (até 3). Slot vazio aumenta conteúdo aleatório; preencher foca o mapa no que você escolheu.',
    'Comece por UMA mecânica: uma árvore com 10 pontos rende mais que cinco árvores com 2. Na árvore principal, priorize nós de Waystone/Tablet e de monstros mágicos/raros para não ficar sem mapa.',
    'Atenção: ponto da árvore principal não tem respec — a decisão é a ordem. Nós multi-choice podem trocar de opção de graça a qualquer hora: Rarity ou Pack Size enquanto a build está fraca; Effectiveness só quando limpar com folga. Ordem inicial citada nas fontes: Eons of Contamination, Eons of Domination, Adaptive Biology, Eons of Escalation, Environment of the Exceptional.',
    'Precursor Tower não segura mais Tablet: hoje ela revela área do Atlas e dá uma Tablet; a primeira levanta a Fortress. Guias antigos de rota de torres estão desatualizados.',
  ],
  sources: [
    { label: 'RaidDex — Atlas Passive Tree 1.0', url: 'https://raiddex.com/en/path-of-exile-2/guides/atlas-passive-tree' },
    { label: 'ConquestCapped — Atlas Tree 1.0', url: 'https://conquestcapped.com/guides/path-of-exile-2/atlas-tree/' },
    { label: 'MagicFinder — Atlas Passive Tree 1.0 (árvores das mecânicas)', url: 'https://magicfinder.io/poe2-atlas-passive-tree' },
    { label: 'OutputLag — pontos e prioridades do Atlas', url: 'https://outputlag.com/guides/path-of-exile-2-atlas-passive-points/' },
    { label: 'ConquestCapped — tier list de farms (13/12/2026)', url: 'https://conquestcapped.com/guides/path-of-exile-2/farming-tier-list/' },
  ],
};

export const FARM_MECHANICS = [
  {
    id: 'breach',
    name: 'Breach',
    tagline: 'Fenda que abre uma horda cronometrada: mate rápido para manter aberta.',
    hub: 'Monastery of the Keepers, ao sul do início do Atlas (NPC Ailith)',
    tabletItem: 'Breach Tablet',
    boss: 'Xesht, We That Are One',
    firstStep: 'Faça seu primeiro Breach num mapa (aparece sozinho ou com Breach Tablet), conheça a Ailith e vá ao Monastery of the Keepers, ao sul do Atlas. É lá que tudo se entrega.',
    flow: [
      'No mapa, toque na mão roxa (Unstable Breach): um círculo abre e Hiveborn começam a sair.',
      'Mate Hiveborn rápido para encher a barra antes de ela fechar. Encheu, a fenda estabiliza e manda ondas mais fortes do centro (às vezes o Vruun, Marshal of Xesht). Mate tudo e ela fecha.',
      'Volte ao Monastery of the Keepers e use a Genesis Tree: coloque um Wombgift e pague Hiveblood para gerar anel, amuleto, cinto ou currency.',
      'Na quest Keepers of the Flame, estabilize as fendas pedidas e receba uma Breachstone da Ailith.',
      'Use a Breachstone no Atlas para revelar um Breach Stronghold: mapas de Hive/Fortress onde você queima as paredes até o centro, chama a Ailith e defende ela enquanto ela destrói o Hive.',
      'No núcleo, mate It That Was Tul e It That Was Esh, pegue o Breachlord Sac e leve ao Dreamer no Monastery: isso abre o Twisted Domain e o boss Xesht.',
    ],
    repeat: 'Breach Tablet nos mapas para ter Breach sempre. Juntou 300 Breach Splinters, eles viram um Revelatory Wombgift e a Genesis Tree transforma em nova Breachstone para revelar outro Stronghold.',
    drops: [
      { item: 'Hiveblood', use: 'moeda da Genesis Tree; entra automaticamente a cada Breach' },
      { item: 'Wombgifts', use: 'viram anel/amuleto/cinto/currency na Genesis Tree, conforme o tipo' },
      { item: 'Breach Splinters', use: '300 fazem uma Breachstone (chave do Stronghold)' },
      { item: 'Catalysts', use: 'qualidade direcionada em joias; saem da Genesis Tree' },
    ],
    levels: {
      basic: 'Estabilize a fenda e gaste Hiveblood em Lavish Wombgift (currency) enquanto aprende. Se o círculo fecha antes de encher, seu dano de área ainda está baixo para Breach: baixe o tier do mapa.',
      intermediate: 'Escolha um tipo de Wombgift e foque nele (Lavish para currency, Ornate amuleto, Signet anel, Banded cinto). Defenda a Ailith nos Hives sem sair de perto dela.',
      advanced: 'Farme Strongholds com Breachstone, mire Vruun para Lineage Supports e prepare a luta do Xesht. Tablets com "raros extras ao estabilizar" rendem mais por mapa.',
    },
    atlas: {
      points: 'Mapas perto do Monastery of the Keepers e do Stronghold; Xesht dá 3 pontos por kill (área sua). Árvore de 32 pontos.',
      start: ['Moment of Risk (mais raros ao estabilizar)', 'Reality Wound se você não alcança os monstros a tempo', 'Breeding Program no tipo de Wombgift que você quer'],
      nodes: ['Shape the Chains: raros mais efetivos (loot/XP) ou mais pack size no começo', 'Tear Open the Rift: Breachstone extra deixa todos os mapas do Stronghold mais recompensadores', 'Sole Purpose: só para farm de Hive (fortalece a Ailith)'],
    },
    goals: {
      currency: 'Breeding Program em Lavish + Genesis Tree focada em currency/Catalysts.',
      item: 'Breeding Program no tipo da peça (anel/amuleto/cinto) e womb da Genesis direcionada.',
      xp: 'Shape the Chains em pack size/efetividade e mapas densos; Breach é horda em pouco tempo.',
      boss: 'Junte 300 Splinters → Breachstone → Stronghold → Sac → Xesht.',
    },
    uncertain: 'Fontes divergem se a quest pede o primeiro Breach + cinco, ou cinco no total. Siga o contador da quest no jogo.',
    sources: [
      { label: 'RaidDex — Breach Guide 1.0', url: 'https://raiddex.com/en/path-of-exile-2/guides/breach' },
      { label: 'MagicFinder — Breach Guide 1.0', url: 'https://magicfinder.io/poe2-breach-guide' },
      { label: 'ConquestCapped — Breach Farming 1.0', url: 'https://conquestcapped.com/guides/path-of-exile-2/breach-farming/' },
    ],
  },
  {
    id: 'abyss',
    name: 'Abyss',
    tagline: 'Fissuras no chão: feche uma a uma até o poço e saqueie o baú.',
    hub: 'Well of Souls, a leste do início do Atlas',
    tabletItem: 'Abyss Tablet',
    boss: 'Vessel of Kulemak',
    firstStep: 'Complete seu primeiro Abyss num mapa: isso revela o Well of Souls a leste do Atlas e começa a quest Abyssal Power. Fale com a Lurking Creature lá.',
    flow: [
      'Ache uma fissura verde no chão e mate os monstros ao redor dela: ela começa a fechar em direção ao poço.',
      'Siga a fissura matando até ela chegar ao poço. Um poço pode ter várias fissuras: feche todas.',
      'O poço solta uma onda de monstros abissais. Mate todos para selar e abrir o Abyssal Trove, se aparecer.',
      'O último Abyss do mapa pode abrir o Abyssal Depths, uma dungeon subterrânea: raros com modificadores abissais e baús no fim. Morrer lá fecha a entrada.',
      'Na quest, feche as grandes feridas ao norte, sul e leste do Well of Souls, enfrentando Vandroth e Tasgul, e receba o Kulemak\'s Invitation.',
      'Volte ao Well of Souls e use o convite para descer e enfrentar o Vessel of Kulemak.',
      'Craft: use um Bone num item raro para adicionar um mod Desecrated oculto, leve ao Well of Souls e escolha 1 de 3 mods revelados.',
    ],
    repeat: 'Abyss Tablet nos mapas. Em mapas de nível de área 79+, o Depths especial com Tasgul ou Vandroth dropa Kulemak\'s Invitation garantido para repetir o boss.',
    drops: [
      { item: 'Bones (Jawbone, Rib, Collarbone, Cranium, Vertebrae)', use: 'Desecration: mod escolhido em arma, armadura, joia, jewel ou Waystone' },
      { item: 'Abyss Omens', use: 'controlam a Desecration (ex.: forçar mod de uma facção); vendáveis' },
      { item: 'Kulemak\'s Invitation', use: 'chave do Vessel of Kulemak' },
      { item: 'Lineage Supports e uniques do Depths/boss', use: 'prêmios raros do fim do Depths e do Kulemak' },
    ],
    levels: {
      basic: 'Feche fissuras, abra os Troves e desça em todo Depths que abrir. Guarde os Bones: eles são o craft da mecânica.',
      intermediate: 'Escolha a facção no Balance of Power: Ulaman é a rota de currency mais segura para a maioria; Amanamu tem teto maior, mas exige lidar com as cobras e a nuvem de escuridão.',
      advanced: 'Três Abyss Tablets baratas por mapa e Depths sempre: na 1.0 os Omens valiosos caem principalmente no fim do Depths. Amanamu para convites do Kulemak em volume.',
    },
    atlas: {
      points: 'Mapas ao longo das fissuras do Well of Souls; Vessel of Kulemak dá 3 pontos por kill (área sua); Books of Knowledge dão 2 cada. Árvore de 35 pontos.',
      start: ['Balance of Power (escolhe a facção)', 'Vile Treasures em Omens', 'From Below (um poço a mais)'],
      nodes: ['Strange Aversions: tipo de baú da facção (Ulaman = currency)', 'Shadow of Undeath: Rogue Exiles perto do Abyss podem voltar Lichborn', 'Lord of the Pit: keystone de fim de árvore'],
    },
    goals: {
      currency: 'Ulaman + Vile Treasures (Omens) + três Tablets; desça em todo Depths.',
      item: 'Bones + Omens de Desecration para colocar o mod que falta na sua peça.',
      xp: 'Muitas fissuras por mapa = muitos raros; sem cronômetro expulsando você.',
      boss: 'Depths de área 79+ com Tasgul/Vandroth dropa o convite; use no Well of Souls.',
    },
    uncertain: 'Na 1.0, Rogue Exile perto de Abyss nem sempre vira Lichborn e Omen de Amanamu\'s Void virou chance, não garantia. Guias antigos descrevem o comportamento anterior.',
    sources: [
      { label: 'Exile Town — Abyss Guide', url: 'https://exiletown.com/endgame/abyss-mechanics' },
      { label: 'ConquestCapped — Abyss Guide 1.0', url: 'https://conquestcapped.com/guides/path-of-exile-2/poe-2-abyss-guide/' },
      { label: 'RaidRelay — Abyss Farming 1.0', url: 'https://raidrelay.com/poe-2-abyss-farming' },
    ],
  },
  {
    id: 'delirium',
    name: 'Delirium',
    tagline: 'Atravesse o espelho e corra dentro da névoa: quanto mais fundo, melhor o loot.',
    hub: 'The Withered Willow, a sudoeste do início do Atlas (Elder Madox)',
    tabletItem: 'Delirium Tablet',
    boss: 'Tangmazu, the Raven Trickster',
    firstStep: 'Atravesse seu primeiro Delirium Mirror num mapa e liberte o Elder Madox preso na névoa. Depois vá ao hub a sudoeste do Atlas e fale com ele.',
    flow: [
      'Atravesse o espelho no começo do mapa: a névoa se espalha em anel e os monstros dentro dela ficam mais fortes e recompensadores.',
      'Fique dentro da névoa e avance em direção ao boss do mapa, quebrando os Mirror Shards nas profundidades marcadas. Ficar fora da névoa por alguns segundos encerra o encontro.',
      'Pegue a Delirium Tablet com o Madox e mate 5 bosses de mapa sob Delirium; volte a ele para desbloquear a Decanter of Madness (instilar Notable em amuleto).',
      'Ao matar boss em Delirium, pode surgir um Grand Mirror num mapa vizinho: lá o boss é duplicado. Mate os dois.',
      'Use o Grand Mirror para espalhar névoa sobre vários mapas conectados (Trial of Madness), incluindo um Simulacrum travado.',
      'Mate raros e bosses nos mapas enevoados para subir a Deliriousness; a 100%, o Simulacrum abre.',
      'Vença as ondas do Simulacrum, pegue a Raven\'s Reflection e volte ao hub: coloque no espelho para enfrentar Tangmazu, the Raven Trickster.',
    ],
    repeat: 'Delirium Tablet nos mapas; novos Grand Mirrors surgem de bosses em Delirium. 300 Simulacrum Splinters também formam um Simulacrum (o nó da árvore que faz splinter dropar vem antes).',
    drops: [
      { item: 'Liquid Emotions', use: '3 instilam um Notable em amuleto na Decanter; também craftam mods em jewels' },
      { item: 'Simulacrum Splinters', use: '300 formam um Simulacrum' },
      { item: 'Raven\'s Reflection', use: 'chave do Tangmazu, cai no fim do Simulacrum' },
    ],
    levels: {
      basic: 'Atravesse o espelho, siga a névoa até o boss e não pare para catar lixo no caminho: a névoa não espera.',
      intermediate: 'Desbloqueie a Decanter e instile um Notable útil no seu amuleto. Três emoções iguais sobem de tier na Reforging Bench.',
      advanced: 'Encadeie Grand Mirrors e Trial of Madness para Simulacrums repetidos; empilhar Tablets aumenta a escala da névoa (e o perigo).',
    },
    atlas: {
      points: 'Cada mapa delirante terminado perto do hub dá ponto da árvore; boss pinnacle dá 3 por kill (área sua). Árvore de 31 pontos.',
      start: ['Nó que faz Simulacrum Splinters dropar ("Is this about me... or you?")', 'Nós de Grand Mirror chance', 'Recurring Nightmares (keystone, muda como a névoa do Grand Mirror se espalha)'],
      nodes: ['Notables de emoção/névoa conforme seu farm', 'Evite empilhar dificuldade antes de a build aguentar a névoa funda'],
    },
    goals: {
      currency: 'Liquid Emotions de tier alto e Simulacrum repetido são o produto vendável.',
      item: 'Instilar o Notable certo no amuleto; emoções também craftam jewel.',
      xp: 'Mapa inteiro denso dentro da névoa, se sua build limpa rápido sem parar.',
      boss: 'Grand Mirror → Trial of Madness → 100% → Simulacrum → Raven\'s Reflection → Tangmazu.',
    },
    uncertain: 'Guias divergem em detalhes de splinter e no nome do hub em páginas antigas da wiki. Siga o nome e os contadores exibidos no jogo.',
    sources: [
      { label: 'MagicFinder — Delirium Guide 1.0', url: 'https://magicfinder.io/poe2-delirium-guide' },
      { label: 'PoE2 Builds Wiki — Delirium Guide', url: 'https://poe2builds.wiki/guides/delirium/' },
      { label: 'PlayerEcho — Delirium Guide', url: 'https://playerecho.com/path-of-exile-2/delirium-guide' },
    ],
  },
  {
    id: 'ritual',
    name: 'Ritual',
    tagline: 'Altares que ressuscitam os mortos: mate de novo e gaste o Tribute na loja.',
    hub: 'Caer Tarth, a oeste do início do Atlas (NPC Aoife)',
    tabletItem: 'Ritual Tablet',
    boss: 'The Bodach (antes: The King in the Mists)',
    firstStep: 'Faça seu primeiro Ritual num mapa de endgame, complete os altares, fale com a Aoife e vá a Caer Tarth, a oeste do Atlas.',
    flow: [
      'Ache os altares do mapa (3 ou 4) e mate os monstros dentro do círculo de cada um até poder ativar.',
      'Ative o altar: a área fecha e os monstros mortos ali ressuscitam. Mate de novo para ganhar Tribute. Cada altar seguinte ressuscita também os dos anteriores: o último é o mais duro.',
      'Com todos os altares feitos, abra os Favours: no endgame são Uniques e Omens. Compre, rerrole a lista ou defira um item caro pagando parte para ele voltar depois mais barato.',
      'Tribute não sai do mapa: gaste tudo antes de sair. O que sobrar, ofereça ao Rei para encher a barra de An Audience with the King.',
      'Com a Audience, o Crux of Nothingness aparece no Atlas: mate The King in the Mists e pegue a Head of the King.',
      'Leve a cabeça à effigy em Caer Tarth e escolha 5 mapas conectados para o Rite of the Nameless: complete os Rituais em sequência e colete as peças.',
      'Volte a Caer Tarth, monte a effigy com as 5 peças (Call of the Shadows) e enfrente The Bodach.',
    ],
    repeat: 'Ritual Tablet nos mapas. O ciclo Audience → King → Head → Rite se repete; 5 Call of the Shadows na effigy reabrem o Bodach.',
    drops: [
      { item: 'Omens de craft', use: 'controlam orbs (ex.: Whittling, Annulment/Erasure Sinistral/Dextral); o prêmio do farm' },
      { item: 'Uniques dos Favours', use: 'comprados com Tribute ou deferidos até caber no bolso' },
      { item: 'An Audience with the King / Head of the King', use: 'chaves do King e do Rite of the Nameless' },
      { item: 'Call of the Shadows', use: '5 na effigy abrem o Bodach' },
    ],
    levels: {
      basic: 'Mate dentro do círculo, ative, mate de novo e gaste todo o Tribute antes de sair do mapa. Defira Omen caro em vez de deixar passar.',
      intermediate: 'Arraste packs (e Rogue Exiles) para dentro do círculo antes de matar: mais ressuscitados = mais Tribute. Guarde Tribute para o reroll sem ficar sem poder deferir.',
      advanced: 'Rite of the Nameless em sequência para o Bodach e Queen\'s Ritual depois dele. Saiba quais Omens sempre valem deferir.',
    },
    atlas: {
      points: 'Mapas ao redor de Caer Tarth e a questline; Bodach dá 3 pontos por kill (área sua). Árvore de 36 pontos.',
      start: ['Tempting Offers (reroll extra de Favours)', 'Patient Devotion (deferir mais barato)', 'Royal Tithe (progresso mais rápido para a Audience)'],
      nodes: ['Reborn in Shadow e Bring Forth the Unseen no caminho', 'Mysterious Rites: chance de Queen\'s Ritual depois do Bodach', 'Keystones Invigorated Sacrifices e Traveller\'s Woe conforme o objetivo'],
    },
    goals: {
      currency: 'Omens de craft deferidos e vendidos; é a loja que você paga em kills.',
      item: 'Unique específico nos Favours: defira até o preço caber no Tribute.',
      xp: 'Matar tudo duas vezes rende, mas o foco do Ritual é a loja, não XP.',
      boss: 'Ofereça o Tribute que sobra → Audience → King → Head → Rite de 5 mapas → Bodach.',
    },
    uncertain: 'Um guia fala em 6 mapas no Rite; wiki e demais guias dizem 5. Siga o contador da quest no jogo.',
    sources: [
      { label: 'MagicFinder — Ritual Guide 1.0', url: 'https://magicfinder.io/poe2-ritual-guide' },
      { label: 'GameSteed — Ritual Altar Guide', url: 'https://www.gamesteed.org/guide/ritual-altar-guide' },
      { label: 'CFNBoost — Ritual Guide 1.0', url: 'https://cfnboost.com/blog/path-of-exile-2/guides/poe-2-ritual-guide' },
    ],
  },
  {
    id: 'expedition',
    name: 'Expedition',
    tagline: 'Escavação com explosivos: você planeja a cadeia e escolhe a recompensa.',
    hub: 'Ruins of Kingsmarch, a sudeste do início do Atlas (Farrow, Dannig, Makoru)',
    tabletItem: 'Expedition Tablet',
    boss: 'The Aberration (antes: Medved, Vorana, Uhtred, Olroth)',
    firstStep: 'Diferente das outras: depois do primeiro mapa, volte ao Ziggurat Refuge, fale com o Farrow, vá às Ruins of Kingsmarch a sudeste e fale com Dannig e Makoru para pegar o primeiro Logbook.',
    flow: [
      'No sítio de escavação, olhe os marcadores: bandeiras vermelhas são monstros rúnicos, pedras flutuantes são Verisium Remnants, placas são baús.',
      'Clique num Remnant antes de explodir e escolha a recompensa dele (runa, orb, skill). Mais runas = mais ondas de monstros.',
      'Posicione a cadeia de explosivos ligando o que você quer desenterrar e acione o Detonator.',
      'Mate o que sair do chão, onda a onda, e pegue a recompensa escolhida no Remnant.',
      'Use um Expedition Logbook na borda do oceano no Atlas, perto de Kingsmarch, para revelar ilhas novas. Os Rumours mostram o que vem nas ilhas.',
      'Siga a quest pelos líderes em ordem: Medved → Vorana → Uhtred → Olroth, voltando a Kingsmarch entre as etapas com os Logbooks de quest.',
      'Olroth dropa o Shattered Triskelion: repare com Dannig/na Verisium Anvil, navegue com o Makoru até o Verisium Crater e mate The Aberration.',
    ],
    repeat: 'Expedition Tablet nos mapas para farmar Logbooks (principalmente de monstros rúnicos). Logbook revela ilhas novas e Grand Expeditions, a versão grande da escavação. Saga no inventário força o líder dela no próximo Logbook.',
    drops: [
      { item: 'Verisium', use: 'Runeforging: adiciona Ward e melhora equipamento na Verisium Anvil' },
      { item: 'Runes e Alloys', use: 'socket e craft de equipamento, escolhidos nos Remnants' },
      { item: 'Expedition Logbooks e Sagas', use: 'revelam ilhas e forçam líder específico' },
      { item: 'Recompensa do Remnant', use: 'você escolhe antes de explodir: currency, runa, skill e mais' },
    ],
    levels: {
      basic: 'É a mecânica mais planejável para build fraca: você decide o tamanho da briga. Comece ligando poucos marcadores e um Remnant.',
      intermediate: 'Priorize Remnants e bandeiras grandes (Logbook). Leia os Rumours antes de confirmar o Logbook.',
      advanced: 'Grand Expeditions e Sagas para mirar líder/recompensa; Remnant de muitas runas só com build que aguenta as ondas.',
    },
    atlas: {
      points: 'Pontos vêm dos bosses da questline no oceano (não dos mapas ao redor do hub); The Aberration dá 6 por kill. Árvore de 24 pontos.',
      start: ['Faça a questline dos líderes primeiro: é ela que enche a árvore', 'Keystones de explosivo/recompensa conforme seu estilo'],
      nodes: ['Strategic Advantage, Cultivate the Sea, Expanding Territory, Double or Nothing, Calculated Investment, Steady Development são as keystones citadas'],
    },
    goals: {
      currency: 'Remnant com recompensa de currency escolhida por você, sem depender de drop aleatório.',
      item: 'Verisium e runes para melhorar a peça que você já usa.',
      xp: 'Você controla o tamanho das ondas; bom para build ainda fraca.',
      boss: 'Logbooks da quest: Medved → Vorana → Uhtred → Olroth → Triskelion → Aberration.',
    },
    uncertain: 'Fontes divergem sobre detalhes da árvore de Expedition na 1.0; os pontos da questline são o caminho confirmado.',
    sources: [
      { label: 'RaidDex — Expedition Guide 1.0', url: 'https://raiddex.com/en/path-of-exile-2/guides/expedition-guide' },
      { label: 'MagicFinder — Expedition Guide 1.0', url: 'https://magicfinder.io/poe2-expedition-guide' },
      { label: 'GameSteed — Expedition Logbook Guide', url: 'https://www.gamesteed.org/guide/expedition-guide' },
    ],
  },
  {
    id: 'temple',
    name: 'Atziri\'s Temple (Vaal)',
    tagline: 'Energize beacons, monte seu templo sala a sala e rode ele.',
    hub: 'Vaal Ruins / Lira Vaal, a nordeste do início do Atlas',
    tabletItem: 'Temple Tablet',
    boss: 'Atziri, the Red Queen',
    firstStep: 'Os primeiros Ancient Beacons aparecem na campanha (Ato 3). No endgame, o primeiro beacon num mapa revela as Vaal Ruins a nordeste. Junte 6 Energised Crystals e vá ao Temple Console.',
    flow: [
      'Ache um Ancient Beacon no mapa, mate os monstros ao redor dele e pise/ative o beacon para energizar e pegar o cristal.',
      'Repita até juntar 6 Energised Crystals: é o custo de uma run do templo.',
      'Nas Vaal Ruins, use o Temple Console: você recebe Room Cards e posiciona salas e caminhos conectados a partir da entrada, numa grade 9x9.',
      'Clique em Run Temple e limpe as salas que você montou. Volte ao console e encerre: parte das salas desestabiliza e some, o resto fica para a próxima construção.',
      'Progrida até a Architect\'s Chamber e mate Xipocado, Royal Architect, para liberar medallions e salas exclusivas no console dele.',
      'Em templo de nível de área 75+, pegue a Royal Access Chamber, conecte ela e a Atziri\'s Chamber à entrada e complete o ritual para abrir a porta.',
      'Mate Atziri, the Red Queen, pegue o medallion dela e abra o cofre da câmara.',
    ],
    repeat: 'Temple Tablet adiciona beacons a qualquer mapa; mapas perto das Vaal Ruins já têm beacon. Cristais podem ser estocados e cada run custa 6.',
    drops: [
      { item: 'Vaal Infusers', use: 'qualidade acima do máximo, com risco de corromper' },
      { item: 'Orbs of Sacrifice e Vaal Cultivation Orb', use: 'currency de corrupção das salas do templo' },
      { item: 'Medallions e loot das salas', use: 'salas melhores = recompensas melhores; Atziri tem uniques próprios' },
    ],
    levels: {
      basic: 'Energize beacons, monte um caminho simples conectado e rode o templo sem tentar otimizar a grade.',
      intermediate: 'Mire a Architect\'s Chamber para liberar medallions e salas exclusivas; pense no caminho antes de gastar os cristais.',
      advanced: 'Templo 75+ com Royal Access Chamber para Atziri repetida e salas de tier alto conectadas.',
    },
    atlas: {
      points: 'Mapas perto das Vaal Ruins/Lira Vaal dão pontos da árvore do Templo; Atziri dá pontos por kill (quantidade exata divergente nas fontes). Árvore de 36 pontos.',
      start: ['Stolen Authority (mais medallions)', 'Expanded Designs', 'Nós de beacon/cristal no caminho'],
      nodes: ['Keystone única da árvore; priorize o que aumenta cristal e medallion'],
    },
    goals: {
      currency: 'Salas de corrupção e currency Vaal; venda o que sua build não usa.',
      item: 'Qualidade acima do máximo e corrupção direcionada nas salas certas.',
      xp: 'Templo montado por você, no seu ritmo; não é o farm de XP mais rápido.',
      boss: 'Arquiteto em templo 75+ → Royal Access Chamber → Atziri.',
    },
    uncertain: 'Fontes divergem sobre quando a versão "passado" do templo libera e o teto de cristais estocados. Confira no jogo.',
    sources: [
      { label: 'PoE2 Wiki — Atziri\'s Temple', url: 'https://www.poe2wiki.net/wiki/Atziri%27s_Temple' },
      { label: 'RPGStash — Vaal Ruins Guide 1.0', url: 'https://www.rpgstash.com/blog/poe-2-fate-of-the-vaal-league-vaal-temple-guide' },
      { label: '9SKY — Incursion', url: 'https://ninthskygames.com/en/poe2/mechanics/incursion' },
    ],
  },
  {
    id: 'conquerors',
    name: 'Conquerors of Wraeclast',
    tagline: 'A mecânica da liga atual: exército, facção e guerra por castelos.',
    hub: 'The Last Bastion, a leste do Atlas (depois da campanha)',
    tabletItem: 'Sevira\'s First Signet',
    boss: 'Sevira, Sovereign of Silas',
    firstStep: 'Na liga atual ela começa no Ato 1: em Clearfell, mate os guardas da caravana-prisão e liberte o Varric. A partir daí, pegue todo Supply cache que passar.',
    flow: [
      'Em cada área, mate os guardas dos Supply caches, pegue Supplies e volte ao Varric para planejar a próxima batalha.',
      'Recrute tropas pagando Gold. Nas batalhas, posicione seus grupos, lute junto protegendo as tropas e mate o comandante inimigo.',
      'Pegue a chave do comandante e abra o treasury: é de lá que vêm Gold, itens e material de reforging.',
      'Depois da campanha, vá ao leste do Atlas até The Last Bastion e escolha uma facção: Ezomyte, Maraketh ou Karui. A escolha vale para a liga.',
      'Construa a fortaleza com Supplies: prédios produzem tropas com o tempo.',
      'Liberte até 3 Commanders e envie cada um com tropas e Waystone (e Tablets) para limpar mapas em tempo real, até offline. O loot volta para você.',
      'Derrote os três castelos dos warlords, entre no Sanguar Sanctuary e mate Sevira. Depois abre a guerra da facção por mais de 100 castelos compartilhados.',
    ],
    repeat: 'Missões e caches em mapas para Supplies e Gold, reponha tropas, cerque castelos e rode commanders. Castelo conquistado dá bônus como raridade de itens e mapas especiais.',
    drops: [
      { item: 'Gold e loot de treasury', use: 'recrutar tropas e equipar o personagem' },
      { item: 'Material de reforging', use: 'troca um mod indesejado por um mod fractured travado' },
      { item: 'Bônus de castelo', use: 'raridade de itens e mapas especiais para a facção' },
    ],
    levels: {
      basic: 'Não deixe Supply cache para trás na campanha e lute as batalhas do Varric: é o crafting da liga desde cedo.',
      intermediate: 'Escolha a facção pelo estilo (Ezomyte é a mais versátil para começar) e monte a produção de tropas da fortaleza.',
      advanced: 'Commanders rodando mapas enquanto você farma outra coisa e cercos de castelo com poder de exército suficiente.',
    },
    atlas: {
      points: 'Não tem árvore própria no Atlas: a progressão é fortaleza, tropas e castelos. Combine com a mecânica que você já farma.',
      start: ['Fortaleza produzindo tropas', 'Commanders liberados e rodando mapa'],
      nodes: ['Castelos dão raridade: combine o bônus com seu farm principal'],
    },
    goals: {
      currency: 'Treasury das batalhas e commanders trazendo loot de mapas que você não rodou.',
      item: 'Material de reforging para travar o mod certo na peça.',
      xp: 'Batalhas e mapas dos commanders somam sem parar seu farm principal.',
      boss: 'Três warlords → Sanguar Sanctuary → Sevira.',
    },
    uncertain: 'Mecânica só da liga atual: some quando a liga acabar. Nomes de materiais mudaram em hotfix; confira no jogo.',
    sources: [
      { label: 'ARPGDB — Conquerors of Wraeclast League Guide', url: 'https://arpgdb.com/path-of-exile-2/guides/conquerors-of-wraeclast-league-guide/' },
      { label: 'Metaroad — Conquerors of Wraeclast League Guide', url: 'https://metaroad.gg/poe2/walkthroughs/poe2-conquerors-of-wraeclast-league-guide' },
      { label: 'GamesNews — Conquerors of Wraeclast League Guide', url: 'https://www.gamesnews.gg/guides/poe-2-conquerors-of-wraeclast-league-guide-troops-castles-reforging' },
    ],
  },
];

// Conteudo menor que aparece sozinho no mapa (sem quest/hub/Tablet
// proprio): o que fazer quando aparecer.
export const FARM_MINOR_CONTENT = [
  {
    name: 'Essence',
    what: 'Monstro raro congelado num cristal. Leia o que ele segura, clique 3 vezes no monólito para libertar e mate o monstro fortalecido. Vaal Orb antes de libertar pode melhorar as essências, com risco.',
    drops: 'Essences: craft com modificador garantido (um mod de essência por item).',
  },
  {
    name: 'Strongbox',
    what: 'Baú trancado. Se quiser, aplique currency nele para melhorar recompensa e dificuldade, clique para abrir e mate as ondas que saem.',
    drops: 'Conteúdo conforme o tipo do baú: currency, gear, Waystones e mais.',
  },
  {
    name: 'Shrine',
    what: 'Pilar que buffa os monstros ao redor. Mate os adoradores e interaja para pegar o buff para você por tempo limitado.',
    drops: 'Não dropa direto: o valor é o buff temporário e o loot dos monstros ao redor.',
  },
  {
    name: 'Rogue Exiles',
    what: 'Exilado hostil que joga como personagem, com gear de verdade. Confira os Uniques sob a barra de vida antes de lutar e limpe o redor. Se ele te matar, ele vai embora com tudo.',
    drops: 'O set completo equipado, incluindo os Uniques exibidos.',
  },
  {
    name: 'Azmeri Spirits',
    what: 'Espírito em forma de wisp que foge de você. Siga sem perder de vista: monstros tocados ficam influenciados e um raro tocado é possuído e fortalecido. Mate os influenciados antes e o hospedeiro por último.',
    drops: 'Loot ampliado do possuído e chance de Idols.',
  },
  {
    name: 'Summoning Circle',
    what: 'Estrutura de pedra que invoca um boss de mapa aleatório ao interagir. Círculos extras viram cargas de reativação.',
    drops: 'Loot de boss extra, sem gastar outra Waystone.',
  },
];

export const FARM_SOURCES_NOTE = `Pesquisado em ${FARM_GUIDE_DATE} para a liga ${FARM_LEAGUE}, em fontes públicas. App de fã, não afiliado à Grinding Gear Games. Path of Exile 2 e os nomes do jogo pertencem à GGG; imagens dos cards são ícones de itens baixados em runtime do export público RePoE, com cache, como nas outras abas. Preço e retorno mudam todo dia: este guia ensina o caminho, não promete lucro.`;

// ------------------------------------------------------------------
// English overlay. The PT data above stays untouched (ids, mechanic
// names, tablet items and source URLs are language-independent);
// getFarm*() merge the English text by id/index at render time, so
// switching language re-localizes immediately. Game names stay in
// their original English in the EN text.
const FARM_GOALS_EN = {
  currency: { label: 'Currency', hint: 'currency to buy and craft with' },
  item: { label: 'Specific item', hint: 'a piece or base you want' },
  xp: { label: 'XP / level', hint: 'level up safely' },
  boss: { label: 'Boss', hint: 'reach and farm the mechanic boss' },
};

const FARM_GOAL_STARTERS_WHY_EN = {
  currency: [
    'Grand Expedition is the most cited entry recommendation early in 1.0: currency chests, even without a Tablet at first.',
    'Crafting Omens are the classic prize: you pick them in the altar shop and defer the expensive ones.',
    'Sellable Omens and Bones; with Ulaman, currency chests and the rare finale of the Depths.',
    'Lavish Wombgifts turn into currency and Catalysts on the Genesis Tree, in volume.',
  ],
  item: [
    'Ring, amulet or belt: you choose the type on the Genesis Tree and steer the mods.',
    'Desecration adds a chosen mod (1 of 3) to a rare piece you already have.',
    'Liquid Emotions anoint a Notable on your amulet and craft mods on jewels.',
    'Remnants let you choose the reward; Verisium and runes improve the piece.',
  ],
  xp: [
    'A dense horde of rare monsters in little time. For XP, add Shrines (Enlightening Shrine) and 1 Irradiated Tablet per map to raise the area level.',
    'The mist makes the whole map denser and more rewarding as you push forward.',
    'Many fissures = many rare monsters per map, with no timer kicking you out.',
  ],
  boss: [
    "Kulemak's Invitation drops guaranteed from the Depths commanders: a direct key.",
    'Audience with the King fills up with leftover Tribute; then the Rite opens the Bodach.',
    '300 Splinters become a Breachstone, the Stronghold gives the Sac and the Sac opens Xesht.',
  ],
};

const FARM_ATLAS_INTRO_EN = {
  title: 'Before farming: the Atlas in 1 minute',
  steps: [
    'Finished Act VI? Go to the Ziggurat Refuge, talk to Doryani, take the first Waystone and open the first map in the Map Device.',
    'Complete the first Precursor Tower near the Refuge: the Precursor Fortress rises. Maps with an icon inside it grant points for the main Atlas tree (75 points to fill it; there are more points available than the tree asks for).',
    'Each mechanic has its own tree with its own points: maps near its hub, Books of Knowledge from the quest (2 points each) and the pinnacle boss (3 points per kill when the area is yours). Points from one tree do not go to another.',
    'To force a mechanic into a map, put its Tablet in the Map Device together with the Waystone. A Tablet has 10 uses. A Waystone with more modifiers opens more Tablet slots (up to 3). An empty slot increases random content; filling slots focuses the map on what you chose.',
    'Start with ONE mechanic: one tree with 10 points earns more than five trees with 2. On the main tree, prioritize Waystone/Tablet nodes and magic/rare monster nodes so you never run out of maps.',
    'Careful: main-tree points cannot be respecced — the decision is the order. Multi-choice nodes can switch option for free at any time: Rarity or Pack Size while your build is weak; Effectiveness only once you clear comfortably. Starting order cited in the sources: Eons of Contamination, Eons of Domination, Adaptive Biology, Eons of Escalation, Environment of the Exceptional.',
    'Precursor Towers no longer hold Tablets: today they reveal an Atlas area and grant a Tablet; the first one raises the Fortress. Old tower-route guides are outdated.',
  ],
  sourceLabels: {
    'https://magicfinder.io/poe2-atlas-passive-tree': 'MagicFinder — Atlas Passive Tree 1.0 (mechanic trees)',
    'https://outputlag.com/guides/path-of-exile-2-atlas-passive-points/': 'OutputLag — Atlas points and priorities',
    'https://conquestcapped.com/guides/path-of-exile-2/farming-tier-list/': 'ConquestCapped — farming tier list (12/13/2026)',
  },
};

const FARM_MINOR_CONTENT_EN = {
  Essence: {
    what: 'A rare monster frozen in crystal. Read what it holds, click the monolith 3 times to free it and kill the empowered monster. A Vaal Orb before freeing it can improve the essences, at a risk.',
    drops: 'Essences: crafting with a guaranteed modifier (one essence mod per item).',
  },
  Strongbox: {
    what: 'A locked chest. If you want, apply currency to it to improve the reward and the difficulty, click to open it and kill the waves that come out.',
    drops: 'Contents depend on the box type: currency, gear, Waystones and more.',
  },
  Shrine: {
    what: 'A pillar that buffs the monsters around it. Kill the worshippers and interact to take the buff for yourself for a limited time.',
    drops: 'No direct drops: the value is the temporary buff and the loot from the monsters around it.',
  },
  'Rogue Exiles': {
    what: 'A hostile exile that plays like a character, with real gear. Check the Uniques under its life bar before fighting and clear the area around it. If it kills you, it leaves with everything.',
    drops: 'The full equipped set, including the displayed Uniques.',
  },
  'Azmeri Spirits': {
    what: 'A wisp-like spirit that flees from you. Follow it without losing sight: touched monsters become influenced and a touched rare is possessed and empowered. Kill the influenced ones first and the host last.',
    drops: 'Amplified loot from the possessed monster and a chance of Idols.',
  },
  'Summoning Circle': {
    what: 'A stone structure that summons a random map boss when you interact with it. Extra circles become reactivation charges.',
    drops: 'Extra boss loot, without spending another Waystone.',
  },
};

export function getFarmGoals() {
  if (getLanguage() !== 'en') return FARM_GOALS;
  return FARM_GOALS.map((goal) => ({ ...goal, ...(FARM_GOALS_EN[goal.id] || {}) }));
}

export function getFarmGoalStarters() {
  if (getLanguage() !== 'en') return FARM_GOAL_STARTERS;
  return Object.fromEntries(Object.entries(FARM_GOAL_STARTERS).map(([goalId, starters]) => [
    goalId,
    starters.map((s, i) => ({ ...s, why: FARM_GOAL_STARTERS_WHY_EN[goalId]?.[i] || s.why })),
  ]));
}

export function getFarmAtlasIntro() {
  if (getLanguage() !== 'en') return FARM_ATLAS_INTRO;
  return {
    ...FARM_ATLAS_INTRO,
    title: FARM_ATLAS_INTRO_EN.title,
    steps: FARM_ATLAS_INTRO.steps.map((step, i) => FARM_ATLAS_INTRO_EN.steps[i] || step),
    sources: FARM_ATLAS_INTRO.sources.map((s) => ({
      ...s,
      label: FARM_ATLAS_INTRO_EN.sourceLabels[s.url] || s.label,
    })),
  };
}

export function getFarmMinorContent() {
  if (getLanguage() !== 'en') return FARM_MINOR_CONTENT;
  return FARM_MINOR_CONTENT.map((c) => ({ ...c, ...(FARM_MINOR_CONTENT_EN[c.name] || {}) }));
}

export function getFarmSourcesNote() {
  return t(
    FARM_SOURCES_NOTE,
    `Researched on 12/24/2026 for the ${FARM_LEAGUE} league, from public sources. Fan app, not affiliated with Grinding Gear Games. Path of Exile 2 and the game names belong to GGG; card images are item icons downloaded at runtime from the public RePoE export, with caching, as in the other tabs. Prices and returns change every day: this guide teaches the path, it does not promise profit.`,
  );
}

const FARM_MECHANICS_EN = {
  breach: {
    tagline: 'A rift that opens a timed horde: kill fast to keep it open.',
    hub: 'Monastery of the Keepers, south of the Atlas start (NPC Ailith)',
    firstStep: 'Run your first Breach in a map (it appears on its own or with a Breach Tablet), meet Ailith and go to the Monastery of the Keepers, south of the Atlas. That is where everything is handed in.',
    flow: [
      'In the map, touch the purple hand (Unstable Breach): a circle opens and Hiveborn start pouring out.',
      'Kill Hiveborn fast to fill the bar before it closes. Once full, the rift stabilizes and sends stronger waves from the center (sometimes Vruun, Marshal of Xesht). Kill everything and it closes.',
      'Return to the Monastery of the Keepers and use the Genesis Tree: place a Wombgift and pay Hiveblood to generate a ring, amulet, belt or currency.',
      'In the Keepers of the Flame quest, stabilize the requested rifts and receive a Breachstone from Ailith.',
      'Use the Breachstone on the Atlas to reveal a Breach Stronghold: Hive/Fortress maps where you burn the walls toward the center, call Ailith and defend her while she destroys the Hive.',
      'At the core, kill It That Was Tul and It That Was Esh, take the Breachlord Sac and bring it to the Dreamer in the Monastery: that opens the Twisted Domain and the boss Xesht.',
    ],
    repeat: 'Breach Tablet in your maps to always have Breach. Once you gather 300 Breach Splinters, they become a Revelatory Wombgift and the Genesis Tree turns it into a new Breachstone to reveal another Stronghold.',
    drops: [
      { use: 'Genesis Tree currency; it comes in automatically with every Breach' },
      { use: 'become a ring/amulet/belt/currency on the Genesis Tree, depending on the type' },
      { use: '300 make a Breachstone (the Stronghold key)' },
      { use: 'directed quality on jewellery; they come from the Genesis Tree' },
    ],
    levels: {
      basic: 'Stabilize the rift and spend Hiveblood on Lavish Wombgifts (currency) while you learn. If the circle closes before filling, your area damage is still low for Breach: lower the map tier.',
      intermediate: 'Pick one Wombgift type and focus on it (Lavish for currency, Ornate amulet, Signet ring, Banded belt). Defend Ailith in the Hives without straying far from her.',
      advanced: 'Farm Strongholds with Breachstones, hunt Vruun for Lineage Supports and prepare for the Xesht fight. Tablets with "extra rares on stabilizing" earn more per map.',
    },
    atlas: {
      points: 'Maps near the Monastery of the Keepers and the Stronghold; Xesht grants 3 points per kill (your area). 32-point tree.',
      start: ['Moment of Risk (more rares on stabilizing)', 'Reality Wound if you cannot reach the monsters in time', 'Breeding Program on the Wombgift type you want'],
      nodes: ['Shape the Chains: more effective rares (loot/XP) or more pack size early on', 'Tear Open the Rift: an extra Breachstone makes every Stronghold map more rewarding', 'Sole Purpose: only for Hive farming (strengthens Ailith)'],
    },
    goals: {
      currency: 'Breeding Program on Lavish + Genesis Tree focused on currency/Catalysts.',
      item: 'Breeding Program on the piece type (ring/amulet/belt) and a directed Genesis womb.',
      xp: 'Shape the Chains on pack size/effectiveness and dense maps; Breach is a horde in little time.',
      boss: 'Gather 300 Splinters → Breachstone → Stronghold → Sac → Xesht.',
    },
    uncertain: 'Sources disagree on whether the quest asks for the first Breach plus five more, or five in total. Follow the quest counter in game.',
  },
  abyss: {
    tagline: 'Fissures in the ground: close them one by one to the pit and loot the chest.',
    hub: 'Well of Souls, east of the Atlas start',
    firstStep: 'Complete your first Abyss in a map: that reveals the Well of Souls east of the Atlas and starts the Abyssal Power quest. Talk to the Lurking Creature there.',
    flow: [
      'Find a green fissure in the ground and kill the monsters around it: it starts closing toward the pit.',
      'Follow the fissure killing until it reaches the pit. A pit can have several fissures: close them all.',
      'The pit releases a wave of abyssal monsters. Kill them all to seal it and open the Abyssal Trove, if one appears.',
      'The last Abyss in the map can open the Abyssal Depths, an underground dungeon: rares with abyssal modifiers and chests at the end. Dying there closes the entrance.',
      "In the quest, close the great wounds north, south and east of the Well of Souls, facing Vandroth and Tasgul, and receive Kulemak's Invitation.",
      'Return to the Well of Souls and use the invitation to descend and face the Vessel of Kulemak.',
      'Crafting: use a Bone on a rare item to add a hidden Desecrated mod, take it to the Well of Souls and choose 1 of 3 revealed mods.',
    ],
    repeat: "Abyss Tablet in your maps. In area level 79+ maps, the special Depths with Tasgul or Vandroth drops Kulemak's Invitation guaranteed to repeat the boss.",
    drops: [
      { use: 'Desecration: a chosen mod on a weapon, armour, jewellery, jewel or Waystone' },
      { use: 'they control Desecration (e.g. forcing a mod from a faction); sellable' },
      { use: 'key to the Vessel of Kulemak' },
      { item: 'Lineage Supports and Depths/boss uniques', use: 'rare prizes from the end of the Depths and from Kulemak' },
    ],
    levels: {
      basic: 'Close fissures, open the Troves and descend into every Depths that opens. Keep the Bones: they are the mechanic crafting.',
      intermediate: 'Choose your faction in Balance of Power: Ulaman is the safest currency route for most players; Amanamu has a higher ceiling but means dealing with the snakes and the darkness cloud.',
      advanced: 'Three cheap Abyss Tablets per map and always do the Depths: in 1.0 the valuable Omens drop mainly at the end of the Depths. Amanamu for Kulemak invitations in volume.',
    },
    atlas: {
      points: 'Maps along the fissures of the Well of Souls; Vessel of Kulemak grants 3 points per kill (your area); Books of Knowledge grant 2 each. 35-point tree.',
      start: ['Balance of Power (chooses the faction)', 'Vile Treasures on Omens', 'From Below (one extra pit)'],
      nodes: ['Strange Aversions: faction chest type (Ulaman = currency)', 'Shadow of Undeath: Rogue Exiles near the Abyss can come back Lichborn', 'Lord of the Pit: end-of-tree keystone'],
    },
    goals: {
      currency: 'Ulaman + Vile Treasures (Omens) + three Tablets; descend into every Depths.',
      item: 'Bones + Desecration Omens to put the missing mod on your piece.',
      xp: 'Many fissures per map = many rares; no timer kicking you out.',
      boss: 'Area 79+ Depths with Tasgul/Vandroth drops the invitation; use it at the Well of Souls.',
    },
    uncertain: "In 1.0, a Rogue Exile near an Abyss does not always become Lichborn and Amanamu's Void Omen became a chance, not a guarantee. Old guides describe the previous behaviour.",
  },
  delirium: {
    tagline: 'Step through the mirror and run inside the mist: the deeper you go, the better the loot.',
    hub: 'The Withered Willow, southwest of the Atlas start (Elder Madox)',
    firstStep: 'Step through your first Delirium Mirror in a map and free Elder Madox trapped in the mist. Then go to the hub southwest of the Atlas and talk to him.',
    flow: [
      'Step through the mirror at the start of the map: the mist spreads in a ring and the monsters inside it become stronger and more rewarding.',
      'Stay inside the mist and push toward the map boss, breaking the Mirror Shards at the marked depths. Staying out of the mist for a few seconds ends the encounter.',
      'Take the Delirium Tablet from Madox and kill 5 map bosses under Delirium; return to him to unlock the Decanter of Madness (anointing a Notable on an amulet).',
      'When you kill a boss in Delirium, a Grand Mirror can appear in a neighbouring map: there the boss is duplicated. Kill both.',
      'Use the Grand Mirror to spread mist over several connected maps (Trial of Madness), including a locked Simulacrum.',
      'Kill rares and bosses in the misted maps to raise Deliriousness; at 100%, the Simulacrum opens.',
      "Win the Simulacrum waves, take the Raven's Reflection and return to the hub: place it in the mirror to face Tangmazu, the Raven Trickster.",
    ],
    repeat: 'Delirium Tablet in your maps; new Grand Mirrors come from bosses in Delirium. 300 Simulacrum Splinters also form a Simulacrum (the tree node that makes splinters drop comes first).',
    drops: [
      { use: '3 anoint a Notable on an amulet at the Decanter; they also craft mods on jewels' },
      { use: '300 form a Simulacrum' },
      { use: 'key to Tangmazu, drops at the end of the Simulacrum' },
    ],
    levels: {
      basic: 'Step through the mirror, follow the mist to the boss and do not stop to pick up trash on the way: the mist does not wait.',
      intermediate: 'Unlock the Decanter and anoint a useful Notable on your amulet. Three matching emotions upgrade a tier at the Reforging Bench.',
      advanced: 'Chain Grand Mirrors and Trials of Madness for repeated Simulacrums; stacking Tablets increases the mist scale (and the danger).',
    },
    atlas: {
      points: 'Each finished delirious map near the hub grants a tree point; the pinnacle boss grants 3 per kill (your area). 31-point tree.',
      start: ['Node that makes Simulacrum Splinters drop ("Is this about me... or you?")', 'Grand Mirror chance nodes', 'Recurring Nightmares (keystone, changes how the Grand Mirror mist spreads)'],
      nodes: ['Emotion/mist Notables depending on your farm', 'Avoid stacking difficulty before your build can handle deep mist'],
    },
    goals: {
      currency: 'High-tier Liquid Emotions and repeated Simulacrums are the sellable product.',
      item: 'Anoint the right Notable on your amulet; emotions also craft jewels.',
      xp: 'A whole dense map inside the mist, if your build clears fast without stopping.',
      boss: "Grand Mirror → Trial of Madness → 100% → Simulacrum → Raven's Reflection → Tangmazu.",
    },
    uncertain: 'Guides disagree on splinter details and on the hub name in old wiki pages. Follow the name and counters shown in game.',
  },
  ritual: {
    tagline: 'Altars that resurrect the dead: kill them again and spend the Tribute in the shop.',
    hub: 'Caer Tarth, west of the Atlas start (NPC Aoife)',
    boss: 'The Bodach (before: The King in the Mists)',
    firstStep: 'Run your first Ritual in an endgame map, complete the altars, talk to Aoife and go to Caer Tarth, west of the Atlas.',
    flow: [
      'Find the map altars (3 or 4) and kill the monsters inside each circle until you can activate it.',
      'Activate the altar: the area closes and the monsters killed there resurrect. Kill them again to earn Tribute. Each following altar also resurrects those from the previous ones: the last is the hardest.',
      'With all altars done, open the Favours: in the endgame they are Uniques and Omens. Buy, reroll the list or defer an expensive item by paying part of it so it comes back cheaper later.',
      'Tribute does not leave the map: spend it all before leaving. Offer what is left to the King to fill the An Audience with the King bar.',
      'With the Audience, the Crux of Nothingness appears on the Atlas: kill The King in the Mists and take the Head of the King.',
      'Bring the head to the effigy in Caer Tarth and choose 5 connected maps for the Rite of the Nameless: complete the Rituals in sequence and collect the pieces.',
      'Return to Caer Tarth, assemble the effigy with the 5 pieces (Call of the Shadows) and face The Bodach.',
    ],
    repeat: 'Ritual Tablet in your maps. The Audience → King → Head → Rite cycle repeats; 5 Call of the Shadows on the effigy reopen the Bodach.',
    drops: [
      { item: 'Crafting Omens', use: 'they control orbs (e.g. Whittling, Sinistral/Dextral Annulment/Erasure); the farm prize' },
      { item: 'Favours Uniques', use: 'bought with Tribute or deferred until they fit your budget' },
      { use: 'keys to the King and to the Rite of the Nameless' },
      { use: '5 on the effigy open the Bodach' },
    ],
    levels: {
      basic: 'Kill inside the circle, activate, kill again and spend all Tribute before leaving the map. Defer an expensive Omen instead of letting it pass.',
      intermediate: 'Drag packs (and Rogue Exiles) into the circle before killing: more resurrected = more Tribute. Keep enough Tribute for the reroll without being unable to defer.',
      advanced: "Rite of the Nameless in sequence for the Bodach and Queen's Ritual after it. Know which Omens are always worth deferring.",
    },
    atlas: {
      points: 'Maps around Caer Tarth and the questline; the Bodach grants 3 points per kill (your area). 36-point tree.',
      start: ['Tempting Offers (extra Favours reroll)', 'Patient Devotion (cheaper deferring)', 'Royal Tithe (faster progress toward the Audience)'],
      nodes: ['Reborn in Shadow and Bring Forth the Unseen on the way', "Mysterious Rites: chance of Queen's Ritual after the Bodach", "Keystones Invigorated Sacrifices and Traveller's Woe depending on your goal"],
    },
    goals: {
      currency: 'Crafting Omens deferred and sold; it is the shop you pay for in kills.',
      item: 'A specific Unique in the Favours: defer it until the price fits your Tribute.',
      xp: 'Killing everything twice pays off, but Ritual is about the shop, not XP.',
      boss: 'Offer leftover Tribute → Audience → King → Head → 5-map Rite → Bodach.',
    },
    uncertain: 'One guide says 6 maps in the Rite; the wiki and the other guides say 5. Follow the quest counter in game.',
  },
  expedition: {
    tagline: 'Excavation with explosives: you plan the chain and choose the reward.',
    hub: 'Ruins of Kingsmarch, southeast of the Atlas start (Farrow, Dannig, Makoru)',
    boss: 'The Aberration (before: Medved, Vorana, Uhtred, Olroth)',
    firstStep: 'Unlike the others: after your first map, return to the Ziggurat Refuge, talk to Farrow, go to the Ruins of Kingsmarch to the southeast and talk to Dannig and Makoru to get the first Logbook.',
    flow: [
      'At the excavation site, look at the markers: red flags are runic monsters, floating stones are Verisium Remnants, plaques are chests.',
      'Click a Remnant before blasting and choose its reward (rune, orb, skill). More runes = more monster waves.',
      'Place the explosive chain linking what you want to unearth and trigger the Detonator.',
      'Kill whatever comes out of the ground, wave by wave, and take the reward you chose on the Remnant.',
      'Use an Expedition Logbook at the ocean edge of the Atlas, near Kingsmarch, to reveal new islands. The Rumours show what is coming on the islands.',
      'Follow the quest through the leaders in order: Medved → Vorana → Uhtred → Olroth, returning to Kingsmarch between steps with the quest Logbooks.',
      'Olroth drops the Shattered Triskelion: repair it with Dannig/at the Verisium Anvil, sail with Makoru to the Verisium Crater and kill The Aberration.',
    ],
    repeat: 'Expedition Tablet in your maps to farm Logbooks (mainly from runic monsters). A Logbook reveals new islands and Grand Expeditions, the large version of the excavation. A Saga in your inventory forces its leader in the next Logbook.',
    drops: [
      { use: 'Runeforging: adds Ward and improves equipment at the Verisium Anvil' },
      { item: 'Runes and Alloys', use: 'socketing and equipment crafting, chosen on the Remnants' },
      { item: 'Expedition Logbooks and Sagas', use: 'they reveal islands and force a specific leader' },
      { item: 'Remnant reward', use: 'you choose before blasting: currency, rune, skill and more' },
    ],
    levels: {
      basic: 'It is the most plannable mechanic for a weak build: you decide the size of the fight. Start by linking few markers and one Remnant.',
      intermediate: 'Prioritize Remnants and large flags (Logbook). Read the Rumours before confirming the Logbook.',
      advanced: 'Grand Expeditions and Sagas to target a leader/reward; a many-rune Remnant only with a build that can handle the waves.',
    },
    atlas: {
      points: 'Points come from the questline bosses in the ocean (not from maps around the hub); The Aberration grants 6 per kill. 24-point tree.',
      start: ['Do the leaders questline first: it is what fills the tree', 'Explosive/reward keystones depending on your style'],
      nodes: ['Strategic Advantage, Cultivate the Sea, Expanding Territory, Double or Nothing, Calculated Investment, Steady Development are the cited keystones'],
    },
    goals: {
      currency: 'A Remnant with a currency reward chosen by you, without depending on a random drop.',
      item: 'Verisium and runes to improve the piece you already use.',
      xp: 'You control the wave size; good for a still-weak build.',
      boss: 'Quest Logbooks: Medved → Vorana → Uhtred → Olroth → Triskelion → Aberration.',
    },
    uncertain: 'Sources disagree on details of the Expedition tree in 1.0; the questline points are the confirmed path.',
  },
  temple: {
    tagline: 'Energize beacons, build your temple room by room and run it.',
    hub: 'Vaal Ruins / Lira Vaal, northeast of the Atlas start',
    firstStep: 'The first Ancient Beacons appear in the campaign (Act 3). In the endgame, the first beacon in a map reveals the Vaal Ruins to the northeast. Gather 6 Energised Crystals and go to the Temple Console.',
    flow: [
      'Find an Ancient Beacon in the map, kill the monsters around it and step on/activate the beacon to energize it and take the crystal.',
      'Repeat until you have 6 Energised Crystals: that is the cost of one temple run.',
      'At the Vaal Ruins, use the Temple Console: you receive Room Cards and place rooms and paths connected from the entrance, on a 9x9 grid.',
      'Click Run Temple and clear the rooms you built. Return to the console and finish: some rooms destabilize and vanish, the rest stays for the next build.',
      "Progress to the Architect's Chamber and kill Xipocado, Royal Architect, to unlock medallions and exclusive rooms at his console.",
      "In an area level 75+ temple, take the Royal Access Chamber, connect it and the Atziri's Chamber to the entrance and complete the ritual to open the door.",
      'Kill Atziri, the Red Queen, take her medallion and open the chamber vault.',
    ],
    repeat: 'Temple Tablet adds beacons to any map; maps near the Vaal Ruins already have a beacon. Crystals can be stockpiled and each run costs 6.',
    drops: [
      { use: 'quality above the maximum, with a corruption risk' },
      { use: 'corruption currency from the temple rooms' },
      { item: 'Medallions and room loot', use: 'better rooms = better rewards; Atziri has her own uniques' },
    ],
    levels: {
      basic: 'Energize beacons, build a simple connected path and run the temple without trying to optimize the grid.',
      intermediate: "Aim for the Architect's Chamber to unlock medallions and exclusive rooms; think about the path before spending the crystals.",
      advanced: '75+ temple with the Royal Access Chamber for repeated Atziri and connected high-tier rooms.',
    },
    atlas: {
      points: 'Maps near the Vaal Ruins/Lira Vaal grant Temple tree points; Atziri grants points per kill (exact amount differs between sources). 36-point tree.',
      start: ['Stolen Authority (more medallions)', 'Expanded Designs', 'Beacon/crystal nodes on the way'],
      nodes: ['The tree has a single keystone; prioritize whatever increases crystals and medallions'],
    },
    goals: {
      currency: 'Corruption rooms and Vaal currency; sell what your build does not use.',
      item: 'Quality above the maximum and directed corruption in the right rooms.',
      xp: 'A temple built by you, at your pace; it is not the fastest XP farm.',
      boss: 'Architect in a 75+ temple → Royal Access Chamber → Atziri.',
    },
    uncertain: 'Sources disagree on when the "past" version of the temple unlocks and on the stockpiled crystal cap. Check in game.',
  },
  conquerors: {
    tagline: 'The current league mechanic: army, faction and war over castles.',
    hub: 'The Last Bastion, east of the Atlas (after the campaign)',
    firstStep: 'In the current league it starts in Act 1: in Clearfell, kill the prison caravan guards and free Varric. From then on, take every Supply cache you pass.',
    flow: [
      'In each area, kill the Supply cache guards, take Supplies and return to Varric to plan the next battle.',
      'Recruit troops paying Gold. In battles, position your groups, fight alongside them protecting the troops and kill the enemy commander.',
      'Take the commander key and open the treasury: that is where Gold, items and reforging material come from.',
      'After the campaign, go east on the Atlas to The Last Bastion and choose a faction: Ezomyte, Maraketh or Karui. The choice lasts for the league.',
      'Build the fortress with Supplies: buildings produce troops over time.',
      'Free up to 3 Commanders and send each one with troops and a Waystone (and Tablets) to clear maps in real time, even offline. The loot comes back to you.',
      'Defeat the three warlord castles, enter the Sanguar Sanctuary and kill Sevira. Then the faction war opens over more than 100 shared castles.',
    ],
    repeat: 'Missions and caches in maps for Supplies and Gold, replenish troops, besiege castles and run commanders. A conquered castle grants bonuses such as item rarity and special maps.',
    drops: [
      { item: 'Gold and treasury loot', use: 'recruit troops and gear up your character' },
      { item: 'Reforging material', use: 'swaps an unwanted mod for a locked fractured mod' },
      { item: 'Castle bonuses', use: 'item rarity and special maps for the faction' },
    ],
    levels: {
      basic: "Do not leave Supply caches behind in the campaign and fight Varric's battles: it is the league crafting from early on.",
      intermediate: 'Choose the faction by style (Ezomyte is the most versatile to start) and set up fortress troop production.',
      advanced: 'Commanders running maps while you farm something else and castle sieges with enough army power.',
    },
    atlas: {
      points: 'It has no Atlas tree of its own: progression is fortress, troops and castles. Combine it with the mechanic you already farm.',
      start: ['Fortress producing troops', 'Commanders freed and running maps'],
      nodes: ['Castles grant rarity: combine the bonus with your main farm'],
    },
    goals: {
      currency: 'Battle treasuries and commanders bringing loot from maps you did not run.',
      item: 'Reforging material to lock the right mod on your piece.',
      xp: 'Battles and commander maps add up without stopping your main farm.',
      boss: 'Three warlords → Sanguar Sanctuary → Sevira.',
    },
    uncertain: 'Current-league-only mechanic: it disappears when the league ends. Material names changed in a hotfix; check in game.',
  },
};

// Localized mechanics for the current language. Ids, names and
// tablet items are identical in both languages.
export function getFarmMechanics() {
  if (getLanguage() !== 'en') return FARM_MECHANICS;
  return FARM_MECHANICS.map((m) => {
    const en = FARM_MECHANICS_EN[m.id];
    if (!en) return m;
    return {
      ...m,
      ...en,
      drops: m.drops.map((d, i) => ({ ...d, ...(en.drops?.[i] || {}) })),
      levels: { ...m.levels, ...en.levels },
      atlas: {
        ...m.atlas,
        ...en.atlas,
        start: m.atlas.start.map((n, i) => en.atlas?.start?.[i] || n),
        nodes: m.atlas.nodes.map((n, i) => en.atlas?.nodes?.[i] || n),
      },
      goals: { ...m.goals, ...en.goals },
    };
  });
}
