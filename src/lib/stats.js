import { COLORS, TYPE_ORDER, cardColors, cardStat, typeGroup } from "./cards.js";

export const HAND_SIZE = 7;
export const CURVE_MAX = 7; // la dernière colonne de la courbe = 7 et plus
const COLOR_CODES = COLORS.map(([c]) => c);

const isLand = (card) =>
  (card.type_line || card.card_faces?.[0]?.type_line || "").split("//")[0].includes("Land");

/**
 * Symboles de couleur dans un coût de mana.
 * {R} = 1 R · {R/P} (phyrexian) = 1 R · {2/R} = 1 R · {R/G} (hybride) = 0,5 R + 0,5 G.
 */
export function colorPips(manaCost) {
  const pips = {};
  for (const [, sym] of (manaCost || "").matchAll(/\{([^}]+)\}/g)) {
    const colors = sym.split("/").filter((p) => COLOR_CODES.includes(p));
    for (const c of colors) pips[c] = (pips[c] || 0) + 1 / colors.length;
  }
  return pips;
}

function cardManaCost(card) {
  if (card.mana_cost) return card.mana_cost;
  // Double face : seule la face avant se lance depuis la main
  return card.card_faces?.[0]?.mana_cost || "";
}

/** Couleurs de mana qu'une carte peut produire (terrains + cartes à mana). */
function producedColors(card) {
  if (isLand(card)) return cardColors(card);
  return COLOR_CODES.filter((c) => card.produced_mana?.includes(c));
}

