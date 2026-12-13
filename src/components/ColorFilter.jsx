import { COLORS, cardColors } from "../lib/cards";
import FilterChip from "./FilterChip";
import ManaText from "./ManaText";

const CHOICES = COLORS.concat([["C", "Incolore"]]);

const MODES = [
  ["all", "Toutes ces couleurs"],
  ["any", "Au moins une"],
  ["exact", "Exactement ces couleurs"],
];

/**
 * Filtre de couleur :
 *  - include : couleurs cherchées (WUBRG, ou "C" pour incolore), combinées selon `mode`
 *  - exclude : couleurs que la carte ne doit pas avoir ("C" = exclut les incolores)
 */
export const EMPTY_COLORS = { include: [], exclude: [], mode: "all" };

export const colorFilterActive = (f) => f.include.length > 0 || f.exclude.length > 0;

export function matchesColorFilter(card, f) {
  if (!colorFilterActive(f)) return true;
  const cols = cardColors(card);
  const colorless = cols.length === 0;

  if (f.exclude.includes("C") && colorless) return false;
  if (f.exclude.some((c) => cols.includes(c))) return false;

  if (!f.include.length) return true;
  const wantsColorless = f.include.includes("C");
  const wanted = f.include.filter((c) => c !== "C");
  if (f.mode === "any") return (wantsColorless && colorless) || wanted.some((c) => cols.includes(c));
  if (wantsColorless) return colorless;
  const hasAll = wanted.every((c) => cols.includes(c));
  return f.mode === "exact" ? hasAll && cols.length === wanted.length : hasAll;
}

function Icons({ list, sep }) {
  return list.map((c, i) => (
    <span key={c}>{i > 0 && sep}<ManaText text={`{${c}}`} /></span>
  ));
}

/** Pastille « Couleur » : couleurs cherchées (avec leur mode) et couleurs exclues. count(c) : nombre facultatif. */
export default function ColorFilterChip({ value, onChange, count }) {
  const { include, exclude, mode } = value;

  // Une couleur est soit cherchée, soit exclue. « Incolore » n'a de sens seul qu'en mode « toutes » / « exactement ».
  function toggleInclude(c) {
    let next = include.includes(c) ? include.filter((x) => x !== c) : [...include, c];
    if (!include.includes(c) && mode !== "any") next = c === "C" ? ["C"] : next.filter((x) => x !== "C");
    onChange({ ...value, include: next, exclude: exclude.filter((x) => x !== c) });
  }
  function toggleExclude(c) {
    const next = exclude.includes(c) ? exclude.filter((x) => x !== c) : [...exclude, c];
    onChange({ ...value, exclude: next, include: include.filter((x) => x !== c) });
  }
  function setMode(m) {
    // En quittant « au moins une », on ne garde pas « incolore » mélangé à des couleurs
    const next = m !== "any" && include.includes("C") && include.length > 1 ? include.filter((x) => x !== "C") : include;
    onChange({ ...value, mode: m, include: next });
  }

  const summary = (
    <>
      {include.length > 0 && <Icons list={include} sep={mode === "any" ? "/" : ""} />}
      {include.length > 1 && mode === "exact" && " seul."}
      {exclude.length > 0 && <>{include.length > 0 && " "}sans <Icons list={exclude} sep="" /></>}
    </>
  );

  const chips = (selected, onToggle, kind) => (
    <div className="filter-options">
      {CHOICES.map(([c, label]) => (
        <button
          key={c}
          type="button"
          className={`chip ${selected.includes(c) ? "active" : ""} ${kind === "exclude" ? "chip-exclude" : ""}`}
          style={{ "--chip": kind === "exclude" ? "var(--danger)" : "var(--accent)" }}
          aria-pressed={selected.includes(c)}
          title={kind === "exclude" ? `Sans ${label.toLowerCase()}` : label}
          onClick={() => onToggle(c)}
        >
          <ManaText text={`{${c}}`} />
          {count && kind === "include" && <span className="muted">{count(c)}</span>}
        </button>
      ))}
    </div>
  );

  return (
    <FilterChip
      label="Couleur"
      summary={summary}
      active={colorFilterActive(value)}
      onReset={() => onChange(EMPTY_COLORS)}
    >
      <div className="color-filter">
        <div className="color-row">
          <span className="small">Avec</span>
          {chips(include, toggleInclude, "include")}
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Combinaison des couleurs cherchées">
            {MODES.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
          </select>
        </div>
        <div className="color-row">
          <span className="small">Sans</span>
          {chips(exclude, toggleExclude, "exclude")}
        </div>
      </div>
    </FilterChip>
  );
}
