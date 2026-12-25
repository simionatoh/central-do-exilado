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
