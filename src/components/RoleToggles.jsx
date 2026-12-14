import { ROLES, detectRoles } from "../lib/roles";

/**
 * Rôles d'une carte dans la vue agrandie : pré-remplis par la détection, un clic les corrige.
 * Revenir à la valeur détectée efface la correction.
 */
export default function RoleToggles({ deck, card, oracleId }) {
  const detected = detectRoles(card);
  const overrides = deck.roles[oracleId] || {};

  return (
    <div className="marker-toggles role-toggles">
      {ROLES.map((r) => {
        const corrected = r.id in overrides;
        const on = corrected ? overrides[r.id] : detected.has(r.id);
        const toggle = () => deck.setRole(oracleId, r.id, !on === detected.has(r.id) ? null : !on);
        return (
          <button
            key={r.id}
            type="button"
            className={`chip ${on ? "active" : ""} ${corrected ? "corrected" : ""}`}
            style={{ "--chip": "var(--accent)" }}
            aria-pressed={on}
            title={corrected ? "Corrigé à la main (cliquer pour revenir à la détection)" : "Détecté automatiquement"}
            onClick={toggle}
          >
            {r.label}
            {corrected && <span aria-hidden="true">✎</span>}
          </button>
        );
      })}
    </div>
  );
}
