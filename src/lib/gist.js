/*
 * Stockage des decks dans un Gist GitHub privé (un simple fichier JSON).
 * Le token (droit « gist » uniquement) est saisi par l'utilisateur et gardé
 * dans le navigateur : il n'apparaît jamais dans le code du site.
 */
const API = "https://api.github.com";
export const GIST_FILE = "magic-deck-builder.json";
const DESCRIPTION = "Magic Deck Builder — sauvegarde des decks (synchronisation)";

async function gh(token, path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Pas de connexion à GitHub.");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const err = new Error(
      res.status === 401 ? "Token invalide ou expiré."
        : res.status === 403 ? "Le token n'a pas le droit « gist » (ou limite d'appels atteinte)."
          : res.status === 404 ? "Gist introuvable (supprimé, ou token sans le droit « gist »)."
            : data?.message || `Erreur GitHub (${res.status})`,
    );
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

/** Vérifie le token ; renvoie le login GitHub. */
export async function checkToken(token) {
  const user = await gh(token, "/user");
  return user.login;
}

/** Cherche un gist existant contenant le fichier de l'app (créé depuis un autre appareil). */
export async function findGist(token) {
  for (let page = 1; page <= 10; page++) {
    const list = await gh(token, `/gists?per_page=100&page=${page}`);
    const found = list.find((g) => g.files?.[GIST_FILE]);
    if (found) return found.id;
    if (list.length < 100) return null;
  }
  return null;
}

/** Crée le gist privé avec ce contenu ; renvoie son id. */
export async function createGist(token, content) {
  const gist = await gh(token, "/gists", {
    method: "POST",
    body: { description: DESCRIPTION, public: false, files: { [GIST_FILE]: { content } } },
  });
  return gist.id;
}

/** Contenu du fichier (texte), ou null s'il n'existe pas dans le gist. */
export async function readGist(token, id) {
  const gist = await gh(token, `/gists/${id}`);
  const file = gist.files?.[GIST_FILE];
  if (!file) return null;
  if (!file.truncated) return file.content;
  const res = await fetch(file.raw_url, { cache: "no-store" }); // gros fichier : contenu complet à part
  return res.text();
}

export async function writeGist(token, id, content) {
  await gh(token, `/gists/${id}`, { method: "PATCH", body: { files: { [GIST_FILE]: { content } } } });
}

export const gistUrl = (id) => `https://gist.github.com/${id}`;
export const NEW_TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=gist&description=Magic%20Deck%20Builder";
