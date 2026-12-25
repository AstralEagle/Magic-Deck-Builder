import { useState } from "react";
import { parseList } from "../lib/parseList";
import { localizedName } from "../lib/cards";
import { resolveEntries } from "../hooks/useDeck";
import CollapsiblePanel from "./CollapsiblePanel";
import { MarkerDots } from "./Markers";

const TEXT_KEY = "deckMagic.compareText";

// Une liste de référence mémorisée par deck
const textKey = (deckId) => `${TEXT_KEY}.${deckId}`;

// Étendue de la comparaison : deck principal seul, ou deck + réserve
const SCOPE_KEY = "deckMagic.compareScope";
const SCOPES = [
  ["main", "Deck seul"],
  ["all", "Deck + réserve"],
];

function readText(deckId) {
  try { return localStorage.getItem(textKey(deckId)) || ""; } catch { return ""; }
}

function readScope() {
  try { return localStorage.getItem(SCOPE_KEY) === "all" ? "all" : "main"; } catch { return "main"; }
}

/**
 * Compare le deck du site à une liste de référence (ex. le deck réel) :
 * cartes en trop dans le site, cartes manquantes, noms introuvables.
 * Étendue au choix : deck principal seul (réserve ignorée des deux côtés),
 * ou deck + réserve (les deux emplacements additionnés, des deux côtés).
 */
