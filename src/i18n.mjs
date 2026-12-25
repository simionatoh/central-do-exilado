// Traducao de exibicao pt-BR dos nomes do jogo.
//
// Regra: o nome em portugues e o visivel; o nome original em ingles
// continua sendo o identificador interno (dados salvos, CSV, preco,
// busca). Nada aqui muda dado nenhum — e so a camada de exibicao.
//
// Fontes das traducoes (consultadas em 24/12/2026): localizacao
// oficial da GGG em br.pathofexile.com / br.pathofexile2.com, PoE2DB
// em portugues (poe2db.tw/pt), que reproduz o texto do cliente
// pt-BR, e guias brasileiros que usam os nomes do cliente
// (metabot.gg/pt_BR, poe2brasil, solojugadores). Onde o cliente
// brasileiro mantem o ingles (Hardcore, Solo Self-Found, nome da
// liga na tela de criacao), mantemos tambem e dizemos isso nas
// fontes. Nomes proprios sem traducao consagrada (Xesht, Kulemak,
// Ailith, Wraeclast) ficam como estao.

import { NODE_NAMES_PT, GEM_NAMES_PT, ITEM_NAMES_PT, STAT_TEMPLATES_PT } from './i18nGameData.mjs';

export const TRANSLATION_SOURCES = [
  { label: 'GGG — notas oficiais em português (br.pathofexile.com)', url: 'https://br.pathofexile.com/forum/view-thread/3740802' },
  { label: 'GGG — lançamento 1.0 em português (br.pathofexile2.com)', url: 'https://pathofexile2.com/community/post/1216' },
  { label: 'PoE2DB em português (texto do cliente pt-BR)', url: 'https://poe2db.tw/pt/Abyssal_Modifiers' },
  { label: 'Guia de moedas em português (nomes do cliente)', url: 'https://metabot.gg/pt_BR/path-of-exile-2/guides/currency-guide' },
  { label: 'Glossário em português', url: 'https://metabot.gg/pt_BR/path-of-exile-2/glossary' },
  { label: 'GGG — Protetores da Chama (Ordem dos Protetores da Chama)', url: 'https://br.pathofexile.com/keepers' },
  { label: 'PoE2DB em português — Consequência Sombria', url: 'http://Poe2db.tw/pt/Dark_Consequence' },
  { label: 'PoE2DB em português — Espírito do Urso', url: 'http://Poe2db.tw/pt/Spirit_of_the_Bear' },
  { label: 'PoE2DB em português — árvore de passivas (nós e estatísticas)', url: 'https://poe2db.tw/pt/passive-skill-tree/' },
  { label: 'PoE2DB em português — gemas de habilidade e reforço', url: 'https://poe2db.tw/pt/Skill_Gems' },
  { label: 'PoE2DB em português — itens únicos e bases', url: 'https://poe2db.tw/pt/Unique_item' },
];

export const TRANSLATION_NOTE = 'Nomes em português seguindo o cliente brasileiro do jogo '
  + '(notas oficiais da GGG e PoE2DB em português). Hardcore e Solo Self-Found ficam em inglês '
  + 'porque é assim no cliente brasileiro; nomes próprios (Xesht, Kulemak, Ailith) também ficam. '
  + 'A busca aceita o nome em português e em inglês.';

// Idioma da interface e dos nomes do jogo. Padrao: portugues —
// primeira abertura e qualquer estado sem escolha salva abrem em
// portugues; English so quando a pessoa seleciona na combo de
// Configuracoes. A escolha persiste e vale na hora, sem reiniciar.
export const LANGUAGE_KEY = 'central_idioma';
export const LANGUAGE_EVENT = 'central-idioma-mudou';

function loadLanguage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(LANGUAGE_KEY) === 'en') return 'en';
  } catch { /* sem storage: portugues */ }
  return 'pt';
}

let currentLanguage = loadLanguage();

export function getLanguage() {
  return currentLanguage;
}

export function setLanguage(lang) {
  currentLanguage = lang === 'en' ? 'en' : 'pt';
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANGUAGE_KEY, currentLanguage);
  } catch { /* escolha vale para a sessao */ }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(LANGUAGE_EVENT));
  }
  return currentLanguage;
}

// Texto de interface nos dois idiomas: t('Baú', 'Stash').
export function t(pt, en) {
  return currentLanguage === 'en' ? en : pt;
}

