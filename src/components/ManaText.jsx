const SYMBOL_URL = "https://svgs.scryfall.io/card-symbols/";

/** Remplace les symboles {U}, {2}, {T}, {W/U}… par les icônes Scryfall. */
export default function ManaText({ text }) {
  if (!text) return null;
  return text.split(/(\{[^}]+\})/g).map((part, i) => {
    if (!/^\{[^}]+\}$/.test(part)) return part;
    const code = part.slice(1, -1).replace(/\//g, "").toUpperCase();
    return <img key={i} className="mana" src={`${SYMBOL_URL}${code}.svg`} alt={part} title={part} />;
  });
}
