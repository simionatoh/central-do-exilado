// Guia da Campanha (leveling) do PoE2 — dados separados da UI para
// facilitar atualização a cada patch.
//
// Estrutura assumida: versão 1.0 (dezembro de 2026), 6 atos em passagem
// única, sem Interludes e sem Cruel. Totais permanentes: 24 pontos de
// passiva, +100 Spirit, +20 de Life e 5% de Life, 5% de Mana, +1 Charm
// slot e resistências permanentes.
//
// Regra prática: no mapa, ícone com "+" pequeno dá recompensa permanente;
// caveira sem "+" é só loot/XP. Quase toda recompensa chega como item no
// inventário (livro, skull, vial) — precisa de botão direito para usar.
// Recompensa perdida dá para recuperar voltando depois, até no endgame.
//
// Fontes pesquisadas em 2026-12-24 (ver CAMPAIGN_SOURCES). Guias dos
// primeiros dias da 1.0 ainda se contradizem em alguns pontos; os itens
// disputados estão marcados com "confirmar no jogo" na nota.

export const CAMPAIGN_SOURCES = [
  { label: 'Fórum oficial da GGG (patch notes 1.0)', url: 'https://www.pathofexile.com/forum/view-thread/4023062' },
  { label: 'PoE2 Wiki — Ascension trials', url: 'https://www.poe2wiki.net/wiki/Ascension_trials' },
  { label: 'PoE2 Wiki — Guide: Acts quick guide', url: 'https://www.poe2wiki.net/wiki/Guide%3AActs_quick_guide' },
  { label: 'poe2dex — Acts 1–6 permanent bonuses', url: 'https://poe2dex.com/guides/poe2-acts-1-6-permanent-bonuses' },
  { label: 'Exile Companion — Campaign guide', url: 'https://exilecompanion.com/poe2-campaign-guide/' },
  { label: 'games.gg — Act 5 and 6 bosses and rewards', url: 'https://games.gg/path-of-exile-2/guides/path-of-exile-2-act-5-and-6-bosses-and-rewards/' },
];

const req = (id, zone, quest, reward, note) => ({
  id, kind: 'obrigatorio', zone, quest, reward, note: note || '',
});
const opt = (id, zone, quest, reward, note) => ({
  id, kind: 'opcional', zone, quest, reward, note: note || '',
});

