import { addedTimeLabel, faceImages, localizedName } from "../lib/cards";
import { MarkerDots, MarkerPicker } from "./Markers";

/** selecting : mode sélection multiple, un clic sur l'image (co)che la carte au lieu de l'ouvrir. */
export default function CardTile({ entry, deck, onOpen, selecting = false, selected = false, onSelect }) {
  const { card, fallback } = deck.displayCard(entry.oracleId);
  const name = localizedName(card);
  const img = faceImages(card)[0];
  const act = (action) => deck.updateEntry(entry.oracleId, entry.board, action);
  const toSide = entry.board === "main";
  const altCount = deck.links.filter((l) => l.a === entry.oracleId).length;
  const added = addedTimeLabel(entry.addedAt);

  return (
    <div className={`card ${selecting ? "selecting" : ""} ${selected ? "selected" : ""}`}>
      <div className="card-media">
      <button
        type="button"
        className="card-open"
        onClick={() => (selecting ? onSelect(entry) : onOpen(entry))}
        aria-pressed={selecting ? selected : undefined}
        title={added ? `${name}
Ajoutée le ${added}` : name}
      >
        {img
          ? <img className="card-img" loading="lazy" src={img} alt={name} />
          : <div className="card-img card-placeholder">{name}</div>}
      </button>
      <span className="qty">{entry.qty}</span>
      {selecting && <span className="select-check" aria-hidden="true">{selected ? "✓" : ""}</span>}
      {fallback && <span className="fallback" title="Pas d'impression disponible dans cette langue">EN</span>}
      <MarkerDots ids={entry.markers} markers={deck.markers} />
      {altCount > 0 && (
        <span className="alt-badge" title={`${altCount} alternative(s) — cliquer sur la carte pour les voir`}>
          ⇄ {altCount}
        </span>
      )}
      <div className="card-ctrl">
        <button type="button" onClick={() => act("dec")} title="Retirer un exemplaire">−</button>
        <button type="button" onClick={() => act("inc")} title="Ajouter un exemplaire">+</button>
        <MarkerPicker
          ids={entry.markers}
          markers={deck.markers}
          onToggle={(id) => deck.toggleMarker(entry.oracleId, entry.board, id)}
        />
        <button type="button" onClick={() => act("move")} title={toSide ? "Déplacer en réserve" : "Déplacer dans le deck"}>
          {toSide ? "→ SB" : "→ Deck"}
        </button>
        <button type="button" className="rm" onClick={() => act("remove")} title="Supprimer">✕</button>
      </div>
      </div>
      <div className="card-name" title={name}>{name}</div>
    </div>
  );
}
