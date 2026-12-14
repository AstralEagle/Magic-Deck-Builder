import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCollection, fetchFuzzy, searchAll } from "../lib/scryfall";
import { hasImage, isTranslated, nameKeys, norm } from "../lib/cards";
import { useSync } from "./useSync";

/*
 * Sauvegarde (localStorage, clé STORAGE_KEY) :
 * {
 *   version: 2, activeId, lang, sort,
 *   decks: [{
 *     id, name, createdAt,
 *     entries: [{ cardId, oracleId, qty, board: "main" | "side", markers: [markerId], addedAt }],
 *     markers: [{ id, color, label }],
 *     links: [{ id, a: oracleId, b: oracleId, note }],  // alternatives, sens unique : a a pour alternative b
 *     notes: { [oracleId]: texte },                     // description libre de chaque carte
 *     roles: { [oracleId]: { [roleId]: bool } },        // rôles corrigés à la main (remplacent la détection)
 *     versions: [{ id, name, alloc: { [oracleId]: qtéDansLeDeck } }], activeVersion
 *       // Versions : toutes partagent les cartes (deck + réserve = le « pool ») ;
 *       // chacune garde seulement combien d'exemplaires de chaque carte sont dans le deck principal.
 *       // `entries` reflète toujours la version active ; l'alloc des autres est stockée.
 *     updatedAt,   // dernière modification (fusion lors de la synchronisation)
 *     online,      // true : deck synchronisé dans le Gist ; false : reste sur cet appareil
 *   }],
 *   tombs: { deleted: { [deckId]: date }, detached: { [deckId]: date } }
 *     // decks en ligne supprimés / repassés en local, pour que les autres appareils suivent
 * }
 * L'ancienne sauvegarde (LEGACY_KEY, un seul deck) est migrée au premier chargement
 * puis conservée telle quelle comme copie de secours.
 */
const STORAGE_KEY = "deckMagic.v2";
const LEGACY_KEY = "deckMagic.v1";

const DEFAULT_MARKERS = [
  { id: "red", color: "#e5484d", label: "Rouge" },
  { id: "blue", color: "#3e8ed0", label: "Bleu" },
  { id: "green", color: "#46a758", label: "Vert" },
  { id: "yellow", color: "#f5c542", label: "Jaune" },
];

const newId = (prefix = "m") => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const union = (a = [], b = []) => [...new Set([...a, ...b])];

function makeDeck(name, extra = {}) {
  return {
    id: newId("d"),
    name,
    createdAt: Date.now(),
    entries: [],
    markers: DEFAULT_MARKERS.map((m) => ({ ...m })),
    links: [],
    notes: {},
    roles: {},
    ...extra,
  };
}

function readStorage() {
  try {
    const v2 = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (v2?.decks?.length) return { v2 };
  } catch { /* ignore */ }
  try {
    const v1 = JSON.parse(localStorage.getItem(LEGACY_KEY));
    if (v1) return { v1 };
  } catch { /* ignore */ }
  return {};
}

/** Répartition deck principal d'une liste d'entrées : oracleId -> exemplaires dans le deck. */
function allocOf(entries) {
  const alloc = {};
  for (const e of entries) if (e.board === "main") alloc[e.oracleId] = (alloc[e.oracleId] || 0) + e.qty;
  return alloc;
}

/**
 * Reconstruit les entrées pour une version : mêmes cartes et mêmes totaux (le pool),
 * `alloc[oracleId]` exemplaires dans le deck (au plus le total), le reste en réserve.
 * Les marqueurs suivent la carte : ceux de ses exemplaires (deck et réserve) sont réunis.
 */
function applyAlloc(entries, alloc) {
  const pool = new Map();
  for (const e of entries) {
    const p = pool.get(e.oracleId) || { cardId: e.cardId, total: 0, addedAt: e.addedAt, markers: [] };
    p.total += e.qty;
    if ((e.addedAt ?? 0) > (p.addedAt ?? 0)) p.addedAt = e.addedAt;
    p.markers = union(p.markers, e.markers);
    pool.set(e.oracleId, p);
  }
  const out = [];
  for (const [oracleId, p] of pool) {
    const main = Math.min(alloc[oracleId] || 0, p.total);
    const base = { oracleId, cardId: p.cardId, addedAt: p.addedAt };
    if (main) out.push({ ...base, board: "main", qty: main, markers: [...p.markers] });
    if (p.total - main) out.push({ ...base, board: "side", qty: p.total - main, markers: [...p.markers] });
  }
  return out;
}

