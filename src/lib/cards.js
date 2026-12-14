export const LANGUAGES = [
  ["en", "English"],
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["it", "Italiano"],
  ["pt", "Português"],
  ["ja", "日本語"],
  ["ko", "한국어"],
  ["ru", "Русский"],
  ["zhs", "简体中文"],
  ["zht", "繁體中文"],
];

export const langLabel = (lang) => LANGUAGES.find(([c]) => c === lang)?.[1] || lang;

export const norm = (s) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/** Tous les noms (complet + faces) sous lesquels une carte peut être saisie. */
export function nameKeys(card) {
  const keys = [card.name];
  if (card.card_faces) keys.push(...card.card_faces.map((f) => f.name));
  return keys.map(norm);
}

/** Vrai si la recherche (déjà normalisée) apparaît dans un nom anglais ou traduit. */
export function matchesSearch(english, displayed, normalizedQuery) {
  if (!normalizedQuery) return true;
  const names = [english.name, localizedName(displayed)];
  for (const c of [english, displayed]) {
    for (const f of c.card_faces || []) names.push(f.name, f.printed_name);
  }
  return names.some((n) => n && norm(n).includes(normalizedQuery));
}

/**
 * Liste texte "qty nom" (deck puis "Sideboard").
 * getName(entry) renvoie le nom à écrire pour chaque entrée.
 *
 * Avec `extras` = { markers, links, nameOf(oracleId) }, ajoute en plus (format de parseDeckText) :
 *  - les marqueurs de chaque carte : "4 Lightning Bolt [Optionnel]"
 *  - une section "Marqueurs" (nom + couleur) avec les marqueurs utilisés
 *  - une section "Alternatives" avec les liaisons dont les deux cartes sont exportées
 */
