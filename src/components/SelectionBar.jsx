/**
 * Barre d'actions de la sélection multiple (en bas de la liste des cartes) :
 * marqueurs à poser / retirer, déplacement vers le deck ou la réserve.
 * selected : entrées sélectionnées ; visibleCount : cartes affichées (pour « Tout sélectionner »).
 */
export default function SelectionBar({ deck, selected, visibleCount, onSelectAll, onClear, onMoved, onClose }) {
  const keys = selected.map((e) => `${e.oracleId}|${e.board}`);
  const n = selected.length;
  const inMain = selected.filter((e) => e.board === "main").length;
  const inSide = n - inMain;

  function move(target) {
    deck.moveEntries(keys, target);
    onMoved(selected.map((e) => `${e.oracleId}|${target}`));
    deck.setStatus({
      type: "ok",
      text: `${target === "main" ? inSide : inMain} carte(s) déplacée(s) ${target === "main" ? "dans le deck" : "en réserve"}.`,
    });
  }

  // Marqueur « actif » s'il est déjà sur toutes les cartes choisies : un clic le retire, sinon il est posé partout
  function toggleMarker(m) {
    const onAll = selected.every((e) => e.markers?.includes(m.id));
    deck.setMarkerOnEntries(keys, m.id, !onAll);
  }

  return (
    <div className="selection-bar" role="toolbar" aria-label="Actions sur la sélection">
      <div className="selection-info">
        <strong>{n} sélectionnée{n > 1 ? "s" : ""}</strong>
        {n < visibleCount && <button type="button" className="link" onClick={onSelectAll}>Tout sélectionner ({visibleCount})</button>}
        {n > 0 && <button type="button" className="link" onClick={onClear}>Désélectionner</button>}
        <button type="button" className="ghost icon selection-close" onClick={onClose} aria-label="Quitter la sélection">✕</button>
      </div>

      <div className="selection-actions">
        {deck.markers.length > 0 && (
          <div className="selection-markers">
            {deck.markers.map((m) => {
              const count = selected.filter((e) => e.markers?.includes(m.id)).length;
              const onAll = n > 0 && count === n;
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`chip ${onAll ? "active" : ""} ${count && !onAll ? "partial" : ""}`}
                  style={{ "--chip": m.color }}
                  aria-pressed={onAll}
                  disabled={!n}
                  title={onAll ? `Retirer « ${m.label} » des cartes sélectionnées` : `Poser « ${m.label} » sur les cartes sélectionnées`}
                  onClick={() => toggleMarker(m)}
                >
                  <span className="dot" style={{ background: m.color }} />
                  {m.label}
                  {count > 0 && !onAll && <span className="muted">{count}</span>}
                </button>
              );
            })}
          </div>
        )}
        <div className="selection-move">
          <button type="button" className="ghost" disabled={!inMain} onClick={() => move("side")}>
            → Réserve{inMain > 0 && n > inMain ? ` (${inMain})` : ""}
          </button>
          <button type="button" className="ghost" disabled={!inSide} onClick={() => move("main")}>
            → Deck{inSide > 0 && n > inSide ? ` (${inSide})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
