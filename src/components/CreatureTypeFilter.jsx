import { useState } from "react";
import { creatureTypes, norm } from "../lib/cards";
import { EMPTY_TRI, cycleTri, matchesTri, triActive, triState, triSummary } from "../lib/triFilter";
import FilterChip from "./FilterChip";
import TriChip from "./TriChip";

/** Compte les types de créature présents : items = [{ card, qty }] -> [[type, nombre]] triés par nom. */
export function countCreatureTypes(items) {
  const counts = new Map();
  for (const { card, qty } of items) {
    for (const t of creatureTypes(card)) counts.set(t, (counts.get(t) || 0) + qty);
  }
  return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
}

/** Vrai si la carte a au moins un des types sélectionnés et aucun des types retirés. */
export const matchesCreatureTypes = (card, f) => !triActive(f) || matchesTri(creatureTypes(card), f);

/**
 * Pastille « Type de créature » : les types présents dans les cartes affichables,
 * avec une recherche quand la liste est longue. Chaque type a trois états (voir lib/triFilter).
 */
export default function CreatureTypeChip({ available, value, onChange }) {
  const [query, setQuery] = useState("");
  const q = norm(query);
  const shown = available.filter(([t]) => triState(value, t) || !q || norm(t).includes(q));

  return (
    <FilterChip
      label="Type de créature"
      summary={triSummary(value)}
      active={triActive(value)}
      onReset={() => onChange(EMPTY_TRI)}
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
          <TriChip key={t} label={t} state={triState(value, t)} onClick={() => onChange(cycleTri(value, t))}>
            {t}
            <span className="muted">{n}</span>
          </TriChip>
        ))}
        {!shown.length && <span className="muted small">Aucun type trouvé.</span>}
      </div>
    </FilterChip>
  );
}
