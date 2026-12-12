/*
 * Format texte du deck (compatible avec les listes Arena / Moxfield classiques) :
 *
 *   4 Lightning Bolt [Optionnel] [Non Possédé]     <- marqueurs entre crochets (optionnels)
 *   2 Counterspell
 *
 *   Sideboard
 *   2 Pyroblast [Optionnel]
 *
 *   Marqueurs                                      <- section optionnelle : nom + couleur
 *   Optionnel #e5484d
 *
 *   Alternatives                                   <- section optionnelle : liaisons
 *   Lightning Bolt => Chain Lightning : description optionnelle   (Chain Lightning est une alternative de Lightning Bolt)
 *
 *   Descriptions                                   <- section optionnelle : description de chaque carte
 *   Lightning Bolt : Ligne 1\nLigne 2             (« \n » = retour à la ligne, « \\ » = barre oblique inverse)
 */

const BOARD_SIDE = /^(sideboard|side|sb|réserve|reserve)\s*:?$/i;
const BOARD_MAIN = /^(deck|main|maindeck|main deck|commander|commandant|companion)\s*:?$/i;
const SECTION_MARKERS = /^(marqueurs|markers)\s*:?$/i;
const SECTION_LINKS = /^alternatives\s*:?$/i;
const SECTION_NOTES = /^(descriptions|notes)\s*:?$/i;

const decodeNote = (text) => text.replace(/\\(\\|n)/g, (_, c) => (c === "n" ? "\n" : "\\"));

const cleanName = (name) => name
  .replace(/\s+\*[A-Z]+\*\s*$/i, "")                     // *F* (foil)
  .replace(/\s+\([A-Za-z0-9]{2,6}\)(\s+[\w-]+)?\s*$/, "") // (SET) 123
  .replace(/\s+\/\s+/g, " // ")                           // Fire / Ice -> Fire // Ice
  .trim();

/**
 * Lit une liste complète : { entries, markers, links }.
 *  - entries : [{ name, qty, board, markerLabels: [] }]
 *  - markers : [{ label, color }]
 *  - links   : [{ a: nom, b: nom, note }]
 *  - notes   : [{ name, text }]
 */
export function parseDeckText(text) {
  const entries = [];
  const markers = [];
  const links = [];
  const notes = [];
  let section = "cards";
  let board = "main";

  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith("//") || (line.startsWith("#") && section !== "markers")) continue;

    if (SECTION_MARKERS.test(line)) { section = "markers"; continue; }
    if (SECTION_LINKS.test(line)) { section = "links"; continue; }
    if (SECTION_NOTES.test(line)) { section = "notes"; continue; }
    if (BOARD_SIDE.test(line)) { section = "cards"; board = "side"; continue; }
    if (BOARD_MAIN.test(line)) { section = "cards"; board = "main"; continue; }

    if (section === "markers") {
      // "Nom du marqueur #rrggbb" (couleur optionnelle)
      const m = line.match(/^(.*?)\s*(#[0-9a-f]{6})?$/i);
      if (m?.[1]) markers.push({ label: m[1].trim(), color: m[2]?.toLowerCase() || null });
      continue;
    }

    if (section === "links") {
      // "Carte A => Carte B : description" (B est une alternative de A ; "<>" accepté aussi)
      const m = line.match(/^(.+?)\s*(?:=>|<>)\s*(.+?)(?:\s+:\s*(.*))?$/);
      if (m) links.push({ a: cleanName(m[1]), b: cleanName(m[2]), note: (m[3] || "").trim() });
      continue;
    }

    if (section === "notes") {
      // "Carte : description"
      const m = line.match(/^(.+?)\s+:\s*(.*)$/);
      if (m && m[2].trim()) notes.push({ name: cleanName(m[1]), text: decodeNote(m[2].trim()) });
      continue;
    }

    let lineBoard = board;
    const sb = line.match(/^SB:\s*(.+)$/i);
    if (sb) { lineBoard = "side"; line = sb[1]; }

    // Marqueurs en fin de ligne : [Optionnel] [Non Possédé]
    const markerLabels = [];
    let tag;
    while ((tag = line.match(/\s*\[([^\]]+)\]\s*$/))) {
      markerLabels.unshift(tag[1].trim());
      line = line.slice(0, tag.index);
    }

    let qty = 1;
    const m = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    if (m) { qty = parseInt(m[1], 10); line = m[2]; }

    line = cleanName(line);
    if (line && qty > 0) entries.push({ name: line, qty, board: lineBoard, markerLabels });
  }
  return { entries, markers, links, notes };
}

/** Uniquement les cartes : [{ name, qty, board, markerLabels }]. */
export function parseList(text) {
  return parseDeckText(text).entries;
}
