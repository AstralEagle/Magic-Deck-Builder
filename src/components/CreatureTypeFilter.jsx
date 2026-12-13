import { useState } from "react";
import { creatureTypes, norm } from "../lib/cards";
import FilterChip from "./FilterChip";

/** Compte les types de créature présents : items = [{ card, qty }] -> [[type, nombre]] triés par nom. */
export function countCreatureTypes(items) {
  const counts = new Map();
  for (const { card, qty } of items) {
    for (const t of creatureTypes(card)) counts.set(t, (counts.get(t) || 0) + qty);
  }
  return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
}

/** Vrai si la carte a au moins un des types choisis (ou si aucun n'est choisi). */
export const matchesCreatureTypes = (card, selected) =>
  !selected.length || creatureTypes(card).some((t) => selected.includes(t));

/**
 * Pastille « Type de créature » : les types présents dans les cartes affichables,
 * avec une recherche quand la liste est longue. Une carte correspond si elle a au moins un type choisi.
 */
export default function CreatureTypeChip({ available, value, onChange }) {
  const [query, setQuery] = useState("");
  const q = norm(query);
  const shown = available.filter(([t]) => value.includes(t) || !q || norm(t).includes(q));
  const toggle = (t) => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);

  return (
    <FilterChip
      label="Type de créature"
      summary={value.length === 1 ? value[0] : value.length}
      active={value.length > 0}
      onReset={() => onChange([])}
    >
      {available.length > 12 && (
        <input
          type="search"
          className="creature-search"
          placeholder="Chercher un type (ex. Elf, Zombie)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Chercher un type de créature"
        />
      )}
      <div className="filter-options creature-types">
        {shown.map(([t, n]) => (
          <button
            key={t}
            type="button"
            className={`chip ${value.includes(t) ? "active" : ""}`}
            style={{ "--chip": "var(--accent)" }}
            aria-pressed={value.includes(t)}
            onClick={() => toggle(t)}
          >
            {t}
            <span className="muted">{n}</span>
          </button>
        ))}
        {!shown.length && <span className="muted small">Aucun type trouvé.</span>}
      </div>
    </FilterChip>
  );
}
