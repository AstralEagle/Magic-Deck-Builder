import { COLORS, cardColors } from "../lib/cards";
import FilterChip from "./FilterChip";
import ManaText from "./ManaText";
import TriChip from "./TriChip";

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

  // Trois états par couleur : ignorée -> cherchée -> exclue -> ignorée.
  // « Incolore » n'a de sens seul qu'en mode « toutes » / « exactement ».
  function cycle(c) {
    if (include.includes(c)) {
      onChange({ ...value, include: include.filter((x) => x !== c), exclude: [...exclude, c] });
    } else if (exclude.includes(c)) {
      onChange({ ...value, exclude: exclude.filter((x) => x !== c) });
    } else {
      let next = [...include, c];
      if (mode !== "any") next = c === "C" ? ["C"] : next.filter((x) => x !== "C");
      onChange({ ...value, include: next });
    }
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

  return (
    <FilterChip
      label="Couleur"
      summary={summary}
      active={colorFilterActive(value)}
      onReset={() => onChange(EMPTY_COLORS)}
    >
      <div className="color-filter">
        <div className="color-row">
          <div className="filter-options">
            {CHOICES.map(([c, label]) => (
              <TriChip key={c} label={label} state={include.includes(c) ? 1 : exclude.includes(c) ? 2 : 0} onClick={() => cycle(c)}>
                <ManaText text={`{${c}}`} />
                {count && <span className="muted">{count(c)}</span>}
              </TriChip>
            ))}
          </div>
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Combinaison des couleurs cherchées">
            {MODES.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
          </select>
        </div>
      </div>
    </FilterChip>
  );
}
