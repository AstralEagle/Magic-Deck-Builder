import { useEffect, useMemo, useRef, useState } from "react";
import { fetchSets, searchAll } from "../lib/scryfall";
import {
  TYPE_ORDER, cardStat, cardTypes, compareNum, faceImages,
  groupEntries, hasImage, isTranslated, localizedName, matchesSearch, norm,
} from "../lib/cards";
import ColorFilterChip, { EMPTY_COLORS, colorFilterActive, matchesColorFilter } from "./ColorFilter";
import CreatureTypeChip, { countCreatureTypes, matchesCreatureTypes } from "./CreatureTypeFilter";
import FilterChip from "./FilterChip";
import NumFilter, { EMPTY_NUM, numSummary, numTarget } from "./NumFilter";
import Sheet from "./Sheet";

// Extensions sans intérêt pour construire un deck
const HIDDEN_SET_TYPES = new Set(["token", "memorabilia", "art_series", "minigame", "promo", "vanguard"]);

const RARITIES = [
  ["common", "Commune"],
  ["uncommon", "Peu commune"],
  ["rare", "Rare"],
  ["mythic", "Mythique"],
];

// Cache des cartes chargées, partagé tant que la page est ouverte : `${set}|${lang}` -> { english, localized }
const setCache = new Map();

async function loadSet(code, lang) {
  const key = `${code}|${lang}`;
  if (setCache.has(key)) return setCache.get(key);
  const english = await searchAll(`e:${code}`, "&unique=cards&order=set");
  const localized = {};
  if (lang !== "en") {
    // Impressions de l'extension dans la langue choisie : on garde la mieux traduite de chaque carte
    const score = (c) => (isTranslated(c) ? 2 : 0) + (hasImage(c) ? 1 : 0);
    for (const c of await searchAll(`e:${code} lang:${lang}`, "&unique=prints")) {
      const prev = localized[c.oracle_id];
      if (!prev || score(c) > score(prev)) localized[c.oracle_id] = c;
    }
  }
  const data = { english, localized };
  setCache.set(key, data);
  return data;
}

/**
 * Vue « Extensions » : toutes les cartes d'une ou plusieurs extensions,
 * par défaut sans celles déjà dans le deck ou la réserve, avec ajout en un clic.
 */
