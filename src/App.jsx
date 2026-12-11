import { useLayoutEffect, useRef, useState } from "react";
import { useDeck } from "./hooks/useDeck";
import { LANGUAGES, langLabel } from "./lib/cards";
import ImportPanel from "./components/ImportPanel";
import DeckView from "./components/DeckView";
import CardViewer from "./components/CardViewer";
import { MarkerManager } from "./components/Markers";
import StatsPanel from "./components/StatsPanel";
import ComparePanel from "./components/ComparePanel";
import DeckSwitcher from "./components/DeckSwitcher";
import Alternatives from "./components/Alternatives";

export default function App() {
  const deck = useDeck();
  const [viewing, setViewing] = useState(null); // { oracleId, board } affiché en grand
  const [viewerTab, setViewerTab] = useState("details"); // onglet gardé d'une carte à l'autre
  const headerRef = useRef(null);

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

  return (
    <>
      <header className="topbar" ref={headerRef}>
        <h1>Deck Magic</h1>
        <DeckSwitcher deck={deck} />
        <div className="lang">
          <label htmlFor="lang">Langue des cartes</label>
          <select id="lang" value={deck.lang} onChange={(e) => deck.setLang(e.target.value)}>
            {LANGUAGES.map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
          {deck.translating && <span className="muted small">Chargement en « {langLabel(deck.lang)} »…</span>}
        </div>
      </header>

      <main>
        <aside className="sidebar">
          <ImportPanel deck={deck} />
          <MarkerManager deck={deck} />
          <StatsPanel deck={deck} />
          {/* key : la comparaison repart de zéro quand on change de deck */}
          <ComparePanel key={deck.activeId} deck={deck} onOpen={(e) => setViewing({ oracleId: e.oracleId, board: e.board })} />
        </aside>
        <DeckView deck={deck} onOpen={(e) => setViewing({ oracleId: e.oracleId, board: e.board })} />
      </main>

      {viewed && (
        <CardViewer
          key={`${viewed.oracleId}|${viewed.board}`}
          card={deck.displayCard(viewed.oracleId).card}
          english={deck.cards[viewed.oracleId]}
          entry={viewed}
          markers={deck.markers}
          onToggleMarker={(id) => deck.toggleMarker(viewed.oracleId, viewed.board, id)}
          onClose={() => setViewing(null)}
          tab={viewerTab}
          onTabChange={setViewerTab}
          extraTabs={[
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
            // Ajouter ici de futurs onglets : { id, label, render }
          ]}
        />
      )}
    </>
  );
}