export const CAMPAIGN_ACTS = [
  {
    id: 'ato-1',
    title: 'Ato 1 — Ogham',
    levelRange: 'Níveis 1–15 · cidade: Clearfell Encampment · boss final: Count Geonor',
    items: [
      req('a1-beira', 'Clearfell', 'Beira of the Rotten Pack', '+10% Cold Resistance'),
      req('a1-crowbell', 'Hunting Grounds', 'The Crowbell', '+2 Passive Skill Points', 'Book of Specialisation: use com botão direito.'),
      req('a1-king-mists', 'Freythorn', 'The King in the Mists', '+30 Spirit', 'Use a Gembloom Skull que ele dropa.'),
      req('a1-una-lute', 'Ogham Farmlands', "Una's Lute", '+2 Passive Skill Points', 'Ache o alaúde e devolva para a Una.'),
      req('a1-candlemass', 'Ogham Manor (1º andar)', 'Candlemass, the Living Rite', '+20 maximum Life'),
      req('a1-forge', 'Ogham Village', 'Finding the Forge (Renly)', 'Desbloqueia a Salvage Bench', 'Uma vez por league; personagem alternativo pode pular.'),
      opt('a1-devourer', 'Mud Burrow', 'The Devourer', 'Gem/loot', 'Sem recompensa permanente.'),
      opt('a1-brambleghast', 'The Grelwood', 'The Brambleghast', 'Gem/loot', 'Só se estiver no caminho ou faltar XP.'),
      opt('a1-rotten-druid', 'The Grim Tangle', 'The Rotten Druid', 'Gem/loot', 'Sem recompensa permanente.'),
      opt('a1-areagne', "Areagne's Hut", 'Explorar a cabana', 'Flasks + support gem', 'Passada rápida vale; não farme.'),
    ],
  },
  {
    id: 'ato-2',
    title: 'Ato 2 — Vastiri Desert',
    levelRange: 'Níveis 16–31 · cidade: The Ardura Caravan · boss final: Jamanra',
    items: [
      req('a2-balbala', "Traitor's Passage", 'Balbala, the Traitor', 'Trial of the Sekhemas (1º par de ascendência)', 'Pegue a Balbala\'s Barya e faça a trial: 1 floor, boss Rattlecage. É poder demais para adiar.'),
      req('a2-kabala', 'Keth (The Venom Pit)', 'Kabala, Constrictor Queen', '+2 Passive Skill Points'),
      req('a2-relic-altar', 'Valley of the Titans', 'Ancient Vows / Relic Altar', '+1 Charm slot + escolha de bônus de Charm', 'Entregue Kabala Clan Relic (Keth) e Sun Clan Relic (The Bone Pits). Escolha: 30% Charm Charges ou 30% Charm Duration (trocável).'),
      req('a2-final-letter', 'Deshar', "Tradition's Toll — The Final Letter", '+2 Passive Skill Points', 'Pegue a carta no Fallen Dekhara e entregue ao Shambrin.'),
      req('a2-garukhan', 'The Spires of Deshar', 'Sisters of Garukhan (shrine)', '+10% Lightning Resistance'),
      opt('a2-ninth-treasure', 'Keth', 'Ninth Treasure of Keth', 'Loot', 'Sem recompensa permanente.'),
      opt('a2-lim', 'The Halani Gates', "L'im the Impaler", 'Loot', 'Só se estiver no caminho.'),
      opt('a2-watchful-twins', 'Deshar', 'Watchful Twins', 'Djinn Barya no 1º kill', 'Útil para trial, mas não é permanente.'),
      opt('a2-elemental-offering', 'Buried Shrines', 'Elemental Offering', 'Anel Ruby/Sapphire/Topaz + rune', 'Gear útil, não stat permanente: pegue se passar, não desvie.'),
    ],
  },
  {
    id: 'ato-3',
    title: 'Ato 3 — Utzaal',
    levelRange: 'Níveis 33–45 · cidade: Ziggurat Encampment · boss final: Doryani',
    items: [
      req('a3-silverfist', 'Jungle Ruins', 'Mighty Silverfist', '+2 Passive Skill Points'),
      req('a3-venom-draught', 'The Venom Crypts → Ziggurat Encampment', 'Venom Draught (Servi)', 'Escolha permanente: Stun Threshold, Ailment Threshold ou Mana Regeneration', 'Fontes divergem se dá para trocar depois: trate como irreversível e escolha com calma.'),
      req('a3-ignagduk', 'The Azak Bog', 'Ignagduk, the Bog Witch', '+30 Spirit', 'Use a Gemrot Skull.'),
      req('a3-blackjaw', "Jiquani's Machinarium", 'Blackjaw, the Remnant', '+10% Fire Resistance'),
      req('a3-xyclucian', 'Chimeral Wetlands', 'Xyclucian, the Chimera', 'Trial of Chaos (2º par de ascendência)', 'Pegue a Chimeral Inscribed Ultimatum e faça a trial: 4 rounds.'),
      req('a3-blood-sacrifice', 'Aggorat', 'Blood Sacrifice', '+2 Passive Skill Points', 'Sacrificial Heart (drop de inimigos grandes, ex.: Vaal Goliaths) + Sacrificial Dagger no altar.'),
      req('a3-mektul', 'The Molten Vault', 'Mektul, the Forgemaster', 'Desbloqueia a Forgemaster\'s Bench', 'Uma vez por league. É DPS check com timer: se o dano estiver baixo, deixe para depois do ato e volte mais forte.'),
      opt('a3-rootdredge', 'Sandswept Marsh', 'Rootdredge', 'Gem/loot', 'Sem recompensa permanente.'),
      opt('a3-side-bosses', 'Várias zonas', 'Side bosses de gem/arma rara', 'Loot', 'Só se faltar XP ou gear.'),
    ],
  },
  {
    id: 'ato-4',
    title: 'Ato 4 — Ngamakanui (ilhas)',
    levelRange: 'Níveis 46–53 · cidade: Kingsmarch · boss final: Tavakai · ilhas em ordem flexível',
    items: [
      req('a4-tribal-medicine', 'Whakapanu Island', 'Tribal Medicine (Great White One)', 'Escolha: Kaom\'s Lesson ou Rakiata\'s Lesson', 'Shark Fin → Kaimana. Fontes divergem se dá para trocar: trate como irreversível.'),
      req('a4-blind-beast', 'Isle of Kin', 'The Blind Beast', '+10% Lightning Resistance', 'Use a Sulphite Potion. Guias dos primeiros dias da 1.0 divergem nesta recompensa: confirmar no jogo (tela do personagem).'),
      req('a4-goddess', 'Abandoned Prison', 'Goddess of Justice', 'Escolha: 30% Life ou Mana Recovery from Flasks', 'Precisa da Chapel Key. Escolha trocável depois.'),
      req('a4-dark-mists', "Journey's End", 'Dark Mists (Captain Hartlin → Omniphobia)', '+2 Passive Skill Points', 'Libere Freya Hartlin, mate Omniphobia, fale com Tujen e use o Mist-shrouded Tome.'),
      req('a4-eye-hinekora', 'Eye of Hinekora', "Silent Hall / Navali's Rest", '5% increased maximum Mana', 'É só "pay respects" no local.'),
      req('a4-tawhoa', 'Halls of the Dead', "Tawhoa's Test", 'Escolha: +5 Dexterity ou +5% Lightning Resistance'),
      req('a4-tasalio', 'Halls of the Dead', "Tasalio's Test", 'Escolha: +5 Intelligence ou +5% Cold Resistance'),
      req('a4-ngamahu', 'Halls of the Dead', "Ngamahu's Test", 'Escolha: +5 Strength ou +5% Fire Resistance'),
      req('a4-ancestors', 'Halls of the Dead', 'Trial of the Ancestors (Yama the White)', '+2 Passive Skill Points', 'Silver Coin → Navali → Tattoo of Hinekora. Atenção: isto NÃO é trial de ascendência.'),
      req('a4-runeseeker', "Plunder's Point", 'The Runeseeker (4 Torn Map Pieces)', 'Desbloqueia a Verisium Anvil', 'Crafting/Expedition: não é poder de leveling, mas é desbloqueio permanente.'),
      opt('a4-beckoning-clam', 'Singing Caverns', 'Beckoning Clam → Humming Pearl → Rog', 'Amuleto raro', 'Sem recompensa permanente.'),
      opt('a4-magma-twins', 'Volcanic Warrens', 'Magma Twins', 'Anel (conforme ordem de kill)', 'Loot, não permanente.'),
      opt('a4-golden-bells', 'Arastas', 'Golden Bells', 'Regal/Exalted Orbs', 'Currency: pegue se passar, não volte só por isso.'),
      opt('a4-hostile-takeover', 'Shoreline Hideout', 'Hostile Takeover', 'Hideout', 'Só se quiser esse hideout.'),
    ],
  },
  {
    id: 'ato-5',
    title: 'Ato 5 — Oriath',
    levelRange: 'Níveis 54–60 · cidade: The Hideaway · boss final: Lumerius · todas as recompensas estão em side quests',
    items: [
      req('a5-supply', 'The Cisterns (via Slums of Theopolis)', 'Restoring the Supply', '5% increased maximum Life', 'Destrua os Roach Nests no Waterwheel, fale com Elwynian e beba o Mysterious Vial.'),
      req('a5-veronica', 'The Grand Arena (via Plaza of Patrons)', 'Dear Veronica (Thrax)', '+2 Passive Skill Points', 'Pegue a Veronica e devolva em The Hideaway.'),
      req('a5-blighted', 'Blighted Crypt (via The Hallowed Tombs)', 'The Blighted', '+40 Spirit', 'Maior fonte única de Spirit da campanha. Use a Gemcrust Skull.'),
      req('a5-pleasure-pain', 'Den of Pleasure (via Fallen Estates)', 'Pleasure and Pain (Armando)', '+2 Passive Skill Points'),
      opt('a5-side-bosses', 'Várias zonas', 'Profane Colossus, Phanos, Caelus, Ursea…', 'Loot', 'Sem recompensa permanente.'),
      opt('a5-puzzles', 'Eternal Pantheon / Estate of the High Templar', 'Puzzles (Ring of Statues, Ornate Display, Dark Descent)', 'Currency/loot', 'Nenhum stat permanente: pule em run rápida.'),
      opt('a5-hedge-maze', 'Gardens of Cecilia', 'Hedge Maze', 'Loot', 'Sem recompensa permanente.'),
    ],
  },
  {
    id: 'ato-6',
    title: 'Ato 6 — The Cataclysm',
    levelRange: 'Níveis 61–64 · cidade: All That Remains · boss final: The Beast',
    items: [
      req('a6-oriana', "Oriana's Dream", 'Oriana, the Fractured', '+2 Passive Skill Points', 'Abre após os sonhos de Asala, Doryani e Tavakai. O livro cai no chão no meio do loot: não saia correndo.'),
      req('a6-beast', 'Nexus of Nightmare → The Ziggurat Refuge', 'The Beast → falar com Doryani', '+2 Passive Skill Points + desbloqueia o Atlas', 'Os pontos vêm da conversa com Doryani no Ziggurat Refuge, não do drop do boss. É a recompensa mais esquecida da campanha.'),
      opt('a6-discarded-prototype', "Doryani's Dream", 'Discarded Prototype', 'Item raro', 'Sem recompensa permanente.'),
      opt('a6-jade-legacy', "Tavakai's Dream", 'Jade Legacy', 'Item raro', 'Sem recompensa permanente.'),
      opt('a6-essences', 'Domain of the Beast', 'Essências/strongboxes', 'Currency', 'Só se o gear pedir.'),
    ],
  },
  {
    id: 'endgame',
    title: 'Depois da campanha — ascendência (3º e 4º pares)',
    levelRange: 'Trials não travam os atos: dá para adiar se a build estiver fraca. Confira a recompensa impressa na chave.',
    items: [
      req('eg-asc-56', 'Trial of the Sekhemas ou Trial of Chaos', '3º par de ascendência', '+2 Ascendancy Points (total 6)', 'Sekhemas 3 floors com Djinn Barya nível 60+, ou Trial of Chaos 10 rounds.'),
      req('eg-asc-78', 'Trial of the Sekhemas ou Trial of Chaos', '4º par de ascendência', '+2 Ascendancy Points (total 8)', 'Sekhemas 4 floors nível 75+ matando Zarokh, ou Chaos 10 rounds + The Trialmaster (Cowardly/Deadly/Victorious Fate).'),
    ],
  },
];
