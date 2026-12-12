import { useEffect, useId, useState } from "react";
import { useInSheet } from "./Sheet";

const STORAGE_PREFIX = "deckMagic.panel.";

function readOpen(id, fallback) {
  try {
    const v = localStorage.getItem(STORAGE_PREFIX + id);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}

/** État ouvert/fermé mémorisé dans le navigateur sous la clé `id`. */
export function useStoredToggle(id, defaultOpen = true) {
  const [open, setOpen] = useState(() => readOpen(id, defaultOpen));
  useEffect(() => {
    try { localStorage.setItem(STORAGE_PREFIX + id, open ? "1" : "0"); } catch { /* ignore */ }
  }, [id, open]);
  return [open, setOpen];
}

export function Chevron() {
  return (
    <svg className="chevron" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Panneau avec un titre cliquable et un chevron pour l'ouvrir / le fermer. */
export default function CollapsiblePanel({ id, title, className = "", defaultOpen = true, footer = null, children }) {
  const [open, setOpen] = useStoredToggle(id, defaultOpen);
  const contentId = useId();
  const inSheet = useInSheet();

  // Dans une pop-up (mobile), le titre est celui de la pop-up : contenu toujours visible
  if (inSheet) {
    return (
      <section className={`panel in-sheet ${className}`}>
        {children}
        {footer}
      </section>
    );
  }

  return (
    <section className={`panel collapsible ${open ? "is-open" : "is-closed"} ${className}`}>
      <h2>
        <button
          type="button"
          className="panel-toggle"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((o) => !o)}
        >
          <span>{title}</span>
          <Chevron />
        </button>
      </h2>
      <div id={contentId} className="panel-content" hidden={!open}>
        {children}
      </div>
      {/* Toujours visible, même panneau fermé (ex. messages d'import) */}
      {footer}
    </section>
  );
}