/** Exemplaires dans le deck principal pour une alloc, bornés par le pool actuel. */
function applyAllocCount(entries, alloc) {
  const totals = {};
  for (const e of entries) totals[e.oracleId] = (totals[e.oracleId] || 0) + e.qty;
  return Object.fromEntries(Object.entries(totals).map(([id, t]) => [id, Math.min(alloc[id] || 0, t)]));
}

/** Retire les liaisons, descriptions et rôles des cartes qui ne sont plus dans le deck (ni deck, ni réserve). */
function pruneLinks(deck) {
  const links = deck.links || [];
  const notes = deck.notes || {};
  const roles = deck.roles || {};
  const present = new Set(deck.entries.map((e) => e.oracleId));
  const kept = links.filter((l) => present.has(l.a) && present.has(l.b));
  const keptNotes = Object.keys(notes).filter((id) => present.has(id));
  const keptRoles = Object.keys(roles).filter((id) => present.has(id));
  if (kept.length === links.length && keptNotes.length === Object.keys(notes).length
    && keptRoles.length === Object.keys(roles).length) return deck;
  return {
    ...deck,
    links: kept,
    notes: Object.fromEntries(keptNotes.map((id) => [id, notes[id]])),
    roles: Object.fromEntries(keptRoles.map((id) => [id, roles[id]])),
  };
}

/** Convertit l'ancien format `alternatives` (carte -> cartes libres) en liaisons entre cartes du deck. */
function migrateAlternatives(deck) {
  if (!deck.alternatives) return deck;
  const { alternatives, ...rest } = deck;
  const links = [...(rest.links || [])];
  for (const [a, list] of Object.entries(alternatives)) {
    for (const alt of list) {
      const exists = links.some((l) => (l.a === a && l.b === alt.oracleId) || (l.a === alt.oracleId && l.b === a));
      if (!exists) links.push({ id: alt.id, a, b: alt.oracleId, note: alt.note || "" });
    }
  }
  return pruneLinks({ ...rest, links });
}

/** Cherche la meilleure impression traduite pour chaque oracle id. */
export async function fetchLocalized(oracleIds, lang, extraParams = "") {
  const out = {};
  for (let i = 0; i < oracleIds.length; i += 15) {
    const chunk = oracleIds.slice(i, i + 15);
    const q = `(${chunk.map((id) => `oracleid:${id}`).join(" or ")}) lang:${lang}`;
    const results = await searchAll(q, "&unique=prints&order=released&dir=desc" + extraParams);
    for (const id of chunk) {
      // Résultats du plus récent au plus ancien : on garde la première
      // impression avec un nom réellement traduit et une vraie image.
      const score = (c) => (isTranslated(c) ? 2 : 0) + (hasImage(c) ? 1 : 0);
      out[`${id}|${lang}`] = results
        .filter((c) => c.oracle_id === id)
        .reduce((a, c) => (!a || score(c) > score(a) ? c : a), null);
    }
  }
  return out;
}

/** Résout des noms anglais en cartes Scryfall (exact, puis approché). */
export async function resolveEntries(entries) {
  const uniqueNames = [...new Set(entries.map((e) => e.name))];
  const { found } = await fetchCollection(uniqueNames.map((name) => ({ name })));

  const byName = new Map();
  for (const card of found) for (const k of nameKeys(card)) byName.set(k, card);

  const failed = [];
  for (const n of uniqueNames.filter((n) => !byName.has(norm(n)))) {
    const card = await fetchFuzzy(n);
    if (card) byName.set(norm(n), card);
    else failed.push(n);
  }

  const cards = {};
  const resolved = [];
  for (const e of entries) {
    const card = byName.get(norm(e.name));
    if (!card) continue;
    cards[card.oracle_id] = card;
    resolved.push({
      oracleId: card.oracle_id, cardId: card.id, qty: e.qty, board: e.board,
      name: e.name, markerLabels: e.markerLabels || [],
    });
  }
  return { cards, resolved, failed };
}

/** additions : [{ oracleId, cardId, qty, board, markers?: [markerId] }] */
function mergeDeck(entries, additions) {
  const next = entries.map((d) => ({ ...d }));
  const now = Date.now();
  for (const { oracleId, cardId, qty, board, markers = [] } of additions) {
    const existing = next.find((d) => d.oracleId === oracleId && d.board === board);
    if (existing) { existing.qty += qty; existing.addedAt = now; existing.markers = union(existing.markers, markers); }
    else next.push({ oracleId, cardId, qty, board, markers: [...markers], addedAt: now });
  }
  return next;
}