// Dicionario principal: nome do jogo (ingles) -> exibicao pt-BR.
export const PT_BR = {
  // Mecanicas de farm / conteudo
  Breach: 'Fenda',
  Breaches: 'Fendas',
  Abyss: 'Abismo',
  Delirium: 'Delírio',
  Ritual: 'Ritual',
  Expedition: 'Expedição',
  "Atziri's Temple": 'Templo de Atziri',
  "Atziri's Temple (Vaal)": 'Templo de Atziri (Vaal)',
  'Ancient Beacon': 'Farol Ancestral',
  'Ancient Beacons': 'Faróis Ancestrais',
  beacon: 'farol',
  beacons: 'faróis',
  Beacon: 'Farol',
  Beacons: 'Faróis',
  bosses: 'chefões',
  pinnacle: 'final',
  kill: 'abate',
  hub: 'centro',
  'Atziri Temple': 'Templo de Atziri',
  'Vaal Temple': 'Templo Vaal',
  Temple: 'Templo',
  'Conquerors of Wraeclast': 'Conquistadores de Wraeclast',
  Essence: 'Essência',
  Essences: 'Essências',
  Strongbox: 'Caixa-forte',
  Strongboxes: 'Caixas-forte',
  Shrine: 'Altar',
  Shrines: 'Altares',
  'Rogue Exiles': 'Exilados Renegados',
  'Rogue Exile': 'Exilado Renegado',
  'Azmeri Spirits': 'Espíritos Azmeri',
  'Azmeri Spirit': 'Espírito Azmeri',
  'Summoning Circle': 'Círculo de Invocação',
  'Grand Expedition': 'Grande Expedição',
  // Atlas / endgame
  Waystone: 'Pedra-guia',
  Waystones: 'Pedras-guia',
  Tablet: 'Tábua',
  Tablets: 'Tábuas',
  'Precursor Tablet': 'Tábua Precursora',
  'Precursor Tablets': 'Tábuas Precursoras',
  'Map Device': 'Dispositivo de Mapas',
  'Atlas tree': 'Árvore do Atlas',
  'Atlas Passive Tree': 'Árvore de Habilidades Passivas do Atlas',
  'Precursor Tower': 'Torre Precursora',
  'Precursor Towers': 'Torres Precursoras',
  'Precursor Fortress': 'Fortaleza Precursora',
  'Ziggurat Refuge': 'Refúgio Zigurate',
  'Atlas Masters': 'Mestres do Atlas',
  Arbiter: 'Árbitro',
  Irradiated: 'Irradiado',
  'Books of Knowledge': 'Livros do Conhecimento',
  'Book of Knowledge': 'Livro do Conhecimento',
  // Hubs e lugares das mecanicas
  'Keepers of the Flame': 'Protetores da Chama',
  'Order of the Keepers of the Flame': 'Ordem dos Protetores da Chama',
  'Monastery of the Keepers': 'Monastério dos Protetores',
  Monastery: 'Monastério',
  Dreamer: 'Sonhador',
  'Genesis Tree': 'Árvore de Gênese',
  'Breach Stronghold': 'Fortaleza da Fenda',
  Stronghold: 'Fortaleza',
  'Twisted Domain': 'Domínio Retorcido',
  'Well of Souls': 'Poço das Almas',
  'Abyssal Depths': 'Profundezas Abissais',
  Depths: 'Profundezas',
  'The Withered Willow': 'O Salgueiro Murcho',
  'Ruins of Kingsmarch': 'Ruínas de Kingsmarch',
  'Vaal Ruins': 'Ruínas Vaal',
  'The Last Bastion': 'O Último Bastião',
  'Royal Access Chamber': 'Câmara de Acesso Real',
  // Itens das mecanicas
  Hiveblood: 'Sangue da Colmeia',
  Wombgift: 'Dádiva do Ventre',
  Wombgifts: 'Dádivas do Ventre',
  'Lavish Wombgift': 'Dádiva do Ventre Pródiga',
  'Lavish Wombgifts': 'Dádivas do Ventre Pródigas',
  'Ornate Wombgift': 'Dádiva do Ventre Ornamentada',
  'Signet Wombgift': 'Dádiva do Ventre de Sinete',
  'Banded Wombgift': 'Dádiva do Ventre Listrada',
  'Revelatory Wombgift': 'Dádiva do Ventre Reveladora',
  Catalyst: 'Catalisador',
  Catalysts: 'Catalisadores',
  'Breach Splinter': 'Fragmento da Fenda',
  'Breach Splinters': 'Fragmentos da Fenda',
  Breachstone: 'Pedra de Fenda',
  'Breachlord Sac': 'Saco do Lorde da Fenda',
  'Unstable Breach': 'Fenda Instável',
  Hiveborn: 'Nascidos da Colmeia',
  Hive: 'Colmeia',
  Hives: 'Colmeias',
  Bones: 'Ossos',
  Jawbone: 'Mandíbula',
  Rib: 'Costela',
  Collarbone: 'Clavícula',
  Cranium: 'Crânio',
  Vertebrae: 'Vértebras',
  'Abyss Omens': 'Presságios do Abismo',
  Omens: 'Presságios',
  Omen: 'Presságio',
  Desecration: 'Profanação',
  "Kulemak's Invitation": 'Convite de Kulemak',
  'Vessel of Kulemak': 'Receptáculo de Kulemak',
  'Liquid Emotions': 'Emoções Líquidas',
  'Simulacrum Splinters': 'Fragmentos de Simulacro',
  Simulacrum: 'Simulacro',
  "Raven's Reflection": 'Reflexo do Corvo',
  'Grand Mirror': 'Grande Espelho',
  'Trial of Madness': 'Provação da Loucura',
  Decanter: 'Decantador',
  Tribute: 'Tributo',
  Favours: 'Favores',
  'An Audience with the King': 'Uma Audiência com o Rei',
  'Audience with the King': 'Audiência com o Rei',
  'Head of the King': 'Cabeça do Rei',
  'Rite of the Nameless': 'Rito dos Inominados',
  'Call of the Shadows': 'Chamado das Sombras',
  effigy: 'efígie',
  'The King in the Mists': 'O Rei nas Brumas',
  'King in the Mists': 'Rei nas Brumas',
  Runes: 'Runas',
  Rune: 'Runa',
  Alloys: 'Ligas Metálicas',
  Remnant: 'Vestígio',
  Remnants: 'Vestígios',
  'Expedition Logbooks': 'Diários de Expedição',
  Logbooks: 'Diários',
  Sagas: 'Sagas',
  Runeforging: 'Forja Rúnica',
  'Verisium Anvil': 'Bigorna de Verísio',
  Verisium: 'Verísio',
  'Vaal Infusers': 'Infusores Vaal',
  'Orbs of Sacrifice': 'Orbes do Sacrifício',
  'Vaal Cultivation Orb': 'Orbe de Cultivo Vaal',
  Medallions: 'Medalhões',
  Gold: 'Ouro',
  treasury: 'tesouraria',
  warlords: 'senhores da guerra',
  // Currencies
  'Exalted Orb': 'Orbe Exaltado',
  'Chaos Orb': 'Orbe do Caos',
  'Divine Orb': 'Orbe Divino',
  'Orb of Transmutation': 'Orbe da Transmutação',
  'Orb of Augmentation': 'Orbe da Ampliação',
  'Regal Orb': 'Orbe Real',
  'Orb of Alchemy': 'Orbe da Alquimia',
  'Vaal Orb': 'Orbe Vaal',
  'Orb of Annulment': 'Orbe da Anulação',
  'Fracturing Orb': 'Orbe Talhador',
  'Mirror of Kalandra': 'Espelho de Kalandra',
  'Orb of Chance': 'Orbe da Chance',
  "Hinekora's Lock": 'Trança de Hinekora',
  "Jeweller's Orb": 'Orbe do Joalheiro',
  "Artificer's Orb": 'Orbe do Artífice',
  "Arcanist's Etcher": 'Gravador do Arcanista',
  "Armourer's Scrap": 'Sucata do Armeiro',
  "Blacksmith's Whetstone": 'Lima do Ferreiro',
  "Glassblower's Bauble": 'Bugiganga do Vidreiro',
  "Gemcutter's Prism": 'Prisma do Lapidário',
  'Scroll of Wisdom': 'Pergaminho de Sabedoria',
  'Orb of Scouring': 'Orbe da Purificação',
  'Chromatic Orb': 'Orbe Cromático',
  "Cartographer's Chisel": 'Cinzel do Cartógrafo',
  'Orb of Alteration': 'Orbe da Alteração',
  'Orb of Fusing': 'Orbe da Fusão',
  'Exalted Shard': 'Lasca Exaltada',
  'Divine Shard': 'Lasca Divina',
  'Transmutation Shard': 'Lasca de Transmutação',
  'Regal Shard': 'Lasca Real',
  'Chance Shard': 'Lasca de Chance',
  "Artificer's Shard": 'Lasca do Artífice',
  Currency: 'Moeda',
  currency: 'moeda',
  // Classes e ascendencias
  Warrior: 'Guerreiro',
  Titan: 'Titã',
  Warbringer: 'Arauto da Guerra',
  'Smith of Kitava': 'Ferreiro de Kitava',
  Ranger: 'Patrulheira',
  Deadeye: 'Atiradora',
  Pathfinder: 'Desbravadora',
  Witch: 'Bruxa',
  Infernalist: 'Infernalista',
  'Blood Mage': 'Maga Sangrenta',
  Lich: 'Lich',
  'Abyssal Lich': 'Lich Abissal',
  Sorceress: 'Feiticeira',
  Stormweaver: 'Tempesta',
  Chronomancer: 'Cronomante',
  'Disciple of Varashta': 'Discípula de Varashta',
  Mercenary: 'Mercenário',
  Witchhunter: 'Caçador de Bruxas',
  'Gemling Legionnaire': 'Legionário Gemante',
  Tactician: 'Estrategista',
  Monk: 'Monge',
  Invoker: 'Invocador',
  'Acolyte of Chayula': 'Acólito de Chayula',
  'Martial Artist': 'Artista Marcial',
  Huntress: 'Caçadora',
  Amazon: 'Amazona',
  Ritualist: 'Ritualista',
  'Spirit Walker': 'Andarilha Espiritual',
  Druid: 'Druida',
  Shaman: 'Xamã',
  Oracle: 'Oráculo',
  Marauder: 'Marauder',
  Templar: 'Templário',
  Shadow: 'Sombra',
  Duelist: 'Duelista',
  Knight: 'Cavaleiro',
  'Master at Arms': 'Mestre de Armas',
  Assassin: 'Assassino',
  Infiltrator: 'Infiltrador',
  // Armas e slots
  Bow: 'Arco',
  Crossbow: 'Besta',
  Spear: 'Lança',
  Quarterstaff: 'Bordão',
  Mace: 'Maça',
  Sword: 'Espada',
  Dagger: 'Adaga',
  Talisman: 'Talismã',
  Wand: 'Varinha',
  Staff: 'Cajado',
  Sceptre: 'Cetro',
  Traps: 'Armadilhas',
  Shield: 'Escudo',
  Buckler: 'Broquel',
  Quiver: 'Aljava',
  Focus: 'Foco',
  Helmet: 'Elmo',
  'Body Armour': 'Armadura de Corpo',
  Gloves: 'Luvas',
  Boots: 'Botas',
  Belt: 'Cinto',
  Amulet: 'Amuleto',
  Ring: 'Anel',
  Flask: 'Frasco',
  Charm: 'Patuá',
  Jewel: 'Joia',
  Jewels: 'Joias',
  'Base Jewels': 'Joias da Árvore',
  // Sistema
  'Weapon Set': 'Conjunto de Armas',
  'Weapon Set 2': 'Conjunto de Armas 2',
  'Weapon Set 3': 'Conjunto de Armas 3',
  'skill gem': 'gema de habilidade',
  'support gem': 'gema de reforço',
  'Lineage Supports': 'Reforços de Linhagem',
  'passive tree': 'árvore de passivas',
  Notable: 'Notável',
  'Jewel Socket': 'Encaixe de Joia',
  Mastery: 'Maestria',
  'Weapon Set 1': 'Conjunto de Armas 1',
  Keystone: 'Passiva Fundamental',
  Spirit: 'Espírito',
  'Spirit of the Bear': 'Espírito do Urso',
  'Spirit of the Wolf': 'Espírito do Lobo',
  'Hide of the Bear': 'Pele do Urso',
  'Molten Claw': 'Garra Derretida',
  Life: 'Vida',
  Mana: 'Mana',
  Resistance: 'Resistência',
  Resistances: 'Resistências',
  'Cold Resistance': 'Resistência a Frio',
  'Fire Resistance': 'Resistência a Fogo',
  'Lightning Resistance': 'Resistência a Raio',
  'Chaos Resistance': 'Resistência a Caos',
  'Elemental Resistances': 'Resistências Elementais',
  'maximum Life': 'Vida máxima',
  'maximum Mana': 'Mana máxima',
  'Passive Skill Points': 'Pontos de Habilidade Passiva',
  'Ascendancy Points': 'Pontos de Ascendência',
  'Charm slot': 'espaço de Patuá',
  'Charm Charges': 'Cargas de Patuá',
  'Charm Duration': 'Duração do Patuá',
  Dexterity: 'Destreza',
  Intelligence: 'Inteligência',
  Strength: 'Força',
  'Stun Threshold': 'Limiar de Atordoamento',
  'Ailment Threshold': 'Limiar de Afeição',
  'Mana Regeneration': 'Regeneração de Mana',
  'Life Recovery from Flasks': 'Recuperação de Vida de Frascos',
  'Mana Recovery from Flasks': 'Recuperação de Mana de Frascos',
  'increased maximum Life': 'de Vida máxima aumentada',
  'increased maximum Mana': 'de Mana máxima aumentada',
  // Frases comuns de modificador (comparacao/tooltip)
  Adds: 'Adiciona',
  'Fire Damage': 'Dano de Fogo',
  'Cold Damage': 'Dano de Gelo',
  'Lightning Damage': 'Dano de Raio',
  'Chaos Damage': 'Dano de Caos',
  'Physical Damage': 'Dano Físico',
  'to Attacks': 'a Ataques',
  'against Ignited Enemies': 'contra Inimigos Incendiados',
  'increased Experience gain': 'de ganho de Experiência aumentado',
  'increased Movement Speed': 'de Velocidade de Movimento aumentada',
  'Movement Speed': 'Velocidade de Movimento',
  'to Cold Resistance': 'de Resistência a Frio',
  'to Fire Resistance': 'de Resistência a Fogo',
  'to Lightning Resistance': 'de Resistência a Raio',
  'to Chaos Resistance': 'de Resistência a Caos',
  'to all Elemental Resistances': 'de Resistência a todos os Elementos',
  'to maximum Life': 'de Vida máxima',
  'to maximum Mana': 'de Mana máxima',
  'to maximum Spirit': 'de Espírito máximo',
  // Skills citadas nas referencias
  'Walking Calamity': 'Calamidade Ambulante',
  'Dark Consequences': 'Consequências Sombrias',
  'Dark Consequence': 'Consequência Sombria',
  Maul: 'Dilacerar',
  'Furious Slam': 'Pancada Furiosa',
  'Shockwave Totem': 'Totem de Onda de Choque',
  'Ferocious Roar': 'Rugido Feroz',
  Rampage: 'Fúria Desenfreada',
  Rage: 'Fúria',
  'Lightning Arrow': 'Flecha Elétrica',
  'Lightning Rod': 'Para-raios',
  Sunder: 'Partimento',
  'Ember Fusillade': 'Fuzilaria de Brasas',
  Firestorm: 'Tempestade de Fogo',
  Entangle: 'Emaranhar',
  Volcano: 'Vulcão',
  Bonestorm: 'Tempestade Óssea',
  'Glacial Lance': 'Lança Glacial',
  'Gas Arrow': 'Flecha de Gás',
  'Blazing Vortex': 'Vórtice Flamejante',
  'Lightning Spear': 'Lança Elétrica',
  'Explosive Spear': 'Lança Explosiva',
  'Storm Lance': 'Lança da Tempestade',
  'Glacial Cascade': 'Cascata Glacial',
  'Tempest Bell': 'Sino da Tempestade',
  'Ice Strike': 'Golpe de Gelo',
  'Poisonburst Arrow': 'Flecha de Explosão Venenosa',
  'Toxic Growth': 'Crescimento Tóxico',
  'Permafrost Bolts': 'Virotes de Permafrost',
  'Fragmentation Rounds': 'Munição de Fragmentação',
  'Herald of Ice': 'Arauto do Gelo',
  Archmage: 'Arquimago',
  Attack: 'Ataque',
  Spell: 'Magia',
  Melee: 'Corpo a Corpo',
  Projectile: 'Projétil',
  Minion: 'Lacaio',
  Plant: 'Planta',
  Physical: 'Físico',
  Frozen: 'congelado',
  Stunned: 'atordoado',
  Poisoned: 'envenenado',
  Ignited: 'incendiado',
  Chilled: 'resfriado',
  // Tipos/etiquetas de gema
  Area: 'Área',
  Duration: 'Duração',
  Channelling: 'Canalização',
  Trigger: 'Gatilho',
  Aura: 'Aura',
  Curse: 'Maldição',
  Totem: 'Totem',
  Trap: 'Armadilha',
  Mine: 'Mina',
  Warcry: 'Clamor',
  Slam: 'Pancada',
  Strike: 'Golpe',
  Nova: 'Nova',
  Travel: 'Deslocamento',
  Blink: 'Teleporte',
  Buff: 'Benefício',
  Debuff: 'Penalidade',
  Herald: 'Arauto',
  Offering: 'Oferenda',
  Mark: 'Marca',
  Brand: 'Marca',
  Orb: 'Orbe',
  Grenade: 'Granada',
  Shapeshift: 'Transformação',
  Companion: 'Companheiro',
  Command: 'Comando',
  Meta: 'Meta',
  Reservation: 'Reserva',
  Persistent: 'Persistente',
  'Fire': 'Fogo',
  'Cold': 'Gelo',
  'Lightning': 'Raio',
  'Chaos': 'Caos',
  // Campanha: termos genericos (zonas/quests proprias ficam)
  'Trial of the Sekhemas': 'Provação dos Sekhemas',
  'Trial of Chaos': 'Provação do Caos',
  'Trial of the Ancestors': 'Provação dos Ancestrais',
  'Salvage Bench': 'Bancada de Reciclagem',
  "Forgemaster's Bench": 'Bancada do Mestre Ferreiro',
  'Book of Specialisation': 'Livro de Especialização',
  'Gembloom Skull': 'Crânio Florescente',
  'Gemrot Skull': 'Crânio Apodrecido',
  'Gemcrust Skull': 'Crânio Encrostado',
  'Sacrificial Heart': 'Coração Sacrificial',
  'Sacrificial Dagger': 'Adaga Sacrificial',
  'Venom Draught': 'Poção de Veneno',
  'Tribal Medicine': 'Medicina Tribal',
  'Sulphite Potion': 'Poção de Enxofre',
  'Chapel Key': 'Chave da Capela',
  'Mist-shrouded Tome': 'Tomo Velado pela Bruma',
  'Silver Coin': 'Moeda de Prata',
  'Tattoo of Hinekora': 'Tatuagem de Hinekora',
  'Torn Map Pieces': 'Pedaços de Mapa Rasgados',
  'Golden Bells': 'Sinos Dourados',
  'Mysterious Vial': 'Frasco Misterioso',
  'Roach Nests': 'Ninhos de Baratas',
  Hideout: 'Esconderijo',
  hideout: 'esconderijo',
  boss: 'chefão',
  Boss: 'Chefão',
  loot: 'espólio',
  Loot: 'Espólio',
  unique: 'único',
  uniques: 'únicos',
  Unique: 'Único',
  Uniques: 'Únicos',
  rare: 'raro',
  magic: 'mágico',
  normal: 'normal',
  mod: 'modificador',
  mods: 'modificadores',
  craft: 'criação',
  crafting: 'criação',
  farm: 'farm',
  quest: 'missão',
  quests: 'missões',
  level: 'nível',
  tier: 'nível',
  pack: 'bando',
  'pack size': 'tamanho do bando',
  Rarity: 'Raridade',
  Effectiveness: 'Efetividade',
  'Weapon 1': 'Arma 1',
  'Weapon 2': 'Arma 2',
  'Weapon 1 Swap': 'Arma 1 (reserva)',
  'Weapon 2 Swap': 'Arma 2 (reserva)',
  'Ring 1': 'Anel 1',
  'Ring 2': 'Anel 2',
  'Charm 1': 'Patuá 1',
  'Charm 2': 'Patuá 2',
  'Charm 3': 'Patuá 3',
  'Flask 1': 'Frasco 1',
  'Flask 2': 'Frasco 2',
  'Energy Shield': 'Escudo de Energia',
  Armour: 'Armadura',
  Evasion: 'Evasão',
  'Evasion Rating': 'Evasão',
  Block: 'Bloqueio',
  'Critical Hit Chance': 'Chance de Acerto Crítico',
  'Attacks per Second': 'Ataques por Segundo',
  'Item Level': 'Nível do Item',
  Quality: 'Qualidade',
  Sockets: 'Encaixes',
  Requirements: 'Requisitos',
  Requires: 'Requer',
  Corrupted: 'Corrompido',
  Mirrored: 'Espelhado',
  // Ligas (Hardcore/Solo Self-Found ficam, como no cliente BR)
  Standard: 'Padrão',
};

