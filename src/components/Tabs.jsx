import { useId, useRef } from "react";

/**
 * Onglets accessibles. tabs = [{ id, label, render: () => JSX }].
 * Pour ajouter un onglet, il suffit d'ajouter une entrée au tableau.
 */
export default function Tabs({ tabs, active, onChange, className = "" }) {
  const baseId = useId();
  const listRef = useRef(null);
  const current = tabs.find((t) => t.id === active) || tabs[0];

  // Flèches gauche/droite, Début/Fin pour passer d'un onglet à l'autre
  function onKeyDown(e) {
    const i = tabs.findIndex((t) => t.id === current.id);
    let next = null;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next].id);
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  }

  return (
    <div className={`tabs ${className}`}>
      <div className="tab-list" role="tablist" ref={listRef} onKeyDown={onKeyDown}>
        {tabs.map((t) => {
          const selected = t.id === current.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${baseId}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              className={`tab ${selected ? "active" : ""}`}
              onClick={() => onChange(t.id)}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div
        className="tab-panel"
        role="tabpanel"
        id={`${baseId}-panel-${current.id}`}
        aria-labelledby={`${baseId}-tab-${current.id}`}
      >
        {current.render()}
      </div>
    </div>
  );
}