export default function SetExplorer({ deck, onPreview, mobile = false, viewSwitch }) {
  const { deck: entries, lang, addCards, setStatus } = deck;

  const [sets, setSets] = useState(null); // liste des extensions Scryfall
  const [setsError, setSetsError] = useState(null);
  const [selected, setSelected] = useState([]); // codes d'extension
  const [setQuery, setSetQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loaded, setLoaded] = useState({}); // `${code}|${lang}` -> données
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [hideOwned, setHideOwned] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState([]);
  const [colorFilter, setColorFilter] = useState(EMPTY_COLORS);
  const [rarityFilter, setRarityFilter] = useState([]);
  const [cmcFilter, setCmcFilter] = useState(EMPTY_NUM);
  const [powerFilter, setPowerFilter] = useState(EMPTY_NUM);
  const [toughFilter, setToughFilter] = useState(EMPTY_NUM);
  const [creatureFilter, setCreatureFilter] = useState([]); // types de créature
  const [sort, setSort] = useState("set");
  const [sheet, setSheet] = useState(false); // mobile : pop-up des filtres
  const pickerRef = useRef(null);

  /* ----- Liste des extensions ----- */
  useEffect(() => {
    fetchSets()
      .then((all) => setSets(all.filter((s) => !s.digital && s.card_count > 0 && !HIDDEN_SET_TYPES.has(s.set_type))))
      .catch((err) => setSetsError(err.message || "Impossible de charger les extensions."));
  }, []);

  // Ferme la liste de choix au clic à l'extérieur
  useEffect(() => {
    if (!pickerOpen) return;
    const close = (e) => !pickerRef.current?.contains(e.target) && setPickerOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [pickerOpen]);

  const setByCode = useMemo(() => new Map((sets || []).map((s) => [s.code, s])), [sets]);
  const setMatches = useMemo(() => {
    if (!sets) return [];
    const q = norm(setQuery);
    return sets
      .filter((s) => !selected.includes(s.code) && (!q || norm(s.name).includes(q) || s.code.includes(q)))
      .slice(0, 40);
  }, [sets, setQuery, selected]);

  /* ----- Chargement des cartes des extensions choisies ----- */
  useEffect(() => {
    const todo = selected.filter((code) => !loaded[`${code}|${lang}`]);
    if (!todo.length) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all(todo.map((code) => loadSet(code, lang).then((data) => [`${code}|${lang}`, data])))
      .then((res) => !cancelled && setLoaded((prev) => ({ ...prev, ...Object.fromEntries(res) })))
      .catch(() => !cancelled && setError("Impossible de charger les cartes de l'extension."))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [selected, lang, loaded]);

  function addSet(code) {
    setSelected((s) => [...s, code]);
    setSetQuery("");
    setPickerOpen(false);
  }
  const removeSet = (code) => setSelected((s) => s.filter((c) => c !== code));

  /* ----- Cartes : une entrée par carte (oracle id), dans l'ordre des extensions ----- */
  const items = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const code of selected) {
      const data = loaded[`${code}|${lang}`];
      if (!data) continue;
      data.english.forEach((english, index) => {
        if (!english.oracle_id || seen.has(english.oracle_id)) return;
        seen.add(english.oracle_id);
        const localized = data.localized[english.oracle_id] || null;
        out.push({
          oracleId: english.oracle_id,
          qty: 1,
          english,
          localized,
          display: localized || english,
          fallback: lang !== "en" && !localized,
          order: out.length,
          index,
        });
      });
    }
    return out;
  }, [selected, loaded, lang]);

  // Exemplaires déjà présents : oracleId -> { main, side }
  const owned = useMemo(() => {
    const m = new Map();
    for (const e of entries) {
      const o = m.get(e.oracleId) || { main: 0, side: 0 };
      o[e.board] += e.qty;
      m.set(e.oracleId, o);
    }
    return m;
  }, [entries]);

  const ownedCount = items.filter((i) => owned.has(i.oracleId)).length;
  const pool = hideOwned ? items.filter((i) => !owned.has(i.oracleId)) : items;

  /* ----- Filtres (mêmes principes que la vue du deck) ----- */
  const typeCounts = new Map();
  for (const i of pool) for (const t of cardTypes(i.english)) typeCounts.set(t, (typeCounts.get(t) || 0) + 1);
  const poolTypes = TYPE_ORDER.map(([, fr]) => fr).concat("Autres").filter((t) => typeCounts.has(t));
  const activeTypes = typeFilter.filter((t) => typeCounts.has(t));
  const toggle = (setter) => (v) => setter((f) => (f.includes(v) ? f.filter((x) => x !== v) : [...f, v]));

  const cmcTarget = numTarget(cmcFilter);
  const powerTarget = numTarget(powerFilter);
  const toughTarget = numTarget(toughFilter);
  const hasCreatures = typeCounts.has("Créatures");
  const ptActive = hasCreatures && (powerTarget != null || toughTarget != null);
  const creatureTypeList = countCreatureTypes(pool.map((i) => ({ card: i.english, qty: 1 })));
  const activeCreatures = creatureFilter.filter((t) => creatureTypeList.some(([x]) => x === t));
  const query = norm(search);

  const matches = (i) => {
    const c = i.english;
    if (activeTypes.length && !cardTypes(c).some((t) => activeTypes.includes(t))) return false;
    if (!matchesCreatureTypes(c, activeCreatures)) return false;
    if (!matchesColorFilter(c, colorFilter)) return false;
    if (rarityFilter.length && !rarityFilter.includes(c.rarity)) return false;
    if (cmcTarget != null && !compareNum(c.cmc ?? 0, cmcFilter.op, cmcTarget)) return false;
    if (ptActive) {
      if (powerTarget != null && !compareNum(cardStat(c, "power"), powerFilter.op, powerTarget)) return false;
      if (toughTarget != null && !compareNum(cardStat(c, "toughness"), toughFilter.op, toughTarget)) return false;
    }
    return matchesSearch(c, i.display, query);
  };
  const visible = pool.filter(matches);

  const chipFiltering = Boolean(activeTypes.length || colorFilterActive(colorFilter) || rarityFilter.length || cmcTarget != null || ptActive || activeCreatures.length);
  const filtering = Boolean(query || chipFiltering);
  const activeCount = [query, activeTypes.length, colorFilterActive(colorFilter), rarityFilter.length, cmcTarget != null, ptActive, activeCreatures.length].filter(Boolean).length;
  const resetFilters = () => {
    setCreatureFilter([]);
    setTypeFilter([]);
    setColorFilter(EMPTY_COLORS);
    setRarityFilter([]);
    setCmcFilter(EMPTY_NUM);
    setPowerFilter(EMPTY_NUM);
    setToughFilter(EMPTY_NUM);
  };

  /* ----- Groupes ----- */
  const cardsById = Object.fromEntries(visible.map((i) => [i.oracleId, i.english]));
  const groups = sort === "set"
    ? [{ key: "", list: visible }]
    : groupEntries(visible, cardsById, sort);

  function add(items, board) {
    addCards(items.map(({ english, localized }) => ({ english, localized })), board);
    const where = board === "main" ? "au deck" : "en réserve";
    setStatus({
      type: "ok",
      text: items.length === 1
        ? `${localizedName(items[0].display)} ajoutée ${where}.`
        : `${items.length} cartes ajoutées ${where}.`,
    });
  }

  function addAllVisible(board) {
    const where = board === "main" ? "au deck" : "à la réserve";
    if (visible.length && confirm(`Ajouter un exemplaire de chacune des ${visible.length} cartes affichées ${where} ?`)) {
      add(visible, board);
    }
  }

  /* ----- Rendu ----- */
  const setPicker = (
    <div className="set-picker" ref={pickerRef}>
      <input
        type="search"
        placeholder={sets ? "Choisir une extension (nom ou code)" : "Chargement des extensions…"}
        value={setQuery}
        disabled={!sets}
        onChange={(e) => { setSetQuery(e.target.value); setPickerOpen(true); }}
        onFocus={() => setPickerOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && setMatches[0]) { e.preventDefault(); addSet(setMatches[0].code); }
          if (e.key === "Escape") setPickerOpen(false);
        }}
        aria-label="Rechercher une extension"
        aria-expanded={pickerOpen}
      />
      {pickerOpen && sets && (
        <ul className="set-results" role="listbox">
          {!setMatches.length && <li className="muted small set-none">Aucune extension trouvée.</li>}
          {setMatches.map((s) => (
            <li key={s.code} role="option" aria-selected="false">
              <button type="button" onClick={() => addSet(s.code)}>
                <img src={s.icon_svg_uri} alt="" className="set-icon" />
                <span className="set-name">{s.name}</span>
                <span className="muted small">{s.code.toUpperCase()} · {s.released_at?.slice(0, 4)} · {s.card_count}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const selectedChips = selected.length > 0 && (
    <div className="set-chips">
      {selected.map((code) => {
        const s = setByCode.get(code);
        return (
          <span key={code} className="chip active set-chip" style={{ "--chip": "var(--accent)" }}>
            {s && <img src={s.icon_svg_uri} alt="" className="set-icon" />}
            {s?.name || code.toUpperCase()}
            <button type="button" className="ghost icon" onClick={() => removeSet(code)} aria-label={`Retirer ${s?.name || code}`}>✕</button>
          </span>
        );
      })}
    </div>
  );

  const searchInput = (
    <input
      type="search"
      placeholder="Rechercher une carte (nom anglais ou traduit)"
      value={search}
      onChange={(e) => setSearch(e.target.value)}
      aria-label="Rechercher une carte de l'extension"
    />
  );

  const sortSelect = (
    <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier par">
      <option value="set">Ordre de l'extension</option>
      <option value="type">Grouper par type</option>
      <option value="cmc">Grouper par coût</option>
    </select>
  );

  const ownedToggle = (
    <label className="small owned-toggle">
      <input type="checkbox" checked={hideOwned} onChange={(e) => setHideOwned(e.target.checked)} />
      Masquer les cartes du deck et de la réserve{ownedCount > 0 && <span className="muted"> ({ownedCount})</span>}
    </label>
  );

  const filterChips = (
    <div className="filter-chips">
      {poolTypes.length > 1 && (
        <FilterChip
          label="Type"
          summary={activeTypes.length === 1 ? activeTypes[0] : activeTypes.length}
          active={activeTypes.length > 0}
          onReset={() => setTypeFilter([])}
        >
          <div className="filter-options">
            {poolTypes.map((t) => (
              <button key={t} type="button" className={`chip ${activeTypes.includes(t) ? "active" : ""}`}
                style={{ "--chip": "var(--accent)" }} aria-pressed={activeTypes.includes(t)} onClick={() => toggle(setTypeFilter)(t)}>
                {t}<span className="muted">{typeCounts.get(t)}</span>
              </button>
            ))}
          </div>
        </FilterChip>
      )}

      <ColorFilterChip value={colorFilter} onChange={setColorFilter} />

      <FilterChip
        label="Rareté"
        summary={rarityFilter.length === 1 ? RARITIES.find(([r]) => r === rarityFilter[0])?.[1] : rarityFilter.length}
        active={rarityFilter.length > 0}
        onReset={() => setRarityFilter([])}
      >
        <div className="filter-options">
          {RARITIES.map(([r, label]) => (
            <button key={r} type="button" className={`chip ${rarityFilter.includes(r) ? "active" : ""}`}
              style={{ "--chip": "var(--accent)" }} aria-pressed={rarityFilter.includes(r)} onClick={() => toggle(setRarityFilter)(r)}>
              <span className={`rarity-dot ${r}`} />{label}
              <span className="muted">{pool.filter((i) => i.english.rarity === r).length}</span>
            </button>
          ))}
        </div>
      </FilterChip>

      <FilterChip label="Coût" summary={numSummary(cmcFilter)} active={cmcTarget != null} onReset={() => setCmcFilter(EMPTY_NUM)}>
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

      {chipFiltering && (
        <button type="button" className="link filter-reset" onClick={resetFilters} title="Retirer tous les filtres">
          Réinitialiser
        </button>
      )}
    </div>
  );

  const resultCount = (
    <span className="muted small">
      {visible.length} carte{visible.length > 1 ? "s" : ""}
      {hideOwned && ownedCount > 0 && ` (${ownedCount} déjà dans le deck masquée${ownedCount > 1 ? "s" : ""})`}
    </span>
  );

  return (
    <section className="panel deck explorer">
      <div className="deck-head">
        {viewSwitch || <h2>Extensions</h2>}
        {!mobile && items.length > 0 && (
          <div className="deck-tools">
            {sortSelect}
            <button type="button" className="ghost" onClick={() => addAllVisible("side")} disabled={!visible.length}
              title="Ajouter un exemplaire de chaque carte affichée à la réserve">
              Tout en réserve
            </button>
          </div>
        )}
      </div>

      <div className="deck-filters">
        {setsError && <p className="status"><span className="err">{setsError}</span></p>}
        {setPicker}
        {selectedChips}
        {items.length > 0 && (mobile ? (
          <div className="mobile-actions">
            <button type="button" className="ghost" onClick={() => setSheet(true)}>
              Filtres{activeCount + (hideOwned ? 0 : 1) > 0 && <span className="badge">{activeCount + (hideOwned ? 0 : 1)}</span>}
            </button>
            {resultCount}
          </div>
        ) : (
          <>
            <div className="search">
              {searchInput}
              {resultCount}
            </div>
            {ownedToggle}
            {filterChips}
          </>
        ))}
      </div>

      <div className="deck-cards">
        {!selected.length && (
          <p className="empty">
            Choisissez une ou plusieurs extensions pour voir leurs cartes.
            Celles déjà présentes dans le deck ou la réserve sont masquées.
          </p>
        )}
        {loading && <p className="empty">Chargement des cartes…</p>}
        {error && <p className="empty err">{error}</p>}
        {!loading && items.length > 0 && !visible.length && (
          <p className="empty">
            {pool.length ? "Aucune carte ne correspond aux filtres." : "Toutes les cartes de ces extensions sont déjà dans le deck."}
            {filtering && (
              <> <button type="button" className="link" onClick={() => { setSearch(""); resetFilters(); }}>Tout afficher</button></>
            )}
          </p>
        )}

        {groups.map((g) => (
          <div key={g.key || "all"}>
            {g.key && <h4 className="group-title">{g.key} ({g.list.length})</h4>}
            <div className="grid">
              {g.list.map((i) => (
                <ExplorerTile key={i.oracleId} item={i} owned={owned.get(i.oracleId)} onPreview={onPreview} onAdd={add} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {sheet && (
        <Sheet
          title="Rechercher et filtrer"
          onClose={() => setSheet(false)}
          footer={
            <button type="button" className="sheet-main" onClick={() => setSheet(false)}>
              Voir {visible.length} carte{visible.length > 1 ? "s" : ""}
            </button>
          }
        >
          <div className="mobile-filters">
            {searchInput}
            <label className="mobile-sort">
              <span className="muted small">Affichage</span>
              {sortSelect}
            </label>
            {ownedToggle}
            {filterChips}
          </div>
        </Sheet>
      )}
    </section>
  );
}

function ExplorerTile({ item, owned, onPreview, onAdd }) {
  const name = localizedName(item.display);
  const img = faceImages(item.display)[0] || faceImages(item.english)[0];
  return (
    <div className="card">
      <div className="card-media">
        <button type="button" className="card-open" onClick={() => onPreview({ card: item.display, english: item.english })} title={name}>
          {img
            ? <img className="card-img" loading="lazy" src={img} alt={name} />
            : <div className="card-img card-placeholder">{name}</div>}
        </button>
        {owned && (
          <span className="qty owned" title="Déjà dans le deck / la réserve">
            {[owned.main && `${owned.main} deck`, owned.side && `${owned.side} SB`].filter(Boolean).join(" · ")}
          </span>
        )}
        {item.fallback && <span className="fallback" title="Pas d'impression disponible dans cette langue">EN</span>}
        <div className="card-ctrl">
          <button type="button" onClick={() => onAdd([item], "main")} title="Ajouter un exemplaire au deck">+ Deck</button>
          <button type="button" onClick={() => onAdd([item], "side")} title="Ajouter un exemplaire à la réserve">+ SB</button>
        </div>
      </div>
      <div className="card-name" title={name}>{name}</div>
    </div>
  );
}
