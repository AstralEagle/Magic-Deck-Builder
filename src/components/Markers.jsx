import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
            title={m.label}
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
  const [pos, setPos] = useState(null); // position (fixe) du menu sous le bouton
  const ref = useRef(null);
  const popRef = useRef(null);

  // Menu en position fixe (échappe au défilement / rognage de la liste des cartes),
  // placé sous le bouton et gardé dans l'écran ; il suit le bouton au défilement.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = ref.current.getBoundingClientRect();
      const pop = popRef.current;
      const w = pop?.offsetWidth || 0;
      const h = pop?.offsetHeight || 0;
      const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
      // Au-dessus du bouton s'il n'y a pas la place en dessous
      const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - 6 - h) : r.bottom + 6;
      setPos({ left, top });
    };
    place();
    requestAnimationFrame(place); // seconde passe une fois la taille du menu connue
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (!ref.current?.contains(e.target) && !popRef.current?.contains(e.target)) setOpen(false);
    };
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
        <div
          className="marker-popover"
          ref={popRef}
          style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}
        >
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
      <p className="hint">
        ⚡ : marqueur proposé dans la modification rapide de la vue agrandie
        (les plus utilisés d'abord, 5 au maximum).
      </p>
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
            <button
              type="button"
              className={`ghost icon quick-toggle ${m.quick !== false ? "on" : ""}`}
              aria-pressed={m.quick !== false}
              onClick={() => updateMarker(m.id, { quick: m.quick === false })}
              title={m.quick !== false
                ? "Proposé dans la modification rapide (vue agrandie d'une carte) — cliquer pour le retirer"
                : "Pas proposé dans la modification rapide — cliquer pour l'ajouter"}
              aria-label={`Modification rapide : ${m.label}`}
            >
              ⚡
            </button>
            <button type="button" className="ghost danger icon" onClick={() => remove(m)} title="Supprimer le marqueur">✕</button>
          </li>
        ))}
      </ul>
      <button type="button" className="ghost" onClick={() => addMarker()}>+ Ajouter un marqueur</button>
    </CollapsiblePanel>
  );
}
