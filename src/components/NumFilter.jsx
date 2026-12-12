export const OPS = [
  ["=", "="],
  ["<", "<"],
  ["<=", "≤"],
  [">", ">"],
  [">=", "≥"],
];

export const EMPTY_NUM = { op: "=", value: "" };

/** Valeur numérique du filtre, ou null s'il est vide. */
export function numTarget(f) {
  if (f.value === "") return null;
  const n = Number(f.value);
  return Number.isNaN(n) ? null : n;
}

/** Résumé court, ex. "≥ 3". */
export function numSummary(f) {
  return `${OPS.find(([o]) => o === f.op)?.[1] ?? f.op} ${f.value}`;
}

/** Un symbole de comparaison + un chiffre. */
export default function NumFilter({ label, value, onChange }) {
  return (
    <span className="num-filter">
      <span className="small">{label}</span>
      <select
        value={value.op}
        onChange={(e) => onChange({ ...value, op: e.target.value })}
        aria-label={`${label} : comparaison`}
      >
        {OPS.map(([o, sym]) => <option key={o} value={o}>{sym}</option>)}
      </select>
      <input
        type="number"
        inputMode="numeric"
        min="0"
        step="1"
        placeholder="–"
        value={value.value}
        onChange={(e) => onChange({ ...value, value: e.target.value })}
        aria-label={`${label} : valeur`}
      />
    </span>
  );
}