export default function ComparePanel({ deck, onOpen }) {
  const { deck: entries, cards, markers, displayCard, addMarkerTo } = deck;
  const [text, setText] = useState(() => readText(deck.activeId));
  const [scope, setScopeState] = useState(readScope);
  // { main: Map(oracleId -> qty), all: Map(oracleId -> qty), names: Map(oracleId -> nom), failed: [] }
  const [reference, setReference] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [marked, setMarked] = useState(null); // libellé du dernier marqueur posé

  async function compare() {
    const parsed = parseList(text);
    if (!parsed.length) { setError("Aucune carte reconnue dans la liste."); return; }
    try { localStorage.setItem(textKey(deck.activeId), text); } catch { /* ignore */ }
    setBusy(true);
    setError(null);
    setMarked(null);
    try {
      const { cards: found, resolved, failed } = await resolveEntries(parsed);
      // Les deux étendues sont calculées : changer d'étendue ne relance pas la recherche
      const main = new Map(), all = new Map();
      for (const r of resolved) {
        all.set(r.oracleId, (all.get(r.oracleId) || 0) + r.qty);
        if (r.board === "main") main.set(r.oracleId, (main.get(r.oracleId) || 0) + r.qty);
      }
      const names = new Map(Object.values(found).map((c) => [c.oracle_id, c.name]));
      setReference({ main, all, names, failed });
    } catch (err) {
      setError(err.message || "Erreur réseau");
    } finally {
      setBusy(false);
    }
  }

  // Comparaison recalculée à chaque changement du deck
  let extra = [], missing = [];
  if (reference) {
    const refQty = reference[scope];
    const deckQty = new Map();
    const compared = entries.filter((e) => (scope === "all" || e.board === "main") && cards[e.oracleId]);
    for (const e of compared) deckQty.set(e.oracleId, (deckQty.get(e.oracleId) || 0) + e.qty);

    for (const [id, n] of deckQty) {
      const diff = n - (refQty.get(id) || 0);
      if (diff > 0) {
        const own = compared.filter((e) => e.oracleId === id);
        // On ouvre de préférence l'exemplaire du deck principal
        const entry = own.find((e) => e.board === "main") || own[0];
        const markerIds = [...new Set(own.flatMap((e) => e.markers || []))];
        extra.push({ id, diff, entry, markerIds, name: localizedName(displayCard(id).card) });
      }
    }
    for (const [id, n] of refQty) {
      const diff = n - (deckQty.get(id) || 0);
      if (diff > 0) missing.push({ id, diff, name: reference.names.get(id) });
    }
    const byName = (a, b) => a.name.localeCompare(b.name);
    extra.sort(byName);
    missing.sort(byName);
  }

  function markExtra(m) {
    const ids = extra.map((x) => x.id);
    addMarkerTo(ids, "main", m.id);
    if (scope === "all") addMarkerTo(ids, "side", m.id);
    setMarked(m.label);
  }

  function setScope(s) {
    setScopeState(s);
    setMarked(null);
    try { localStorage.setItem(SCOPE_KEY, s); } catch { /* ignore */ }
  }

  return (
    <CollapsiblePanel id="compare" title="Comparer avec une liste" defaultOpen={false}>
      <p className="hint" style={{ marginTop: 0 }}>
        Collez la liste de référence (votre deck réel, ou la liste importée au départ) pour voir
        les cartes ajoutées en plus dans le deck du site.
        {scope === "main"
          ? " Seul le deck principal est comparé : la réserve est ignorée, dans le site comme dans la liste."
          : " Le deck et la réserve sont comparés ensemble, dans le site comme dans la liste."}
      </p>
      <div className="filter-options compare-scope" role="group" aria-label="Cartes comparées">
        {SCOPES.map(([s, label]) => (
          <button
            key={s}
            type="button"
            className={`chip ${scope === s ? "active" : ""}`}
            style={{ "--chip": "var(--accent)" }}
            aria-pressed={scope === s}
            onClick={() => setScope(s)}
          >
            {label}
          </button>
        ))}
      </div>
      <textarea
        rows={8}
        spellCheck={false}
        placeholder={"4 Lightning Bolt\n2 Counterspell\n…"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Liste de référence"
      />
      <div className="compare-actions">
        {reference && (
          <button type="button" className="ghost" onClick={() => { setReference(null); setMarked(null); }}>Effacer le résultat</button>
        )}
        <button type="button" onClick={compare} disabled={busy || !text.trim()}>
          {busy ? "Comparaison…" : "Comparer"}
        </button>
      </div>
      {error && <p className="err small">{error}</p>}

      {reference && (
        <>
          <div className="compare-section">
            <h3>En plus dans le deck du site ({extra.reduce((s, x) => s + x.diff, 0)})</h3>
            {!extra.length && <p className="muted small">Aucune carte en plus.</p>}
            <ul className="compare-list">
              {extra.map((x) => (
                <li key={x.id}>
                  <span className="diff">+{x.diff}</span>
                  <button type="button" className="link name" onClick={() => onOpen(x.entry)} title="Afficher la carte">{x.name}</button>
                  <MarkerDots ids={x.markerIds} markers={markers} />
                </li>
              ))}
            </ul>
            {extra.length > 0 && markers.length > 0 && (
              <div className="compare-mark">
                <span className="muted small">Marquer ces cartes :</span>
                {markers.map((m) => (
                  <button key={m.id} type="button" className="chip" style={{ "--chip": m.color }} onClick={() => markExtra(m)}>
                    <span className="dot" style={{ background: m.color }} />
                    {m.label}
                  </button>
                ))}
              </div>
            )}
            {marked && <p className="small" style={{ color: "#7cc48a" }}>Marqueur « {marked} » posé.</p>}
          </div>

          <div className="compare-section">
            <h3>Absentes du deck du site ({missing.reduce((s, x) => s + x.diff, 0)})</h3>
            {!missing.length && <p className="muted small">Aucune carte manquante.</p>}
            <ul className="compare-list">
              {missing.map((x) => (
                <li key={x.id}>
                  <span className="diff">−{x.diff}</span>
                  <span className="name">{x.name}</span>
                </li>
              ))}
            </ul>
          </div>

          {reference.failed.length > 0 && (
            <div className="compare-section">
              <h3 className="err">Introuvables dans la liste ({reference.failed.length})</h3>
              <ul className="compare-list">
                {reference.failed.map((n) => <li key={n}><span className="name">{n}</span></li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </CollapsiblePanel>
  );
}
