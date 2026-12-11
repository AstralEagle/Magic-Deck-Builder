import { useId, useMemo } from "react";
import { CURVE_MAX, computeLegality, computeStats } from "../lib/stats";
import { localizedName } from "../lib/cards";
import CollapsiblePanel, { Chevron, useStoredToggle } from "./CollapsiblePanel";
import ManaText from "./ManaText";

const pct = (x) => `${Math.round(x * 100)} %`;
const num = (x, digits = 1) => x.toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
const plural = (n, word) => `${n} ${word}${Math.abs(n) > 1 ? "s" : ""}`;

/** Barre horizontale fine (part en %), libellée par le texte à côté, jamais par la couleur seule. */
function Bar({ share, color, title }) {
  return (
    <div className="stat-bar" title={title}>
      <div className="stat-bar-fill" style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%`, background: color }} />
    </div>
  );
}

/** Section de statistique repliable, avec un résumé visible quand elle est fermée. */
function StatSection({ id, title, summary, children }) {
  const [open, setOpen] = useStoredToggle(`stat.${id}`, true);
  const contentId = useId();
  return (
    <section className={`stat-section ${open ? "is-open" : "is-closed"}`}>
      <h3>
        <button
          type="button"
          className="stat-toggle"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((o) => !o)}
        >
          <Chevron />
          <span className="stat-section-title">{title}</span>
          {!open && summary != null && <span className="stat-summary">{summary}</span>}
        </button>
      </h3>
      <div id={contentId} className="stat-content" hidden={!open}>{children}</div>
    </section>
  );
}

function Tile({ value, label }) {
  return (
    <div className="stat-tile">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

const VERDICTS = {
  ok: { icon: "✓", className: "good" },
  low: { icon: "▲", className: "warn" },
  high: { icon: "▼", className: "warn" },
};

const STATUS_LABELS = { not_legal: "non légale", banned: "bannie", restricted: "restreinte (1 max)" };

export default function StatsPanel({ deck }) {
  const { deck: entries, cards, displayCard } = deck;
  const stats = useMemo(() => computeStats(entries, cards), [entries, cards]);
  const legality = useMemo(() => computeLegality(entries, cards), [entries, cards]);
  const advice = stats.landAdvice;

  return (
    <CollapsiblePanel id="stats" title="Statistiques" className="stats">
      {!stats.deckSize ? (
        <p className="muted small">Ajoutez des cartes au deck principal pour voir les statistiques.</p>
      ) : (
        <>
          <p className="hint stats-scope">
            Deck principal uniquement, sauf la légalité qui inclut la réserve.
          </p>

          {/* ---------- Résumé ---------- */}
          <StatSection id="summary" title="Résumé" summary={`${stats.deckSize} cartes`}>
            <div className="stat-tiles two">
              <Tile value={stats.deckSize} label="cartes" />
              <Tile value={stats.lands} label={`terrains (${pct(stats.landShare)})`} />
              <Tile value={num(stats.averageManaValue, 2)} label="coût moyen des sorts (hors terrains)" />
              <Tile value={num(stats.averageManaValueAll, 2)} label="coût moyen du deck (terrains comptés à 0)" />
            </div>
          </StatSection>

          {/* ---------- Courbe de mana ---------- */}
          <StatSection id="curve" title="Courbe de mana (sorts)" summary={`moy. ${num(stats.averageManaValue, 2)}`}>
            {!stats.spells ? (
              <p className="muted small">Aucun sort dans le deck principal.</p>
            ) : (
              <>
                <div className="curve-legend small muted">
                  <span><span className="legend-swatch creature" /> Créatures</span>
                  <span><span className="legend-swatch other" /> Autres sorts</span>
                </div>
                <div className="curve-chart">
                  {stats.curve.map((b) => {
                    const max = Math.max(...stats.curve.map((x) => x.total), 1);
                    const label = b.mv === CURVE_MAX ? `${CURVE_MAX}+` : `${b.mv}`;
                    return (
                      <div key={b.mv} className="curve-col" tabIndex={b.total ? 0 : -1}>
                        <span className="curve-total">{b.total || ""}</span>
                        <div className="curve-track">
                          <div className="curve-stack" style={{ height: `${(b.total / max) * 100}%` }}>
                            {b.others > 0 && <div className="curve-seg other" style={{ flexGrow: b.others }} />}
                            {b.creatures > 0 && <div className="curve-seg creature" style={{ flexGrow: b.creatures }} />}
                          </div>
                        </div>
                        <span className="curve-mv">{label}</span>
                        {b.total > 0 && (
                          <span className="curve-tip" role="tooltip">
                            <strong>Coût {label}</strong>
                            <span>{plural(b.creatures, "créature")}</span>
                            <span>{b.others} autre{b.others > 1 ? "s" : ""} sort{b.others > 1 ? "s" : ""}</span>
                            <span>{pct(b.total / stats.spells)} des sorts</span>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="small muted hand-caption">Coût de mana converti · coût moyen des sorts : {num(stats.averageManaValue, 2)}</p>
              </>
            )}
          </StatSection>

          {/* ---------- Couleurs ---------- */}
          <StatSection id="colors" title="Couleurs : coût et production" summary={`${stats.colors.length} couleur(s)`}>
            {!stats.colors.length ? (
              <p className="muted small">Deck incolore.</p>
            ) : (
              <ul className="color-lines">
                <li className="color-line color-head" aria-hidden="true">
                  <span />
                  <span className="col-label"><span className="legend-swatch solid" /> Coût</span>
                  <span className="col-label"><span className="legend-swatch hatched" /> Production</span>
                </li>
                {stats.colors.map((c) => {
                  const color = `var(--mana-${c.code})`;
                  return (
                    <li key={c.code} className="color-line" tabIndex={0}>
                      <span className="color-name">
                        <ManaText text={`{${c.code}}`} /> {c.label}
                      </span>
                      <span className="color-cell">
                        <Bar share={c.pipShare} color={color} />
                        <span className="row-value">{pct(c.pipShare)}</span>
                      </span>
                      <span className="color-cell">
                        <Bar
                          share={c.sourceShare}
                          color={`repeating-linear-gradient(135deg, ${color} 0 4px, color-mix(in srgb, ${color} 55%, transparent) 4px 7px)`}
                        />
                        <span className="row-value">{pct(c.sourceShare)}</span>
                      </span>
                      {/* Détails affichés au survol / focus */}
                      <span className="color-tip" role="tooltip">
                        <strong>{c.label}</strong>
                        <span>Coût : {num(c.pips)} symbole{c.pips > 1 ? "s" : ""} ({pct(c.pipShare)} des symboles)</span>
                        <span>Production : {plural(c.sources, "source")} dont {plural(c.landSources, "terrain")} ({pct(c.sourceShare)})</span>
                        <span>≥ 1 source en main de départ : {pct(c.inOpeningHand)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </StatSection>

          {/* ---------- Main de départ ---------- */}
          <StatSection
            id="hand"
            title={`Terrains en main de départ (${stats.handSize} cartes)`}
            summary={`${pct(stats.keepableHand)} jouables`}
          >
            <div className="stat-tiles two">
              <Tile value={num(stats.expectedLandsInHand)} label="terrains en moyenne" />
              <Tile value={pct(stats.keepableHand)} label="de mains avec 2 à 4 terrains" />
            </div>
            <div className="hand-chart">
              {stats.landDistribution.map((d) => {
                const max = Math.max(...stats.landDistribution.map((x) => x.probability));
                const keep = d.lands >= 2 && d.lands <= 4;
                return (
                  <div key={d.lands} className={`hand-col ${keep ? "keep" : ""}`} title={`${d.lands} terrain(s) : ${num(d.probability * 100)} %`}>
                    <span className="hand-pct">{d.probability >= 0.005 ? pct(d.probability) : "<1 %"}</span>
                    <div className="hand-bar-track">
                      <div className="hand-bar" style={{ height: `${max ? (d.probability / max) * 100 : 0}%` }} />
                    </div>
                    <span className="hand-k">{d.lands}</span>
                  </div>
                );
              })}
            </div>
            <p className="small muted hand-caption">Nombre de terrains piochés · en couleur : mains de 2 à 4 terrains</p>
          </StatSection>

          {/* ---------- Terrains conseillés ---------- */}
          {advice && (
            <StatSection
              id="lands"
              title="Nombre de terrains conseillé"
              summary={`${advice.current} / ${advice.recommended}`}
            >
              <div className="stat-tiles two">
                <Tile value={advice.current} label="terrains dans le deck" />
                <Tile value={`${advice.min}–${advice.max}`} label={`conseillé (≈ ${advice.recommended})`} />
              </div>
              <p className={`verdict ${VERDICTS[advice.verdict].className}`}>
                <span aria-hidden="true">{VERDICTS[advice.verdict].icon}</span>{" "}
                {advice.verdict === "ok" && "Le nombre de terrains est cohérent avec le coût moyen."}
                {advice.verdict === "low" && `Il manque environ ${plural(-advice.diff, "terrain")}.`}
                {advice.verdict === "high" && `Environ ${plural(advice.diff, "terrain")} de trop.`}
              </p>
              <p className="hint">
                Formule de Frank Karsten
                {advice.formula === "commander" ? " (Commander)" : advice.formula === "scaled" ? ` (60 cartes, ramenée à ${stats.deckSize})` : " (60 cartes)"}
                {" "}basée sur le coût moyen des sorts ({num(stats.averageManaValue, 2)})
                {advice.cheapRamp > 0 && ` et ${plural(advice.cheapRamp, "accélérateur")} de mana coûtant 2 ou moins`}.
              </p>
            </StatSection>
          )}

          {/* ---------- Types ---------- */}
          <StatSection id="types" title="Types de cartes" summary={`${stats.types.length} type(s)`}>
            <ul className="type-stats">
              {stats.types.map((t) => (
                <li key={t.type} className="color-row">
                  <span className="row-label">{t.type}</span>
                  <Bar share={t.share} color="var(--accent)" title={`${t.count} ${t.type.toLowerCase()} (${pct(t.share)})`} />
                  <span className="row-value">{t.count} <span className="muted">({pct(t.share)})</span></span>
                </li>
              ))}
            </ul>
            <p className="hint">Chaque carte compte dans son type principal (une créature-artefact est comptée en créature).</p>
          </StatSection>

          {/* ---------- Légalité ---------- */}
          <StatSection
            id="legality"
            title="Légalité par format"
            summary={`${legality.filter((f) => f.legal).length} format(s) légal(aux)`}
          >
            <ul className="legality">
              {legality.map((f) => (
                <li key={f.format}>
                  {f.legal ? (
                    <div className="legal-row">
                      <span className="legal-badge good"><span aria-hidden="true">✓</span> Légal</span>
                      <strong>{f.label}</strong>
                    </div>
                  ) : (
                    <details>
                      <summary className="legal-row">
                        <span className="legal-badge bad"><span aria-hidden="true">✕</span> Non légal</span>
                        <strong>{f.label}</strong>
                        <span className="muted small">{plural(f.problems.length, "carte")}</span>
                      </summary>
                      <ul className="legal-problems small">
                        {f.problems.map((p) => (
                          <li key={p.oracleId}>
                            {localizedName(displayCard(p.oracleId).card)}{" "}
                            <span className="muted">— {STATUS_LABELS[p.status] || p.status}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
            <p className="hint">Le nombre d'exemplaires (4 max, 1 en Commander) et la taille minimale du deck ne sont pas vérifiés.</p>
          </StatSection>
        </>
      )}
    </CollapsiblePanel>
  );
}
