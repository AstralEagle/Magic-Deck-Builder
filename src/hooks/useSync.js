import { useCallback, useEffect, useRef, useState } from "react";
import { checkToken, createGist, findGist, readGist, writeGist } from "../lib/gist";

const SYNC_KEY = "deckMagic.sync"; // { token, gistId, login, lastSync } — propre à cet appareil
const PUSH_DELAY = 2500; // regroupe les modifications rapprochées avant l'envoi

function readConfig() {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || null; } catch { return null; }
}
function writeConfig(config) {
  try {
    if (config) localStorage.setItem(SYNC_KEY, JSON.stringify(config));
    else localStorage.removeItem(SYNC_KEY);
  } catch { /* stockage indisponible */ }
}

/** Deck jamais modifié et vide (ex. « Mon deck » créé d'office sur un nouvel appareil). */
const pristine = (d) => !d.updatedAt && !d.entries?.length;

const maxMerge = (a = {}, b = {}) => {
  const out = { ...a };
  for (const [id, at] of Object.entries(b)) out[id] = Math.max(out[id] || 0, at);
  return out;
};

/**
 * Fusion de l'état local et de l'état en ligne, deck par deck : la version modifiée
 * le plus récemment (updatedAt) l'emporte.
 *  - decks locaux (online: false) : jamais envoyés ; remplacés seulement si le même deck
 *    a été modifié en ligne après (il a été remis en ligne depuis un autre appareil) ;
 *  - tombs.deleted : deck en ligne supprimé -> disparaît aussi ici ;
 *  - tombs.detached : deck repassé en local sur un autre appareil -> devient local ici aussi (rien n'est perdu).
 */
export function mergeStates(local, remote) {
  const tombs = {
    deleted: maxMerge(local.tombs.deleted, remote.tombs.deleted),
    detached: maxMerge(local.tombs.detached, remote.tombs.detached),
  };
  const remoteHasDecks = remote.decks.some((d) => !pristine(d));
  const byId = new Map();
  const order = [];
  const consider = (d) => {
    const prev = byId.get(d.id);
    if (!prev) order.push(d.id);
    if (!prev || (d.updatedAt || 0) > (prev.updatedAt || 0)) byId.set(d.id, d);
  };
  local.decks.filter((d) => !(remoteHasDecks && pristine(d))).forEach(consider);
  remote.decks.forEach(consider);

  const decks = [];
  for (const id of order) {
    const d = byId.get(id);
    if (!d.online) { decks.push(d); continue; }
    const at = d.updatedAt || 0;
    if (tombs.deleted[id] >= at) continue;
    decks.push(tombs.detached[id] >= at ? { ...d, online: false } : d);
  }
  return { decks, tombs };
}

/**
 * Synchronisation avec un Gist GitHub privé : récupération à l'ouverture et au retour sur l'onglet,
 * envoi peu après chaque modification. Le contenu en ligne et local sont fusionnés deck par deck.
 *
 * decks / tombs : état local ; applyRemote(fn) : applique une fusion à l'état local ;
 * seuls les decks `online` sont envoyés ;
 * serialize(deck) : forme enregistrée ; normalize(deck) : deck lu -> deck utilisable.
 */
