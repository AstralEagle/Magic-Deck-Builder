import { createContext, useContext, useState } from "react";

/**
 * Mode d'affichage des pastilles (mobile) :
 *  - null : pastilles normales (clic = ouvre / ferme le panneau de réglages) ;
 *  - { mode: "bar", onPick } : seuls les filtres actifs, par leur nom seul, avec un ✕ pour les retirer ;
 *    un clic sur le résumé appelle onPick(label) ;
 *  - { mode: "focus", label, onDone } : seul le filtre `label` est affiché, panneau ouvert.
 */
export const FilterDisplay = createContext(null);

/**
 * Pastille de filtre : affiche le nom du filtre et le choix actif.
 * Un clic ouvre le panneau de réglages (children) sur sa propre ligne, sous les pastilles ;
 * il reste ouvert jusqu'à un nouveau clic sur la pastille.
 */
export default function FilterChip({ label, summary, active, onReset, children }) {
  const [open, setOpen] = useState(false);
  const display = useContext(FilterDisplay);

  if (display?.mode === "bar") {
    if (!active) return null;
    return (
      <span className="chip active bar-chip" style={{ "--chip": "var(--accent)" }}>
        <button type="button" className="bar-chip-main" onClick={() => display.onPick(label)} title={`Modifier le filtre « ${label} »`}>
          {label}
        </button>
        <button type="button" className="bar-chip-x" onClick={onReset} aria-label={`Retirer le filtre « ${label} »`}>
          ✕
        </button>
      </span>
    );
  }

  if (display?.mode === "focus") {
    if (display.label !== label) return null;
    return (
      <div className="filter-panel focus-panel">
        {children}
        {active && (
          <button type="button" className="link" onClick={() => { onReset(); display.onDone(); }}>
            Réinitialiser ce filtre
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="filter-chip">
      <button
        type="button"
        className={`chip ${active ? "active" : ""}`}
        style={{ "--chip": "var(--accent)" }}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        {active && summary != null && <>&nbsp;: <strong className="chip-summary">{summary}</strong></>}
        <span className="caret">▾</span>
      </button>
      {open && (
        <div className="filter-panel">
          <span className="muted small">{label} :</span>
          {children}
          {active && (
            <button type="button" className="link" onClick={onReset}>Réinitialiser</button>
          )}
        </div>
      )}
    </div>
  );
}
