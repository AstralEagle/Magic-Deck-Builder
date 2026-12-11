import { useState } from "react";

/**
 * Pastille de filtre : affiche le nom du filtre et le choix actif.
 * Un clic ouvre le panneau de réglages (children) sur sa propre ligne, sous les pastilles ;
 * il reste ouvert jusqu'à un nouveau clic sur la pastille.
 */
export default function FilterChip({ label, summary, active, onReset, children }) {
  const [open, setOpen] = useState(false);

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
