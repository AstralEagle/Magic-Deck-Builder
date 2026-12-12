import { useEffect, useMemo, useState } from "react";
import CollapsiblePanel from "./CollapsiblePanel";
import { fetchCollection } from "../lib/scryfall";
import { faceImages, isTranslated, localizedName } from "../lib/cards";
import { fetchLocalized } from "../hooks/useDeck";

// Cache des jetons Scryfall (id -> carte), partagé entre les decks.
const tokenCache = new Map();
// Jetons traduits (`oracleId|lang` -> carte ou null si aucune impression dans la langue)
const localizedCache = new Map();

/** Liens « jeton / emblème » d'une carte (all_parts de Scryfall), sans la carte elle-même. */
function tokenParts(card) {
  return (card?.all_parts || []).filter(
    (p) => p.id !== card.id &&
      (p.component === "token" || (p.component === "combo_piece" && /Emblem/i.test(p.type_line || "")))
  );
}

function stats(token) {
  if (token.power != null) return `${token.power}/${token.toughness}`;
  if (token.loyalty != null) return `Loyauté ${token.loyalty}`;
  return "";
}

export default function TokensPanel({ deck, onOpen, onOpenToken }) {
  const { deck: entries, cards, displayCard, lang } = deck;
  const [withSide, setWithSide] = useState(false);
  const [, setVersion] = useState(0); // force le rendu après chargement du cache
  const [error, setError] = useState(null);

  // id de jeton -> cartes du deck qui le créent
  const parts = useMemo(() => {
    const map = new Map();
    for (const e of entries) {
      if (e.board === "side" && !withSide) continue;
      for (const p of tokenParts(cards[e.oracleId])) {
        if (!map.has(p.id)) map.set(p.id, { part: p, sources: new Map() });
        map.get(p.id).sources.set(e.oracleId, e);
      }
    }
    return map;
  }, [entries, cards, withSide]);

  // Charge les jetons pas encore en cache
  const missing = [...parts.keys()].filter((id) => !tokenCache.has(id));
  const missingKey = missing.join(",");
  useEffect(() => {
    if (!missingKey) return;
    let alive = true;
    fetchCollection(missingKey.split(",").map((id) => ({ id })))
      .then(({ found }) => {
        found.forEach((t) => tokenCache.set(t.id, t));
        if (alive) setVersion((v) => v + 1);
      })
      .catch((err) => alive && setError(err.message));
    return () => { alive = false; };
  }, [missingKey]);

  // Regroupe les impressions d'un même jeton (même oracle_id)
  const tokens = useMemo(() => {
    const groups = new Map();
    for (const { part, sources } of parts.values()) {
      const card = tokenCache.get(part.id);
      const key = card?.oracle_id || `${part.name}|${part.type_line}`;
      if (!groups.has(key)) groups.set(key, { key, card, part, sources: new Map() });
      const g = groups.get(key);
      if (!g.card && card) g.card = card;
      sources.forEach((e, id) => g.sources.set(id, e));
    }
    return [...groups.values()];
    // missingKey : recalcul quand le cache se remplit
  }, [parts, missingKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Charge les versions traduites des jetons
  const toTranslate = lang === "en" ? [] : [...new Set(
    tokens.map((t) => t.card?.oracle_id).filter((id) => id && !localizedCache.has(`${id}|${lang}`))
  )];
  const translateKey = toTranslate.join(",");
  const [translating, setTranslating] = useState(false);
  useEffect(() => {
    if (!translateKey) return;
    let alive = true;
    setTranslating(true);
    const ids = translateKey.split(",");
    fetchLocalized(ids, lang, "&include_extras=true")
      .then((found) => {
        ids.forEach((id) => localizedCache.set(`${id}|${lang}`, found[`${id}|${lang}`] || null));
      })
      .catch(() => ids.forEach((id) => localizedCache.set(`${id}|${lang}`, null)))
      .finally(() => {
        if (!alive) return;
        setTranslating(false);
        setVersion((v) => v + 1);
      });
    return () => { alive = false; };
  }, [translateKey, lang]);

  const scryfallDone = (t) => localizedCache.has(`${t.card.oracle_id}|${lang}`);
  const scryfallName = (t) => {
    const loc = localizedCache.get(`${t.card.oracle_id}|${lang}`);
    return loc && isTranslated(loc) ? localizedName(loc) : null;
  };

  /** Jeton dans la langue choisie (repli sur l'anglais). */
  const shown = (t) => (t.card && lang !== "en" && localizedCache.get(`${t.card.oracle_id}|${lang}`)) || t.card;
  const tokenName = (t) => {
    if (!t.card || lang === "en") return t.card ? localizedName(t.card) : t.part.name;
    return scryfallName(t) || t.card.name;
  };
  const isEnglishFallback = (t) =>
    lang !== "en" && t.card && scryfallDone(t) && tokenName(t) === t.card.name;
  const sorted = [...tokens].sort((a, b) => tokenName(a).localeCompare(tokenName(b)));

  const sourceName = (id) => {
    const c = displayCard(id).card;
    return c ? localizedName(c) : "…";
  };

  return (
    <CollapsiblePanel id="tokens" title={`Jetons${tokens.length ? ` (${tokens.length})` : ""}`} className="tokens">
      <label className="check small">
        <input type="checkbox" checked={withSide} onChange={(e) => setWithSide(e.target.checked)} />
        Inclure la réserve
      </label>

      {error && <p className="error small">{error}</p>}
      {translating && <p className="muted small">Traduction des jetons…</p>}

      {!tokens.length ? (
        <p className="muted small">Aucun jeton ni emblème créé par les cartes du deck.</p>
      ) : (
        <ul className="token-list">
          {sorted.map((t) => {
            const { key, part, sources } = t;
            const card = shown(t);
            const img = card && faceImages(card, "small")[0];
            const big = card && faceImages(card, "large")[0];
            return (
              <li key={key} className="token">
                <button
                  type="button"
                  className="token-thumb"
                  disabled={!t.card}
                  onClick={() => onOpenToken({ card, english: t.card })}
                  title="Voir le jeton"
                >
                  {img ? <img src={img} alt={tokenName(t)} loading="lazy" /> : <span className="token-ph" />}
                  {big && <img className="token-zoom" src={big} alt="" loading="lazy" />}
                </button>
                <div className="token-info">
                  <div className="token-name">
                    <button type="button" className="token-open" disabled={!t.card} onClick={() => onOpenToken({ card, english: t.card })}>
                      <strong>{tokenName(t)}</strong>
                    </button>
                    {isEnglishFallback(t) && (
                      <span className="muted" title="Aucune version de ce jeton dans cette langue"> (EN)</span>
                    )}
                    {card && stats(card) && <span className="muted"> · {stats(card)}</span>}
                  </div>
                  <div className="muted small token-type">{card?.printed_type_line || card?.type_line || part.type_line}</div>
                  <div className="small token-sources">
                    {[...sources.values()].map((e, i) => (
                      <span key={e.oracleId}>
                        {i > 0 && ", "}
                        <button type="button" className="link" onClick={() => onOpen(e)}>
                          {sourceName(e.oracleId)}
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </CollapsiblePanel>
  );
}
