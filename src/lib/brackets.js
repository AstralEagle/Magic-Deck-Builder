/**
 * Brackets Commander (Wizards of the Coast, version bêta mise à jour le 14 décembre 2026).
 * Ce sont des attentes entre joueurs, pas des règles : on estime le bracket le plus bas
 * compatible avec le contenu du deck, d'après les critères vérifiables dans la liste.
 * Non évalués : la durée des parties visée (nombre de tours) et l'intention des joueurs.
 */

export const BRACKETS = [
  { n: 1, name: "Exhibition", desc: "Le thème avant tout. Environ 9 tours de mise en place avant de perdre." },
  { n: 2, name: "Battlecruiser", desc: "Parties décontractées, environ 8 tours de mise en place avant de perdre." },
  { n: 3, name: "Clash", desc: "Decks améliorés, environ 7 tours de mise en place. Jusqu'à 3 Game Changers, sans mana rapide." },
  { n: 4, name: "High-Power", desc: "Decks très puissants, environ 5 tours. Jusqu'à 6 Game Changers (3 de mana rapide), combos et tours supplémentaires permis." },
  { n: 5, name: "Unlimited", desc: "Aucune restriction, on joue pour gagner (cEDH compris)." },
];

export const GC_CATEGORIES = {
  fast: "Mana rapide permanent",
  disruption: "Perturbation",
  tutor: "Recherche",
  advantage: "Avantage de ressources",
  combo: "Pièce de combo",
};

/** Liste officielle des Game Changers (59 cartes), par catégorie. */
const GAME_CHANGERS = {
  fast: [
    "Ancient Tomb", "Chrome Mox", "Gaea's Cradle", "Gemstone Caverns", "Grim Monolith", "Lion's Eye Diamond",
    "Mana Vault", "Mishra's Workshop", "Mox Amber", "Mox Diamond", "Mox Opal", "Serra's Sanctum",
  ],
  disruption: [
    "Aura Shards", "Braids, Cabal Minion", "Cyclonic Rift", "Drannith Magistrate", "Farewell", "Fierce Guardianship",
    "Force of Will", "Glacial Chasm", "Grand Arbiter Augustin IV", "Humility", "Narset, Parter of Veils", "Notion Thief",
    "Opposition Agent", "Orcish Bowmasters", "Teferi's Protection", "Tergrid, God of Fright", "The Tabernacle at Pendrell Vale",
  ],
  tutor: [
    "Crop Rotation", "Demonic Consultation", "Demonic Tutor", "Enlightened Tutor", "Entomb", "Gamble", "Gifts Ungiven",
    "Imperial Seal", "Intuition", "Mystical Tutor", "Natural Order", "Survival of the Fittest", "Tainted Pact",
    "Vampiric Tutor", "Worldly Tutor",
  ],
  advantage: [
    "Bolas's Citadel", "Field of the Dead", "Griselbrand", "Jeska's Will", "Mana Drain", "Necropotence", "Rhystic Study",
    "Seedborn Muse", "Smothering Tithe", "Sylvan Primordial", "The One Ring",
  ],
  combo: ["Ad Nauseam", "Displacer Kitten", "Thassa's Oracle", "Underworld Breach"],
};

// Noms comparés sans ponctuation ni casse (« Braids, Cabal Minion » = « braids cabal minion »)
const key = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const GC_BY_NAME = new Map(
  Object.entries(GAME_CHANGERS).flatMap(([cat, names]) => names.map((n) => [key(n), cat]))
);

/** Catégorie de Game Changer de la carte (clé de GC_CATEGORIES), ou null. Nom anglais, recto seul. */
export function gameChangerCategory(card) {
  if (!card?.name) return null;
  return GC_BY_NAME.get(key(card.name.split(" // ")[0])) || null;
}

/** Texte de règles anglais (toutes faces), en minuscules, sans texte de rappel. */
function rulesText(card) {
  const parts = card.card_faces ? card.card_faces.map((f) => f.oracle_text || "") : [card.oracle_text || ""];
  return parts.join("\n").replace(/\([^)]*\)/g, "").toLowerCase();
}

/*
 * Destruction massive de terrains : cartes qui détruisent, exilent, renvoient ou gardent engagés
 * beaucoup de terrains, ou changent le mana qu'ils produisent. Liste de cartes connues + texte.
 */
