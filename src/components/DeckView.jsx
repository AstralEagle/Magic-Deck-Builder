import { useEffect, useState } from "react";
import { TYPE_ORDER, cardColors, cardStat, cardTypes, compareNum, groupEntries, matchesSearch, norm } from "../lib/cards";
import CardTile from "./CardTile";
import ExportMenu from "./ExportMenu";
import ColorFilterChip, { EMPTY_COLORS, colorFilterActive, matchesColorFilter } from "./ColorFilter";
import CreatureTypeChip, { countCreatureTypes, matchesCreatureTypes } from "./CreatureTypeFilter";
import FilterChip, { FilterDisplay } from "./FilterChip";
import NumFilter, { EMPTY_NUM, numSummary, numTarget } from "./NumFilter";
import SelectionBar from "./SelectionBar";
import VersionSwitcher, { VersionMenu } from "./VersionSwitcher";
import Sheet from "./Sheet";

const BOARDS = [
  ["main", "Deck principal"],
  ["side", "Réserve"],
];

/**
 * mobile : recherche, filtres et export passent dans des pop-ups ouvertes par des boutons,
 * avec un bouton « Ajouter » (onAdd) pour importer des cartes.
 */
export default function DeckView({ deck, onOpen, mobile = false, onAdd, viewSwitch = null }) {
  const { deck: entries, cards, markers, sort, setSort, clear, exportText, setStatus, displayCard } = deck;
  const [search, setSearch] = useState("");
  const [markerFilter, setMarkerFilter] = useState([]); // ids de marqueurs, ou "none"
  const [typeFilter, setTypeFilter] = useState([]); // libellés de types (ex. "Créatures")
  const [colorFilter, setColorFilter] = useState(EMPTY_COLORS); // { include, exclude, mode }
  const [boardFilter, setBoardFilter] = useState("all"); // "all", "main" ou "side"
  const [cmcFilter, setCmcFilter] = useState(EMPTY_NUM); // coût de mana : { op, value }
  const [powerFilter, setPowerFilter] = useState(EMPTY_NUM); // force
  const [toughFilter, setToughFilter] = useState(EMPTY_NUM); // endurance
  const [creatureFilter, setCreatureFilter] = useState([]); // types de créature (Elf, Zombie…)
  const [sheet, setSheet] = useState(null); // mobile : "filters" | "filter" | "export" | "versions"
  const [focusFilter, setFocusFilter] = useState(null); // mobile : libellé du filtre ouvert seul (sheet "filter")
  const [selecting, setSelecting] = useState(false); // mode sélection multiple
  const [selection, setSelection] = useState(() => new Set()); // clés `${oracleId}|${board}`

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

  const colorCount = (c) =>
    known.reduce((s, e) => {
      const cols = cardColors(cards[e.oracleId]);
      return s + ((c === "C" ? !cols.length : cols.includes(c)) ? e.qty : 0);
    }, 0);
  const matchesColors = (e) => matchesColorFilter(cards[e.oracleId], colorFilter);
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
  // Types de créature présents dans le deck ; on ignore les choix qui n'y sont plus
  const creatureTypeList = countCreatureTypes(known.map((e) => ({ card: cards[e.oracleId], qty: e.qty })));
  const activeCreatures = creatureFilter.filter((t) => creatureTypeList.some(([x]) => x === t));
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
    matchesBoard(e) && matchesMarkers(e) && matchesTypes(e) && matchesColors(e) && matchesNumbers(e) && matchesCreatureTypes(cards[e.oracleId], activeCreatures) && matchesSearch(cards[e.oracleId], displayCard(e.oracleId).card, query));
  const numFiltering = cmcTarget != null || ptActive;
  const chipFiltering = Boolean(activeFilter.length || activeTypes.length || colorFilterActive(colorFilter) || activeBoard !== "all" || numFiltering || activeCreatures.length);
  const resetFilters = () => {
    setCreatureFilter([]);
    setMarkerFilter([]);
    setTypeFilter([]);
    setColorFilter(EMPTY_COLORS);
    setBoardFilter("all");
    setCmcFilter(EMPTY_NUM);
    setPowerFilter(EMPTY_NUM);
    setToughFilter(EMPTY_NUM);
  };
  const filtering = Boolean(query || chipFiltering);
  // Ordre d'affichage (emplacement, groupe, tri) : sert à naviguer entre les cartes dans la vue agrandie
  const displayed = BOARDS.flatMap(([board]) =>
    groupEntries(visible.filter((e) => e.board === board), cards, sort).flatMap((g) => g.list));
  const openCard = (e) => onOpen(e, displayed.map((x) => `${x.oracleId}|${x.board}`));
  const visibleTotals = { main: sum(visible, "main"), side: sum(visible, "side") };
  const activeCount = [query, activeFilter.length, activeTypes.length, colorFilterActive(colorFilter), activeBoard !== "all", cmcTarget != null, ptActive, activeCreatures.length].filter(Boolean).length;
  const visibleCount = visibleTotals.main + visibleTotals.side;

  /* ----- Sélection multiple ----- */
  const keyOf = (e) => `${e.oracleId}|${e.board}`;
  // Seules les cartes encore dans le deck comptent (une carte supprimée sort de la sélection)
  const selected = known.filter((e) => selection.has(keyOf(e)));
  const toggleSelect = (e) =>
    setSelection((s) => {
      const next = new Set(s);
      if (next.has(keyOf(e))) next.delete(keyOf(e));
      else next.add(keyOf(e));
      return next;
    });
  const stopSelecting = () => { setSelecting(false); setSelection(new Set()); };

  // Échap quitte le mode sélection (sauf si une pop-up est ouverte : elle se ferme d'abord)
  useEffect(() => {
    if (!selecting) return;
    const onKey = (ev) => ev.key === "Escape" && !document.querySelector("dialog[open]") && stopSelecting();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selecting]);

  const selectButton = (
    <button
      type="button"
      className={`ghost select-toggle ${selecting ? "active" : ""}`}
      aria-pressed={selecting}
      onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
      disabled={!known.length}
      title="Sélectionner plusieurs cartes pour leur poser des marqueurs ou les déplacer"
    >
      {selecting ? "Terminer" : "Sélectionner"}
    </button>
  );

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

  // withReset : bouton « Réinitialiser » global en fin de rangée
  const renderFilterChips = (withReset = true) => (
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

        <ColorFilterChip value={colorFilter} onChange={setColorFilter} count={colorCount} />

        <FilterChip
          label="Coût"
          summary={numSummary(cmcFilter)}
          active={cmcTarget != null}
          onReset={() => setCmcFilter(EMPTY_NUM)}
        >
          <NumFilter label="Coût de mana" value={cmcFilter} onChange={setCmcFilter} />
        </FilterChip>

        {creatureTypeList.length > 0 && (
          <CreatureTypeChip available={creatureTypeList} value={activeCreatures} onChange={setCreatureFilter} />
        )}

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

        {withReset && chipFiltering && (
          <button type="button" className="link filter-reset" onClick={resetFilters} title="Retirer tous les filtres">
            Réinitialiser
          </button>
        )}
        </div>
  );

  return (
    <section className="panel deck">
      {mobile ? (
        <div className="deck-head mobile-head">
          {/* Nom du deck, version et nombre de cartes du deck principal (sans la réserve) */}
          <div className="mobile-title">
            <h2 title={deck.activeName}>{deck.activeName}</h2>
            <p className="mobile-subtitle small">
              {deck.activeVersion && (
                <span className="mobile-version" title="Version">
                  {deck.versions.find((v) => v.id === deck.activeVersion)?.name}
                </span>
              )}
              <span className="mobile-count muted" title="Cartes dans le deck principal">
                {totals.main} carte{totals.main > 1 ? "s" : ""}
              </span>
            </p>
          </div>
          <div className="mobile-head-tools">
            <button
              type="button"
              className={`ghost icon ${selecting ? "active" : ""}`}
              aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
              disabled={!known.length}
              aria-label={selecting ? "Terminer la sélection" : "Sélectionner plusieurs cartes"}
              title={selecting ? "Terminer la sélection" : "Sélectionner plusieurs cartes"}
            >
              {selecting ? "Terminer" : "☑"}
            </button>
            <button type="button" className="ghost icon" onClick={() => setSheet("versions")} aria-label="Versions du deck" title="Versions du deck">
              ⋯
            </button>
          </div>
        </div>
      ) : (
      <div className="deck-head">
        {viewSwitch}
        {/* Même titre que sur mobile (nom du deck + version), avec le nombre de cartes */}
        <div className="deck-title">
          <h2 title={deck.activeName}>{deck.activeName}</h2>
          <p className="deck-subtitle small">
            {deck.activeVersion && (
              <span className="mobile-version">{deck.versions.find((v) => v.id === deck.activeVersion)?.name}</span>
            )}
            <span>
              <strong>{totals.main}</strong> carte{totals.main > 1 ? "s" : ""} dans le deck
            </span>
          </p>
        </div>
        <VersionSwitcher deck={deck} />
        {!mobile && (
          <div className="deck-tools">
            {selectButton}
            {sortSelect}
            <button type="button" className="ghost" onClick={copyList} disabled={!known.length}>Copier la liste</button>
            <button type="button" className="ghost danger" onClick={confirmClear} disabled={!known.length}>Vider</button>
          </div>
        )}
      </div>
      )}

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
            <div className="mobile-filter-info small">
              <span className="muted">{visible.length} résultat{visible.length > 1 ? "s" : ""}</span>
              {/* Filtres actifs : un clic pour les modifier, ✕ pour les retirer */}
              <div className="mobile-filter-bar">
                {query && (
                  <span className="chip active bar-chip" style={{ "--chip": "var(--accent)" }}>
                    <button type="button" className="bar-chip-main" onClick={() => setSheet("filters")} title="Modifier la recherche">
                      Recherche
                    </button>
                    <button type="button" className="bar-chip-x" onClick={() => setSearch("")} aria-label="Effacer la recherche">✕</button>
                  </span>
                )}
                <FilterDisplay.Provider value={{ mode: "bar", onPick: (label) => { setFocusFilter(label); setSheet("filter"); } }}>
                  {renderFilterChips(false)}
                </FilterDisplay.Provider>
              </div>
              <button type="button" className="link" onClick={() => { setSearch(""); resetFilters(); }}>Tout afficher</button>
            </div>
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
        {renderFilterChips()}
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
                    <CardTile
                      key={keyOf(e)}
                      entry={e}
                      deck={deck}
                      onOpen={openCard}
                      selecting={selecting}
                      selected={selection.has(keyOf(e))}
                      onSelect={toggleSelect}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      })}
      </div>

      {selecting && (
        <SelectionBar
          deck={deck}
          selected={selected}
          visibleCount={visible.length}
          onSelectAll={() => setSelection(new Set([...selected, ...visible].map(keyOf)))}
          onClear={() => setSelection(new Set())}
          onMoved={(keys) => setSelection(new Set(keys))}
          onClose={stopSelecting}
        />
      )}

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
            {renderFilterChips()}
          </div>
        </Sheet>
      )}

      {sheet === "filter" && focusFilter && (
        <Sheet
          title={focusFilter}
          onClose={() => { setSheet(null); setFocusFilter(null); }}
          footer={
            <button type="button" className="sheet-main" onClick={() => setSheet(null)}>
              Voir {visibleCount} carte{visibleCount > 1 ? "s" : ""}
            </button>
          }
        >
          <FilterDisplay.Provider value={{ mode: "focus", label: focusFilter, onDone: () => setSheet(null) }}>
            {renderFilterChips(false)}
          </FilterDisplay.Provider>
        </Sheet>
      )}

      {sheet === "versions" && (
        <Sheet title="Versions du deck" onClose={() => setSheet(null)}>
          <VersionMenu deck={deck} onDone={() => setSheet(null)} />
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
