/**
 * Versions du deck : toutes utilisent les mêmes cartes (deck + réserve),
 * chacune avec sa propre répartition entre deck principal et réserve.
 */
function useVersionActions(deck) {
  const { versions, activeVersion, createVersion, renameVersion, deleteVersion } = deck;
  const current = versions.find((v) => v.id === activeVersion);

  function create() {
    const name = prompt(
      "Nom de la nouvelle version (elle part de la répartition actuelle) :",
      `Version ${Math.max(versions.length, 1) + 1}`,
    );
    if (name !== null) createVersion(name);
  }

  function rename() {
    const name = prompt("Nouveau nom de la version :", current.name);
    if (name !== null) renameVersion(current.id, name);
  }

  function remove() {
    const msg = versions.length <= 2
      ? `Supprimer la version « ${current.name} » ? Il n'en restera qu'une : le deck redevient simple (les cartes sont conservées).`
      : `Supprimer la version « ${current.name} » ? Les cartes restent dans le deck, seule cette répartition est perdue.`;
    if (confirm(msg)) deleteVersion(current.id);
  }

  return { current, create, rename, remove };
}

/** Bureau : choix de la version + actions (sur mobile : VersionMenu). */
export default function VersionSwitcher({ deck }) {
  const { versions, activeVersion, switchVersion } = deck;
  const { create, rename, remove } = useVersionActions(deck);

  const select = (
    <select id="version-select" value={activeVersion || ""} onChange={(e) => switchVersion(e.target.value)} aria-label="Version du deck">
      {versions.map((v) => (
        <option key={v.id} value={v.id}>{v.name} ({v.main})</option>
      ))}
    </select>
  );

  if (!versions.length) {
    return (
      <button
        type="button"
        className="ghost version-new"
        onClick={create}
        disabled={!deck.deck.length}
        title="Construire une autre version de ce deck avec les mêmes cartes (deck + réserve)"
      >
        + Version
      </button>
    );
  }

  return (
    <div className="version-switcher">
      <label htmlFor="version-select" className="muted small">Version</label>
      {select}
      <button type="button" className="ghost icon" onClick={create} title="Nouvelle version (copie de la répartition actuelle)" aria-label="Nouvelle version">+</button>
      <button type="button" className="ghost icon" onClick={rename} title="Renommer la version" aria-label="Renommer la version">✎</button>
      <button type="button" className="ghost icon danger" onClick={remove} title="Supprimer la version" aria-label="Supprimer la version">🗑</button>
    </div>
  );
}

/** Mobile : versions en liste (choix) + créer / renommer / supprimer. */
export function VersionMenu({ deck, onDone }) {
  const { versions, activeVersion, switchVersion } = deck;
  const { current, create, rename, remove } = useVersionActions(deck);
  const done = (fn) => () => { fn(); onDone?.(); };

  return (
    <div className="version-menu">
      <p className="muted small">
        Les versions utilisent les mêmes cartes (deck + réserve) ; chacune a sa propre répartition entre deck et réserve.
      </p>
      {versions.length > 0 && (
        <div className="menu-list" role="radiogroup" aria-label="Versions">
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={v.id === activeVersion}
              className={`menu-item ${v.id === activeVersion ? "active" : ""}`}
              onClick={done(() => switchVersion(v.id))}
            >
              <span>{v.name}</span>
              <span className="muted small">{v.main} cartes{v.id === activeVersion ? " ✓" : ""}</span>
            </button>
          ))}
        </div>
      )}
      <div className="version-menu-actions">
        <button type="button" onClick={done(create)} disabled={!deck.deck.length}>+ Nouvelle version</button>
        {current && <button type="button" className="ghost" onClick={rename}>Renommer « {current.name} »</button>}
        {current && <button type="button" className="ghost danger" onClick={done(remove)}>Supprimer « {current.name} »</button>}
      </div>
    </div>
  );
}
