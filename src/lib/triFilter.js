/**
 * Filtres à trois états, pour les listes de choix (types, marqueurs, rareté…) :
 *  - 0 : non sélectionné (le choix ne compte pas) ;
 *  - 1 : sélectionné (la carte doit avoir au moins un des choix sélectionnés) ;
 *  - 2 : retiré (la carte ne doit avoir aucun des choix retirés).
 * Un clic sur une pastille passe à l'état suivant : 0 -> 1 -> 2 -> 0.
 */
export const EMPTY_TRI = { include: [], exclude: [] };

export const triState = (f, v) => (f.include.includes(v) ? 1 : f.exclude.includes(v) ? 2 : 0);

export const triActive = (f) => f.include.length > 0 || f.exclude.length > 0;

/** Passe le choix v à l'état suivant. */
export function cycleTri(f, v) {
  const include = f.include.filter((x) => x !== v);
  const exclude = f.exclude.filter((x) => x !== v);
  const state = triState(f, v);
  if (state === 0) include.push(v);
  else if (state === 1) exclude.push(v);
  return { include, exclude };
}

/** Ne garde que les choix encore proposés. */
export const triKeep = (f, keep) => ({ include: f.include.filter(keep), exclude: f.exclude.filter(keep) });

/** values : les valeurs de la carte (ses types, sa rareté…). */
export function matchesTri(values, f) {
  if (f.exclude.some((v) => values.includes(v))) return false;
  return !f.include.length || f.include.some((v) => values.includes(v));
}

/** Résumé court pour la pastille du filtre : « Créatures », « 2 », « sans Terrains »… */
export function triSummary(f, labelOf = (v) => v) {
  const part = (list) => (list.length === 1 ? labelOf(list[0]) : list.length);
  return [f.include.length > 0 && part(f.include), f.exclude.length > 0 && `sans ${part(f.exclude)}`]
    .filter(Boolean)
    .join(" ");
}
