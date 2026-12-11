import { COLORS, TYPE_ORDER, cardColors, typeGroup } from "./cards.js";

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
 * Légalité du deck (deck + réserve) dans chaque format.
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