/** Combinaisons C(n, k) en flottant (suffisant pour n ≤ quelques centaines). */
function choose(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** Loi hypergéométrique : P(exactement k succès en tirant `draws` cartes). */
export function hypergeometric(deckSize, successes, draws, k) {
  const total = choose(deckSize, draws);
  return total ? (choose(successes, k) * choose(deckSize - successes, draws - k)) / total : 0;
}

/** P(au moins 1 succès en tirant `draws` cartes). */
const atLeastOne = (deckSize, successes, draws) => 1 - hypergeometric(deckSize, successes, draws, 0);

/** Statistiques du deck principal (la réserve n'est pas comptée). */
export function computeStats(entries, cards) {
  const main = entries.filter((e) => e.board === "main" && cards[e.oracleId]);
  const deckSize = main.reduce((s, e) => s + e.qty, 0);

  let lands = 0;
  let spells = 0;
  let manaValueSum = 0;
  let cheapRamp = 0; // sources de mana hors terrains coûtant ≤ 2 (elfes, cailloux…)
  const spellsByCost = []; // nombre de sorts par coût de mana (arrondi à l'entier inférieur)
  const creaturesByCost = []; // dont créatures
  const typeCounts = {};
  // Courbe de mana : index 0..CURVE_MAX (le dernier regroupe CURVE_MAX et plus)
  const curve = Array.from({ length: CURVE_MAX + 1 }, (_, mv) => ({ mv, creatures: 0, others: 0 }));
  const pips =Object.fromEntries(COLOR_CODES.map((c) => [c, 0]));
  const sources = Object.fromEntries(COLOR_CODES.map((c) => [c, 0]));
  const landSources = Object.fromEntries(COLOR_CODES.map((c) => [c, 0]));

  for (const e of main) {
    const card = cards[e.oracleId];
    const land = isLand(card);
    const group = typeGroup(card);
    typeCounts[group] = (typeCounts[group] || 0) + e.qty;
    if (land) lands += e.qty;
    else {
      spells += e.qty;
      manaValueSum += (card.cmc ?? 0) * e.qty;
      for (const [c, n] of Object.entries(colorPips(cardManaCost(card)))) pips[c] += n * e.qty;
      if (card.produced_mana?.length && (card.cmc ?? 0) <= 2) cheapRamp += e.qty;
      const cost = Math.floor(card.cmc ?? 0);
      spellsByCost[cost] = (spellsByCost[cost] || 0) + e.qty;
      if (group === "Créatures") creaturesByCost[cost] = (creaturesByCost[cost] || 0) + e.qty;
      const bucket = curve[Math.min(Math.floor(card.cmc ?? 0), CURVE_MAX)];
      if (group === "Créatures") bucket.creatures += e.qty;
      else bucket.others += e.qty;
    }
    for (const c of producedColors(card)) {
      sources[c] += e.qty;
      if (land) landSources[c] += e.qty;
    }
  }

  const totalPips = COLOR_CODES.reduce((s, c) => s + pips[c], 0);
  const totalSources = COLOR_CODES.reduce((s, c) => s + sources[c], 0);
  const draws = Math.min(HAND_SIZE, deckSize);

  const colors = COLORS.map(([code, label]) => ({
    code,
    label,
    pips: pips[code],
    pipShare: totalPips ? pips[code] / totalPips : 0,
    sources: sources[code],
    landSources: landSources[code],
    sourceShare: totalSources ? sources[code] / totalSources : 0,
    // Probabilité d'avoir au moins une source de cette couleur en main de départ
    inOpeningHand: deckSize ? atLeastOne(deckSize, sources[code], draws) : 0,
  })).filter((c) => c.pips > 0); // seules les couleurs présentes dans les coûts

  const landDistribution = Array.from({ length: draws + 1 }, (_, k) => ({
    lands: k,
    probability: deckSize ? hypergeometric(deckSize, lands, draws, k) : 0,
  }));

  const averageManaValue = spells ? manaValueSum / spells : 0;

  const typeOrder = TYPE_ORDER.map(([, fr]) => fr).concat("Autres");
  const types = typeOrder
    .filter((t) => typeCounts[t])
    .map((t) => ({ type: t, count: typeCounts[t], share: typeCounts[t] / deckSize }));

  return {
    deckSize,
    lands,
    spells,
    averageManaValue,
    // Coût moyen sur toutes les cartes du deck (terrains comptés à 0)
    averageManaValueAll: deckSize ? manaValueSum / deckSize : 0,
    curve: curve.map((b) => ({ ...b, total: b.creatures + b.others })),
    types,
    landAdvice: recommendLands(deckSize, averageManaValue, cheapRamp, lands),
    landShare: deckSize ? lands / deckSize : 0,
    expectedLandsInHand: deckSize ? (draws * lands) / deckSize : 0,
    // Main « jouable » classique : 2 à 4 terrains sur 7 cartes
    keepableHand: landDistribution.filter((d) => d.lands >= 2 && d.lands <= 4).reduce((s, d) => s + d.probability, 0),
    landDistribution,
    colors,
    handSize: draws,
    spellsByCost,
    creaturesByCost,
  };
}

export const TURN_MAX = 8;

/** Générateur pseudo-aléatoire à graine fixe (mulberry32) : mêmes résultats à chaque affichage. */
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tour par tour, par simulation de `games` parties (sans mulligan ni accélération de mana).
 * Chaque tour : pioche (sauf au tour 1 si l'on commence), pose d'un terrain s'il y en a un en main,
 * puis lancement des sorts, les plus chers d'abord, tant que le mana le permet.
 *  - hand  : cartes en main en moyenne au début du tour (après la pioche)
 *  - land  : part des parties où l'on pose un terrain ce tour-ci
 *  - spell : part des parties où l'on lance au moins un sort ce tour-ci
 *  - both  : les deux
 *  - wasted : mana en moyenne non dépensé ce tour-ci (terrains en jeu − coût des sorts lancés)
 *  - creature : part des parties où au moins une créature a été lancée à ce tour ou avant
 * Renvoie { rows, firstCreature } ; firstCreature = tour moyen de la première créature
 * (parties où elle arrive avant la fin de la simulation), ou null.
 */
export function turnOdds({ deckSize, lands, spellsByCost, creaturesByCost = [] }, onDraw = false, maxTurn = TURN_MAX, games = 10000) {
  if (!deckSize) return { rows: [], firstCreature: null };
  // Bibliothèque : −1 = terrain, sinon coût × 2 + 1 pour une créature (+ 0 pour un autre sort)
  const library = Array(lands).fill(-1);
  spellsByCost.forEach((n, cost) => {
    const creatures = creaturesByCost[cost] || 0;
    for (let i = 0; i < (n || 0); i++) library.push(cost * 2 + (i < creatures ? 1 : 0));
  });
  const size = library.length;
  const needed = Math.min(HAND_SIZE + maxTurn, size); // cartes à mélanger : seules celles piochées comptent

  const random = seededRandom(12345);
  const sums = Array.from({ length: maxTurn }, () => ({ hand: 0, land: 0, spell: 0, both: 0, wasted: 0, creature: 0 }));
  const deck = library.slice();
  let firstCreatureSum = 0;
  let firstCreatureGames = 0;

  for (let g = 0; g < games; g++) {
    // Mélange partiel (Fisher-Yates) des premières cartes
    for (let i = 0; i < needed; i++) {
      const j = i + Math.floor(random() * (size - i));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    let next = Math.min(HAND_SIZE, size);
    let handLands = 0;
    const handSpells = []; // coûts des sorts en main
    for (let i = 0; i < next; i++) (deck[i] < 0 ? handLands++ : handSpells.push(deck[i]));
    let landsInPlay = 0;
    let creatureTurn = 0; // tour de la première créature (0 : pas encore)

    for (let t = 0; t < maxTurn; t++) {
      if ((t > 0 || onDraw) && next < size) {
        const c = deck[next++];
        if (c < 0) handLands++;
        else handSpells.push(c);
      }
      const s = sums[t];
      s.hand += handLands + handSpells.length;

      const playedLand = handLands > 0;
      if (playedLand) { handLands--; landsInPlay++; }

      // Sorts : le plus cher possible à chaque fois, jusqu'à épuiser le mana
      // (à coût égal, les créatures d'abord)
      let mana = landsInPlay;
      let cast = 0;
      handSpells.sort((a, b) => b - a);
      for (let i = 0; i < handSpells.length;) {
        const cost = handSpells[i] >> 1;
        if (cost <= mana) {
          mana -= cost;
          if (handSpells[i] & 1 && !creatureTurn) creatureTurn = t + 1;
          handSpells.splice(i, 1);
          cast++;
        } else i++;
      }

      if (playedLand) s.land++;
      if (cast) s.spell++;
      if (playedLand && cast) s.both++;
      s.wasted += mana;
      if (creatureTurn) s.creature++;
    }
    if (creatureTurn) {
      firstCreatureSum += creatureTurn;
      firstCreatureGames++;
    }
  }

  return {
    rows: sums.map((s, t) => ({
      turn: t + 1,
      hand: s.hand / games,
      land: s.land / games,
      spell: s.spell / games,
      both: s.both / games,
      wasted: s.wasted / games,
      creature: s.creature / games,
    })),
    firstCreature: firstCreatureGames ? firstCreatureSum / firstCreatureGames : null,
  };
}

// Mots-clés de créature les plus parlants (Scryfall, en anglais) -> français
const KEYWORDS_FR = {
  Flying: "Vol", Trample: "Piétinement", Deathtouch: "Contact mortel", Lifelink: "Lien de vie",
  Haste: "Célérité", Vigilance: "Vigilance", "First strike": "Initiative", "Double strike": "Double initiative",
  Reach: "Portée", Menace: "Menace", Hexproof: "Défense talismanique", Indestructible: "Indestructible",
  Ward: "Garde", Flash: "Flash", Defender: "Défenseur", Shroud: "Linceul", Prowess: "Prouesse",
};
export const POWER_MAX = 6; // dernière colonne de la répartition : 6 et plus

/** Créatures du deck principal : nombre, force / endurance, répartition de la force, mots-clés. */
export function computeCreatures(entries, cards) {
  const list = entries.filter((e) => e.board === "main" && cards[e.oracleId] && typeGroup(cards[e.oracleId]) === "Créatures");
  const count = list.reduce((s, e) => s + e.qty, 0);
  let power = 0, toughness = 0, withStats = 0, cost = 0;
  const byPower = Array(POWER_MAX + 1).fill(0);
  const byCost = Array(CURVE_MAX + 1).fill(0); // dernière colonne : CURVE_MAX et plus
  const keywords = new Map();
  for (const e of list) {
    const card = cards[e.oracleId];
    const p = cardStat(card, "power");
    const t = cardStat(card, "toughness");
    cost += (card.cmc ?? 0) * e.qty;
    byCost[Math.min(Math.floor(card.cmc ?? 0), CURVE_MAX)] += e.qty;
    if (p != null && t != null) {
      power += p * e.qty;
      toughness += t * e.qty;
      withStats += e.qty;
      byPower[Math.max(0, Math.min(Math.floor(p), POWER_MAX))] += e.qty;
    }
    for (const k of card.keywords || []) {
      if (KEYWORDS_FR[k]) keywords.set(KEYWORDS_FR[k], (keywords.get(KEYWORDS_FR[k]) || 0) + e.qty);
    }
  }
  return {
    count,
    averageCost: count ? cost / count : 0,
    byCost,
    averagePower: withStats ? power / withStats : 0,
    averageToughness: withStats ? toughness / withStats : 0,
    byPower,
    keywords: [...keywords].sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, count: n, share: n / count })),
  };
}

