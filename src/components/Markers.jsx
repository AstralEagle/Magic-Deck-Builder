import { useEffect, useRef, useState } from "react";
import CollapsiblePanel from "./CollapsiblePanel";

/** Pastilles colorées des marqueurs d'une carte. */
export function MarkerDots({ ids = [], markers }) {
  const list = markers.filter((m) => ids.includes(m.id));
  if (!list.length) return null;
  return (
    <span className="marker-dots">
      {list.map((m) => (
        <span key={m.id} className="dot" style={{ background: m.color }} title={m.label} />
      ))}
    </span>
  );
}

/** Liste de marqueurs cliquables (cochés = posés sur la carte). */
export function MarkerToggles({ ids = [], markers, onToggle }) {
  if (!markers.length) {
    return <p className="muted small">Créez des marqueurs dans le panneau « Marqueurs ».</p>;
  }
  return (
    <div className="marker-toggles">
      {markers.map((m) => {
        const active = ids.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            className={`chip ${active ? "active" : ""}`}
            style={{ "--chip": m.color }}
            aria-pressed={active}
            onClick={() => onToggle(m.id)}
          >
            <span className="dot" style={{ background: m.color }} />
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

/** Bouton qui ouvre un petit menu pour poser / retirer des marqueurs. */
export function MarkerPicker({ ids, markers, onToggle }) {
  const [open, setOpen] = useState(false);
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

  return (
    <div className="marker-picker" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} title="Marqueurs" aria-expanded={open}>●</button>
      {open && (
        <div className="marker-popover">
          <MarkerToggles ids={ids} markers={markers} onToggle={onToggle} />
        </div>
      )}
    </div>
  );
}

/** Panneau de gestion : créer, renommer, recolorer, supprimer. */
export function MarkerManager({ deck }) {
  const { markers, addMarker, updateMarker, removeMarker, deck: entries } = deck;
  const usage = (id) => entries.filter((e) => e.markers?.includes(id)).length;

  function remove(m) {
    const n = usage(m.id);
    if (n && !confirm(`Supprimer « ${m.label} » ? Il sera retiré de ${n} carte(s).`)) return;
    removeMarker(m.id);
  }

  return (
    <CollapsiblePanel id="markers" title={`Marqueurs (${markers.length})`} className="markers">
      <p className="hint">Posez des pastilles sur les cartes (bouton ● sous chaque carte) pour préparer plusieurs versions du deck.</p>
      <ul className="marker-list">
        {markers.map((m) => (
          <li key={m.id}>
            <input
              type="color"
              value={m.color}
              onChange={(e) => updateMarker(m.id, { color: e.target.value })}
              aria-label={`Couleur de ${m.label}`}
            />
            <input
              type="text"
              value={m.label}
              onChange={(e) => updateMarker(m.id, { label: e.target.value })}
              aria-label="Nom du marqueur"
            />
            <span className="muted small" title="Cartes portant ce marqueur">{usage(m.id)}</span>
            <button type="button" className="ghost danger icon" onClick={() => remove(m)} title="Supprimer le marqueur">✕</button>
          </li>
        ))}
      </ul>
      <button type="button" className="ghost" onClick={() => addMarker()}>+ Ajouter un marqueur</button>
    </CollapsiblePanel>
  );
}
