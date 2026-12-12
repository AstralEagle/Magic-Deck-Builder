import { useEffect, useRef, useState } from "react";
import { autocomplete, fetchFuzzy } from "../lib/scryfall";
import { parseDeckText } from "../lib/parseList";
import { fetchLocalized } from "../hooks/useDeck";
import CardPreview from "./CardPreview";
import CollapsiblePanel from "./CollapsiblePanel";

const PLACEHOLDER = `4 Lightning Bolt
2x Counterspell
1 Fire // Ice
Island

Sideboard
2 Pyroblast`;

export default function ImportPanel({ deck }) {
  const { importEntries, busy, status, lang, deck: entries } = deck;
  const [qty, setQty] = useState(1);
  const [name, setName] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [bulk, setBulk] = useState("");
  const [replace, setReplace] = useState(true);

  // Autocomplétion Scryfall (avec délai pour limiter les requêtes)
  useEffect(() => {
    const q = name.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const list = await autocomplete(q);
      if (!cancelled) setSuggestions(list);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [name]);

  // Aperçu de la carte saisie (dans la langue sélectionnée)
  const [preview, setPreview] = useState(null);         // { card, local }
  const [previewState, setPreviewState] = useState(""); // "" | "loading" | "notfound"
  const previewCache = useRef(new Map());

  useEffect(() => {
    const q = name.trim();
    if (q.length < 3) { setPreview(null); setPreviewState(""); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const key = `${q.toLowerCase()}|${lang}`;
      let result = previewCache.current.get(key);
      if (!result) {
        setPreviewState("loading");
        const card = await fetchFuzzy(q);
        let local = null;
        if (card && lang !== "en") {
          local = (await fetchLocalized([card.oracle_id], lang))[`${card.oracle_id}|${lang}`];
        }
        result = card ? { card, local } : null;
        previewCache.current.set(key, result);
      }
      if (cancelled) return;
      setPreview(result);
      setPreviewState(result ? "" : "notfound");
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [name, lang]);

  const inDeck = preview
    ? entries.filter((e) => e.oracleId === preview.card.oracle_id).reduce((s, e) => s + e.qty, 0)
    : 0;

  async function addSingle(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const ok = await importEntries([{ name: n, qty: Math.max(1, Number(qty) || 1), board: "main" }]);
    if (ok) { setName(""); setQty(1); }
  }

  async function addBulk() {
    const { entries, markers, links, notes } = parseDeckText(bulk);
    const ok = await importEntries(entries, { replace, markers, links, notes });
    if (ok) setBulk("");
  }

  const statusBox = status && (
    <div className="status" role="status">
      <div className={status.type}>{status.text}</div>
      {status.failed?.length > 0 && (
        <div className="err">
          Introuvable(s) :
          <ul>{status.failed.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      )}
    </div>
  );

  return (
    <CollapsiblePanel id="import" title="Importer" className="import" footer={statusBox}>

      <form className="single" onSubmit={addSingle}>
        <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantité" />
        <input
          type="text"
          list="suggestions"
          autoComplete="off"
          placeholder="Nom en anglais (ex : Lightning Bolt)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <datalist id="suggestions">
          {suggestions.map((s) => <option key={s} value={s} />)}
        </datalist>
        <button type="submit" disabled={busy}>Ajouter</button>
      </form>

      {name.trim().length >= 3 && (
        <div className="preview-zone" aria-live="polite">
          {previewState === "loading" && <p className="muted small">Recherche de la carte…</p>}
          {previewState === "notfound" && (
            <p className="muted small">Aucune carte unique pour « {name.trim()} » : continuez la saisie ou choisissez une suggestion.</p>
          )}
          {preview && previewState !== "loading" && (
            <CardPreview key={preview.card.id} card={preview.card} local={preview.local} inDeck={inDeck} />
          )}
        </div>
      )}

      <details open>
        <summary>Importer une liste</summary>
        <textarea
          rows={10}
          spellCheck={false}
          placeholder={PLACEHOLDER}
          value={bulk}
          onChange={(e) => setBulk(e.target.value)}
        />
        <div className="bulk-actions">
          <label>
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Remplacer le deck actuel
          </label>
          <button type="button" onClick={addBulk} disabled={busy}>Importer la liste</button>
        </div>
        <p className="hint">
          Une carte par ligne, nom en anglais. Quantité optionnelle (« 4 », « 4x »).
          Les codes d'édition « (M10) 123 » sont ignorés. Une ligne « Sideboard » sépare la réserve.
          Les marqueurs (« [Optionnel] » en fin de ligne) et les sections « Marqueurs » et
          « Alternatives » d'un export complet sont aussi importés.
        </p>
      </details>
    </CollapsiblePanel>
  );
}