/** Couleurs pour les marqueurs importés sans couleur. */
const FALLBACK_COLORS = ["#e5484d", "#3e8ed0", "#46a758", "#f5c542", "#a35bd6", "#e8833a", "#3fb8af", "#d6589f"];

/**
 * Applique un import complet à un deck : cartes + marqueurs (retrouvés par nom, créés sinon)
 * + liaisons d'alternatives (si les deux cartes sont dans le deck après l'import).
 */
function applyImport(deck, { resolved, replace, markerDefs, linkDefs, noteDefs = [], oracleByName }) {
  const markers = deck.markers.map((m) => ({ ...m }));
  const idByLabel = new Map(markers.map((m) => [norm(m.label), m.id]));
  const colorOf = new Map(markerDefs.map((m) => [norm(m.label), m.color]));

  const markerId = (label) => {
    const key = norm(label);
    if (!idByLabel.has(key)) {
      const color = colorOf.get(key) || FALLBACK_COLORS[markers.length % FALLBACK_COLORS.length];
      const m = { id: newId(), color, label: label.trim() };
      markers.push(m);
      idByLabel.set(key, m.id);
    }
    return idByLabel.get(key);
  };
  // Marqueurs de la section « Marqueurs », même s'ils ne sont posés sur aucune carte
  markerDefs.forEach((m) => markerId(m.label));

  const additions = resolved.map((r) => ({ ...r, markers: r.markerLabels.map(markerId) }));
  const entries = mergeDeck(replace ? [] : deck.entries, additions);

  const present = new Set(entries.map((e) => e.oracleId));
  const links = replace ? [] : [...(deck.links || [])];
  for (const l of linkDefs) {
    const a = oracleByName.get(norm(l.a));
    const b = oracleByName.get(norm(l.b));
    if (!a || !b || a === b || !present.has(a) || !present.has(b)) continue;
    if (links.some((x) => x.a === a && x.b === b)) continue;
    links.push({ id: newId("l"), a, b, note: l.note || "" });
  }

  const notes = replace ? {} : { ...(deck.notes || {}) };
  for (const n of noteDefs) {
    const id = oracleByName.get(norm(n.name));
    if (id && present.has(id) && n.text.trim()) notes[id] = n.text.trim();
  }
  return { ...deck, entries, markers, links, notes };
}

/** Forme enregistrée d'un deck (localStorage et Gist). */
function serializeDeck(d) {
  return {
    id: d.id,
    name: d.name,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    online: Boolean(d.online),
    markers: d.markers,
    links: d.links,
    notes: d.notes,
    roles: d.roles,
    versions: d.versions,
    activeVersion: d.activeVersion,
    entries: d.entries.map(({ cardId, oracleId, qty, board, markers, addedAt }) => ({ cardId, oracleId, qty, board, markers, addedAt })),
  };
}

/** Deck lu (sauvegarde ou Gist) -> deck utilisable. */
function normalizeDeck(d) {
  return migrateAlternatives({ links: [], notes: {}, roles: {}, markers: [], entries: [], ...d });
}
const normalizeRemoteDeck = (d) => ({ ...normalizeDeck(d), online: true });
const EMPTY_TOMBS = { deleted: {}, detached: {} };

/** État initial à partir de la sauvegarde (la migration v1 se termine dans un effet). */
function initialState(stored) {
  if (stored.v2) {
    const decks = stored.v2.decks.map(normalizeDeck);
    const activeId = decks.some((d) => d.id === stored.v2.activeId) ? stored.v2.activeId : decks[0].id;
    return { decks, activeId, lang: stored.v2.lang, sort: stored.v2.sort, tombs: { ...EMPTY_TOMBS, ...stored.v2.tombs } };
  }
  const first = makeDeck("Mon deck", stored.v1?.markers ? { markers: stored.v1.markers } : {});
  return { decks: [first], activeId: first.id, lang: stored.v1?.lang, sort: stored.v1?.sort };
}

