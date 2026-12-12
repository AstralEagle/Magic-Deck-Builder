import { useEffect, useRef, useState } from "react";
import { faceImages, localizedName } from "../lib/cards";
import { MarkerToggles } from "./Markers";
import ManaText from "./ManaText";
import Tabs from "./Tabs";

/**
 * Vue agrandie d'une carte : image à gauche ; à droite le nom (traduit + anglais)
 * puis des onglets. L'onglet « Détails » est intégré ; les autres arrivent par `extraTabs`
 * ([{ id, label, render }]) — il suffit d'en ajouter pour créer un nouvel onglet.
 */
export default function CardViewer({ card, english, entry, markers, onToggleMarker, onMove, onClose, extraTabs = [] }) {
  const ref = useRef(null);
  const [faceIndex, setFaceIndex] = useState(0);
  const [tab, setTab] = useState("details"); // chaque ouverture commence sur « Détails »

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  const images = faceImages(card, "large");
  const faces = card.card_faces && !card.image_uris ? card.card_faces : null;
  const face = faces ? faces[Math.min(faceIndex, faces.length - 1)] : card;
  const title = faces ? face.printed_name || face.name : localizedName(card);
  const englishTitle = faces ? (english.card_faces?.[faceIndex]?.name || english.name) : english.name;
  const text = face.printed_text || face.oracle_text || "";

  const tabs = [
    {
      id: "details",
      label: "Détails",
      render: () => (
        <div className="viewer-details">
          <p>{face.printed_type_line || face.type_line || card.type_line}</p>
          {text && <p className="oracle"><ManaText text={text} /></p>}
          <p className="muted">
            {card.set_name} ({card.set.toUpperCase()}) · {card.lang.toUpperCase()}
          </p>
          {/* Pas d'emplacement ni de marqueurs pour une carte hors deck (ex. jeton) */}
          {entry && (
            <>
              <h4 className="group-title">Emplacement</h4>
              <div className="segmented" role="group" aria-label="Emplacement de la carte">
                {[["main", "Deck principal"], ["side", "Réserve"]].map(([board, label]) => (
                  <button
                    key={board}
                    type="button"
                    className={entry.board === board ? "active" : ""}
                    aria-pressed={entry.board === board}
                    onClick={() => entry.board !== board && onMove?.(board)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <h4 className="group-title">Marqueurs</h4>
              <MarkerToggles ids={entry.markers} markers={markers} onToggle={onToggleMarker} />
            </>
          )}
        </div>
      ),
    },
    ...extraTabs,
  ];
  const activeTab = tabs.some((t) => t.id === tab) ? tab : "details";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current.close()}
    >
      <div className="viewer-body">
        <img className="viewer-img" src={images[faceIndex] || images[0]} alt={title} />
        <div className="viewer-info">
          <header className="viewer-head">
            <h3>{title} <span className="preview-cost"><ManaText text={face.mana_cost || card.mana_cost} /></span></h3>
            {card.lang !== "en" && <p className="muted">{englishTitle}</p>}
          </header>

          <Tabs tabs={tabs} active={activeTab} onChange={setTab} className="viewer-tabs" />

          <div className="viewer-actions">
            {images.length > 1 && (
              <button type="button" className="ghost flip" onClick={() => setFaceIndex((i) => (i + 1) % images.length)}>
                Retourner
              </button>
            )}
            <a href={card.scryfall_uri} target="_blank" rel="noopener noreferrer">Voir sur Scryfall</a>
            <button type="button" onClick={() => ref.current.close()}>Fermer</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