export function useSync({ ready, decks, tombs, applyRemote, serialize, normalize }) {
  const [config, setConfig] = useState(readConfig);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState(null);
  const [lastSync, setLastSync] = useState(config?.lastSync || null);

  // Contenu du Gist : decks en ligne + suppressions / passages en local
  const payload = useCallback(
    (d, t) => JSON.stringify({ app: "magic-deck-builder", version: 2, decks: d.filter((x) => x.online).map(serialize), tombs: t }, null, 1),
    [serialize],
  );

  const latest = useRef({ decks, tombs });
  latest.current = { decks, tombs };
  const configRef = useRef(config);
  configRef.current = config;
  const lastSynced = useRef(null); // contenu identique en ligne et en local après la dernière synchro
  const running = useRef(null);
  const again = useRef(false);

  const saveConfig = useCallback((c) => { writeConfig(c); setConfig(c); }, []);

  const syncNow = useCallback(async () => {
    const cfg = configRef.current;
    if (!cfg?.token || !cfg.gistId) return;
    if (running.current) { again.current = true; return running.current; }

    running.current = (async () => {
      setSyncing(true);
      try {
        const remoteText = await readGist(cfg.token, cfg.gistId);
        let remote = { decks: [], tombs: { deleted: {}, detached: {} } };
        if (remoteText) {
          const data = JSON.parse(remoteText);
          remote = { decks: (data.decks || []).map(normalize), tombs: { deleted: {}, detached: {}, ...data.tombs } };
        }
        const merged = mergeStates(latest.current, remote);
        const text = payload(merged.decks, merged.tombs);
        const localChanged = JSON.stringify(merged.decks.map(serialize)) !== JSON.stringify(latest.current.decks.map(serialize))
          || JSON.stringify(merged.tombs) !== JSON.stringify(latest.current.tombs);
        if (localChanged) {
          // Fusion appliquée sur l'état du moment (une modification a pu arriver pendant l'appel)
          applyRemote((local) => mergeStates(local, remote));
        }
        if (text !== remoteText) await writeGist(cfg.token, cfg.gistId, text);
        lastSynced.current = text;
        const now = Date.now();
        setLastSync(now);
        setError(null);
        if (configRef.current) saveConfig({ ...configRef.current, lastSync: now });
      } catch (err) {
        setError(err.message || "Synchronisation impossible.");
      } finally {
        setSyncing(false);
        running.current = null;
        if (again.current) { again.current = false; syncNow(); }
      }
    })();
    return running.current;
  }, [applyRemote, normalize, payload, saveConfig]);

  /* Récupération à l'ouverture, puis à chaque retour sur l'onglet ; envoi en quittant */
  useEffect(() => {
    if (!ready || !config?.gistId) return;
    syncNow();
    const onVisibility = () => syncNow();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onVisibility);
    };
  }, [ready, config?.gistId, syncNow]);

  /* Envoi peu après chaque modification locale */
  const dirty = Boolean(config?.gistId) && lastSynced.current !== null && payload(decks, tombs) !== lastSynced.current;
  useEffect(() => {
    if (!ready || !dirty) return;
    const t = setTimeout(syncNow, PUSH_DELAY);
    return () => clearTimeout(t);
  }, [ready, dirty, decks, tombs, syncNow]);

  /**
   * Branche cet appareil : réutilise le gist d'un autre appareil, sinon en crée un.
   * prepare(decks) : decks locaux à utiliser (ex. tous passés en ligne).
   */
  const connect = useCallback(async (rawToken, prepare = (d) => d) => {
    const token = rawToken.trim();
    if (!token) return false;
    setSyncing(true);
    setError(null);
    try {
      const login = await checkToken(token);
      let gistId = await findGist(token);
      const localDecks = prepare(latest.current.decks);
      applyRemote(({ tombs: t }) => ({ decks: localDecks, tombs: t }));
      latest.current = { ...latest.current, decks: localDecks };
      if (!gistId) gistId = await createGist(token, payload(localDecks, latest.current.tombs));
      lastSynced.current = null;
      saveConfig({ token, gistId, login, lastSync: null });
      return true;
    } catch (err) {
      setError(err.message || "Connexion impossible.");
      return false;
    } finally {
      setSyncing(false);
    }
  }, [applyRemote, payload, saveConfig]);

  /** Débranche cet appareil (le gist et les decks locaux sont conservés). */
  const disconnect = useCallback(() => {
    saveConfig(null);
    lastSynced.current = null;
    setLastSync(null);
    setError(null);
  }, [saveConfig]);

  return {
    connected: Boolean(config?.gistId),
    login: config?.login || null,
    gistId: config?.gistId || null,
    syncing,
    pending: dirty,
    error,
    lastSync,
    syncNow,
    connect,
    disconnect,
  };
}
