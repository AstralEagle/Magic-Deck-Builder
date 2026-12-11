import { useState } from "react";
import { faceImages, localizedName } from "../lib/cards";
import ManaText from "./ManaText";

/** Aperçu d'une carte avant ajout : image + caractéristiques. */
export default function CardPreview({ card, local, inDeck }) {
  const shown = local || card; // version traduite si disponible
  const [faceIndex, setFaceIndex] = useState(0);

  const images = faceImages(shown);
  const faces = shown.card_faces || null;
  const face = faces ? faces[Math.min(faceIndex, faces.length - 1)] : shown;
  const title = faces ? face.printed_name || face.name : localizedName(shown);
  const stats = face.power != null ? `${face.power}/${face.toughness}`
    : face.loyalty != null ? `Loyauté ${face.loyalty}`
    : face.defense != null ? `Défense ${face.defense}` : null;

  return (
    <div className="preview">
      <div className="preview-img">
        {images.length
          ? <img src={images[faceIndex] || images[0]} alt={title} />
          : <div className="card-placeholder">{title}</div>}
        {faces && faces.length > 1 && (
          <button type="button" className="ghost small" onClick={() => setFaceIndex((i) => (i + 1) % faces.length)}>
            Autre face
          </button>
        )}
      </div>
      <div className="preview-info">
        <div className="preview-title">
          <strong>{title}</strong>
          <span className="preview-cost"><ManaText text={face.mana_cost || shown.mana_cost} /></span>
        </div>
        {shown.lang !== "en" && <div className="muted small">{faces ? face.name : card.name}</div>}
        <div className="small">{face.printed_type_line || face.type_line || shown.type_line}</div>
        {(face.printed_text || face.oracle_text) && (
          <p className="oracle small"><ManaText text={face.printed_text || face.oracle_text} /></p>
        )}
        {stats && <div className="small"><strong>{stats}</strong></div>}
        <div className="muted small">
          {shown.set_name} · {shown.lang.toUpperCase()}
          {inDeck > 0 && <> · <span className="in-deck">Déjà {inDeck} dans le deck</span></>}
        </div>
      </div>
    </div>
  );
}
