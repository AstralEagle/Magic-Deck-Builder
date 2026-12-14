import { useEffect, useState } from "react";
import { buildArchidekt, buildList, canBeCommander, langLabel, localizedName } from "../lib/cards";
import CollapsiblePanel from "./CollapsiblePanel";

const count = (list) => list.reduce((s, e) => s + e.qty, 0);
const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Commandants choisis pour l'export, mémorisés par deck dans le navigateur : [oracleId, oracleId?]. */
function useStoredCommanders(deckId) {
  const key = `deckMagic.commander.${deckId}`;
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
  };
  const [value, setValue] = useState(read);
  useEffect(() => setValue(read()), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (list) => {
    setValue(list);
    try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* ignore */ }
  };
  return [value, save];
}

/**
 * Export du deck : quoi (sélection, cartes filtrées, deck principal, deck + réserve),
 * langue des noms, informations en plus, puis copie ou fichier texte.
 *
 * scope : { filtered: [clés] | null, selected: [clés] } remonté par la vue du deck
 * (clés `${oracleId}|${board}`). onDone : appelé après la copie / le téléchargement (pop-up mobile).
 */
export default function ExportPanel({ deck, scope, onDone }) {
  const { deck: allEntries, cards, lang, displayCard, setStatus, markers, links, notes, activeName, activeId } = deck;
  const [format, setFormat] = useState("standard"); // "standard" ou "archidekt"
  const [storedCommanders, setCommanders] = useStoredCommanders(activeId);
  const [what, setWhat] = useState("all"); // "selected" | "filtered" | "main" | "all"
  const [nameLang, setNameLang] = useState("en"); // "en" ou "local"
  const [withMarkers, setWithMarkers] = useState(true);
  const [withLinks, setWithLinks] = useState(true);
  const [withNotes, setWithNotes] = useState(true);

  const known = allEntries.filter((e) => cards[e.oracleId]);
  const byKeys = (keys) => {
    const set = new Set(keys);
    return known.filter((e) => set.has(`${e.oracleId}|${e.board}`));
  };
  const scopes = {
    selected: byKeys(scope?.selected || []),
    filtered: scope?.filtered ? byKeys(scope.filtered) : [],
    main: known.filter((e) => e.board === "main"),
    all: known,
  };
  const hasSide = known.some((e) => e.board === "side");
  const options = [
    scopes.selected.length > 0 && ["selected", "Cartes sélectionnées", scopes.selected],
    scope?.filtered && ["filtered", "Cartes filtrées", scopes.filtered],
    hasSide && ["main", "Deck principal", scopes.main],
    ["all", hasSide ? "Deck + réserve" : "Tout le deck", scopes.all],
  ].filter(Boolean);
  // Choix devenu indisponible (sélection vidée, filtres retirés…) : on revient à tout le deck
  const current = options.some(([id]) => id === what) ? what : "all";
  const entries = scopes[current];
  const n = count(entries);

  // Commandant(s) possibles : cartes du deck (ou de la réserve), triées par nom affiché
  const shownName = (oracleId) => localizedName(displayCard(oracleId).card);
  const candidates = [...new Set(known.filter((e) => canBeCommander(cards[e.oracleId])).map((e) => e.oracleId))]
    .sort((a, b) => shownName(a).localeCompare(shownName(b)));
  // On ignore les commandants retirés du deck entre-temps
  const commanders = storedCommanders.filter((id) => candidates.includes(id));
  const setCommander = (i, id) => {
    const next = [...commanders];
    next[i] = id;
    setCommanders(next.filter(Boolean).filter((x, j, list) => list.indexOf(x) === j));
  };
  const archidekt = format === "archidekt";

  const useLocal = nameLang === "local" && lang !== "en";
  const nameOf = (oracleId) => (useLocal ? localizedName(displayCard(oracleId).card) : cards[oracleId].name);
  const withExtras = withMarkers || withLinks || withNotes;
  const text = () => archidekt ? buildArchidekt(entries, cards, commanders) : buildList(entries, (e) => nameOf(e.oracleId), withExtras ? {
    markers: withMarkers ? markers : [],
    links: withLinks ? links : [],
    notes: withNotes ? notes : {},
    nameOf,
    allMarkers: current === "all",
  } : null);

  const extrasLabel = archidekt
    ? ["format Archidekt"]
    : [withMarkers && "marqueurs", withLinks && "alternatives", withNotes && "descriptions"].filter(Boolean);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setStatus({ type: "ok", text: `${plural(n, "carte")} copiée${n > 1 ? "s" : ""}${extrasLabel.length ? ` (avec ${extrasLabel.join(", ")})` : ""}.` });
      onDone?.();
    } catch {
      setStatus({ type: "err", text: "Copie impossible dans ce navigateur." });
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text()], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    const safe = (activeName || "deck").replace(/[\\/:*?"<>|]+/g, "-").trim() || "deck";
    const suffix = { selected: " - selection", filtered: " - filtre", main: " - deck principal", all: "" }[current];
    a.download = `${safe}${suffix}${archidekt ? " - archidekt" : ""}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onDone?.();
  }

  return (
    <CollapsiblePanel id="export" title="Exporter" className="export-panel" defaultOpen={false}>
      <fieldset>
        <legend>Quoi exporter</legend>
        {options.map(([id, label, list]) => (
          <label key={id}>
            <input type="radio" name="export-what" checked={current === id} onChange={() => setWhat(id)} />
            {label}
            <span className="muted small">{count(list)}</span>
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Format</legend>
        <label>
          <input type="radio" name="export-format" checked={!archidekt} onChange={() => setFormat("standard")} />
          Liste standard
        </label>
        <label>
          <input type="radio" name="export-format" checked={archidekt} onChange={() => setFormat("archidekt")} />
          Archidekt <span className="muted small">(Commander)</span>
        </label>
      </fieldset>

      {archidekt ? (
      <fieldset>
        <legend>Commandant</legend>
        {candidates.length ? (
          <>
            <select value={commanders[0] || ""} onChange={(e) => setCommander(0, e.target.value)} aria-label="Commandant">
              <option value="">Aucun</option>
              {candidates.map((id) => <option key={id} value={id}>{shownName(id)}</option>)}
            </select>
            {commanders[0] && (
              <select value={commanders[1] || ""} onChange={(e) => setCommander(1, e.target.value)} aria-label="Second commandant">
                <option value="">Pas de partenaire</option>
                {candidates.filter((id) => id !== commanders[0]).map((id) => <option key={id} value={id}>{shownName(id)}</option>)}
              </select>
            )}
          </>
        ) : (
          <p className="hint">Aucune créature légendaire dans le deck.</p>
        )}
        <p className="hint">
          Noms en anglais, commandant en tête et réserve en « Sideboard ». À coller dans Archidekt :
          Importer → Texte.
        </p>
      </fieldset>
      ) : (
      <>
      <fieldset>
        <legend>Noms des cartes</legend>
        <label>
          <input type="radio" name="export-lang" checked={nameLang === "en"} onChange={() => setNameLang("en")} />
          Anglais <span className="muted small">(réimportable partout)</span>
        </label>
        {lang !== "en" && (
          <label>
            <input type="radio" name="export-lang" checked={nameLang === "local"} onChange={() => setNameLang("local")} />
            {langLabel(lang)}
          </label>
        )}
      </fieldset>

      <fieldset>
        <legend>Inclure</legend>
        <label>
          <input type="checkbox" checked={withMarkers} onChange={(e) => setWithMarkers(e.target.checked)} />
          Marqueurs
        </label>
        <label>
          <input type="checkbox" checked={withLinks} onChange={(e) => setWithLinks(e.target.checked)} />
          Alternatives
        </label>
        <label>
          <input type="checkbox" checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} />
          Descriptions
        </label>
        <p className="hint">
          {withExtras
            ? "Réimportable dans le site avec « Importer une liste »."
            : "Liste simple, compatible Arena / Moxfield."}
        </p>
      </fieldset>
      </>
      )}

      <div className="export-actions">
        <button type="button" onClick={copy} disabled={!n}>Copier</button>
        <button type="button" className="ghost" onClick={download} disabled={!n}>Fichier .txt</button>
      </div>
      <p className="hint export-count">{plural(n, "carte")} exportée{n > 1 ? "s" : ""}</p>
    </CollapsiblePanel>
  );
}