/** Prix des entrées données : impression affichée, Cardmarket (€) et TCGplayer ($). */
export function computePrices(entries, cards) {
  const rows = [];
  let eur = 0, usd = 0, missing = 0;
  for (const e of entries) {
    const card = cards[e.oracleId];
    if (!card) continue;
    const unit = Number(card.prices?.eur || card.prices?.eur_foil) || 0;
    const unitUsd = Number(card.prices?.usd || card.prices?.usd_foil) || 0;
    if (!unit) missing += e.qty;
    eur += unit * e.qty;
    usd += unitUsd * e.qty;
    rows.push({ oracleId: e.oracleId, board: e.board, qty: e.qty, unit, total: unit * e.qty });
  }
  return {
    eur, usd, missing,
    top: rows.filter((r) => r.total > 0).sort((a, b) => b.total - a.total).slice(0, 5),
  };
}

/**
 * Nombre de terrains conseillé, d'après les formules de Frank Karsten :
 *  - 60 cartes  : 19,59 + 1,90 × coût moyen − 0,28 × accélérateurs bon marché
 *  - Commander  : 31,42 + 3,13 × coût moyen − 0,28 × accélérateurs bon marché
 * Pour les autres tailles (ex. 40 cartes en limité), la formule 60 cartes est mise à l'échelle.
 */
