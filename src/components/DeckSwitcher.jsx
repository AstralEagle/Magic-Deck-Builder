/** Choix du deck actif + création / renommage / duplication / suppression. */
export default function DeckSwitcher({ deck }) {
  const { decks, activeId, activeName, switchDeck, createDeck, duplicateDeck, renameDeck, deleteDeck, sync } = deck;

  function create() {
    const name = prompt("Nom du nouveau deck :", "Nouveau deck");
    if (name !== null) createDeck(name);
  }

  function rename() {
    const name = prompt("Nouveau nom du deck :", activeName);
    if (name !== null) renameDeck(activeId, name);
  }

  function duplicate() {
    const name = prompt("Nom de la copie :", `${activeName} (copie)`);
    if (name !== null) duplicateDeck(activeId, name);
  }

  function remove() {
    const last = decks.length === 1;
    const msg = last
      ? `Supprimer « ${activeName} » ? C'est le seul deck : un deck vide le remplacera.`
      : `Supprimer définitivement le deck « ${activeName} » (cartes, réserve, marqueurs et alternatives) ?`;
    if (confirm(msg)) deleteDeck(activeId);
  }

  return (
    <div className="deck-switcher">
      <label htmlFor="deck-select">Deck</label>
      <select id="deck-select" value={activeId} onChange={(e) => switchDeck(e.target.value)}>
        {decks.map((d) => (
          <option key={d.id} value={d.id}>
            {sync.connected && (d.online ? "☁ " : "💻 ")}{d.name} ({d.main}{d.side ? ` + ${d.side}` : ""})
          </option>
        ))}
      </select>
      <button type="button" className="ghost icon" onClick={create} title="Nouveau deck" aria-label="Nouveau deck">+</button>
      <button type="button" className="ghost icon" onClick={rename} title="Renommer le deck" aria-label="Renommer le deck">✎</button>
      <button type="button" className="ghost icon" onClick={duplicate} title="Dupliquer le deck" aria-label="Dupliquer le deck">⧉</button>
      <button type="button" className="ghost icon danger" onClick={remove} title="Supprimer le deck" aria-label="Supprimer le deck">🗑</button>
    </div>
  );
}
