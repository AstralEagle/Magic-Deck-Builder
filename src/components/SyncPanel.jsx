import { useEffect, useState } from "react";
import { NEW_TOKEN_URL, gistUrl } from "../lib/gist";
import CollapsiblePanel from "./CollapsiblePanel";

function ago(time) {
  if (!time) return "jamais";
  const s = Math.round((Date.now() - time) / 1000);
  if (s < 45) return "à l'instant";
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return new Date(time).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

/**
 * Synchronisation facultative entre appareils via un Gist GitHub privé.
 * Chaque deck peut rester local (cet appareil) ou être mis en ligne.
 */
export default function SyncPanel({ deck }) {
  const { sync, decks, setDeckOnline } = deck;
  const [token, setToken] = useState("");
  const [, tick] = useState(0);

  // Rafraîchit « il y a X min »
  useEffect(() => {
    if (!sync.connected) return;
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [sync.connected]);

  async function connect(e) {
    e.preventDefault();
    if (await sync.connect(token)) setToken("");
  }

  function disconnect() {
    if (confirm("Déconnecter cet appareil ? Les decks restent sur cet appareil et dans le Gist, mais ne sont plus synchronisés ici.")) {
      sync.disconnect();
    }
  }

  const state = sync.error ? "err" : sync.syncing ? "info" : sync.pending ? "info" : "ok";
  const stateText = sync.error
    ? sync.error
    : sync.syncing ? "Synchronisation…"
      : sync.pending ? "Modifications en attente d'envoi…"
        : `Synchronisé ${ago(sync.lastSync)}`;

  return (
    <CollapsiblePanel id="sync" title={`Synchronisation${sync.connected ? " ☁" : ""}`} className="sync-panel">
      {!sync.connected ? (
        <form onSubmit={connect} className="sync-connect">
          <p className="small muted">
            Facultatif : retrouvez vos decks sur plusieurs appareils. Ils sont enregistrés dans un Gist
            privé de votre compte GitHub ; aucun autre serveur n'est utilisé.
          </p>
          <ol className="small sync-steps">
            <li>
              <a href={NEW_TOKEN_URL} target="_blank" rel="noopener noreferrer">Créer un token GitHub</a>{" "}
              avec seulement la case <strong>gist</strong> cochée.
            </li>
            <li>Le coller ci-dessous, puis faire de même sur vos autres appareils (avec le même token).</li>
          </ol>
          <input
            type="password"
            autoComplete="off"
            placeholder="Token GitHub (ghp_…)"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            aria-label="Token GitHub"
          />
          <button type="submit" disabled={!token.trim() || sync.syncing}>
            {sync.syncing ? "Connexion…" : "Connecter"}
          </button>
          {sync.error && <p className="status"><span className="err">{sync.error}</span></p>}
          <p className="small muted">
            Le token reste dans ce navigateur. Les decks déjà présents seront mis en ligne ; vous pourrez
            ensuite garder certains decks en local.
          </p>
        </form>
      ) : (
        <div className="sync-connected">
          <p className="status small"><span className={state}>{stateText}</span></p>
          <p className="small muted">
            Compte <strong>{sync.login}</strong> ·{" "}
            <a href={gistUrl(sync.gistId)} target="_blank" rel="noopener noreferrer">voir le Gist</a>
          </p>
          <div className="sync-buttons">
            <button type="button" className="ghost" onClick={() => sync.syncNow()} disabled={sync.syncing}>
              Synchroniser maintenant
            </button>
            <button type="button" className="ghost danger" onClick={disconnect}>Déconnecter</button>
          </div>

          <h4 className="group-title">Decks</h4>
          <ul className="sync-decks">
            {decks.map((d) => (
              <li key={d.id}>
                <span className="sync-deck-name" title={d.name}>{d.name}</span>
                <div className="segmented" role="group" aria-label={`Stockage de ${d.name}`}>
                  <button
                    type="button"
                    className={!d.online ? "active" : ""}
                    aria-pressed={!d.online}
                    title="Seulement sur cet appareil"
                    onClick={() => d.online && setDeckOnline(d.id, false)}
                  >
                    Local
                  </button>
                  <button
                    type="button"
                    className={d.online ? "active" : ""}
                    aria-pressed={d.online}
                    title="Synchronisé sur tous vos appareils"
                    onClick={() => !d.online && setDeckOnline(d.id, true)}
                  >
                    En ligne
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="small muted">
            Passer un deck en local le retire du Gist : les autres appareils en gardent une copie locale.
          </p>
        </div>
      )}
    </CollapsiblePanel>
  );
}
