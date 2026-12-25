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
import SyncPanel from "./components/SyncPanel";
import ExportPanel from "./components/ExportPanel";
import RoleToggles from "./components/RoleToggles";
import VersionSwitcher from "./components/VersionSwitcher";
import CollapsiblePanel from "./components/CollapsiblePanel";
import { useIsMobile } from "./hooks/useIsMobile";

// Pop-ups du menu burger (mobile) : id -> titre
const MOBILE_PANELS = [
  ["markers", "Marqueurs"],
  ["stats", "Statistiques"],
  ["tokens", "Jetons"],
  ["compare", "Comparer"],
  ["export", "Exporter"],
  ["sync", "Synchronisation"],
];

export default function App() {
  const deck = useDeck();
  const [viewing, setViewing] = useState(null); // { oracleId, board, nav?: [clés] } affiché en grand
  const [viewingToken, setViewingToken] = useState(null); // { card, english } d'un jeton affiché
  const headerRef = useRef(null);
  const mobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false); // mobile : menu burger
  const [panel, setPanel] = useState(null); // mobile : pop-up ouverte ("import", "markers"…)
  const [view, setView] = useState("deck"); // "deck" ou "explore" (cartes des extensions)
  const [exportScope, setExportScope] = useState(null); // cartes filtrées / cochées dans la vue du deck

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

  // nav : clés `${oracleId}|${board}` des cartes affichées, pour passer à la précédente / suivante
  const openCard = (e, nav = null) => setViewing({ oracleId: e.oracleId, board: e.board, nav });

  const viewKey = viewing && `${viewing.oracleId}|${viewing.board}`;
  const navList = viewing?.nav?.filter((k) => deck.deck.some((e) => `${e.oracleId}|${e.board}` === k)) || null;
  const navIndex = navList ? navList.indexOf(viewKey) : -1;
  const goTo = (i) => {
    const [oracleId, board] = navList[i].split("|");
    setViewing((v) => ({ ...v, oracleId, board }));
  };
  const viewerNav = navIndex >= 0 && navList.length > 1
    ? { index: navIndex, total: navList.length, onPrev: () => goTo(navIndex - 1), onNext: () => goTo(navIndex + 1) }
    : null;

  // Modification rapide de la vue agrandie : marqueurs ⚡ les plus utilisés (à égalité : ordre de création),
  // 5 au maximum
  const markerUse = new Map();
  for (const e of deck.deck) for (const id of e.markers || []) markerUse.set(id, (markerUse.get(id) || 0) + 1);
  const quickMarkers = deck.markers
    .map((m, i) => ({ m, i, n: markerUse.get(m.id) || 0 }))
    .filter(({ m }) => m.quick !== false)
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .slice(0, 5)
    .map((x) => x.m);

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
    stats: <StatsPanel deck={deck} onOpen={openCard} />,
    tokens: <TokensPanel deck={deck} onOpenToken={setViewingToken} onOpen={openCard} />,
    // key : la comparaison repart de zéro quand on change de deck
    compare: <ComparePanel key={deck.activeId} deck={deck} onOpen={openCard} />,
    sync: <SyncPanel deck={deck} />,
    export: <ExportPanel deck={deck} scope={exportScope} onDone={mobile ? () => setPanel(null) : undefined} />,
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
            {viewSwitch}
            {langSelect}
          </>
        )}
      </header>

      <main>
        {!mobile && (
          <aside className="sidebar">
            <DeckPanel deck={deck} />
            {panels.import}
            {panels.export}
            {panels.markers}
            {panels.stats}
            {panels.tokens}
            {panels.compare}
            {panels.sync}
          </aside>
        )}
        {/* Les deux vues restent montées : filtres et extensions choisies sont conservés */}
        <div className="view" hidden={view !== "deck"}>
          <DeckView deck={deck} onOpen={openCard} mobile={mobile} onAdd={() => setPanel("import")} onScopeChange={setExportScope} />
        </div>
        <div className="view" hidden={view !== "explore"}>
          <SetExplorer deck={deck} onPreview={setViewingToken} mobile={mobile} />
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
            <DeckCount deck={deck} />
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
          card={deck.displayCard(viewed.oracleId).card}
          english={deck.cards[viewed.oracleId]}
          entry={viewed}
          markers={deck.markers}
          onToggleMarker={(id) => deck.toggleMarker(viewed.oracleId, viewed.board, id)}
          onMove={(board) => {
            // Si la carte est déjà dans l'autre emplacement, les exemplaires sont fusionnés
            deck.updateEntry(viewed.oracleId, viewed.board, "move");
            // La carte change de clé : on la remplace dans la liste de navigation
            const newKey = `${viewed.oracleId}|${board}`;
            setViewing((v) => ({
              ...v,
              board,
              nav: v.nav?.includes(newKey) ? v.nav.filter((k) => k !== viewKey) : v.nav?.map((k) => (k === viewKey ? newKey : k)),
            }));
          }}
          quickMarkers={quickMarkers}
          nav={viewerNav}
          roles={<RoleToggles deck={deck} card={deck.cards[viewed.oracleId]} oracleId={viewed.oracleId} />}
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
              render: () => <Description key={viewed.oracleId} deck={deck} oracleId={viewed.oracleId} />,
            },
            {
              id: "alternatives",
              label: `Alternatives (${deck.linksFor(viewed.oracleId).to.length})`,
              render: () => (
                <Alternatives
                  key={viewed.oracleId}
                  deck={deck}
                  oracleId={viewed.oracleId}
                  onOpenCard={(e) => setViewing((v) => ({ ...v, oracleId: e.oracleId, board: e.board }))}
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
          adder={viewingToken.onAdd && (
            <CardAdder deck={deck} oracleId={viewingToken.english.oracle_id} onAdd={viewingToken.onAdd} />
          )}
          extraTabs={[
            { id: "prices", label: "Prix", render: () => <Prices card={viewingToken.english} /> },
          ]}
        />
      )}
    </>
  );
}

