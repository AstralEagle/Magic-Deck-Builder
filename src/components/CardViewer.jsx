import { useEffect, useRef, useState } from "react";
import { faceImages, localizedName } from "../lib/cards";
import { MarkerToggles } from "./Markers";
import ManaText from "./ManaText";
import Tabs from "./Tabs";
import Artworks from "./Artworks";
import CardInfo, { isGameChanger } from "./CardInfo";

/**
 * Vue agrandie d'une carte : image à gauche ; à droite le nom (traduit + anglais)
 * puis des onglets. L'onglet « Détails » est intégré ; les autres arrivent par `extraTabs`
 * ([{ id, label, render }]) — il suffit d'en ajouter pour créer un nouvel onglet.
 */
/*
 * quickMarkers : marqueurs proposés directement sur l'image (les plus utilisés) ;
 *   bureau : au survol de l'image, avec leur nom ; mobile : pastilles à côté de l'image.
 * nav : { index, total, onPrev, onNext } pour passer d'une carte à l'autre sans fermer
 *   (boutons, flèches du clavier, glissement du doigt sur l'image).
 */
/* roles : contenu de la ligne « Rôles » (sous les marqueurs), pour une carte du deck.
 * adder : boutons d'ajout au deck / à la réserve, pour une carte hors deck (vue Extensions). */
