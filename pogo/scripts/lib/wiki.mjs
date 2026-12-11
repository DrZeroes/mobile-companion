// pogo/scripts/lib/wiki.mjs - dates de sortie depuis le Pokémon GO Wiki (pokemongo.fandom.com, CC BY-SA).
// Section « Availability » : {{Trivia/Release|July|6|2016|événement|5=Alolan Rattata}},
// {{Trivia/Shiny Release|the same day|5=…}}, Shadow / Dynamax / Gigantamax Release, {{Trivia/Untradable}}, {{Trivia/Unreleased}}.
//
// rel : { released: 'YYYY-MM-DD' | null, event?: string, shiny, shadow, dynamax, gmax: date | null, untradable?: true }
//   null = pas sorti dans Pokémon GO. Date '?' = sorti, date illisible.

export const WIKI = 'https://pokemongo.fandom.com';
export const API = `${WIKI}/api.php`;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const KIND = { Release: 'released', 'Shiny Release': 'shiny', 'Shadow Release': 'shadow', 'Dynamax Release': 'dynamax', 'Gigantamax Release': 'gmax' };
const pad = (n) => String(n).padStart(2, '0');

// Coupe les paramètres d'un modèle sur « | » hors [[liens]] et {{modèles}} imbriqués.
export function splitParams(s) {
  const out = []; let cur = ''; let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const two = s.slice(i, i + 2);
    if (two === '[[' || two === '{{') { depth += 1; cur += two; i += 1; continue; }
    if (two === ']]' || two === '}}') { depth -= 1; cur += two; i += 1; continue; }
    if (s[i] === '|' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += s[i];
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

// [[Page|Texte]] → Texte ; [[Page]] → Page ; modèles retirés.
export const plain = (s) => String(s || '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[^}]*\}\}/g, '').replace(/'''?/g, '').trim();

function toDate(month, day, year) {
  const m = MONTHS.indexOf(String(month).toLowerCase());
  return m >= 0 && /^\d{1,2}$/.test(day) && /^\d{4}$/.test(year) ? `${year}-${pad(m + 1)}-${pad(Number(day))}` : null;
}

// wikitext d'une fiche → { base: rel | null, forms: Map(libellé de forme → rel), untradable, unreleased }.
export function parseAvailability(wikitext) {
  const text = String(wikitext || '');
  const unreleased = /\{\{Trivia\/Unreleased/.test(text);
  const untradable = /\{\{Trivia\/Untradable/.test(text);
  const byLabel = new Map(); // '' = espèce
  let lastDate = null;
  for (const m of text.matchAll(/\{\{Trivia\/(Release|Shiny Release|Shadow Release|Dynamax Release|Gigantamax Release)\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/g)) {
    const params = splitParams(m[2]);
    const named = Object.fromEntries(params.filter((p) => /^\w+=/.test(p)).map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
    const pos = params.filter((p) => !/^\w+=/.test(p));
    const label = plain(named['5'] ?? (/^the same day$/i.test(pos[0]) ? pos[1] : pos[4]) ?? '').trim();
    const rel = byLabel.get(label) || { released: null, shiny: null, shadow: null, dynamax: null, gmax: null };
    const kind = KIND[m[1]];
    let date;
    if (/^the same day$/i.test(pos[0])) date = kind === 'released' ? lastDate : (rel.released || lastDate);
    else date = toDate(pos[0], pos[1], pos[2]);
    date = date || '?';
    if (!rel[kind] || rel[kind] === '?') {
      rel[kind] = date;
      if (kind === 'released' && !/^the same day$/i.test(pos[0]) && pos[3]) rel.event = plain(pos[3]);
    }
    if (date !== '?') lastDate = date;
    byLabel.set(label, rel);
  }
  const base = byLabel.get('') || null;
  byLabel.delete('');
  return { base, forms: byLabel, untradable, unreleased };
}

const ALIAS = { alolan: 'alola', galarian: 'galar', galarien: 'galar', hisuian: 'hisui', paldean: 'paldea', galar: 'galar', alola: 'alola', hisui: 'hisui', paldea: 'paldea' };
const STOP = new Set(['form', 'forme', 'the', 'of', 'style', 'mode']);
const tokens = (s, species) => {
  const sp = new Set(String(species).toLowerCase().split(/[^a-z0-9é♀♂]+/).filter(Boolean));
  return new Set(String(s).toLowerCase().replace(/[()'’.,:]/g, ' ').split(/\s+/).filter(Boolean)
    .map((w) => ALIAS[w] || w).filter((w) => !sp.has(w) && !STOP.has(w)));
};
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

// Libellé de forme du wiki → clé de l'entrée (même jeu de mots, hors nom d'espèce), sinon null.
export function matchForm(label, species, candidates) {
  const want = tokens(label, species);
  if (!want.size) return null;
  const hits = candidates.filter((c) => sameSet(tokens(c.name.en, species), want));
  return hits.length === 1 ? hits[0].key : null;
}

// Pose e.rel sur les entrées (mutation) à partir des fiches wiki : Map(nom anglais de l'espèce → wikitext).
// Formes non retrouvées : la fiche de l'espèce ; costumes : l'espèce, sans obscur / Dynamax / Gigamax.
export function applyReleases(entries, speciesName, pages) {
  const byDex = new Map();
  for (const e of entries) { if (!byDex.has(e.dex)) byDex.set(e.dex, []); byDex.get(e.dex).push(e); }
  let matched = 0;
  for (const [dex, list] of byDex) {
    const name = speciesName.get(dex);
    const text = name && pages.get(name);
    if (!text) continue;
    const a = parseAvailability(text);
    const extra = a.untradable ? { untradable: true } : {};
    const none = { released: null, shiny: null, shadow: null, dynamax: null, gmax: null, ...extra };
    const formRel = new Map();
    for (const [label, rel] of a.forms) {
      const key = matchForm(label, name, list.filter((e) => e.form !== null && e.formKind !== 'costume'));
      if (key && !formRel.has(key)) formRel.set(key, rel);
    }
    // Espèce sans ligne propre (Giratina : seulement ses formes) : la première forme reconnue.
    // « Unreleased » peut ne viser qu'une forme (costume à venir) : seulement si aucune sortie n'est listée.
    const released = (m) => [...m.values()].find((r) => r.released);
    // Sortie listée seulement par forme (Lougaroc, Spinda) : date de la première forme + lignes sans forme (chromatique…).
    const first = released(formRel) || released(a.forms);
    const own = Object.fromEntries(Object.entries(a.base || {}).filter(([, v]) => v));
    const speciesRel = a.base?.released ? a.base : first ? { ...first, ...own, released: first.released } : (a.base || (a.unreleased ? none : null));
    if (!speciesRel) continue;
    matched += 1;
    for (const e of list) {
      let rel;
      if (e.form === null) rel = speciesRel;
      else if (e.formKind === 'costume') rel = speciesRel.released ? { ...speciesRel, shadow: null, dynamax: null, gmax: null } : speciesRel;
      else rel = formRel.get(e.key) || speciesRel;
      e.rel = { ...rel, ...extra };
      if (!e.rel.event) delete e.rel.event;
    }
  }
  return matched;
}
