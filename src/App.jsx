import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDeck } from "./hooks/useDeck";
import { LANGUAGES, langLabel } from "./lib/cards";
import ImportPanel from "./components/ImportPanel";
import DeckView from "./components/DeckView";
import CardViewer from "./components/CardViewer";
import { MarkerManager } from "./components/Markers";
import StatsPanel from "./components/StatsPanel";
import ComparePanel from "./components/ComparePanel";
import TokensPanel from "./components/TokensPanel";
import DeckSwitcher from "./components/DeckSwitcher";
import Alternatives from "./components/Alternatives";
import Prices from "./components/Prices";
import Description from "./components/Description";
import Sheet from "./components/Sheet";
import SetExplorer from "./components/SetExplorer";
import { useIsMobile } from "./hooks/useIsMobile";

// Pop-ups du menu burger (mobile) : id -> titre
const MOBILE_PANELS = [
  ["markers", "Marqueurs"],
  ["stats", "Statistiques"],
  ["tokens", "Jetons"],
  ["compare", "Comparer"],
];

export default function App() {
  const deck = useDeck();
  const [viewing, setViewing] = useState(null); // { oracleId, board } affiché en grand
  const [viewingToken, setViewingToken] = useState(null); // { card, english } d'un jeton affiché
  const headerRef = useRef(null);
  const mobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false); // mobile : menu burger
  const [panel, setPanel] = useState(null); // mobile : pop-up ouverte ("import", "markers"…)
  const [view, setView] = useState("deck"); // "deck" ou "explore" (cartes des extensions)

  // Hauteur réelle de l'en-tête -> --topbar-h, pour placer les éléments collants dessous
  useLayoutEffect(() => {
    const header = headerRef.current;
    const update = () =>
      document.documentElement.style.setProperty("--topbar-h", `${header.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  // Entrée à jour (quantité / marqueurs peuvent changer pendant l'affichage)
  const viewed = viewing && deck.deck.find((e) => e.oracleId === viewing.oracleId && e.board === viewing.board);

  const openCard = (e) => setViewing({ oracleId: e.oracleId, board: e.board });

  const langSelect = (
    <div className="lang">
      <label htmlFor="lang">Langue des cartes</label>
      <select id="lang" value={deck.lang} onChange={(e) => deck.setLang(e.target.value)}>
        {LANGUAGES.map(([code, label]) => (
          <option key={code} value={code}>{label}</option>
        ))}
      </select>
      {deck.translating && <span className="muted small">Chargement en « {langLabel(deck.lang)} »…</span>}
    </div>
  );

  // Panneaux de la colonne de gauche (bureau) ou des pop-ups du menu (mobile)
  const panels = {
    import: <ImportPanel deck={deck} />,
    markers: <MarkerManager deck={deck} />,
    stats: <StatsPanel deck={deck} />,
    tokens: <TokensPanel deck={deck} onOpenToken={setViewingToken} onOpen={openCard} />,
    // key : la comparaison repart de zéro quand on change de deck
    compare: <ComparePanel key={deck.activeId} deck={deck} onOpen={openCard} />,
  };

  // Bascule entre le deck et la vue Extensions : en-tête de chaque vue (bureau), menu burger (mobile)
  const viewSwitch = (
    <div className="segmented view-switch" role="group" aria-label="Vue">
      {[["deck", "Mon deck"], ["explore", "Extensions"]].map(([id, label]) => (
        <button key={id} type="button" className={view === id ? "active" : ""} aria-pressed={view === id}
          onClick={() => { setView(id); setMenuOpen(false); }}>
          {label}
        </button>
      ))}
    </div>
  );

  function openPanel(id) {
    setMenuOpen(false);
    setPanel(id);
  }

  function clearDeck() {
    if (deck.deck.length && confirm("Vider le deck ?")) {
      deck.clear();
      setMenuOpen(false);
    }
  }

  return (
    <>
      <header className="topbar" ref={headerRef}>
        <h1>Magic Deck Builder</h1>
        {mobile ? (
          <button
            type="button"
            className="ghost burger"
            onClick={() => setMenuOpen(true)}
            aria-label="Ouvrir le menu"
            aria-expanded={menuOpen}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        ) : (
          <>
            <DeckSwitcher deck={deck} />
            {langSelect}
          </>
        )}
      </header>

      <main>
        {!mobile && (
          <aside className="sidebar">
            {panels.import}
            {panels.markers}
            {panels.stats}
            {panels.tokens}
            {panels.compare}
          </aside>
        )}
        {/* Les deux vues restent montées : filtres et extensions choisies sont conservés */}
        <div className="view" hidden={view !== "deck"}>
          <DeckView deck={deck} onOpen={openCard} mobile={mobile} onAdd={() => setPanel("import")} viewSwitch={mobile ? null : viewSwitch} />
        </div>
        <div className="view" hidden={view !== "explore"}>
          <SetExplorer deck={deck} onPreview={setViewingToken} mobile={mobile} viewSwitch={mobile ? null : viewSwitch} />
        </div>
      </main>

      {/* ----- Mobile : menu burger et pop-ups ----- */}
      {mobile && menuOpen && (
        <Sheet title="Menu" onClose={() => setMenuOpen(false)} className="menu-sheet">
          <div className="menu-settings">
            <div className="menu-view">
              <span className="muted small">Vue</span>
              {viewSwitch}
            </div>
            <DeckSwitcher deck={deck} />
            {langSelect}
          </div>
          <nav className="menu-list" aria-label="Outils">
            {MOBILE_PANELS.map(([id, label]) => (
              <button key={id} type="button" className="menu-item" onClick={() => openPanel(id)}>
                <span>{label}</span>
                <span aria-hidden="true">›</span>
              </button>
            ))}
          </nav>
          <button type="button" className="ghost danger menu-clear" onClick={clearDeck} disabled={!deck.deck.length}>
            Vider le deck
          </button>
        </Sheet>
      )}

      {mobile && panel && (
        <Sheet
          title={panel === "import" ? "Ajouter des cartes" : MOBILE_PANELS.find(([id]) => id === panel)?.[1]}
          onClose={() => setPanel(null)}
        >
          {panels[panel]}
        </Sheet>
      )}

      {/* Messages (copie, import…) quand le panneau d'import n'est pas affiché */}
      {mobile && panel !== "import" && deck.status && (
        <Toast status={deck.status} onClose={() => deck.setStatus(null)} />
      )}

      {viewed && (
        <CardViewer
          key={viewed.oracleId}
          card={deck.displayCard(viewed.oracleId).card}
          english={deck.cards[viewed.oracleId]}
          entry={viewed}
          markers={deck.markers}
          onToggleMarker={(id) => deck.toggleMarker(viewed.oracleId, viewed.board, id)}
          onMove={(board) => {
            // Si la carte est déjà dans l'autre emplacement, les exemplaires sont fusionnés
            deck.updateEntry(viewed.oracleId, viewed.board, "move");
            setViewing({ oracleId: viewed.oracleId, board });
          }}
          onClose={() => setViewing(null)}
          extraTabs={[
            {
              id: "description",
              label: (
                <>
                  Description
                  {!deck.notes[viewed.oracleId] && (
                    <span className="tab-empty" title="Aucune description"> ✕</span>
                  )}
                </>
              ),
              render: () => <Description deck={deck} oracleId={viewed.oracleId} />,
            },
            {
              id: "alternatives",
              label: `Alternatives (${deck.linksFor(viewed.oracleId).to.length})`,
              render: () => (
                <Alternatives
                  deck={deck}
                  oracleId={viewed.oracleId}
                  onOpenCard={(e) => setViewing({ oracleId: e.oracleId, board: e.board })}
                />
              ),
            },
            {
              id: "prices",
              label: "Prix",
              render: () => <Prices card={deck.cards[viewed.oracleId]} />,
            },
            // Ajouter ici de futurs onglets : { id, label, render }
          ]}
        />
      )}

      {/* Jeton : même vue qu'une carte, sans marqueurs ni alternatives */}
      {viewingToken && (
        <CardViewer
          key={viewingToken.english.id}
          card={viewingToken.card}
          english={viewingToken.english}
          onClose={() => setViewingToken(null)}
          extraTabs={[
            { id: "prices", label: "Prix", render: () => <Prices card={viewingToken.english} /> },
          ]}
        />
      )}
    </>
  );
}

/** Message temporaire en bas de l'écran (mobile). */
function Toast({ status, onClose }) {
  useEffect(() => {
    if (status.type === "err") return; // les erreurs restent jusqu'à fermeture
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`toast ${status.type}`} role="status">
      <span>{status.text}</span>
      <button type="button" className="ghost icon" onClick={onClose} aria-label="Fermer le message">✕</button>
    </div>
  );
}
