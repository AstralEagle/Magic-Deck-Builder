import { useEffect, useState } from "react";
import { searchAll } from "../lib/scryfall";
import { faceImages } from "../lib/cards";

// Illustrations déjà chargées (oracleId -> impressions, une par illustration différente)
const artCache = new Map();

/**
 * Onglet « Illustrations » : une impression par illustration différente de la carte
 * (Scryfall, unique=art), de la plus récente à la plus ancienne.
 * Un clic affiche l'illustration en grand dans la vue (onPick), sans rien changer au deck.
 * current : l'impression affichée en grand ; base : celle du deck.
 */
export default function Artworks({ english, current, base, onPick }) {
  const id = english.oracle_id;
  const [arts, setArts] = useState(() => artCache.get(id) || null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (artCache.has(id)) { setArts(artCache.get(id)); return; }
    let alive = true;
    setArts(null);
    setError(null);
    searchAll(`oracleid:${id}`, "&unique=art&order=released&dir=desc&include_extras=true")
      .then((list) => {
        const withImage = list.filter((c) => faceImages(c, "normal").length);
        artCache.set(id, withImage);
        if (alive) setArts(withImage);
      })
      .catch(() => alive && setError("Impossible de charger les illustrations."));
    return () => { alive = false; };
  }, [id]);

  if (error) return <p className="error small">{error}</p>;
  if (!arts) return <p className="muted small">Chargement des illustrations…</p>;
  if (!arts.length) return <p className="muted small">Aucune illustration trouvée.</p>;

  // L'impression du deck est repérée par son illustration (même illustration = même vignette)
  const sameArt = (a, b) => a && b && (a.id === b.id || (a.illustration_id && a.illustration_id === b.illustration_id));
  const artist = (c) => c.artist || c.card_faces?.[0]?.artist;

  return (
    <div className="artworks">
      <p className="hint artworks-hint">
        {arts.length} illustration{arts.length > 1 ? "s" : ""}. Cliquez pour l'afficher en grand
        {current.id !== base.id && (
          <> · <button type="button" className="link" onClick={() => onPick(null)}>revenir à la carte du deck</button></>
        )}
      </p>
      <ul className="artwork-grid">
        {arts.map((c) => {
          const shown = sameArt(c, current);
          const own = sameArt(c, base);
          return (
            <li key={c.id}>
              <button
                type="button"
                className={`artwork ${shown ? "shown" : ""}`}
                aria-pressed={shown}
                onClick={() => onPick(own ? null : c)}
                title={`${c.set_name} (${c.released_at?.slice(0, 4)}) · ${artist(c) || "artiste inconnu"}`}
              >
                <img src={faceImages(c, "normal")[0]} alt={`${c.name}, ${c.set_name}`} loading="lazy" />
                <span className="artwork-meta">
                  <span className="artwork-set">{c.set.toUpperCase()} · {c.released_at?.slice(0, 4)}</span>
                  <span className="artwork-artist">{artist(c)}</span>
                </span>
                {own && <span className="artwork-own">Deck</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