export function recommendLands(deckSize, averageManaValue, cheapRamp, currentLands) {
  if (!deckSize) return null;
  const commander = deckSize >= 99;
  const raw = commander
    ? 31.42 + 3.13 * averageManaValue - 0.28 * cheapRamp
    : (19.59 + 1.9 * averageManaValue - 0.28 * cheapRamp) * (deckSize / 60);
  const recommended = Math.max(0, Math.round(raw));
  const diff = currentLands - recommended;
  return {
    recommended,
    min: recommended - 1,
    max: recommended + 1,
    current: currentLands,
    diff,
    cheapRamp,
    formula: commander ? "commander" : deckSize === 60 ? "60" : "scaled",
    verdict: Math.abs(diff) <= 1 ? "ok" : diff < 0 ? "low" : "high",
  };
}

export const FORMATS = [
  ["standard", "Standard"],
  ["pioneer", "Pioneer"],
  ["modern", "Modern"],
  ["legacy", "Legacy"],
  ["vintage", "Vintage"],
  ["pauper", "Pauper"],
  ["commander", "Commander"],
];

/**
 * Légalité des entrées données dans chaque format.
 * « restricted » (Vintage) est accepté si la carte n'est qu'en un exemplaire.
 */
export function computeLegality(entries, cards) {
  const known = entries.filter((e) => cards[e.oracleId]);
  const copies = {};
  for (const e of known) copies[e.oracleId] = (copies[e.oracleId] || 0) + e.qty;
  const oracleIds = Object.keys(copies);

  return FORMATS.map(([format, label]) => {
    const problems = [];
    for (const id of oracleIds) {
      const status = cards[id].legalities?.[format] || "not_legal";
      if (status === "legal") continue;
      if (status === "restricted" && copies[id] <= 1) continue;
      problems.push({ oracleId: id, status });
    }
    return { format, label, legal: oracleIds.length > 0 && problems.length === 0, problems };
  });
}