const MLD_NAMES = new Set([
  "Armageddon", "Ravages of War", "Catastrophe", "Decree of Annihilation", "Jokulhaups", "Obliterate", "Ruination",
  "Sunder", "Wildfire", "Destructive Force", "Boom // Bust", "Winter Orb", "Static Orb", "Rising Waters", "Hokori, Dust Drinker",
  "Blood Moon", "Magus of the Moon", "Back to Basics", "Global Ruin", "Impending Disaster", "Cataclysm", "Fall of the Thran",
  "Thoughts of Ruin", "Bend or Break", "Burning of Xinye", "Keldon Firebombers", "Myojin of Infinite Rage",
  "Numot, the Devastator", "Contamination", "Infernal Darkness", "Stasis", "Tangle Wire", "Mana Vortex", "Apocalypse",
  "Devastation", "Wake of Destruction", "Epicenter",
  "Death Cloud", "Ruinous Ultimatum", "Armageddon Clock", "Desolation Angel", "Worldslayer", "Ritual of Subdual",
  "Winter Moon",
].map(key));

const MLD_TEXT = [
  /\b(destroy|exile) all (\w+ )*lands\b/,
  /\breturn all (\w+ )*lands\b/,
  /\beach player sacrifices (all|\w+|half the) (\w+ )*lands\b/,
  /\blands (\w+ )*don't untap\b/,
  /\bplayers can't untap more than (one|two) lands?\b/,
  /\bnonbasic lands are (mountains|islands|swamps|forests|plains)\b/,
  /\blands tapped for mana produce\b/,
];

export const isMassLandDenial = (card) =>
  MLD_NAMES.has(key(card.name)) || MLD_TEXT.some((re) => re.test(rulesText(card)));

export const isExtraTurn = (card) => /\btakes? (an|one|two|\w+) extra turns?\b/.test(rulesText(card));

/**
 * Critères du deck principal.
 * declaredCombo : le joueur indique que le deck contient un combo à deux cartes voulu
 * (non détectable de façon fiable dans la liste).
 */
export function computeBracket(entries, cards, { declaredCombo = false } = {}) {
  const main = entries.filter((e) => e.board === "main" && cards[e.oracleId]);
  const gameChangers = [];
  const mld = [];
  const extraTurns = [];
  for (const e of main) {
    const c = cards[e.oracleId];
    const cat = gameChangerCategory(c);
    if (cat) gameChangers.push({ entry: e, category: cat });
    if (isMassLandDenial(c)) mld.push(e);
    if (isExtraTurn(c)) extraTurns.push(e);
  }
  // Chaque carte compte une fois (Commander : un exemplaire de chaque)
  const fastMana = gameChangers.filter((g) => g.category === "fast");
  const comboPieces = gameChangers.filter((g) => g.category === "combo");
  const gc = gameChangers.length;
  const fast = fastMana.length;
  // « Plus d'un tour supplémentaire voulu » : plus d'une carte qui en donne
  const multiTurns = extraTurns.length > 1;

  /** Raisons pour lesquelles le deck dépasse le bracket n (liste vide : compatible). */
  function violations(n) {
    const out = [];
    if (n <= 4 && mld.length) out.push(`destruction massive de terrains (${mld.length})`);
    if (n <= 2 && gc) out.push(`${gc} Game Changer${gc > 1 ? "s" : ""} (aucun permis)`);
    if (n === 3 && gc > 3) out.push(`${gc} Game Changers (3 maximum)`);
    if (n === 3 && fast) out.push(`${fast} Game Changer${fast > 1 ? "s" : ""} de mana rapide (aucun permis)`);
    if (n === 4 && gc > 6) out.push(`${gc} Game Changers (6 maximum)`);
    if (n === 4 && fast > 3) out.push(`${fast} Game Changers de mana rapide (3 maximum)`);
    if (n <= 3 && multiTurns) out.push(`${extraTurns.length} cartes de tours supplémentaires (une seule conseillée)`);
    if (n <= 3 && declaredCombo) out.push("combo à deux cartes");
    return out;
  }

  const minimum = BRACKETS.find((b) => !violations(b.n).length).n;
  return { gameChangers, fastMana, comboPieces, mld, extraTurns, minimum, violations, deckSize: main.reduce((s, e) => s + e.qty, 0) };
}