const TIER_PREFIX = [
  [/^Greater (.+)$/, 'Maior'],
  [/^Perfect (.+)$/, 'Perfeito'],
  [/^Lesser (.+)$/, 'Menor'],
];

// Traduz um nome isolado. Sem traducao conhecida, devolve o original
// (nome proprio ou termo que a comunidade usa em ingles).
export function tr(name) {
  if (name == null) return name;
  const text = String(name);
  if (currentLanguage === 'en') return text;
  if (PT_BR[text]) return PT_BR[text];
  if (NODE_NAMES_PT[text]) return NODE_NAMES_PT[text];
  if (GEM_NAMES_PT[text]) return GEM_NAMES_PT[text];
  if (ITEM_NAMES_PT[text]) return ITEM_NAMES_PT[text];
  for (const [pattern, suffix] of TIER_PREFIX) {
    const match = text.match(pattern);
    if (match && PT_BR[match[1]]) return `${PT_BR[match[1]]} ${suffix}`;
  }
  // Item magico: traduz a base conhecida dentro do nome
  // ("Concentrated Ultimate Life Flask of the Medic" mantem os
  // afixos gerados e traduz "Ultimate Life Flask").
  const embedded = Object.keys(ITEM_NAMES_PT)
    .filter((base) => base.length >= 8 && base.length >= text.length * 0.35 && text.includes(base))
    .sort((a, b) => b.length - a.length)[0];
  if (embedded) return text.replace(embedded, ITEM_NAMES_PT[embedded]);
  const support = text.match(/^(.+) Support$/);
  if (support && (GEM_NAMES_PT[text] || GEM_NAMES_PT[support[1]])) {
    return GEM_NAMES_PT[text] || GEM_NAMES_PT[support[1]];
  }
  // "Breach Tablet" -> "Tábua da Fenda"; "Ritual Tablet" -> "Tábua do Ritual"
  const tablet = text.match(/^(.+) Tablet$/);
  if (tablet && PT_BR[tablet[1]]) {
    const base = PT_BR[tablet[1]];
    const article = /^(Fenda|Expedição)$/.test(base) ? 'da' : 'do';
    return `Tábua ${article} ${base}`;
  }
  return text;
}

