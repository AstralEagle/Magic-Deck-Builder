import { useState } from "react";

/** Onglet « Description » : texte libre propre à la carte dans ce deck, lu puis modifié via un bouton. */
export default function Description({ deck, oracleId }) {
  const note = deck.notes[oracleId] || "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note);

  const start = () => { setDraft(note); setEditing(true); };
  const save = () => { deck.setNote(oracleId, draft); setEditing(false); };

  if (editing) {
    return (
      <div className="description">
        <textarea
          rows={7}
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Échap annule l'édition sans fermer la fenêtre
            if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setEditing(false); }
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
          }}
          placeholder="Rôle de la carte dans le deck, combos, quand la jouer…"
          aria-label="Description de la carte"
        />
        <div className="description-actions">
          <span className="hint">Ctrl + Entrée pour enregistrer</span>
          <button type="button" className="ghost" onClick={() => setEditing(false)}>Annuler</button>
          <button type="button" onClick={save}>Enregistrer</button>
        </div>
      </div>
    );
  }

  return (
    <div className="description">
      {note
        ? <p className="description-text">{note}</p>
        : <p className="muted">Aucune description pour cette carte.</p>}
      <div className="description-actions">
        <button type="button" className="ghost" onClick={start}>
          {note ? "✎ Modifier" : "+ Ajouter une description"}
        </button>
      </div>
    </div>
  );
}
