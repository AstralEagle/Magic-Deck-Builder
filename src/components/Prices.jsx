import { useEffect, useState } from "react";
import { searchAll } from "../lib/scryfall";

// Impressions déjà chargées (oracleId -> cartes), pour ne pas recharger à chaque ouverture
const printsCache = new Map();

const eur = (v) => (v ? `${Number(v).toFixed(2).replace(".", ",")} €` : "—");
const usd = (v) => (v ? `$${Number(v).toFixed(2)}` : "—");

/** Lien Cardmarket sans les paramètres de suivi utm_* (« utm_source » y provoque une erreur). */
function cleanCardmarketUrl(url) {
  try {
    const u = new URL(url);
    [...u.searchParams.keys()].filter((k) => k.startsWith("utm_")).forEach((k) => u.searchParams.delete(k));
    return u.toString();
  } catch {
    return url;
  }
}

const minPrice = (c) => {
  const values = [c.prices?.eur, c.prices?.eur_foil].filter(Boolean).map(Number);
  return values.length ? Math.min(...values) : Infinity;
};

/** Onglet « Prix » : prix de l'impression affichée et de toutes les autres (source Scryfall). */
export default function Prices({ card }) {
  const [prints, setPrints] = useState(() => printsCache.get(card.oracle_id) || null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (printsCache.has(card.oracle_id)) return;
    let alive = true;
    searchAll(`oracleid:${card.oracle_id}`, "&unique=prints&order=eur&dir=asc")
      .then((list) => {
        printsCache.set(card.oracle_id, list);
        if (alive) setPrints(list);
      })
      .catch(() => alive && setError("Impossible de charger les impressions."));
    return () => { alive = false; };
  }, [card.oracle_id]);

  const p = card.prices || {};
  const shop = card.purchase_uris || {};
  const sorted = prints && [...prints].sort((a, b) => minPrice(a) - minPrice(b));
  const cheapest = sorted?.find((c) => minPrice(c) < Infinity);

  return (
    <div className="prices">
      <p className="hint prices-print">
        Impression : <strong>{card.set_name}</strong> ({card.set.toUpperCase()} #{card.collector_number})
      </p>

      <table className="price-table">
        <thead>
          <tr><th /><th>Normal</th><th>Foil</th></tr>
        </thead>
        <tbody>
          <tr><th>Cardmarket</th><td>{eur(p.eur)}</td><td>{eur(p.eur_foil)}</td></tr>
          <tr><th>TCGplayer</th><td>{usd(p.usd)}</td><td>{usd(p.usd_foil)}</td></tr>
        </tbody>
      </table>

      <div className="price-links">
        {shop.cardmarket && <a href={cleanCardmarketUrl(shop.cardmarket)} target="_blank" rel="noreferrer">Acheter sur Cardmarket ↗</a>}
        {shop.tcgplayer && <a href={shop.tcgplayer} target="_blank" rel="noreferrer">TCGplayer ↗</a>}
      </div>

      <h4 className="prices-title">
        Toutes les impressions
        {cheapest && <span className="muted small"> · dès {eur(minPrice(cheapest))} ({cheapest.set.toUpperCase()})</span>}
      </h4>
      {error && <p className="error small">{error}</p>}
      {!sorted && !error && <p className="muted small">Chargement…</p>}
      {sorted && (
        <table className="price-table prints">
          <thead>
            <tr><th>Édition</th><th>€</th><th>€ foil</th><th>$</th></tr>
          </thead>
          <tbody>
            {sorted.map((c) => (
              <tr key={c.id} className={c.id === card.id ? "current" : ""}>
                <th>
                  <a href={c.scryfall_uri} target="_blank" rel="noreferrer" title={`${c.set_name} #${c.collector_number}`}>
                    {c.set_name}
                  </a>
                </th>
                <td>{eur(c.prices?.eur)}</td>
                <td>{eur(c.prices?.eur_foil)}</td>
                <td>{usd(c.prices?.usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="hint">Prix indicatifs fournis par Scryfall, mis à jour une fois par jour.</p>
    </div>
  );
}
