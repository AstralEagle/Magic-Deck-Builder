import { useEffect, useId, useMemo, useState } from "react";
import { BRACKETS, GC_CATEGORIES, computeBracket } from "../lib/brackets";
import { CURVE_MAX, POWER_MAX, computeCreatures, computeLegality, computePrices, computeStats, turnOdds } from "../lib/stats";
import { localizedName } from "../lib/cards";
import CollapsiblePanel, { Chevron, useStoredToggle } from "./CollapsiblePanel";
import ManaText from "./ManaText";
import { computeRoles } from "../lib/roles";

const pct = (x) => `${Math.round(x * 100)} %`;
const num = (x, digits = 1) => x.toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
const plural = (n, word) => `${n} ${word}${Math.abs(n) > 1 ? "s" : ""}`;
const eur = (x) => `${x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const usd = (x) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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

/** Petit histogramme (nombre de créatures par valeur, la dernière colonne = max et plus). */
function MiniChart({ values, max, caption, unit }) {
  const top = Math.max(...values, 1);
  return (
    <div>
      <div className="hand-chart mini-chart" style={{ gridTemplateColumns: `repeat(${values.length}, 1fr)` }}>
        {values.map((n, i) => {
          const label = i === max ? `${max}+` : `${i}`;
          return (
            <div key={i} className="hand-col keep" title={`${unit} ${label} : ${plural(n, "créature")}`}>
              <span className="hand-pct">{n || ""}</span>
              <div className="hand-bar-track">
                <div className="hand-bar" style={{ height: `${(n / top) * 100}%` }} />
              </div>
              <span className="hand-k">{label}</span>
            </div>
          );
        })}
      </div>
      <p className="small muted hand-caption">{caption}</p>
    </div>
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

/** Réglages du bracket, mémorisés par deck dans le navigateur : { target: 1-5 | null, combo: bool }. */
function useBracketSettings(deckId) {
  const storageKey = `deckMagic.bracket.${deckId}`;
  const read = () => {
    try { return { target: null, combo: false, ...JSON.parse(localStorage.getItem(storageKey)) }; } catch { return { target: null, combo: false }; }
  };
  const [value, setValue] = useState(read);
  useEffect(() => setValue(read()), [storageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (changes) => {
    setValue((v) => {
      const next = { ...v, ...changes };
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  return [value, save];
}

/** Liste de cartes cliquables (ouvre la vue agrandie, navigation dans cette liste). */
function CardLinks({ list, onOpen, nameOf, extra }) {
  const keys = list.map((e) => `${e.oracleId}|${e.board}`);
  return (
    <ul className="role-cards small">
      {list.map((e) => (
        <li key={e.oracleId}>
          <button type="button" className="link" onClick={() => onOpen?.(e, keys)}>{nameOf(e.oracleId)}</button>
          {extra?.(e)}
        </li>
      ))}
    </ul>
  );
}

/** Une ligne de critère : libellé, valeur (limite du bracket visé), cartes concernées dépliables. */
function BracketRow({ label, count, limit, bad, list, onOpen, nameOf, extra, sub = false }) {
  const row = (
    <>
      <span className={`row-label ${sub ? "bracket-sub" : ""}`}>{label}</span>
      <span className={`row-value ${bad ? "bracket-bad" : ""}`}>
        {count}
        {limit != null && <span className="muted"> / {limit}</span>}
      </span>
    </>
  );
  if (!list.length) return <li><div className="stat-row bracket-row">{row}</div></li>;
  return (
    <li>
      <details>
        <summary className="stat-row bracket-row">{row}</summary>
        <CardLinks list={list} onOpen={onOpen} nameOf={nameOf} extra={extra} />
      </details>
    </li>
  );
}

export default function StatsPanel({ deck, onOpen }) {
  const { deck: allEntries, cards, displayCard } = deck;
  // Toutes les stats portent sur le deck principal : la réserve est ignorée
  const entries = useMemo(() => allEntries.filter((e) => e.board === "main"), [allEntries]);
  const stats = useMemo(() => computeStats(entries, cards), [entries, cards]);
  const legality = useMemo(() => computeLegality(entries, cards), [entries, cards]);
  const advice = stats.landAdvice;
  const [onDraw, setOnDraw] = useStoredToggle("stat.onDraw", false);
  const { rows: turns, firstCreature } = useMemo(() => turnOdds(stats, onDraw), [stats, onDraw]);
  const creatures = useMemo(() => computeCreatures(entries, cards), [entries, cards]);
  const prices = useMemo(() => computePrices(entries, cards), [entries, cards]);
  const roles = useMemo(() => computeRoles(entries, cards, deck.roles), [entries, cards, deck.roles]);
  const [bracketSettings, setBracketSettings] = useBracketSettings(deck.activeId);
  const bracket = useMemo(
    () => computeBracket(entries, cards, { declaredCombo: bracketSettings.combo }),
    [entries, cards, bracketSettings.combo]
  );
  const shownName = (oracleId) => localizedName(displayCard(oracleId).card);
  const target = bracketSettings.target;
  const targetIssues = target ? bracket.violations(target) : [];
  const minInfo = BRACKETS[bracket.minimum - 1];
  // 1 et 2 ont les mêmes critères vérifiables : seuls le thème et la puissance voulue les séparent
  const minLabel = bracket.minimum <= 2 ? "1–2" : String(bracket.minimum);
  const minName = bracket.minimum <= 2 ? "Exhibition / Battlecruiser" : minInfo.name;
  const LIMITS = { gc: [0, 0, 3, 6, null], fast: [0, 0, 0, 3, null], mld: [0, 0, 0, 0, null], turns: [1, 1, 1, null, null] };
  const limitOf = (k) => (target ? LIMITS[k][target - 1] : null);

  return (
    <CollapsiblePanel id="stats" title="Statistiques" className="stats">
      {!stats.deckSize ? (
        <p className="muted small">Ajoutez des cartes au deck principal pour voir les statistiques.</p>
      ) : (
        <>
          <p className="hint stats-scope">
            Deck principal uniquement (la réserve n'est pas comptée).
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

          {/* ---------- Bracket Commander ---------- */}
          <StatSection id="bracket" title="Bracket Commander" summary={`${minLabel} · ${minName}`}>
            <div className="bracket-estimate">
              <span className="bracket-number" aria-hidden="true">{minLabel}</span>
              <div>
                <strong>Bracket {minLabel} minimum · {minName}</strong>
                <p className="small muted">
                  {bracket.minimum <= 2
                    ? "Aucun critère restrictif : Exhibition (thème avant tout) ou Battlecruiser selon la puissance voulue."
                    : minInfo.desc}
                </p>
              </div>
            </div>

            <ul className="bracket-criteria">
              <BracketRow
                label="Game Changers"
                count={bracket.gameChangers.length}
                limit={limitOf("gc")}
                bad={limitOf("gc") != null && bracket.gameChangers.length > limitOf("gc")}
                list={bracket.gameChangers.map((g) => g.entry)}
                onOpen={onOpen}
                nameOf={shownName}
                extra={(e) => (
                  <span className="muted"> — {GC_CATEGORIES[bracket.gameChangers.find((g) => g.entry === e).category]}</span>
                )}
              />
              <BracketRow
                label="dont mana rapide"
                sub
                count={bracket.fastMana.length}
                limit={limitOf("fast")}
                bad={limitOf("fast") != null && bracket.fastMana.length > limitOf("fast")}
                list={bracket.fastMana.map((g) => g.entry)}
                onOpen={onOpen}
                nameOf={shownName}
              />
              <BracketRow
                label="Destruction massive de terrains"
                count={bracket.mld.length}
                limit={limitOf("mld")}
                bad={limitOf("mld") != null && bracket.mld.length > limitOf("mld")}
                list={bracket.mld}
                onOpen={onOpen}
                nameOf={shownName}
              />
              <BracketRow
                label="Tours supplémentaires"
                count={bracket.extraTurns.length}
                limit={limitOf("turns")}
                bad={limitOf("turns") != null && bracket.extraTurns.length > limitOf("turns")}
                list={bracket.extraTurns}
                onOpen={onOpen}
                nameOf={shownName}
              />
            </ul>

            <label className="check small bracket-combo">
              <input type="checkbox" checked={bracketSettings.combo} onChange={(e) => setBracketSettings({ combo: e.target.checked })} />
              Le deck contient un combo à deux cartes voulu (interdit jusqu'au bracket 3)
            </label>
            {bracket.comboPieces.length > 0 && !bracketSettings.combo && (
              <p className="hint">
                Pièce{bracket.comboPieces.length > 1 ? "s" : ""} de combo connue{bracket.comboPieces.length > 1 ? "s" : ""} :{" "}
                {bracket.comboPieces.map((g) => shownName(g.entry.oracleId)).join(", ")}. Cochez la case si le deck vise ce combo.
              </p>
            )}

            <div className="bracket-target">
              <span className="small muted">Bracket visé :</span>
              <div className="segmented" role="group" aria-label="Bracket visé">
                {[null, 1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n ?? "none"}
                    type="button"
                    className={target === n ? "active" : ""}
                    aria-pressed={target === n}
                    title={n ? `${n} · ${BRACKETS[n - 1].name}` : "Aucun bracket visé"}
                    onClick={() => setBracketSettings({ target: n })}
                  >
                    {n ?? "—"}
                  </button>
                ))}
              </div>
            </div>
            {target && (
              <p className={`verdict ${targetIssues.length ? "warn" : "good"}`}>
                <span aria-hidden="true">{targetIssues.length ? "▲" : "✓"}</span>{" "}
                {targetIssues.length
                  ? `Au-dessus du bracket ${target} (${BRACKETS[target - 1].name}) : ${targetIssues.join(", ")}.`
                  : `Compatible avec le bracket ${target} (${BRACKETS[target - 1].name}).`}
              </p>
            )}

            <p className="hint">
              Critères officiels du 14 décembre 2026 (version bêta), sur le deck principal. Destruction de terrains et tours
              supplémentaires sont détectés d'après le texte des cartes. Non évalués : la durée de partie visée et les
              combos à deux cartes (à cocher). Le bracket reste une attente à discuter avant la partie.
            </p>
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

          {/* ---------- Tour par tour ---------- */}
          <StatSection
            id="turns"
            title="Tour par tour"
            summary={turns[3] && `T4 : ${pct(turns[3].land)} terrain`}
          >
            <div className="segmented turn-switch" role="group" aria-label="Qui commence">
              {[[false, "Je commence"], [true, "Je pioche"]].map(([draw, label]) => (
                <button key={label} type="button" className={onDraw === draw ? "active" : ""} aria-pressed={onDraw === draw}
                  onClick={() => setOnDraw(draw)}>
                  {label}
                </button>
              ))}
            </div>
            <table className="turn-table">
              <thead>
                <tr>
                  <th scope="col">Tour</th>
                  <th scope="col" title="Cartes en main en moyenne au début du tour">Main</th>
                  <th scope="col" title="Un terrain posé ce tour-ci">Terrain</th>
                  <th scope="col" title="Au moins un sort lancé ce tour-ci">Sort</th>
                  <th scope="col" title="Un terrain et au moins un sort ce tour-ci">Les deux</th>
                  <th scope="col" title="Mana non dépensé en moyenne ce tour-ci">Perdu</th>
                </tr>
              </thead>
              <tbody>
                {turns.map((t) => (
                  <tr key={t.turn}>
                    <th scope="row">{t.turn}</th>
                    <td className="turn-hand">{num(t.hand)}</td>
                    {[t.land, t.spell, t.both].map((p, i) => (
                      <td key={i} style={{ "--p": p }}>
                        <span className="turn-pct">{pct(p)}</span>
                      </td>
                    ))}
                    <td className="turn-hand" title={`${num(t.wasted)} mana non dépensé en moyenne`}>{num(t.wasted)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {firstCreature != null && (
              <p className="turn-first small">
                Première créature : <strong>tour {num(firstCreature)}</strong> en moyenne
                {turns[2] && <span className="muted"> · {pct(turns[2].creature)} des parties au tour 3</span>}
              </p>
            )}
            <p className="hint turn-legend" title="Chaque tour : un terrain si possible, puis les sorts les plus chers que le mana permet. Sans mulligan ni accélération de mana.">
              Chances de jouer ce tour-ci, sur 10 000 parties simulées. Perdu : mana non dépensé.
            </p>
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

          {/* ---------- Rôles ---------- */}
          <StatSection
            id="roles"
            title="Rôles"
            summary={roles.roles.filter((r) => r.count).map((r) => `${r.count} ${r.label.toLowerCase()}`).slice(0, 2).join(" · ")}
          >
            <ul className="role-stats">
              {roles.roles.map((r) => {
                const target = roles.commander ? r.target : null;
                const low = target != null && r.count < target - 1;
                return (
                  <li key={r.id}>
                    <details>
                      <summary className="stat-row">
                        <span className="row-label">{r.label}</span>
                        <Bar share={Math.min(r.count / (target || Math.max(...roles.roles.map((x) => x.count), 1)), 1)} color={low ? "var(--danger)" : "var(--accent)"} />
                        <span className="row-value">
                          {r.count}
                          {target != null && <span className="muted"> / {target}</span>}
                        </span>
                      </summary>
                      {r.cards.length ? (
                        <ul className="role-cards small">
                          {r.cards.map((e) => (
                            <li key={e.oracleId}>
                              <button type="button" className="link" onClick={() => onOpen?.(e, r.cards.map((x) => `${x.oracleId}|${x.board}`))}>
                                {e.qty > 1 && `${e.qty}× `}{localizedName(displayCard(e.oracleId).card)}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted small role-cards">Aucune carte.</p>
                      )}
                    </details>
                  </li>
                );
              })}
            </ul>
            <p className="hint">
              Détection d'après le texte des cartes, corrigeable dans la vue de la carte
              {roles.commander && " · repères pour un deck Commander"}.
            </p>
          </StatSection>

          {/* ---------- Créatures ---------- */}
          <StatSection id="creatures" title="Créatures" summary={plural(creatures.count, "créature")}>
            {!creatures.count ? (
              <p className="muted small">Aucune créature dans le deck principal.</p>
            ) : (
              <>
                <div className="stat-tiles two">
                  <Tile value={creatures.count} label={`créatures (${pct(creatures.count / stats.deckSize)})`} />
                  <Tile value={num(creatures.averageCost, 2)} label="coût moyen" />
                  <Tile value={num(creatures.averagePower)} label="force moyenne" />
                  <Tile value={num(creatures.averageToughness)} label="endurance moyenne" />
                </div>
                <div className="mini-charts">
                  <MiniChart values={creatures.byCost} max={CURVE_MAX} caption="Par coût" unit="Coût" />
                  <MiniChart values={creatures.byPower} max={POWER_MAX} caption="Par force" unit="Force" />
                </div>
                {creatures.keywords.length > 0 && (
                  <ul className="creature-keywords">
                    {creatures.keywords.map((k) => (
                      <li key={k.label} className="stat-row">
                        <span className="row-label">{k.label}</span>
                        <Bar share={k.share} color="var(--accent)" />
                        <span className="row-value">{k.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </StatSection>

          {/* ---------- Prix ---------- */}
          <StatSection id="prices" title="Prix" summary={eur(prices.eur)}>
            <div className="stat-tiles two">
              <Tile value={eur(prices.eur)} label="Cardmarket" />
              <Tile value={usd(prices.usd)} label="TCGplayer" />
            </div>
            {prices.top.length > 0 && (
              <ul className="price-top small">
                {prices.top.map((r) => (
                  <li key={`${r.oracleId}|${r.board}`}>
                    <span className="price-top-name">
                      {r.qty > 1 && <span className="muted">{r.qty}× </span>}
                      {localizedName(displayCard(r.oracleId).card)}
                    </span>
                    <span className="row-value">{eur(r.total)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="hint">
              Impression affichée
              {prices.missing > 0 && ` · ${plural(prices.missing, "carte")} sans prix`}.
            </p>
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
