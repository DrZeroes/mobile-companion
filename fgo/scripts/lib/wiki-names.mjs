// fgo/scripts/lib/wiki-names.mjs - noms anglais provisoires (Fate/Grand Order Wiki, CC BY-SA) pour les servants et CE
// que le jeu n'a pas encore traduits. Le nom officiel reprend la main dès qu'il existe : on ne touche que
// les noms encore écrits en japonais.
import { API } from './fandom.mjs';

const JAPANESE = /[぀-ヿ㐀-鿿]/;
export const isJapanese = (s) => JAPANESE.test(String(s ?? ''));

const LISTS = {
  servants: { page: (range) => `Sub:Servant List by ID/${range}`, icon: 'S(\\d+)A1Icon' },
  ces: { page: (range) => `Craft Essence List/By ID/${range}`, icon: 'CEIcon(\\d+)' },
};
const ENTITIES = { amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ' };
const decode = (s) => s.replace(/&#(x?)([0-9a-f]+);|&(amp|quot|lt|gt|nbsp);/gi, (_, x, code, name) => (
  name ? ENTITIES[name.toLowerCase()] : String.fromCodePoint(parseInt(code, x ? 16 : 10))));
// « Saika Magoichi (Rider) » : la classe est déjà affichée à côté du nom.
const SUFFIX = / \((?:Saber|Archer|Lancer|Rider|Caster|Assassin|Berserker|Shielder|Ruler|Avenger|Alter Ego|Moon Cancer|Foreigner|Pretender|Beast|Craft Essence|CE)\)$/;

// Page HTML « par numéro » → Map(numéro → nom anglais).
export function parseNames(html, kind) {
  const re = new RegExp(`<a [^>]*title="([^"]+)"[^>]*><img [^>]*alt="${LISTS[kind].icon}"`, 'g');
  const out = new Map();
  for (const [, title, id] of String(html || '').matchAll(re)) {
    const name = decode(title).replace(SUFFIX, '').trim();
    if (name && !isJapanese(name) && !/page does not exist|^File:/.test(name)) out.set(Number(id), name);
  }
  return out;
}

export const rangeOf = (id) => {
  const start = Math.floor((id - 1) / 100) * 100 + 1;
  return `${start}-${start + 99}`;
};

// Noms provisoires des seuls numéros demandés.
export async function fetchWikiNames(kind, ids, { fetchImpl = globalThis.fetch } = {}) {
  const out = new Map();
  for (const range of new Set(ids.map(rangeOf))) {
    const url = `${API}?action=parse&prop=text&format=json&redirects=1&page=${encodeURIComponent(LISTS[kind].page(range))}`;
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} (${range})`);
    const html = (await res.json())?.parse?.text?.['*'];
    if (!html) throw new Error(`page vide (${range})`);
    for (const [id, name] of parseNames(html, kind)) out.set(id, name);
  }
  return out;
}

// Autres noms (nom de combat) sans traduction publiée : romanisation faite à la main.
const ALIASES = { 松永弾正: 'Matsunaga Danjō', キューティ駒: 'Cutie Koma' };

// Remplace les noms japonais ; l'original reste dans nameJP (affiché et cherchable).
export function applyWikiNames(items, names) {
  return items.map((it) => {
    const name = isJapanese(it.name) ? names.get(it.id) : null;
    if (!name) return it;
    const aliases = it.aliases ? { aliases: it.aliases.map((a) => ALIASES[a] ?? a) } : {};
    return { ...it, ...aliases, name, nameJP: it.name };
  });
}
