import { useEffect, useState } from "react";
import { fetchRulings } from "../lib/scryfall";
import { FORMATS } from "../lib/stats";
import { GC_CATEGORIES, gameChangerCategory } from "../lib/brackets";
import ManaText from "./ManaText";

// Règles déjà chargées (id de carte -> liste), pour ne pas recharger à chaque ouverture
const rulingsCache = new Map();

const LEGALITY = {
  legal: ["Légal", "ok"],
  restricted: ["Restreint", "warn"],
  banned: ["Banni", "bad"],
  not_legal: ["Non légal", "off"],
};

const RARITY = { common: "Commune", uncommon: "Peu commune", rare: "Rare", mythic: "Mythique", special: "Spéciale", bonus: "Bonus" };

const frDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

/**
 * Carte « Game Changer » en Commander : liste officielle du 14 décembre 2026 (lib/brackets),
 * plus fiable que le champ game_changer des cartes gardées en cache dans le navigateur.
 */
export const isGameChanger = (card) => Boolean(gameChangerCategory(card));

/**
 * Onglet « Infos » : statut Commander (Game Changer, rang EDHREC), légalités par format,
 * informations d'impression et règles officielles (rulings, en anglais).
 * english : la carte en anglais (données complètes) ; card : la carte affichée (langue, impression).
 */
export default function CardInfo({ card, english }) {
  const [rulings, setRulings] = useState(() => rulingsCache.get(english.id) || null);
  const [rulingsError, setRulingsError] = useState(null);

  useEffect(() => {
    if (rulingsCache.has(english.id)) { setRulings(rulingsCache.get(english.id)); return; }
    let alive = true;
    setRulings(null);
    setRulingsError(null);
    fetchRulings(english.id)
      .then((list) => {
        rulingsCache.set(english.id, list);
        if (alive) setRulings(list);
      })
      .catch(() => alive && setRulingsError("Impossible de charger les règles."));
    return () => { alive = false; };
  }, [english.id]);

  const legal = english.legalities || {};
  const identity = english.color_identity || [];
  const flavor = card.flavor_text || card.card_faces?.map((f) => f.flavor_text).filter(Boolean).join("\n\n");
  const artist = card.artist || card.card_faces?.[0]?.artist;
  const links = english.related_uris || {};
  const gcCategory = gameChangerCategory(english);

  return (
    <div className="card-info">
      <section>
        <h4 className="group-title">Commander</h4>
        <dl className="info-list">
          <dt>Game Changer</dt>
          <dd>
            {gcCategory ? (
              <><span className="info-badge gc">Oui</span> <span className="muted small">{GC_CATEGORIES[gcCategory]}</span></>
            ) : (
              "Non"
            )}
          </dd>
          <dt>Identité couleur</dt>
          <dd>{identity.length ? <ManaText text={identity.map((c) => `{${c}}`).join("")} /> : <ManaText text="{C}" />}</dd>
          {english.edhrec_rank != null && (
            <>
              <dt>Popularité EDHREC</dt>
              <dd>
                n° {english.edhrec_rank.toLocaleString("fr-FR")}
                <span className="muted small"> (plus petit = plus joué)</span>
              </dd>
            </>
          )}
          {english.reserved && (
            <>
              <dt>Liste réservée</dt>
              <dd><span className="info-badge warn" title="Wizards s'est engagé à ne jamais la réimprimer">Oui</span></dd>
            </>
          )}
        </dl>
      </section>

      <section>
        <h4 className="group-title">Légalités</h4>
        <ul className="legality-list">
          {FORMATS.map(([f, label]) => {
            const [text, tone] = LEGALITY[legal[f]] || LEGALITY.not_legal;
            return (
              <li key={f} className={`legality ${tone}`}>
                <span>{label}</span>
                <span className="legality-status">{text}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h4 className="group-title">Impression</h4>
        <dl className="info-list">
          <dt>Édition</dt>
          <dd>{card.set_name} <span className="muted">({card.set.toUpperCase()} #{card.collector_number})</span></dd>
          {card.rarity && (<><dt>Rareté</dt><dd><span className={`rarity-dot ${card.rarity}`} /> {RARITY[card.rarity] || card.rarity}</dd></>)}
          {card.released_at && (<><dt>Sortie</dt><dd>{frDate(card.released_at)}</dd></>)}
          {artist && (<><dt>Illustration</dt><dd>{artist}</dd></>)}
          {english.keywords?.length > 0 && (<><dt>Mots-clés</dt><dd>{english.keywords.join(", ")}</dd></>)}
          {english.produced_mana?.length > 0 && (
            <><dt>Produit</dt><dd><ManaText text={english.produced_mana.map((c) => `{${c}}`).join("")} /></dd></>
          )}
        </dl>
        {flavor && <p className="flavor">{flavor}</p>}
      </section>

      <section>
        <h4 className="group-title">Règles officielles{rulings?.length ? ` (${rulings.length})` : ""}</h4>
        {rulingsError && <p className="error small">{rulingsError}</p>}
        {!rulings && !rulingsError && <p className="muted small">Chargement…</p>}
        {rulings && !rulings.length && <p className="muted small">Aucune précision de règle pour cette carte.</p>}
        {rulings?.length > 0 && (
          <ul className="rulings">
            {rulings.map((r, i) => (
              <li key={i}>
                <span className="muted small">{frDate(r.published_at)}</span>
                <p><ManaText text={r.comment} /></p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="price-links">
        {links.edhrec && <a href={links.edhrec} target="_blank" rel="noreferrer">EDHREC ↗</a>}
        {links.gatherer && <a href={links.gatherer} target="_blank" rel="noreferrer">Gatherer ↗</a>}
        <a href={english.scryfall_uri} target="_blank" rel="noreferrer">Scryfall ↗</a>
      </div>
    </div>
  );
}
