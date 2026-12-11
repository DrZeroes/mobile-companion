// pogo/js/collection.mjs - collection Pokémon GO : drapeaux cochés par entrée du Pokédex. Pur, immuable.
// { version: 1, updated, dex: { '6': { caught: true, shiny: true }, '19-ALOLA': { caught: true } }, wanted: { '25': true } }
// Règles : cocher un drapeau (Doublon compris) coche aussi « Attrapé » ; décocher « Attrapé » retire tout ; entrée vide supprimée.
// wanted : wishlist, indépendante des drapeaux (on peut vouloir un Pokémon déjà attrapé, en chromatique par exemple).

export const FLAGS = ['caught', 'shiny', 'lucky', 'shadow', 'purified', 'hundo', 'dynamax', 'gmax', 'mega', 'dupe'];
const todayIso = () => new Date().toISOString().slice(0, 10);
const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export function emptyCollection(today = todayIso()) {
  return { version: 1, updated: today, dex: {}, wanted: {} };
}

function cleanFlags(raw) {
  const f = {};
  for (const k of FLAGS) if (asObject(raw)[k] === true) f[k] = true;
  if (Object.keys(f).length) f.caught = true;
  return Object.keys(f).length ? Object.fromEntries(FLAGS.filter((k) => f[k]).map((k) => [k, true])) : null;
}

export function migratePogoCollection(raw) {
  const r = asObject(raw);
  const dex = {};
  for (const [key, flags] of Object.entries(asObject(r.dex))) {
    const f = cleanFlags(flags);
    if (f) dex[key] = f;
  }
  const wanted = Object.fromEntries(Object.entries(asObject(r.wanted)).filter(([, v]) => v === true));
  return { version: 1, updated: typeof r.updated === 'string' ? r.updated : todayIso(), dex, wanted };
}

export const flagsOf = (col, key) => col.dex?.[key] || {};

export function setFlag(col, key, flag, on) {
  if (!FLAGS.includes(flag)) throw new Error(`unknown flag ${flag}`);
  const dex = { ...col.dex };
  let f = { ...(dex[key] || {}) };
  if (flag === 'caught' && !on) f = {};
  else if (on) f[flag] = true;
  else delete f[flag];
  const clean = cleanFlags(f);
  if (clean) dex[key] = clean; else delete dex[key];
  return { ...col, dex };
}

export function setWanted(col, key, on) {
  const wanted = { ...(col.wanted || {}) };
  if (on) wanted[key] = true; else delete wanted[key];
  return { ...col, wanted };
}

export const isNative = (json) => !!json && typeof json === 'object' && !Array.isArray(json) && 'dex' in json;

// Import d'un export du site : remplace, ou fusionne en combinant les drapeaux (OU).
export function planImport(json, current, { merge = false } = {}) {
  if (!isNative(json)) throw new Error('import.error');
  const inc = migratePogoCollection(json);
  if (!merge) return inc;
  const cur = migratePogoCollection(current);
  const dex = { ...cur.dex };
  for (const [key, flags] of Object.entries(inc.dex)) dex[key] = cleanFlags({ ...(dex[key] || {}), ...flags });
  return { ...cur, dex, wanted: { ...cur.wanted, ...inc.wanted } };
}
