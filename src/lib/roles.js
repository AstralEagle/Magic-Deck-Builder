/**
 * Rôles des cartes, détectés dans le texte anglais (Scryfall), corrigeables à la main
 * (deck.roles[oracleId][roleId] = true / false remplace la détection).
 *
 * target : repère indicatif pour un deck Commander (99-100 cartes), null s'il n'y en a pas.
 */
export const ROLES = [
  { id: "ramp", label: "Rampe", target: 10 },
  { id: "draw", label: "Pioche", target: 10 },
  { id: "removal", label: "Gestion ciblée", target: 8 },
  { id: "wipe", label: "Nettoyage", target: 3 },
  { id: "tutor", label: "Recherche", target: null },
  { id: "protection", label: "Protection", target: null },
];

const frontType = (card) => (card.type_line || card.card_faces?.[0]?.type_line || "").split("//")[0];

/** Texte de règles (toutes faces), en minuscules, sans le texte de rappel entre parenthèses. */
function rulesText(card) {
  const parts = card.card_faces ? card.card_faces.map((f) => f.oracle_text || "") : [card.oracle_text || ""];
  return parts.join("\n").replace(/\([^)]*\)/g, "").toLowerCase();
}

const LAND_WORDS = /\b(land|basic|forest|plains|island|swamp|mountain)\b/;

const RULES = {
  ramp: (t, card) => !frontType(card).includes("Land") && (
    /\badd \{|\badd (one|two|three|x) mana\b|\badd an amount of\b|\badd mana\b/.test(t)
    || /search your library for [^.]*\b(land|forest|plains|island|swamp|mountain)s? cards?\b[^.]*onto the battlefield/.test(t)
    || /put (a|up to \w+) lands? cards? from your hand onto the battlefield/.test(t)
    || /\bcreate[^.]*\btreasure tokens?\b/.test(t)
  ),
  draw: (t) =>
    /(^|[^\w])draws? (a|an|one|two|three|four|five|six|seven|x|that many|cards equal)\b[^.]*\bcards?\b/.test(t)
    || /\binvestigate\b/.test(t)
    || /exile the top [^.]*cards?[^.]*\. [^.]*you may (play|cast)/.test(t),
  removal: (t) =>
    /\b(destroy|exile) (up to \w+ )?(another )?target (\w+ )*(creature|artifact|enchantment|planeswalker|permanent|battle)s?\b/.test(t)
    || /\bdeals? [^.]*damage to (any target|(up to \w+ )?(another )?target (\w+ )*(creature|planeswalker)s?)\b/.test(t)
    || /\bcounter target (\w+ )*spell\b/.test(t)
    || /\breturn (up to \w+ )?target (\w+ )*(creature|permanent|artifact|enchantment)s?[^.]* to (its|their) owner'?s'? hands?\b/.test(t)
    || /\btarget creature (an opponent controls )?gets -(\d+|x)\/-(\d+|x)/.test(t)
    || /\bfights? (up to one )?(another )?target\b/.test(t)
    || /\b(each opponent|target player|target opponent) sacrifices\b/.test(t),
  wipe: (t) =>
    /\b(destroy|exile) all (\w+ )*(creatures|permanents|artifacts|enchantments|planeswalkers)\b/.test(t)
    || /\b(all|each) (other )?(creatures?|non-?\w+ creatures?) gets? -(\d+|x)\/-(\d+|x)/.test(t)
    || /\bdeals? \w+ damage to each (other )?creature\b/.test(t)
    || /\breturn all (\w+ )*(creatures|permanents) to (their|its) owners?'? hands?\b/.test(t)
    || /\beach player sacrifices (all|\w+) creatures?\b/.test(t),
  tutor: (t) => {
    for (const [, what] of t.matchAll(/search your library for (?:a|an|up to \w+|any number of) ([^.]*?)cards?\b/g)) {
      if (!LAND_WORDS.test(what)) return true;
    }
    return false;
  },
  protection: (t) =>
    /\b(target|another target|creatures you control|other creatures you control|permanents you control|each creature you control)\b[^.]*\b(gains?|have|has)\b[^.]*\b(hexproof|indestructible|shroud|protection from)\b/.test(t)
    || /\bphases? out\b/.test(t),
};

/** Rôles détectés automatiquement : Set d'ids. */
export function detectRoles(card) {
  const t = rulesText(card);
  return new Set(ROLES.filter((r) => RULES[r.id](t, card)).map((r) => r.id));
}

/** Rôles d'une carte en tenant compte des corrections (overrides : { roleId: true | false }). */
export function cardRoles(card, overrides) {
  const roles = detectRoles(card);
  for (const [id, on] of Object.entries(overrides || {})) {
    if (on) roles.add(id);
    else roles.delete(id);
  }
  return roles;
}

/**
 * Rôles du deck principal : [{ ...role, count, cards: [entrées du deck] }].
 * commander : vrai pour un deck de 99 cartes ou plus (les repères ne valent qu'en Commander).
 */
export function computeRoles(entries, cards, overrides = {}) {
  const main = entries.filter((e) => e.board === "main" && cards[e.oracleId]);
  const deckSize = main.reduce((s, e) => s + e.qty, 0);
  const byRole = Object.fromEntries(ROLES.map((r) => [r.id, []]));
  for (const e of main) {
    for (const id of cardRoles(cards[e.oracleId], overrides[e.oracleId])) byRole[id]?.push(e);
  }
  return {
    commander: deckSize >= 99,
    roles: ROLES.map((r) => ({ ...r, cards: byRole[r.id], count: byRole[r.id].reduce((s, c) => s + c.qty, 0) })),
  };
}
