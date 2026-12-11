import { useId, useState } from "react";
import { faceImages, localizedName, matchesSearch, norm } from "../lib/cards";
import { Chevron, useStoredToggle } from "./CollapsiblePanel";

const boardLabel = (boards) =>
  boards.has("main") && boards.has("side") ? "deck + réserve" : boards.has("side") ? "réserve" : "deck";

const MAX_RESULTS = 40;

/** Description en lecture seule : une ligne avec « … », texte complet au survol. */
function NoteText({ note }) {
  if (!note?.trim()) return <p className="muted small alt-note-empty">Sans description.</p>;
  return <p className="alt-note" title={note}>{note}</p>;
}

/**
 * Onglet « Alternatives » d'une carte :
 *  - ses alternatives (liaisons sens unique vers d'autres cartes du deck ou de la réserve),
 *    avec une description optionnelle ;
 *  - en dessous, les cartes dont elle est elle-même l'alternative.
 */
export default function Alternatives({ deck, oracleId, onOpenCard }) {
  const { deck: entries, cards, displayCard, linksFor, addLink, updateLink, removeLink } = deck;
  // to : alternatives de cette carte · from : cartes dont elle est l'alternative
  const { to: links, from: parents } = linksFor(oracleId);

  const [parentsOpen, setParentsOpen] = useStoredToggle("alt.parents", false);
  const parentsId = useId();
  const [editingId, setEditingId] = useState(null); // liaison dont on modifie la description
  const [draft, setDraft] = useState("");
  const startEdit = (l) => { setEditingId(l.id); setDraft(l.note || ""); };
  const saveEdit = (id) => { updateLink(id, { note: draft.trim() }); setEditingId(null); };

  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);

  // Cartes du deck (deck + réserve) regroupées par carte, avec leurs emplacements
  const boardsById = new Map();
  for (const e of entries) {
    if (!cards[e.oracleId]) continue;
    if (!boardsById.has(e.oracleId)) boardsById.set(e.oracleId, new Set());
    boardsById.get(e.oracleId).add(e.board);
  }

  const linked = new Set(links.map((l) => l.other));
  const q = norm(query);
  const candidates = [...boardsById.keys()]
    .filter((id) => id !== oracleId && !linked.has(id))
    .map((id) => ({ id, card: displayCard(id).card, english: cards[id] }))
    .filter((c) => matchesSearch(c.english, c.card, q))
    .sort((a, b) => localizedName(a.card).localeCompare(localizedName(b.card)));
  const selected = selectedId && boardsById.has(selectedId) ? selectedId : null;

  function resetForm() {
    setAdding(false);
    setQuery("");
    setSelectedId(null);
    setNote("");
    setError(null);
  }

  function add(e) {
    e.preventDefault();
    if (!selected) { setError("Choisissez une carte dans la liste."); return; }
    const res = addLink(oracleId, selected, note);
    if (res.ok) resetForm();
    else setError(res.error);
  }

  function open(id) {
    const entry = entries.find((x) => x.oracleId === id && x.board === "main") || entries.find((x) => x.oracleId === id);
    if (entry) onOpenCard(entry);
  }

  return (
    <div className="alternatives">
      <div className="alt-toolbar">
        <span className="muted small">
          {links.length ? `${links.length} alternative${links.length > 1 ? "s" : ""}` : "Aucune alternative"}
        </span>
        <button
          type="button"
          className={adding ? "ghost icon" : "icon"}
          onClick={() => (adding ? resetForm() : setAdding(true))}
          title={adding ? "Annuler" : "Ajouter une alternative"}
          aria-label={adding ? "Annuler l'ajout" : "Ajouter une alternative"}
          aria-expanded={adding}
        >
          {adding ? "✕" : "+"}
        </button>
      </div>

      {adding && (
        <form className="alt-form" onSubmit={add}>
          <input
            type="search"
            autoFocus
            placeholder="Filtrer les cartes du deck (nom anglais ou traduit)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filtrer les cartes"
          />
          <ul className="alt-picker" role="listbox" aria-label="Cartes du deck et de la réserve">
            {candidates.length === 0 && (
              <li className="muted small alt-picker-empty">
                {boardsById.size <= 1 + linked.size
                  ? "Aucune autre carte disponible : ajoutez d'abord la carte au deck ou à la réserve."
                  : "Aucune carte ne correspond."}
              </li>
            )}
            {candidates.slice(0, MAX_RESULTS).map((c) => {
              const name = localizedName(c.card);
              const isSelected = c.id === selected;
              return (
                <li key={c.id} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    className={`alt-option ${isSelected ? "selected" : ""}`}
                    onClick={() => { setSelectedId(c.id); setError(null); }}
                  >
                    <img src={faceImages(c.card, "small")[0]} alt="" loading="lazy" />
                    <span className="alt-option-text">
                      <strong>{name}</strong>
                      {c.card.lang !== "en" && <span className="muted small">{c.english.name}</span>}
                    </span>
                    <span className="muted small">{boardLabel(boardsById.get(c.id))}</span>
                  </button>
                </li>
              );
            })}
            {candidates.length > MAX_RESULTS && (
              <li className="muted small alt-picker-empty">
                … {candidates.length - MAX_RESULTS} autre(s), affinez la recherche.
              </li>
            )}
          </ul>
          <textarea
            rows={2}
            placeholder="Description : pourquoi c'est une alternative (optionnel)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="alt-form-actions">
            {error && <span className="err small">{error}</span>}
            <button type="button" className="ghost" onClick={resetForm}>Annuler</button>
            <button type="submit" disabled={!selected}>Ajouter</button>
          </div>
        </form>
      )}

      <ul className="alt-list">
        {links.map((l) => {
          if (!cards[l.other]) return null;
          const card = displayCard(l.other).card;
          const img = faceImages(card, "small")[0];
          const title = localizedName(card);
          return (
            <li key={l.id} className="alt-item">
              <button type="button" className="alt-thumb" onClick={() => open(l.other)} title={`Afficher ${title}`}>
                {img ? <img src={img} alt={title} loading="lazy" /> : <span className="card-placeholder">{title}</span>}
              </button>
              <div className="alt-body">
                <div className="alt-head">
                  <strong>{title}</strong>
                  <span className="muted small"> · {boardLabel(boardsById.get(l.other) || new Set())}</span>
                  <span className="alt-actions">
                    {editingId !== l.id && (
                      <button
                        type="button"
                        className="ghost icon"
                        onClick={() => startEdit(l)}
                        title="Modifier la description"
                        aria-label={`Modifier la description de l'alternative ${title}`}
                      >
                        ✎
                      </button>
                    )}
                    <button
                      type="button"
                      className="ghost danger icon"
                      onClick={() => removeLink(l.id)}
                      title="Supprimer la liaison"
                      aria-label={`Supprimer la liaison avec ${title}`}
                    >
                      ✕
                    </button>
                  </span>
                </div>
                {editingId === l.id ? (
                  <div className="alt-edit">
                    <textarea
                      rows={3}
                      autoFocus
                      placeholder="Description (optionnelle)"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setEditingId(null); }
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) saveEdit(l.id);
                      }}
                      aria-label={`Description de l'alternative ${title}`}
                    />
                    <div className="alt-form-actions">
                      <button type="button" className="ghost" onClick={() => setEditingId(null)}>Annuler</button>
                      <button type="button" onClick={() => saveEdit(l.id)}>Enregistrer</button>
                    </div>
                  </div>
                ) : (
                  <NoteText note={l.note} />
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Cartes dont celle-ci est l'alternative (description modifiable depuis ces cartes).
          Masquée par défaut, s'ouvre avec le chevron (choix mémorisé). */}
      {parents.length > 0 && (
        <section className={`alt-parents ${parentsOpen ? "is-open" : "is-closed"}`}>
          <h4>
            <button
              type="button"
              className="alt-parents-toggle"
              aria-expanded={parentsOpen}
              aria-controls={parentsId}
              onClick={() => setParentsOpen((o) => !o)}
            >
              <Chevron />
              Alternative de ({parents.length})
            </button>
          </h4>
          <ul className="alt-list" id={parentsId} hidden={!parentsOpen}>
            {parents.map((l) => {
              if (!cards[l.other]) return null;
              const card = displayCard(l.other).card;
              const img = faceImages(card, "small")[0];
              const title = localizedName(card);
              return (
                <li key={l.id} className="alt-item">
                  <button type="button" className="alt-thumb" onClick={() => open(l.other)} title={`Afficher ${title}`}>
                    {img ? <img src={img} alt={title} loading="lazy" /> : <span className="card-placeholder">{title}</span>}
                  </button>
                  <div className="alt-body">
                    <div className="alt-head">
                      <strong>{title}</strong>
                      <span className="muted small"> · {boardLabel(boardsById.get(l.other) || new Set())}</span>
                      <button
                        type="button"
                        className="ghost danger icon alt-remove"
                        onClick={() => removeLink(l.id)}
                        title="Supprimer la liaison"
                        aria-label={`Ne plus être une alternative de ${title}`}
                      >
                        ✕
                      </button>
                    </div>
                    <NoteText note={l.note} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
