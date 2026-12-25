const API = "https://api.scryfall.com";
const REQUEST_DELAY = 110; // Scryfall demande ~10 requêtes/s max

// File d'attente : les requêtes partent une par une, espacées de REQUEST_DELAY.
let queue = Promise.resolve();

function apiFetch(url, options = {}) {
  const run = async () => {
    const res = await fetch(url, {
      ...options,
      headers: { Accept: "application/json", ...(options.headers || {}) },
    });
    await new Promise((r) => setTimeout(r, REQUEST_DELAY));
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, body };
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

export async function fetchCollection(identifiers) {
  const found = [];
  const notFound = [];
  for (let i = 0; i < identifiers.length; i += 75) {
    const res = await apiFetch(`${API}/cards/collection`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: identifiers.slice(i, i + 75) }),
    });
    if (!res.ok) throw new Error(res.body?.details || `Erreur Scryfall (${res.status})`);
    found.push(...res.body.data);
    notFound.push(...(res.body.not_found || []));
  }
  return { found, notFound };
}

export async function fetchFuzzy(name) {
  const res = await apiFetch(`${API}/cards/named?fuzzy=${encodeURIComponent(name)}`);
  return res.ok ? res.body : null;
}

export async function searchAll(query, params = "") {
  const out = [];
  let url = `${API}/cards/search?q=${encodeURIComponent(query)}${params}`;
  while (url) {
    const res = await apiFetch(url);
    if (!res.ok) break; // 404 = aucun résultat
    out.push(...res.body.data);
    url = res.body.has_more ? res.body.next_page : null;
  }
  return out;
}

export async function autocomplete(q) {
  const res = await apiFetch(`${API}/cards/autocomplete?q=${encodeURIComponent(q)}`);
  return res.ok ? res.body.data : [];
}

/** Règles officielles (rulings) d'une carte, en anglais : [{ published_at, comment, source }]. */
export async function fetchRulings(cardId) {
  const res = await apiFetch(`${API}/cards/${cardId}/rulings`);
  if (!res.ok) throw new Error(res.body?.details || `Erreur Scryfall (${res.status})`);
  return res.body.data;
}

/** Toutes les extensions Scryfall (les plus récentes d'abord). */
export async function fetchSets() {
  const res = await apiFetch(`${API}/sets`);
  if (!res.ok) throw new Error(res.body?.details || `Erreur Scryfall (${res.status})`);
  return res.body.data;
}