export function buildList(entries, getName, extras = null) {
  const markerById = new Map((extras?.markers || []).map((m) => [m.id, m]));
  const tags = (e) => (extras ? (e.markers || [])
    .map((id) => markerById.get(id))
    .filter(Boolean)
    .map((m) => ` [${m.label}]`)
    .join("") : "");

  const lines = (board) => entries.filter((e) => e.board === board).map((e) => `${e.qty} ${getName(e)}${tags(e)}`);
  const blocks = [];
  const main = lines("main"), side = lines("side");
  if (main.length) blocks.push(main.join("\n"));
  if (side.length) blocks.push(`Sideboard\n${side.join("\n")}`);

  if (extras) {
    const usedIds = new Set(entries.flatMap((e) => e.markers || []));
    // allMarkers : export du deck entier -> tous les marqueurs, même non posés
    const used = extras.allMarkers ? extras.markers : extras.markers.filter((m) => usedIds.has(m.id));
    if (used.length) blocks.push(`Marqueurs\n${used.map((m) => `${m.label} ${m.color}`).join("\n")}`);

    const present = new Set(entries.map((e) => e.oracleId));
    const links = (extras.links || []).filter((l) => present.has(l.a) && present.has(l.b));
    if (links.length) {
      blocks.push(`Alternatives\n${links
        .map((l) => `${extras.nameOf(l.a)} => ${extras.nameOf(l.b)}${l.note?.trim() ? ` : ${l.note.trim().replace(/\s*\n\s*/g, " ")}` : ""}`)
        .join("\n")}`);
    }

    // Descriptions : retours à la ligne codés en « \n » pour tenir sur une ligne
    const notes = Object.entries(extras.notes || {}).filter(([id, text]) => present.has(id) && text?.trim());
    if (notes.length) {
      blocks.push(`Descriptions\n${notes
        .map(([id, text]) => `${extras.nameOf(id)} : ${text.trim().replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n")}`)
        .join("\n")}`);
    }
  }
  return blocks.join("\n\n");
}

/**
 * Liste pour l'import texte d'Archidekt : "1x Nom", noms anglais.
 * Les commandants (oracleIds) passent en tête dans la catégorie Commander, à 1 exemplaire,
 * même s'ils ne font pas partie des cartes exportées ; la réserve part dans la catégorie
 * Sideboard, hors deck.
 */
export function buildArchidekt(entries, cards, commanderIds = []) {
  const commanders = commanderIds.filter((id) => cards[id]);
  const isCommander = new Set(commanders);
  const lines = commanders.map((id) => `1x ${cards[id].name} [Commander{top}]`);
  for (const board of ["main", "side"]) {
    for (const e of entries) {
      if (e.board !== board || isCommander.has(e.oracleId) || !cards[e.oracleId]) continue;
      lines.push(`${e.qty}x ${cards[e.oracleId].name}${board === "side" ? " [Sideboard{noDeck}{noPrice}]" : ""}`);
    }
  }
  return lines.join("\n");
}

/** Vrai si la carte peut être commandant : créature légendaire, ou texte « can be your commander ». */
export function canBeCommander(card) {
  const type = card.type_line || card.card_faces?.[0]?.type_line || "";
  const text = [card.oracle_text, ...(card.card_faces || []).map((f) => f.oracle_text)].join("\n");
  return (/Legendary/.test(type) && /Creature/.test(type.split("//")[0])) || /can be your commander/i.test(text);
}

export function isTranslated(card) {
  if (card.printed_name) return card.printed_name !== card.name;
  return (card.card_faces || []).some((f) => f.printed_name && f.printed_name !== f.name);
}

export const hasImage = (card) =>
  card.image_status !== "missing" && card.image_status !== "placeholder";

export function faceImages(card, size = "normal") {
  if (card.image_uris) return [card.image_uris[size]];
  if (card.card_faces?.[0]?.image_uris) return card.card_faces.map((f) => f.image_uris[size]);
  return [];
}

export function localizedName(card) {
  if (card.printed_name) return card.printed_name;
  if (card.card_faces) return card.card_faces.map((f) => f.printed_name || f.name).join(" // ");
  return card.name;
}

export const TYPE_ORDER = [
  ["Creature", "Créatures"],
  ["Planeswalker", "Planeswalkers"],
  ["Battle", "Batailles"],
  ["Instant", "Éphémères"],
  ["Sorcery", "Rituels"],
  ["Artifact", "Artefacts"],
  ["Enchantment", "Enchantements"],
  ["Land", "Terrains"],
];

const frontTypeLine = (card) =>
  (card.type_line || card.card_faces?.[0]?.type_line || "").split("//")[0];

export function typeGroup(card) {
  const typeLine = frontTypeLine(card);
  for (const [en, fr] of TYPE_ORDER) if (typeLine.includes(en)) return fr;
  return "Autres";
}

/** Tous les types (libellés FR) de la face avant : une créature-artefact a les deux. */
export function cardTypes(card) {
  const typeLine = frontTypeLine(card);
  const types = TYPE_ORDER.filter(([en]) => typeLine.includes(en)).map(([, fr]) => fr);
  return types.length ? types : ["Autres"];
}

/** Types de créature (sous-types anglais, ex. "Elf", "Warrior") de toutes les faces créature / tribales. */
export function creatureTypes(card) {
  const lines = card.card_faces?.length ? card.card_faces.map((f) => f.type_line || "") : [card.type_line || ""];
  const out = new Set();
  for (const line of lines) {
    const [types, subtypes] = line.split("—");
    if (!subtypes || !/Creature|Kindred|Tribal/.test(types)) continue;
    for (const t of subtypes.trim().split(/\s+/)) if (t) out.add(t);
  }
  return [...out];
}

/**
 * Force / endurance de la face avant, en nombre ("*" ou "1+*" comptent pour leur partie fixe, 0 sinon).
 * null si la carte n'en a pas (non-créature).
 */
export function cardStat(card, key) {
  const raw = card?.[key] ?? card?.card_faces?.[0]?.[key];
  if (raw == null) return null;
  const n = parseFloat(raw);
  return Number.isNaN(n) ? 0 : n;
}

/** Comparaison numérique pour les filtres : op parmi "=", "<", ">", "<=", ">=". */
export function compareNum(value, op, target) {
  if (value == null) return false;
  switch (op) {
    case "<": return value < target;
    case ">": return value > target;
    case "<=": return value <= target;
    case ">=": return value >= target;
    default: return value === target;
  }
}

export const COLORS = [
  ["W", "Blanc"],
  ["U", "Bleu"],
  ["B", "Noir"],
  ["R", "Rouge"],
  ["G", "Vert"],
];

const BASIC_TYPES = { Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G" };

/**
 * Couleurs d'une carte (codes WUBRG). Pour une carte non-terrain : son identité de couleur.
 * Pour un terrain, on ajoute le mana qu'il produit et les types de base cités
 * (fetchlands, « Mountain or Forest »), car Scryfall les considère souvent incolores.
 */
export function cardColors(card) {
  const set = new Set(card.color_identity || []);
  if (frontTypeLine(card).includes("Land")) {
    for (const c of card.produced_mana || []) set.add(c);
    const text = [card.type_line, card.oracle_text, ...(card.card_faces || []).map((f) => f.oracle_text)]
      .filter(Boolean).join(" ");
    for (const [type, c] of Object.entries(BASIC_TYPES)) if (text.includes(type)) set.add(c);
  }
  return COLORS.map(([c]) => c).filter((c) => set.has(c));
}

/** Regroupe et trie les entrées d'un board selon le mode choisi. */
/** Les dates < 1e12 viennent d'anciennes sauvegardes (simple rang d'ajout). */
const KNOWN_DATE = 1e12;

function addedDayLabel(addedAt) {
  if (!(addedAt >= KNOWN_DATE)) return "Ajouts plus anciens (date inconnue)";
  const day = new Date(addedAt).toDateString();
  const today = new Date();
  if (day === today.toDateString()) return "Aujourd'hui";
  today.setDate(today.getDate() - 1);
  if (day === today.toDateString()) return "Hier";
  return new Date(addedAt).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Heure d'ajout lisible, ou null pour les anciennes cartes sans date. */
export function addedTimeLabel(addedAt) {
  if (!(addedAt >= KNOWN_DATE)) return null;
  return new Date(addedAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

/** Groupes par jour d'ajout, du plus récent au plus ancien. */
function groupByAdded(entries) {
  const sorted = [...entries].sort((a, b) => (b.addedAt ?? -1) - (a.addedAt ?? -1));
  const groups = new Map();
  for (const e of sorted) {
    const key = addedDayLabel(e.addedAt);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  return [...groups].map(([key, list]) => ({ key, list, count: list.reduce((s, e) => s + e.qty, 0) }));
}

export function groupEntries(entries, cards, sort) {
  if (sort === "added") return groupByAdded(entries);
  const groups = new Map();
  for (const e of entries) {
    const en = cards[e.oracleId];
    let key = "";
    if (sort === "type") key = typeGroup(en);
    else if (sort === "cmc") key = en.type_line?.includes("Land") ? "Terrains" : `Coût ${en.cmc ?? 0}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }

  const keys = [...groups.keys()];
  if (sort === "type") {
    const order = TYPE_ORDER.map((t) => t[1]).concat("Autres");
    keys.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  } else if (sort === "cmc") {
    const val = (k) => (k === "Terrains" ? 999 : parseFloat(k.replace("Coût ", "")));
    keys.sort((a, b) => val(a) - val(b));
  }

  return keys.map((key) => {
    const list = groups.get(key).sort((a, b) => {
      const ca = cards[a.oracleId], cb = cards[b.oracleId];
      return (ca.cmc - cb.cmc) || ca.name.localeCompare(cb.name);
    });
    return { key, list, count: list.reduce((s, e) => s + e.qty, 0) };
  });
}