export default function CardViewer({ card, english, entry, markers, onToggleMarker, onMove, onClose, extraTabs = [], quickMarkers = [], nav = null, roles = null, adder = null }) {
  const ref = useRef(null);
  const [faceIndex, setFaceIndex] = useState(0);
  const [tab, setTab] = useState("details"); // chaque ouverture commence sur « Détails » ; gardé en naviguant
  const touch = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  // Illustration choisie dans l'onglet « Illustrations » (aperçu seulement, le deck ne change pas)
  const [artCard, setArtCard] = useState(null);

  // Nouvelle carte (navigation) : on revient sur la face avant et sur l'illustration du deck
  useEffect(() => { setFaceIndex(0); setArtCard(null); }, [card.id]);

  const canPrev = nav && nav.index > 0;
  const canNext = nav && nav.index < nav.total - 1;

  // Flèches gauche / droite (sauf dans un champ de saisie ou sur les onglets, qui les utilisent déjà)
  useEffect(() => {
    if (!nav) return;
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest?.("input, textarea, select, [role='tablist'], [contenteditable='true']")) return;
      if (e.key === "ArrowLeft" && canPrev) { e.preventDefault(); nav.onPrev(); }
      if (e.key === "ArrowRight" && canNext) { e.preventDefault(); nav.onNext(); }
    };
    const dialog = ref.current;
    dialog.addEventListener("keydown", onKey);
    return () => dialog.removeEventListener("keydown", onKey);
  }, [nav, canPrev, canNext]);

  // Glissement horizontal sur l'image (mobile)
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; };
  const onTouchEnd = (e) => {
    const start = touch.current;
    touch.current = null;
    if (!start || !nav) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(t.clientY - start.y) * 1.5) return;
    if (dx < 0 && canNext) nav.onNext();
    if (dx > 0 && canPrev) nav.onPrev();
  };

  const shownCard = artCard || card;
  const images = faceImages(shownCard, "large");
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
          {adder}
          {/* Pas d'emplacement ni de marqueurs pour une carte hors deck (ex. jeton) */}
          {entry && (
            <>
              <h4 className="group-title">Marqueurs</h4>
              <MarkerToggles ids={entry.markers} markers={markers} onToggle={onToggleMarker} />
              {roles && (
                <>
                  <h4 className="group-title">Rôles</h4>
                  {roles}
                </>
              )}
            </>
          )}
        </div>
      ),
    },
    { id: "info", label: "Infos", render: () => <CardInfo card={shownCard} english={english} /> },
    {
      id: "artworks",
      label: "Illustrations",
      render: () => (
        <Artworks
          english={english}
          current={shownCard}
          base={card}
          onPick={(c) => { setArtCard(c); setFaceIndex(0); }}
        />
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
        <div className="viewer-media" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {/* Emplacement : sur l'image au survol (bureau), à gauche de l'image (mobile) */}
          {entry && onMove && <BoardToggle entry={entry} onMove={onMove} />}
          <div className="viewer-img-wrap">
            <img className="viewer-img" src={images[faceIndex] || images[0]} alt={title} />
            {nav && (
              <>
                <button type="button" className="viewer-arrow prev" onClick={nav.onPrev} disabled={!canPrev} aria-label="Carte précédente" title="Carte précédente (←)">‹</button>
                <button type="button" className="viewer-arrow next" onClick={nav.onNext} disabled={!canNext} aria-label="Carte suivante" title="Carte suivante (→)">›</button>
              </>
            )}
          </div>
          {entry && quickMarkers.length > 0 && (
            <div className="quick-markers" role="group" aria-label="Marqueurs rapides">
              {quickMarkers.map((m) => {
                const on = entry.markers?.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`quick-marker ${on ? "on" : ""}`}
                    style={{ "--chip": m.color }}
                    aria-pressed={on}
                    title={on ? `Retirer « ${m.label} »` : `Poser « ${m.label} »`}
                    onClick={() => onToggleMarker(m.id)}
                  >
                    <span className="dot" style={{ background: on ? m.color : "transparent", borderColor: m.color }} />
                    <span className="quick-marker-label">{m.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="viewer-info">
          <header className="viewer-head">
            <h3>
              {title} <span className="preview-cost"><ManaText text={face.mana_cost || card.mana_cost} /></span>
              {isGameChanger(english) && (
                <span className="info-badge gc" title="Game Changer : carte très puissante, limitée selon le niveau de la partie en Commander">
                  Game Changer
                </span>
              )}
            </h3>
            {card.lang !== "en" && <p className="muted">{englishTitle}</p>}
          </header>

          <Tabs tabs={tabs} active={activeTab} onChange={setTab} className="viewer-tabs" />

          <div className="viewer-actions">
            {nav && (
              <span className="viewer-nav">
                <button type="button" className="ghost icon" onClick={nav.onPrev} disabled={!canPrev} aria-label="Carte précédente">‹</button>
                <span className="muted small">{nav.index + 1} / {nav.total}</span>
                <button type="button" className="ghost icon" onClick={nav.onNext} disabled={!canNext} aria-label="Carte suivante">›</button>
              </span>
            )}
            {images.length > 1 && (
              <button type="button" className="ghost flip" onClick={() => setFaceIndex((i) => (i + 1) % images.length)}>
                Retourner
              </button>
            )}
            <a href={shownCard.scryfall_uri} target="_blank" rel="noopener noreferrer">Voir sur Scryfall</a>
            <button type="button" onClick={() => ref.current.close()}>Fermer</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

const BOARD_ICONS = {
  // Pile de cartes
  main: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="8" y="3" width="11" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 7.5v11a2 2 0 0 0 2 2h8.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  // Boîte de rangement
  side: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="4" width="18" height="5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
};

/** Deck / Réserve : l'emplacement actuel est mis en avant, l'autre déplace la carte. */
function BoardToggle({ entry, onMove }) {
  const copies = entry.qty > 1 ? `les ${entry.qty} exemplaires` : "la carte";
  return (
    <div className="board-toggle" role="group" aria-label="Emplacement de la carte">
      {[["main", "Deck"], ["side", "Réserve"]].map(([board, label]) => {
        const here = entry.board === board;
        return (
          <button
            key={board}
            type="button"
            className={here ? "here" : ""}
            aria-pressed={here}
            title={here ? `Dans ${board === "main" ? "le deck" : "la réserve"}` : `Déplacer ${copies} ${board === "main" ? "dans le deck" : "en réserve"}`}
            onClick={() => !here && onMove(board)}
          >
            {BOARD_ICONS[board]}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