// Nome da liga para exibicao: traduz a liga atual e Standard; mantem
// Hardcore/Solo Self-Found (assim no cliente brasileiro). O valor
// interno da liga nao muda.
export function trLeagueFull(league) {
  if (!league) return league;
  if (currentLanguage === 'en') return String(league);
  return String(league)
    .replace(/Conquerors of Wraeclast/g, 'Conquistadores de Wraeclast')
    .replace(/^Standard$/, 'Padrão')
    .replace(/ Standard$/, ' Padrão');
}

// Rotulo curto da liga (combo e rotulos da tela): nao repete o nome
// da liga em todas as opcoes. "Hardcore Conquerors of Wraeclast"
// vira so "Hardcore"; a liga principal mantem o nome. Valores
// internos continuam completos; confirmacoes usam trLeagueFull.
export function trLeague(league) {
  if (!league) return league;
  const text = String(league);
  const variant = text.match(/^(Hardcore Solo Self-Found|Solo Self-Found|Hardcore) (.+)$/);
  if (variant && !/^(Standard|Solo Self-Found)$/.test(variant[2])) return variant[1];
  return trLeagueFull(text);
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Termos para substituir dentro de texto corrido, do mais longo para
// o mais curto (para "Orbe Exaltado Maior" nao virar parcial).
const TEXT_TERMS = Object.entries(PT_BR)
  .filter(([en, pt]) => en !== pt && en.length >= 3)
  .sort((a, b) => b[0].length - a[0].length);

// Traduz os nomes conhecidos dentro de um texto em portugues (guias
// de farm/campanha). Nomes proprios sem traducao ficam.
// Linhas de propriedade/requisito de item: rotulo conhecido traduz,
// valor fica como veio.
const PROPERTY_LABELS = [
  [/^Armour:/, 'Armadura:'],
  [/^Evasion Rating:/, 'Evasão:'],
  [/^Energy Shield:/, 'Escudo de Energia:'],
  [/^Ward:/, 'Proteção:'],
  [/^Block:/, 'Bloqueio:'],
  [/^Chance to Block:/, 'Chance de Bloqueio:'],
  [/^Spirit:/, 'Espírito:'],
  [/^Physical Damage:/, 'Dano Físico:'],
  [/^Elemental Damage:/, 'Dano Elemental:'],
  [/^Chaos Damage:/, 'Dano de Caos:'],
  [/^Fire Damage:/, 'Dano de Fogo:'],
  [/^Cold Damage:/, 'Dano de Gelo:'],
  [/^Lightning Damage:/, 'Dano de Raio:'],
  [/^Critical Hit Chance:/, 'Chance de Acerto Crítico:'],
  [/^Attacks per Second:/, 'Ataques por Segundo:'],
  [/^Weapon Range:/, 'Alcance da Arma:'],
  [/^Reload Time:/, 'Tempo de Recarga:'],
  [/^Charges:/, 'Cargas:'],
  [/^Duration:/, 'Duração:'],
  [/^Life Recovered:/, 'Vida Recuperada:'],
  [/^Mana Recovered:/, 'Mana Recuperada:'],
  [/^Stack Size:/, 'Quantidade:'],
  [/^Quality:/, 'Qualidade:'],
  [/^Sockets:/, 'Encaixes:'],
  [/^Item Level:/, 'Nível do Item:'],
  [/^Rarity:/, 'Raridade:'],
  [/^Requires Level (\d+)/, 'Requer Nível $1'],
  [/^Requires (\d+) (Str|Dex|Int)\b/, 'Requer $1 $2'],
  [/^(\d+) Strength\b/, '$1 de Força'],
  [/^(\d+) Dexterity\b/, '$1 de Destreza'],
  [/^(\d+) Intelligence\b/, '$1 de Inteligência'],
  [/^Level (\d+)$/, 'Nível $1'],
  [/^Corrupted$/, 'Corrompido'],
  [/^Mirrored$/, 'Espelhado'],
  [/^Fractured Item$/, 'Item Fraturado'],
  [/^Synthesised Item$/, 'Item Sintetizado'],
];

// Estatistica/mod inteiro casando com modelo conhecido (numeros sao
// reinjetados na ordem): "+40 to maximum Life" -> "+40 de Vida máxima"
// pelo modelo oficial da arvore; mod de item segue a mesma gramatica.
const NUMBER_TOKEN = /\([+-]?\d+(?:\.\d+)?-[+-]?\d+(?:\.\d+)?\)|[+-]?\d+(?:\.\d+)?/g;

function translateStatLine(line) {
  const numbers = line.match(NUMBER_TOKEN) || [];
  const template = line.replace(NUMBER_TOKEN, '#');
  const translated = STAT_TEMPLATES_PT[template];
  if (!translated) return null;
  let i = 0;
  return translated.replace(/#/g, () => numbers[i++] ?? '#');
}


// Padroes de modificador de item que nao estao na arvore (frasco,
// patua, nivel de habilidade, cargas...). Gramatica repetida, nao
// traducao palavra por palavra solta.
const MOD_PATTERNS = [
  [/^Bonded: (.+)$/, (m) => `Vinculado: ${translateText(m[1])}`],
  [/^Grants Skill: Level (\d+) (.+)$/, (m) => `Concede Habilidade: Nível ${m[1]} ${tr(m[2])}`],
  [/^Grants Skill: (.+)$/, (m) => `Concede Habilidade: ${tr(m[1])}`],
  [/^Allocates (.+)$/, (m) => `Aloca ${tr(m[1])}`],
  [/^Runic Ward:/, () => 'Proteção Rúnica:'],
  [/^\+(\d+) to Level of all (.+?) Skills$/, (m) => `+${m[1]} de Nível de todas as Habilidades de ${tr(m[2])}`],
  [/^\+(\d+) to Level of all (.+?) Skill Gems$/, (m) => `+${m[1]} de Nível de todas as Gemas de Habilidade de ${tr(m[2])}`],
  [/^([\d.]+)% increased Amount Recovered$/, (m) => `Quantidade recuperada aumentada em ${m[1]}%`],
  [/^([\d.]+)% reduced Amount Recovered$/, (m) => `Quantidade recuperada reduzida em ${m[1]}%`],
  [/^([\d.]+)% more Recovery if used while on Low (Life|Mana)$/, (m) => `${m[1]}% mais recuperação se usado com ${m[2] === 'Life' ? 'vida' : 'mana'} baixa`],
  [/^([\d.]+)% of Recovery applied Instantly$/, (m) => `${m[1]}% da recuperação aplicada instantaneamente`],
  [/^Instant Recovery$/, () => 'Recuperação instantânea'],
  [/^Recover (\d+) (Life|Mana) when Used$/, (m) => `Recupera ${m[1]} de ${m[2] === 'Life' ? 'vida' : 'mana'} ao usar`],
  [/^Gains ([\d.]+) Charges per Second$/, (m) => `Ganha ${m[1].replace('.', ',')} cargas por segundo`],
  [/^([\d.]+)% increased maximum Charges$/, (m) => `Cargas máximas aumentadas em ${m[1]}%`],
  [/^([\d.]+)% increased Charges gained$/, (m) => `Cargas ganhas aumentadas em ${m[1]}%`],
  [/^([\d.]+)% reduced Charges per use$/, (m) => `Cargas por uso reduzidas em ${m[1]}%`],
  [/^([\d.]+)% increased Duration$/, (m) => `Duração aumentada em ${m[1]}%`],
  [/^Used when you become (.+)$/, (m) => `Usado quando você fica ${tr(m[1])}`],
  [/^Used when you are affected by a Slow$/, () => 'Usado quando você é afetado por lentidão'],
  [/^Used when you start Bleeding$/, () => 'Usado quando você começa a sangrar'],
  [/^Used when you take (.+) damage from a Hit$/, (m) => `Usado quando você sofre dano de ${tr(m[1]).toLowerCase()} de um acerto`],
  [/^Grants (\d+) additional Skill Slot$/, (m) => `Concede ${m[1]} espaço de habilidade adicional`],
  [/^Grants Onslaught during effect$/, () => 'Concede Investida durante o efeito'],
  [/^Causes ([\d.]+)% increased Stun Buildup$/, (m) => `Causa acúmulo de atordoamento aumentado em ${m[1]}%`],
  [/^Enemies you Curse take ([\d.]+)% increased Damage$/, (m) => `Inimigos amaldiçoados por você sofrem dano aumentado em ${m[1]}%`],
  [/^You cannot be Chilled or Frozen$/, () => 'Você não pode ser resfriado nem congelado'],
  [/^Cannot be Frozen$/, () => 'Não pode ser congelado'],
  [/^Immune to Chill$/, () => 'Imune a resfriamento'],
  [/^Charms cannot be Used$/, () => 'Patuás não podem ser usados'],
  [/^Also grants \(?([\d-]+)\)? Guard$/, (m) => `Também concede ${m[1]} de guarda`],
  [/^Gain (\d+) Mana per enemy killed$/, (m) => `Ganha ${m[1]} de mana por inimigo morto`],
  [/^Leech ([\d.]+)% of Physical Attack Damage as (Life|Mana)$/, (m) => `Rouba ${m[1].replace('.', ',')}% do dano físico de ataque como ${m[2] === 'Life' ? 'vida' : 'mana'}`],
  [/^Gain ([\d.]+)% of Damage as Extra Damage of all Elements$/, (m) => `Ganha ${m[1]}% do dano como dano adicional de todos os elementos`],
  [/^(\d+) to (\d+) Physical Thorns damage$/, (m) => `${m[1]} a ${m[2]} de dano físico de espinhos`],
  [/^Extra blood$/, () => 'Sangue extra'],
];

function translateModLine(line) {
  for (const [pattern, build] of MOD_PATTERNS) {
    const match = line.match(pattern);
    if (match) return build(match);
  }
  return null;
}

export function translateText(text) {
  if (text == null) return text;
  if (currentLanguage === 'en') return String(text);
  let out = String(text);
  // Nome isolado (no, gema, item) ou linha inteira de estatistica.
  const whole = tr(out.trim());
  if (whole !== out.trim()) return whole;
  const stat = translateStatLine(out.trim());
  if (stat) return stat;
  const mod = translateModLine(out.trim());
  if (mod) return mod;
  for (const [pattern, replacement] of PROPERTY_LABELS) {
    if (pattern.test(out)) { out = out.replace(pattern, replacement); break; }
  }
  // Tiers compostos primeiro: "Greater Exalted Orb" etc.
  out = out.replace(/\b(Greater|Perfect|Lesser) ([A-Z][A-Za-z' ]+?)(?=[,.;:)]|$)/g, (whole, tier, rest) => {
    const translated = tr(`${tier} ${rest.trim()}`);
    return translated === `${tier} ${rest.trim()}` ? whole : translated;
  });
  for (const [en, pt] of TEXT_TERMS) {
    const pattern = new RegExp(`(?<![A-Za-zÀ-ÿ])${escapeRegExp(en)}(?![A-Za-zÀ-ÿ])`, 'g');
    out = out.replace(pattern, pt);
  }
  // Plurais simples que sobraram: "Breaches" ja esta no dicionario;
  // "Tablets"/"Waystones" idem.
  return out;
}

const normalizeSearch = (text) => String(text ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

// Busca aceita portugues e ingles: "Fenda" e "Breach" encontram o
// mesmo nome; "orbe exaltado" e "exalted" tambem.
export function matchesTranslated(name, query) {
  const q = normalizeSearch(query);
  if (!q) return true;
  // Busca aceita os dois idiomas nos dois modos: nome original e
  // nome em portugues, mesmo com a interface em English.
  const ptName = PT_BR[name] || NODE_NAMES_PT[name] || GEM_NAMES_PT[name] || ITEM_NAMES_PT[name] || name;
  const haystacks = [normalizeSearch(name), normalizeSearch(ptName), normalizeSearch(tr(name))];
  return haystacks.some((h) => h.includes(q));
}