export function useDeck() {
  const stored = useRef(readStorage()).current;
  const init = useRef(null);
  if (!init.current) init.current = initialState(stored);

  const [decks, setDecks] = useState(init.current.decks);
  const [tombs, setTombs] = useState(init.current.tombs || EMPTY_TOMBS);
  const [activeId, setActiveId] = useState(init.current.activeId);
  const [cards, setCards] = useState({});          // oracleId -> carte anglaise (cache commun à tous les decks)
  const [localized, setLocalized] = useState({});  // `${oracleId}|${lang}` -> carte | null
  const [lang, setLang] = useState(init.current.lang || "fr");
  const [sort, setSort] = useState(init.current.sort || "type");
  const [ready, setReady] = useState(!stored.v1?.deck?.length); // attend la migration v1 éventuelle
  const [status, setStatus] = useState(null);      // { type, text, failed? }
  const [busy, setBusy] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [loadingCards, setLoadingCards] = useState(false);

  const active = decks.find((d) => d.id === activeId) || decks[0];
  const activeRef = useRef(active.id);
  activeRef.current = active.id;
  const decksRef = useRef(decks);
  decksRef.current = decks;
  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  /** Modifie un deck précis (les liaisons orphelines sont nettoyées au passage, la date de modification mise à jour). */
  const updateDeck = useCallback((deckId, fn) => {
    setDecks((prev) => prev.map((d) => {
      if (d.id !== deckId) return d;
      const next = fn(d);
      return next === d ? d : pruneLinks({ ...next, updatedAt: Date.now() });
    }));
  }, []);

  // Équivalents de l'ancien état « un seul deck », appliqués au deck actif
  const setDeck = useCallback((updater) => {
    updateDeck(activeRef.current, (d) => ({ ...d, entries: typeof updater === "function" ? updater(d.entries) : updater }));
  }, [updateDeck]);
  const setMarkers = useCallback((updater) => {
    updateDeck(activeRef.current, (d) => ({ ...d, markers: typeof updater === "function" ? updater(d.markers) : updater }));
  }, [updateDeck]);

  /* ----- Migration de l'ancienne sauvegarde (un seul deck) ----- */
  const migrationStarted = useRef(false);
  useEffect(() => {
    if (ready || migrationStarted.current) return;
    migrationStarted.current = true;
    const legacy = stored.v1.deck;
    const deckId = init.current.activeId;
    setStatus({ type: "info", text: "Chargement du deck…" });
    fetchCollection(legacy.map((d) => ({ id: d.id })))
      .then(({ found }) => {
        const byId = new Map(found.map((c) => [c.id, c]));
        const loadedCards = {};
        const entries = [];
        legacy.forEach((d, i) => {
          const card = byId.get(d.id);
          if (!card) return;
          loadedCards[card.oracle_id] = card;
          entries.push({
            cardId: card.id, oracleId: card.oracle_id, qty: d.qty, board: d.board,
            markers: d.markers || [], addedAt: d.addedAt ?? i,
          });
        });
        setCards((prev) => ({ ...prev, ...loadedCards }));
        updateDeck(deckId, (d) => ({ ...d, entries }));
        setStatus(null);
      })
      .catch(() => setStatus({ type: "err", text: "Impossible de recharger le deck sauvegardé." }))
      .finally(() => setReady(true));
  }, [ready, stored, updateDeck]);

  /* ----- Sauvegarde ----- */
  useEffect(() => {
    if (!ready) return;
    try {
      const data = {
        version: 2,
        activeId: active.id,
        lang,
        sort,
        tombs,
        decks: decks.map(serializeDeck),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch { /* stockage indisponible */ }
  }, [decks, tombs, active.id, lang, sort, ready]);

  /* ----- Synchronisation en ligne (Gist GitHub, facultative, deck par deck) ----- */
  const tombsRef = useRef(tombs);
  tombsRef.current = tombs;
  const applyRemote = useCallback((fn) => {
    const merged = fn({ decks: decksRef.current, tombs: tombsRef.current });
    setDecks(merged.decks.length ? merged.decks : [makeDeck("Mon deck")]);
    setTombs(merged.tombs);
  }, []);
  const sync = useSync({
    ready, decks, tombs, applyRemote,
    serialize: serializeDeck, normalize: normalizeRemoteDeck,
  });
  const onlineByDefault = useRef(false);
  onlineByDefault.current = sync.connected;

  /** Met un deck en ligne (synchronisé) ou le garde sur cet appareil seulement. */
  const setDeckOnline = useCallback((id, online) => {
    updateDeck(id, (d) => (Boolean(d.online) === online ? d : { ...d, online }));
    // Les autres appareils en gardent une copie locale au lieu de continuer à la synchroniser
    if (!online) setTombs((t) => ({ ...t, detached: { ...t.detached, [id]: Date.now() } }));
  }, [updateDeck]);

  /** Branche la synchro ; les decks déjà présents passent en ligne (modifiable ensuite deck par deck). */
  const connectSync = useCallback(async (token) => {
    const ok = await sync.connect(token, (list) => list.map((d) => ({ ...d, online: true })));
    return ok;
  }, [sync]);

  /* ----- Chargement des cartes du deck actif ----- */
  const requestedCards = useRef(new Set());
  useEffect(() => {
    const missing = [...new Set(
      active.entries
        .filter((r) => r.cardId && !cards[r.oracleId] && !requestedCards.current.has(r.cardId))
        .map((r) => r.cardId),
    )];
    if (!missing.length) return;

    missing.forEach((id) => requestedCards.current.add(id));
    setLoadingCards(true);
    fetchCollection(missing.map((id) => ({ id })))
      .then(({ found }) => setCards((prev) => ({ ...prev, ...Object.fromEntries(found.map((c) => [c.oracle_id, c])) })))
      .catch(() => {
        missing.forEach((id) => requestedCards.current.delete(id));
        setStatus({ type: "err", text: "Impossible de charger les cartes du deck." });
      })
      .finally(() => setLoadingCards(false));
  }, [active, cards]);

  /* ----- Traductions manquantes (cartes du deck actif) ----- */
  const requested = useRef(new Set());
  useEffect(() => {
    if (lang === "en") return;
    const todo = [...new Set(active.entries.map((d) => d.oracleId))].filter((id) => !requested.current.has(`${id}|${lang}`));
    if (!todo.length) return;

    todo.forEach((id) => requested.current.add(`${id}|${lang}`));
    setTranslating(true);
    fetchLocalized(todo, lang)
      .then((res) => setLocalized((prev) => ({ ...prev, ...res })))
      .catch(() => todo.forEach((id) => requested.current.delete(`${id}|${lang}`)))
      .finally(() => setTranslating(false));
  }, [active, lang]);

  /* ----- Import ----- */
  /**
   * Import de cartes. options.markers / options.links : sections « Marqueurs » et « Alternatives »
   * de parseDeckText (facultatives).
   */
  const importEntries = useCallback(async (entries, { replace = false, markers: markerDefs = [], links: linkDefs = [], notes: noteDefs = [] } = {}) => {
    if (!entries.length) {
      setStatus({ type: "err", text: "Aucune carte reconnue dans la saisie." });
      return false;
    }
    const deckId = activeRef.current; // l'import va dans le deck actif au moment du clic
    setBusy(true);
    setStatus({ type: "info", text: `Recherche de ${entries.length} carte(s)…` });
    try {
      const { cards: newCards, resolved, failed } = await resolveEntries(entries);
      setCards((prev) => ({ ...prev, ...newCards }));

      // Noms (saisis ou officiels, faces comprises) -> oracleId, pour les alternatives
      const oracleByName = new Map();
      for (const r of resolved) oracleByName.set(norm(r.name), r.oracleId);
      for (const c of Object.values(newCards)) for (const k of nameKeys(c)) oracleByName.set(k, c.oracle_id);
      const deckNow = decksRef.current.find((d) => d.id === deckId);
      for (const e of deckNow?.entries || []) {
        const c = cardsRef.current[e.oracleId];
        if (c) for (const k of nameKeys(c)) if (!oracleByName.has(k)) oracleByName.set(k, e.oracleId);
      }

      updateDeck(deckId, (d) => applyImport(d, { resolved, replace, markerDefs, linkDefs, noteDefs, oracleByName }));

      const added = resolved.reduce((s, r) => s + r.qty, 0);
      const extras = [
        markerDefs.length || resolved.some((r) => r.markerLabels.length) ? "marqueurs" : null,
        linkDefs.length ? `${linkDefs.length} alternative(s)` : null,
        noteDefs.length ? `${noteDefs.length} description(s)` : null,
      ].filter(Boolean);
      setStatus({
        type: "ok",
        text: `${added} carte(s) ajoutée(s)${extras.length ? `, avec ${extras.length > 1 ? `${extras.slice(0, -1).join(", ")} et ${extras.at(-1)}` : extras[0]}` : ""}.`,
        failed,
      });
      return failed.length === 0;
    } catch (err) {
      setStatus({ type: "err", text: err.message || "Erreur réseau" });
      return false;
    } finally {
      setBusy(false);
    }
  }, [updateDeck]);

  const updateEntry = useCallback((oracleId, board, action) => {
    setDeck((prev) => {
      let next = prev.map((d) => ({ ...d }));
      const entry = next.find((d) => d.oracleId === oracleId && d.board === board);
      if (!entry) return prev;
      if (action === "inc") entry.qty++;
      if (action === "dec") entry.qty--;
      if (action === "remove") entry.qty = 0;
      if (action === "move") {
        const target = board === "main" ? "side" : "main";
        const other = next.find((d) => d.oracleId === oracleId && d.board === target);
        if (other) { other.qty += entry.qty; other.markers = union(other.markers, entry.markers); entry.qty = 0; }
        else entry.board = target;
      }
      next = next.filter((d) => d.qty > 0);
      return next;
    });
  }, [setDeck]);

  /**
   * Ajoute des cartes Scryfall déjà chargées (ex. vue Extensions) au deck actif.
   * list : [{ english, localized? }] ; un exemplaire de chaque dans `board`.
   */
  const addCards = useCallback((list, board = "main") => {
    if (!list.length) return;
    setCards((prev) => ({ ...prev, ...Object.fromEntries(list.map(({ english }) => [english.oracle_id, english])) }));
    const loc = list.filter((x) => x.localized);
    if (loc.length && lang !== "en") {
      setLocalized((prev) => ({ ...prev, ...Object.fromEntries(loc.map((x) => [`${x.english.oracle_id}|${lang}`, x.localized])) }));
      loc.forEach((x) => requested.current.add(`${x.english.oracle_id}|${lang}`));
    }
    setDeck((prev) => mergeDeck(prev, list.map(({ english }) => ({ oracleId: english.oracle_id, cardId: english.id, qty: 1, board }))));
  }, [setDeck, lang]);

  /* ----- Sélection multiple : clés `${oracleId}|${board}` ----- */

  /** Déplace les cartes choisies vers `target` ("main" ou "side"), en fusionnant avec les exemplaires déjà présents. */
  const moveEntries = useCallback((keys, target) => {
    const sel = new Set(keys);
    setDeck((prev) => {
      const next = prev.map((d) => ({ ...d }));
      for (const entry of next) {
        if (!sel.has(`${entry.oracleId}|${entry.board}`) || entry.board === target) continue;
        const other = next.find((d) => d.oracleId === entry.oracleId && d.board === target && d.qty > 0);
        if (other) { other.qty += entry.qty; other.markers = union(other.markers, entry.markers); entry.qty = 0; }
        else entry.board = target;
      }
      return next.filter((d) => d.qty > 0);
    });
  }, [setDeck]);

  /** Pose (on = true) ou retire un marqueur sur les cartes choisies. */
  const setMarkerOnEntries = useCallback((keys, markerId, on) => {
    const sel = new Set(keys);
    setDeck((prev) => prev.map((d) => {
      if (!sel.has(`${d.oracleId}|${d.board}`)) return d;
      return { ...d, markers: on ? union(d.markers, [markerId]) : (d.markers || []).filter((m) => m !== markerId) };
    }));
  }, [setDeck]);

  /* ----- Marqueurs (propres à chaque deck) ----- */

  const toggleMarker = useCallback((oracleId, board, markerId) => {
    setDeck((prev) => prev.map((d) => {
      if (d.oracleId !== oracleId || d.board !== board) return d;
      const has = d.markers?.includes(markerId);
      return { ...d, markers: has ? d.markers.filter((m) => m !== markerId) : union(d.markers, [markerId]) };
    }));
  }, [setDeck]);

  /** Pose un marqueur (sans le retirer ailleurs) sur ces cartes, dans le deck ou la réserve. */
  const addMarkerTo = useCallback((oracleIds, board, markerId) => {
    const ids = new Set(oracleIds);
    setDeck((prev) => prev.map((d) => (ids.has(d.oracleId) && d.board === board ? { ...d, markers: union(d.markers, [markerId]) } : d)));
  }, [setDeck]);

  const addMarker = useCallback((color = "#a35bd6", label = "Nouveau") => {
    setMarkers((prev) => [...prev, { id: newId(), color, label }]);
  }, [setMarkers]);

  const updateMarker = useCallback((id, changes) => {
    setMarkers((prev) => prev.map((m) => (m.id === id ? { ...m, ...changes } : m)));
  }, [setMarkers]);

  const removeMarker = useCallback((id) => {
    updateDeck(activeRef.current, (d) => ({
      ...d,
      markers: d.markers.filter((m) => m.id !== id),
      entries: d.entries.map((e) => (e.markers?.includes(id) ? { ...e, markers: e.markers.filter((m) => m !== id) } : e)),
    }));
  }, [updateDeck]);

  const clear = useCallback(() => { setDeck([]); setStatus(null); }, [setDeck]);

  /* ----- Alternatives : liaisons entre deux cartes du deck (deck ou réserve) ----- */

  /** Lie deux cartes déjà présentes dans le deck. Renvoie { ok, error? }. */
  const addLink = useCallback((oracleId, otherId, note = "") => {
    const deck = decksRef.current.find((d) => d.id === activeRef.current);
    if (!deck) return { ok: false, error: "Deck introuvable." };
    if (oracleId === otherId) return { ok: false, error: "Une carte ne peut pas être sa propre alternative." };
    const present = new Set(deck.entries.map((e) => e.oracleId));
    if (!present.has(oracleId) || !present.has(otherId)) {
      return { ok: false, error: "Les deux cartes doivent être dans le deck ou la réserve." };
    }
    const exists = (deck.links || []).some((l) => l.a === oracleId && l.b === otherId);
    if (exists) return { ok: false, error: "Cette carte est déjà une alternative de celle-ci." };
    updateDeck(deck.id, (d) => ({
      ...d,
      links: [...(d.links || []), { id: newId("l"), a: oracleId, b: otherId, note: note.trim() }],
    }));
    return { ok: true };
  }, [updateDeck]);

  const updateLink = useCallback((linkId, changes) => {
    updateDeck(activeRef.current, (d) => ({
      ...d,
      links: (d.links || []).map((l) => (l.id === linkId ? { ...l, ...changes } : l)),
    }));
  }, [updateDeck]);

  const removeLink = useCallback((linkId) => {
    updateDeck(activeRef.current, (d) => ({ ...d, links: (d.links || []).filter((l) => l.id !== linkId) }));
  }, [updateDeck]);

  /**
   * Liaisons d'une carte (sens unique : a « a pour alternative » b) :
   *  - to   : ses alternatives       [{ id, other, note }]
   *  - from : les cartes dont elle est l'alternative [{ id, other, note }]
   */
  const linksFor = useCallback((oracleId) => {
    const links = active.links || [];
    return {
      to: links.filter((l) => l.a === oracleId).map((l) => ({ id: l.id, other: l.b, note: l.note })),
      from: links.filter((l) => l.b === oracleId).map((l) => ({ id: l.id, other: l.a, note: l.note })),
    };
  }, [active]);

  /* ----- Description libre d'une carte (propre au deck) ----- */

  const setNote = useCallback((oracleId, text) => {
    updateDeck(activeRef.current, (d) => {
      const notes = { ...(d.notes || {}) };
      if (text.trim()) notes[oracleId] = text.trim();
      else delete notes[oracleId];
      return { ...d, notes };
    });
  }, [updateDeck]);

  /* ----- Rôles d'une carte corrigés à la main (value : true / false, null = revenir à la détection) ----- */

  const setRole = useCallback((oracleId, roleId, value) => {
    updateDeck(activeRef.current, (d) => {
      const roles = { ...(d.roles || {}) };
      const card = { ...(roles[oracleId] || {}) };
      if (value == null) delete card[roleId];
      else card[roleId] = value;
      if (Object.keys(card).length) roles[oracleId] = card;
      else delete roles[oracleId];
      return { ...d, roles };
    });
  }, [updateDeck]);

  /* ----- Versions du deck actif (même pool de cartes, répartition deck / réserve propre) ----- */

  /** Crée une version à partir de la répartition actuelle et passe dessus. */
  const createVersion = useCallback((name) => {
    updateDeck(activeRef.current, (d) => {
      const alloc = allocOf(d.entries);
      let versions = d.versions || [];
      // Première version : la répartition actuelle devient « Version 1 »
      if (!versions.length) versions = [{ id: newId("v"), name: "Version 1", alloc }];
      else versions = versions.map((v) => (v.id === d.activeVersion ? { ...v, alloc } : v));
      const v = { id: newId("v"), name: name?.trim() || `Version ${versions.length + 1}`, alloc: { ...alloc } };
      return { ...d, versions: [...versions, v], activeVersion: v.id };
    });
  }, [updateDeck]);

  const switchVersion = useCallback((id) => {
    updateDeck(activeRef.current, (d) => {
      if (id === d.activeVersion) return d;
      const target = (d.versions || []).find((v) => v.id === id);
      if (!target) return d;
      const alloc = allocOf(d.entries);
      return {
        ...d,
        versions: d.versions.map((v) => (v.id === d.activeVersion ? { ...v, alloc } : v)),
        activeVersion: id,
        entries: applyAlloc(d.entries, target.alloc),
      };
    });
  }, [updateDeck]);

  const renameVersion = useCallback((id, name) => {
    if (!name?.trim()) return;
    updateDeck(activeRef.current, (d) => ({
      ...d,
      versions: (d.versions || []).map((v) => (v.id === id ? { ...v, name: name.trim() } : v)),
    }));
  }, [updateDeck]);

  /** Supprime une version (les cartes restent). Supprimer l'active bascule sur une autre ; la dernière fait revenir au deck simple. */
  const deleteVersion = useCallback((id) => {
    updateDeck(activeRef.current, (d) => {
      const versions = (d.versions || []).filter((v) => v.id !== id);
      if (versions.length <= 1) return { ...d, versions: [], activeVersion: null };
      if (id !== d.activeVersion) return { ...d, versions };
      const next = versions[0];
      return { ...d, versions, activeVersion: next.id, entries: applyAlloc(d.entries, next.alloc) };
    });
  }, [updateDeck]);

  /* ----- Gestion des decks ----- */

  const switchDeck = useCallback((id) => { setActiveId(id); setStatus(null); }, []);

  const createDeck = useCallback((name) => {
    const deck = makeDeck(name?.trim() || "Nouveau deck", { updatedAt: Date.now(), online: onlineByDefault.current });
    setDecks((prev) => [...prev, deck]);
    setActiveId(deck.id);
    setStatus(null);
  }, []);

  const duplicateDeck = useCallback((id, name) => {
    const source = decksRef.current.find((d) => d.id === id);
    if (!source) return;
    const copy = {
      ...structuredClone(source),
      id: newId("d"),
      name: name?.trim() || `${source.name} (copie)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setDecks((prev) => [...prev, copy]);
    setActiveId(copy.id);
    setStatus(null);
  }, []);

  const renameDeck = useCallback((id, name) => {
    if (!name?.trim()) return;
    setDecks((prev) => prev.map((d) => (d.id === id ? { ...d, name: name.trim(), updatedAt: Date.now() } : d)));
  }, []);

  const deleteDeck = useCallback((id) => {
    // Deck en ligne : on note la suppression pour que les autres appareils la suivent
    if (decksRef.current.find((d) => d.id === id)?.online) {
      setTombs((t) => ({ ...t, deleted: { ...t.deleted, [id]: Date.now() } }));
    }
    const remaining = decksRef.current.filter((d) => d.id !== id);
    const next = remaining.length ? remaining : [makeDeck("Mon deck")];
    setDecks(next);
    if (activeRef.current === id) setActiveId(next[0].id);
    setStatus(null);
  }, []);

  /* ----- Affichage ----- */

  /** Carte à afficher dans la langue courante (repli sur l'anglais). */
  const displayCard = useCallback((oracleId) => {
    const en = cards[oracleId];
    if (lang === "en") return { card: en, fallback: false, pending: false };
    const key = `${oracleId}|${lang}`;
    if (!(key in localized)) return { card: en, fallback: false, pending: true };
    const loc = localized[key];
    return loc ? { card: loc, fallback: false, pending: false } : { card: en, fallback: true, pending: false };
  }, [cards, localized, lang]);

  const deckList = decks.map((d) => ({
    id: d.id,
    name: d.name,
    online: Boolean(d.online),
    main: d.entries.filter((e) => e.board === "main").reduce((s, e) => s + e.qty, 0),
    side: d.entries.filter((e) => e.board === "side").reduce((s, e) => s + e.qty, 0),
  }));

  return {
    // Deck actif (mêmes noms qu'avant pour les composants existants)
    deck: active.entries,
    markers: active.markers,
    links: active.links || [],
    linksFor,
    notes: active.notes || {},
    setNote,
    roles: active.roles || {},
    setRole,
    cards, lang, sort, status, busy, translating, loadingCards,
    setLang, setSort, setStatus,
    importEntries, addCards, updateEntry, moveEntries, setMarkerOnEntries, clear, displayCard,
    toggleMarker, addMarkerTo, addMarker, updateMarker, removeMarker,
    addLink, updateLink, removeLink,
    // Gestion des decks
    decks: deckList,
    activeId: active.id,
    activeName: active.name,
    switchDeck, createDeck, duplicateDeck, renameDeck, deleteDeck, setDeckOnline,
    // Synchronisation
    sync: { ...sync, connect: connectSync },
    // Versions du deck actif
    versions: (active.versions || []).map((v) => ({
      id: v.id,
      name: v.name,
      // Nombre de cartes dans le deck principal (version active : en direct)
      main: v.id === active.activeVersion
        ? active.entries.filter((e) => e.board === "main").reduce((s, e) => s + e.qty, 0)
        : Object.values(applyAllocCount(active.entries, v.alloc)).reduce((s, n) => s + n, 0),
    })),
    activeVersion: active.activeVersion || null,
    createVersion, switchVersion, renameVersion, deleteVersion,
  };
}
