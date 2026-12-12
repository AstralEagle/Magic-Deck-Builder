import { useState } from "react";
import { COLORS, TYPE_ORDER, cardColors, cardStat, cardTypes, compareNum, groupEntries, matchesSearch, norm } from "../lib/cards";
import CardTile from "./CardTile";
import ExportMenu from "./ExportMenu";
import FilterChip from "./FilterChip";
import ManaText from "./ManaText";
import NumFilter, { EMPTY_NUM, numSummary, numTarget } from "./NumFilter";
import Sheet from "./Sheet";

const BOARDS = [
  ["main", "Deck principal"],
  ["side", "Réserve"],
];

/**
 * mobile : recherche, filtres et export passent dans des pop-ups ouvertes par des boutons,
 * avec un bouton « Ajouter » (onAdd) pour importer des cartes.
 */
export default function DeckView({ deck, onOpen, mobile = false, onAdd }) {
  const { deck: entries, cards, markers, sort, setSort, clear, exportText, setStatus, displayCard } = deck;
  const [search, setSearch] = useState("");
  const [markerFilter, setMarkerFilter] = useState([]); // ids de marqueurs, ou "none"
  const [typeFilter, setTypeFilter] = useState([]); // libellés de types (ex. "Créatures")
  const [colorFilter, setColorFilter] = useState([]); // codes WUBRG, ou "C" pour incolore
  const [colorExact, setColorExact] = useState(false);
  const [boardFilter, setBoardFilter] = useState("all"); // "all", "main" ou "side"
  const [cmcFilter, setCmcFilter] = useState(EMPTY_NUM); // coût de mana : { op, value }
  const [powerFilter, setPowerFilter] = useState(EMPTY_NUM); // force
  const [toughFilter, setToughFilter] = useState(EMPTY_NUM); // endurance
  const [sheet, setSheet] = useState(null); // mobile : "filters" | "export"

  const toggleFilter = (id) =>
    setMarkerFilter((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  // Ignore les marqueurs supprimés entre-temps
  const activeFilter = markerFilter.filter((id) => id === "none" || markers.some((m) => m.id === id));
  const matchesMarkers = (e) =>
    !activeFilter.length ||
    activeFilter.some((id) => (id === "none" ? !e.markers?.length : e.markers?.includes(id)));

  const known = entries.filter((e) => cards[e.oracleId]);

  const toggleType = (t) =>
    setTypeFilter((f) => (f.includes(t) ? f.filter((x) => x !== t) : [...f, t]));
  // Types présents dans le deck, dans l'ordre habituel, avec le nombre de cartes
  const typeCounts = new Map();
  for (const e of known) {
    for (const t of cardTypes(cards[e.oracleId])) typeCounts.set(t, (typeCounts.get(t) || 0) + e.qty);
  }
  const deckTypes = TYPE_ORDER.map(([, fr]) => fr).concat("Autres").filter((t) => typeCounts.has(t));
  const activeTypes = typeFilter.filter((t) => typeCounts.has(t));
  const matchesTypes = (e) =>
    !activeTypes.length || cardTypes(cards[e.oracleId]).some((t) => activeTypes.includes(t));

  // "Incolore" exclut les couleurs, et inversement
  const toggleColor = (c) =>
    setColorFilter((f) => {
      if (f.includes(c)) return f.filter((x) => x !== c);
      return c === "C" ? ["C"] : [...f.filter((x) => x !== "C"), c];
    });
  const colorCount = (c) =>
    known.reduce((s, e) => {
      const cols = cardColors(cards[e.oracleId]);
      return s + ((c === "C" ? !cols.length : cols.includes(c)) ? e.qty : 0);
    }, 0);
  const matchesColors = (e) => {
    if (!colorFilter.length) return true;
    const cols = cardColors(cards[e.oracleId]);
    if (colorFilter.includes("C")) return !cols.length;
    // Toutes les couleurs choisies, et (en mode exact) aucune autre
    return colorFilter.every((c) => cols.includes(c)) && (!colorExact || cols.length === colorFilter.length);
  };
  const sum = (list, board) => list.filter((e) => e.board === board).reduce((s, e) => s + e.qty, 0);
  const totals = { main: sum(known, "main"), side: sum(known, "side") };

  // Sans réserve, le filtre n'a plus de sens : on revient à "Tout"
  const activeBoard = totals.side ? boardFilter : "all";
  const matchesBoard = (e) => activeBoard === "all" || e.board === activeBoard;

  // Coût de mana, force et endurance : symbole + chiffre
  const cmcTarget = numTarget(cmcFilter);
  const powerTarget = numTarget(powerFilter);
  const toughTarget = numTarget(toughFilter);
  const hasCreatures = typeCounts.has("Créatures");
  const ptActive = hasCreatures && (powerTarget != null || toughTarget != null);
  const matchesNumbers = (e) => {
    const c = cards[e.oracleId];
    if (cmcTarget != null && !compareNum(c.cmc ?? 0, cmcFilter.op, cmcTarget)) return false;
    if (!ptActive) return true;
    // Force / endurance : seules les créatures (ou cartes qui en ont) peuvent correspondre
    if (powerTarget != null && !compareNum(cardStat(c, "power"), powerFilter.op, powerTarget)) return false;
    if (toughTarget != null && !compareNum(cardStat(c, "toughness"), toughFilter.op, toughTarget)) return false;
    return true;
  };

  const query = norm(search);
  const visible = known.filter((e) =>
    matchesBoard(e) && matchesMarkers(e) && matchesTypes(e) && matchesColors(e) && matchesNumbers(e) && matchesSearch(cards[e.oracleId], displayCard(e.oracleId).card, query));
  const numFiltering = cmcTarget != null || ptActive;
  const chipFiltering = Boolean(activeFilter.length || activeTypes.length || colorFilter.length || activeBoard !== "all" || numFiltering);
  const resetFilters = () => {
    setMarkerFilter([]);
    setTypeFilter([]);
    setColorFilter([]);
    setColorExact(false);
    setBoardFilter("all");
    setCmcFilter(EMPTY_NUM);
    setPowerFilter(EMPTY_NUM);
    setToughFilter(EMPTY_NUM);
  };
  const filtering = Boolean(query || chipFiltering);
  const visibleTotals = { main: sum(visible, "main"), side: sum(visible, "side") };
  const activeCount = [query, activeFilter.length, activeTypes.length, colorFilter.length, activeBoard !== "all", cmcTarget != null, ptActive].filter(Boolean).length;
  const visibleCount = visibleTotals.main + visibleTotals.side;

  async function copyList() {
    try {
      await navigator.clipboard.writeText(exportText());
      setStatus({ type: "ok", text: "Liste copiée dans le presse-papiers." });
    } catch {
      setStatus({ type: "err", text: "Copie impossible dans ce navigateur." });
    }
  }

  function confirmClear() {
    if (entries.length && confirm("Vider le deck ?")) clear();
  }

  const searchInput = (
    <input
      type="search"
      placeholder="Rechercher dans le deck (nom anglais ou traduit)"
      value={search}
      onChange={(e) => setSearch(e.target.value)}
      aria-label="Rechercher une carte dans le deck"
    />
  );

  const sortSelect = (
    <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier par">
      <option value="type">Grouper par type</option>
      <option value="cmc">Grouper par coût</option>
      <option value="none">Sans groupe</option>
      <option value="added">Derniers ajouts</option>
    </select>
  );

  const filterChips = (
        <div className="filter-chips">
        {totals.side > 0 && (
          <FilterChip
            label="Afficher"
            summary={BOARDS.find(([b]) => b === activeBoard)?.[1]}
            active={activeBoard !== "all"}
            onReset={() => setBoardFilter("all")}
          >
            <div className="filter-options">
              {[["all", "Tout"], ...BOARDS].map(([b, label]) => (
                <button
                  key={b}
                  type="button"
                  className={`chip ${activeBoard === b ? "active" : ""}`}
                  style={{ "--chip": "var(--accent)" }}
                  aria-pressed={activeBoard === b}
                  onClick={() => setBoardFilter(b)}
                >
                  {label}
                  <span className="muted">{b === "all" ? totals.main + totals.side : totals[b]}</span>
                </button>
              ))}
            </div>
          </FilterChip>
        )}

        {deckTypes.length > 1 && (
          <FilterChip
            label="Type"
            summary={activeTypes.length === 1 ? activeTypes[0] : activeTypes.length}
            active={activeTypes.length > 0}
            onReset={() => setTypeFilter([])}
          >
            <div className="filter-options">
              {deckTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip ${activeTypes.includes(t) ? "active" : ""}`}
                  style={{ "--chip": "var(--accent)" }}
                  aria-pressed={activeTypes.includes(t)}
                  onClick={() => toggleType(t)}
                >
                  {t}
                  <span className="muted">{typeCounts.get(t)}</span>
                </button>
              ))}
            </div>
          </FilterChip>
        )}

        <FilterChip
          label="Couleur"
          summary={<>{colorFilter.map((c) => <ManaText key={c} text={`{${c}}`} />)}{colorExact && " seul."}</>}
          active={colorFilter.length > 0}
          onReset={() => setColorFilter([])}
        >
          <div className="filter-options">
            {COLORS.concat([["C", "Incolore"]]).map(([c, label]) => (
              <button
                key={c}
                type="button"
                className={`chip ${colorFilter.includes(c) ? "active" : ""}`}
                style={{ "--chip": "var(--accent)" }}
                aria-pressed={colorFilter.includes(c)}
                title={label}
                onClick={() => toggleColor(c)}
              >
                <ManaText text={`{${c}}`} />
                <span className="muted">{colorCount(c)}</span>
              </button>
            ))}
          </div>
          <label className="small muted exact-toggle">
            <input type="checkbox" checked={colorExact} onChange={(e) => setColorExact(e.target.checked)} />
            Exactement ces couleurs
          </label>
        </FilterChip>

        <FilterChip
          label="Coût"
          summary={numSummary(cmcFilter)}
          active={cmcTarget != null}
          onReset={() => setCmcFilter(EMPTY_NUM)}
        >
          <NumFilter label="Coût de mana" value={cmcFilter} onChange={setCmcFilter} />
        </FilterChip>

        {hasCreatures && (
          <FilterChip
            label="Force / End."
            summary={[powerTarget != null && `F ${numSummary(powerFilter)}`, toughTarget != null && `E ${numSummary(toughFilter)}`].filter(Boolean).join(", ")}
            active={ptActive}
            onReset={() => { setPowerFilter(EMPTY_NUM); setToughFilter(EMPTY_NUM); }}
          >
            <NumFilter label="Force" value={powerFilter} onChange={setPowerFilter} />
            <NumFilter label="Endurance" value={toughFilter} onChange={setToughFilter} />
          </FilterChip>
        )}

        {markers.length > 0 && (
          <FilterChip
            label="Marqueurs"
            summary={activeFilter.length === 1
              ? (activeFilter[0] === "none" ? "Sans marqueur" : markers.find((m) => m.id === activeFilter[0])?.label)
              : activeFilter.length}
            active={activeFilter.length > 0}
            onReset={() => setMarkerFilter([])}
          >
            <div className="filter-options">
              {markers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`chip ${activeFilter.includes(m.id) ? "active" : ""}`}
                  style={{ "--chip": m.color }}
                  aria-pressed={activeFilter.includes(m.id)}
                  onClick={() => toggleFilter(m.id)}
                >
                  <span className="dot" style={{ background: m.color }} />
                  {m.label}
                  <span className="muted">{known.filter((e) => e.markers?.includes(m.id)).length}</span>
                </button>
              ))}
              <button
                type="button"
                className={`chip ${activeFilter.includes("none") ? "active" : ""}`}
                aria-pressed={activeFilter.includes("none")}
                onClick={() => toggleFilter("none")}
              >
                <span className="dot empty-dot" />
                Sans marqueur
              </button>
            </div>
          </FilterChip>
        )}

        {chipFiltering && (
          <button type="button" className="link filter-reset" onClick={resetFilters} title="Retirer tous les filtres">
            Réinitialiser
          </button>
        )}
        </div>
  );

  return (
    <section className="panel deck">
      <div className="deck-head">
        <h2>
          Deck{" "}
          {known.length > 0 && (
            <span className="count">
              — {totals.main} cartes{totals.side ? ` + ${totals.side} en réserve` : ""}
            </span>
          )}
        </h2>
        {!mobile && (
          <div className="deck-tools">
            {sortSelect}
            <button type="button" className="ghost" onClick={copyList} disabled={!known.length}>Copier la liste</button>
            <button type="button" className="ghost danger" onClick={confirmClear} disabled={!known.length}>Vider</button>
          </div>
        )}
      </div>

      {mobile && (
        <>
          <div className="mobile-actions">
            <button type="button" className="ghost" onClick={() => setSheet("filters")} disabled={!known.length}>
              Filtres{activeCount > 0 && <span className="badge">{activeCount}</span>}
            </button>
            <button type="button" className="ghost" onClick={() => setSheet("export")} disabled={!visible.length}>
              Exporter
            </button>
            <button type="button" onClick={onAdd}>+ Ajouter</button>
          </div>
          {filtering && (
            <p className="mobile-filter-info small muted">
              {visible.length} résultat{visible.length > 1 ? "s" : ""}
              <button type="button" className="link" onClick={() => { setSearch(""); resetFilters(); }}>Tout afficher</button>
            </p>
          )}
        </>
      )}

      {!mobile && known.length > 0 && (
      <div className="deck-filters">
        <div className="search">
          {searchInput}
          {filtering && (
            <span className="muted small">
              {visible.length} résultat{visible.length > 1 ? "s" : ""}
            </span>
          )}
          <ExportMenu entries={visible} deck={deck} filtering={filtering} disabled={!visible.length} />
        </div>
        {filterChips}
      </div>
      )}

      {/* Seule cette zone défile (verticalement) */}
      <div className="deck-cards">
      {!known.length && <p className="empty">Aucune carte. Ajoutez une carte ou importez une liste.</p>}
      {known.length > 0 && !visible.length && (
        <p className="empty">Aucune carte du deck ne correspond aux filtres.</p>
      )}

      {BOARDS.map(([board, title]) => {
        const list = visible.filter((e) => e.board === board);
        if (!list.length) return null;
        return (
          <div key={board}>
            {totals.side > 0 && <h3 className="board-title">{title} ({visibleTotals[board]})</h3>}
            {groupEntries(list, cards, sort).map((g) => (
              <div key={g.key || "all"}>
                {g.key && <h4 className="group-title">{g.key} ({g.count})</h4>}
                <div className="grid">
                  {g.list.map((e) => (
                    <CardTile key={`${e.oracleId}|${e.board}`} entry={e} deck={deck} onOpen={onOpen} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      })}
      </div>

      {sheet === "filters" && (
        <Sheet
          title="Rechercher et filtrer"
          onClose={() => setSheet(null)}
          footer={
            <button type="button" className="sheet-main" onClick={() => setSheet(null)}>
              Voir {visibleCount} carte{visibleCount > 1 ? "s" : ""}
            </button>
          }
        >
          <div className="mobile-filters">
            {searchInput}
            <label className="mobile-sort">
              <span className="muted small">Affichage</span>
              {sortSelect}
            </label>
            {filterChips}
          </div>
        </Sheet>
      )}

      {sheet === "export" && (
        <Sheet title={filtering ? "Exporter la sélection" : "Exporter le deck"} onClose={() => setSheet(null)}>
          <ExportMenu
            inline
            entries={visible}
            deck={deck}
            filtering={filtering}
            disabled={!visible.length}
            onDone={() => setSheet(null)}
          />
        </Sheet>
      )}
    </section>
  );
}
