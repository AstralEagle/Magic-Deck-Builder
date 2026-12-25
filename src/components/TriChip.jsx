const HINTS = ["clic : sélectionner", "sélectionné · clic : retirer", "retiré · clic : ignorer"];

/**
 * Pastille de choix à trois états (voir lib/triFilter) :
 * 0 = non sélectionnée, 1 = sélectionnée (couleur `color`), 2 = retirée (rouge, barrée).
 */
export default function TriChip({ state, onClick, color = "var(--accent)", label, children }) {
  return (
    <button
      type="button"
      className={`chip ${state ? "active" : ""} ${state === 2 ? "chip-exclude" : ""}`}
      style={{ "--chip": state === 2 ? "var(--danger)" : color }}
      aria-pressed={state === 1 ? true : state === 2 ? "mixed" : false}
      title={`${label} — ${HINTS[state]}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
