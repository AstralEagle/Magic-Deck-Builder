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

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Planche d'impression : images à la taille réelle d'une carte (63 × 88 mm), 9 par page A4.
 * Ouverte dans une nouvelle fenêtre ; l'impression se lance une fois les images chargées
 * (« Enregistrer en PDF » dans la boîte d'impression pour exporter).
 */
function printSheet(images, title) {
  const win = window.open("", "_blank");
  if (!win) return false;
  const pages = [];
  for (let i = 0; i < images.length; i += 9) pages.push(images.slice(i, i + 9));
  win.document.write(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 8mm; }
  body { margin: 0; font-family: system-ui, sans-serif; background: #ddd; }
  .bar { position: sticky; top: 0; display: flex; gap: 12px; align-items: center; padding: 10px 14px; background: #222; color: #eee; font-size: 14px; }
  .bar button { font: inherit; padding: 6px 14px; cursor: pointer; }
  .page { display: grid; grid-template-columns: repeat(3, 63mm); grid-auto-rows: 88mm; gap: 1mm; justify-content: center; align-content: start; width: 194mm; margin: 10mm auto; padding: 0; background: #fff; break-after: page; }
  .page:last-child { break-after: auto; }
  .page img { width: 63mm; height: 88mm; object-fit: cover; display: block; border-radius: 3mm; }
  @media print {
    body { background: none; }
    .bar { display: none; }
    .page { margin: 0 auto; }
  }
</style></head><body>
<div class="bar">${images.length} jeton${images.length > 1 ? "s" : ""} · taille réelle (63 × 88 mm), 9 par page A4 <button onclick="print()">Imprimer / PDF</button></div>
${pages.map((p) => `<div class="page">${p.map(({ src, alt }) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}">`).join("")}</div>`).join("\n")}
<script>window.addEventListener("load", () => setTimeout(() => print(), 300));</script>
</body></html>`);
  win.document.close();
  return true;
}

function stats(token) {
  if (token.power != null) return `${token.power}/${token.toughness}`;
  if (token.loyalty != null) return `Loyauté ${token.loyalty}`;
  return "";
}

export default function TokensPanel({ deck, onOpen, onOpenToken }) {
  const { deck: entries, cards, displayCard, lang, activeName, setStatus } = deck;
  const [withSide, setWithSide] = useState(false);
  const [exporting, setExporting] = useState(false); // zone « Imprimer / exporter » ouverte
  const [copies, setCopies] = useState({}); // clé du jeton -> nombre d'exemplaires (1 par défaut)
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

  /* ----- Impression / export ----- */
  const copiesOf = (t) => copies[t.key] ?? 1;
  const setCopiesOf = (t, n) => setCopies((c) => ({ ...c, [t.key]: Math.max(0, Math.min(99, n || 0)) }));
  const printable = sorted.filter((t) => t.card && copiesOf(t) > 0);
  const totalCopies = printable.reduce((s, t) => s + copiesOf(t), 0);

  function print() {
    // Chaque face d'un jeton recto verso est imprimée comme une carte
    const images = printable.flatMap((t) => {
      const faces = faceImages(shown(t), "png").filter(Boolean);
      return Array.from({ length: copiesOf(t) }, () => faces.map((src) => ({ src, alt: tokenName(t) }))).flat();
    });
    if (!printSheet(images, `Jetons - ${activeName || "deck"}`)) {
      setStatus?.({ type: "err", text: "Fenêtre bloquée : autorisez les pop-ups pour imprimer les jetons." });
    }
  }

  async function copyList() {
    // Noms anglais : la liste est réimportable dans les autres sites (Moxfield, Archidekt…)
    const text = printable.map((t) => `${copiesOf(t)} ${t.card.name}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setStatus?.({ type: "ok", text: `Liste de ${printable.length} jeton${printable.length > 1 ? "s" : ""} copiée.` });
    } catch {
      setStatus?.({ type: "err", text: "Copie impossible dans ce navigateur." });
    }
  }

  return (
    <CollapsiblePanel id="tokens" title={`Jetons${tokens.length ? ` (${tokens.length})` : ""}`} className="tokens">
      <div className="tokens-head">
        <label className="check small">
          <input type="checkbox" checked={withSide} onChange={(e) => setWithSide(e.target.checked)} />
          Inclure la réserve
        </label>
        {tokens.length > 0 && (
          <button type="button" className={`ghost ${exporting ? "active" : ""}`} aria-pressed={exporting} onClick={() => setExporting((x) => !x)}>
            {exporting ? "Fermer" : "Imprimer / exporter"}
          </button>
        )}
      </div>

      {exporting && tokens.length > 0 && (
        <div className="tokens-export">
          <p className="hint">
            Choisissez le nombre d'exemplaires de chaque jeton (0 pour l'ignorer). L'impression se fait
            à la taille réelle des cartes, 9 par page A4 ; choisissez « Enregistrer en PDF » comme
            imprimante pour obtenir un fichier.
          </p>
          <div className="export-actions">
            <button type="button" onClick={print} disabled={!totalCopies}>Imprimer ({totalCopies})</button>
            <button type="button" className="ghost" onClick={copyList} disabled={!totalCopies}>Copier la liste</button>
          </div>
        </div>
      )}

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
                {exporting && (
                  <div className="token-copies" role="group" aria-label={`Exemplaires de ${tokenName(t)} à imprimer`} title="Exemplaires à imprimer">
                    <button type="button" className="ghost" disabled={!t.card || copiesOf(t) <= 0}
                      onClick={() => setCopiesOf(t, copiesOf(t) - 1)} aria-label="Un de moins">−</button>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={copiesOf(t)}
                      disabled={!t.card}
                      onChange={(ev) => setCopiesOf(t, parseInt(ev.target.value.replace(/\D/g, ""), 10))}
                      onFocus={(ev) => ev.target.select()}
                      aria-label="Nombre d'exemplaires"
                    />
                    <button type="button" className="ghost" disabled={!t.card || copiesOf(t) >= 99}
                      onClick={() => setCopiesOf(t, copiesOf(t) + 1)} aria-label="Un de plus">+</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </CollapsiblePanel>
  );
}
