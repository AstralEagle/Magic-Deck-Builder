import { useEffect, useRef, useState } from "react";
import { buildList, langLabel, localizedName } from "../lib/cards";

/** Exporte les cartes affichées : tout le deck, ou la sélection si un filtre est actif. */
/**
 * inline : options affichées directement (dans une pop-up mobile), sans bouton ni menu déroulant ;
 * onDone est alors appelé après la copie / le téléchargement.
 */
export default function ExportMenu({ entries, deck, disabled, filtering, inline = false, onDone }) {
  const { cards, lang, displayCard, setStatus, markers, links, notes, activeName } = deck;
  const [open, setOpen] = useState(false);
  const [nameLang, setNameLang] = useState("en"); // "en" ou "local"
  const [withExtras, setWithExtras] = useState(true); // marqueurs + alternatives
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const useLocal = nameLang === "local" && lang !== "en";
  const nameOf = (oracleId) => (useLocal ? localizedName(displayCard(oracleId).card) : cards[oracleId].name);
  const text = () => buildList(entries, (e) => nameOf(e.oracleId), withExtras ? { markers, links, notes, nameOf, allMarkers: !filtering } : null);
  const count = entries.reduce((s, e) => s + e.qty, 0);
  const what = filtering ? "la sélection" : "le deck";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setStatus({ type: "ok", text: `${count} carte(s) copiée(s)${withExtras ? " avec marqueurs, alternatives et descriptions" : ""}.` });
      setOpen(false);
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
    a.download = filtering ? `${safe} - selection.txt` : `${safe}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setOpen(false);
    onDone?.();
  }

  const options = (
    <>
      <p className="small muted">{count} carte(s) — {what}</p>
      <fieldset>
        <legend className="small">Noms des cartes</legend>
        <label>
          <input type="radio" name="export-lang" checked={nameLang === "en"} onChange={() => setNameLang("en")} />
          Anglais <span className="muted small">(réimportable)</span>
        </label>
        {lang !== "en" && (
          <label>
            <input type="radio" name="export-lang" checked={nameLang === "local"} onChange={() => setNameLang("local")} />
            {langLabel(lang)}
          </label>
        )}
      </fieldset>
      <label className="export-extras">
        <input type="checkbox" checked={withExtras} onChange={(e) => setWithExtras(e.target.checked)} />
        Marqueurs, alternatives et descriptions
      </label>
      <p className="hint export-hint">
        {withExtras
          ? "Réimportable dans le site avec « Importer une liste »."
          : "Liste simple, compatible Arena / Moxfield."}
      </p>
      <div className="export-actions">
        <button type="button" onClick={copy} disabled={disabled}>Copier</button>
        <button type="button" className="ghost" onClick={download} disabled={disabled}>Télécharger .txt</button>
      </div>
    </>
  );

  if (inline) return <div className="export-popover inline">{options}</div>;

  return (
    <div className="export-menu" ref={ref}>
      <button
        type="button"
        className="ghost"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={filtering ? "Exporter les cartes affichées" : "Exporter tout le deck"}
      >
        {filtering ? "Exporter la sélection" : "Exporter le deck"}
      </button>
      {open && <div className="export-popover">{options}</div>}
    </div>
  );
}