/** Bureau : choix du deck, versions et actions sur la liste, en tête de la colonne de gauche. */
function DeckPanel({ deck }) {
  const hasCards = deck.deck.length > 0;

  function confirmClear() {
    if (hasCards && confirm("Vider le deck ?")) deck.clear();
  }

  return (
    <CollapsiblePanel id="deck" title="Deck" className="deck-panel">
      <DeckSwitcher deck={deck} />
      <VersionSwitcher deck={deck} />
      <div className="deck-panel-actions">
        <button type="button" className="ghost danger" onClick={confirmClear} disabled={!hasCards}>Vider le deck</button>
      </div>
    </CollapsiblePanel>
  );
}

/** Vue agrandie depuis les extensions : ajout au deck / à la réserve, avec les exemplaires déjà présents. */
function CardAdder({ deck, oracleId, onAdd }) {
  const count = (board) => deck.deck.filter((e) => e.oracleId === oracleId && e.board === board).reduce((s, e) => s + e.qty, 0);
  const main = count("main");
  const side = count("side");
  return (
    <div className="card-adder">
      <div className="card-adder-buttons">
        <button type="button" onClick={() => onAdd("main")}>+ Deck</button>
        <button type="button" className="ghost" onClick={() => onAdd("side")}>+ Réserve</button>
      </div>
      <p className="muted small">
        {main || side
          ? [main && `${main} dans le deck`, side && `${side} en réserve`].filter(Boolean).join(" · ")
          : "Pas encore dans le deck"}
      </p>
    </div>
  );
}

/** Nombre de cartes du deck (et de la version) affichée, pour le menu mobile. */
function DeckCount({ deck }) {
  const count = (board) => deck.deck.filter((e) => e.board === board).reduce((s, e) => s + e.qty, 0);
  const main = count("main");
  const side = count("side");
  const version = deck.versions.find((v) => v.id === deck.activeVersion);
  return (
    <p className="menu-count">
      <strong>{main}</strong> carte{main > 1 ? "s" : ""} dans le deck
      {side > 0 && <> · <strong>{side}</strong> en réserve</>}
      {version && <span className="muted"> ({version.name})</span>}
    </p>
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
