import { createContext, useContext, useEffect, useRef } from "react";

/** Vrai pour les composants affichés dans une pop-up (ex. les panneaux n'ont alors plus de chevron). */
const InSheet = createContext(false);
export const useInSheet = () => useContext(InSheet);

/**
 * Pop-up modale (mobile) : titre + bouton ✕ en haut, contenu qui défile, pied facultatif.
 * Se ferme avec ✕, Échap ou un clic sur le fond.
 */
export default function Sheet({ title, onClose, footer = null, className = "", children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`sheet ${className}`}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current.close()}
      aria-label={title}
    >
      <div className="sheet-inner">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="ghost icon" onClick={() => ref.current.close()} aria-label="Fermer">✕</button>
        </header>
        <div className="sheet-body">
          <InSheet.Provider value={true}>{children}</InSheet.Provider>
        </div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}
