// fgo/js/catalog-view.mjs - facettes, libellés, filtres et tri du catalogue FGO. Pur, sans DOM.
import { CLASS_ORDER, OBTAIN_ORDER, textMatches } from '../scripts/lib/normalize.mjs';
import { ORIGIN_ORDER } from './origins.mjs';

export const FACETS = ['classGroup', 'rarity', 'attribute', 'npCard', 'npTarget', 'gender', 'obtain', 'origin'];
export const ORDERS = {
  classGroup: CLASS_ORDER,
  rarity: [5, 4, 3, 2, 1, 0],
  attribute: ['human', 'sky', 'earth', 'star', 'beast'],
  npCard: ['buster', 'arts', 'quick'],
  npTarget: ['st', 'aoe', 'support'],
  gender: ['female', 'male', 'other'],
  obtain: OBTAIN_ORDER,
  origin: ORIGIN_ORDER,
};
export const CE_TYPES = [
  'normal', 'svtEquipFriendShip', 'svtEquipEvent', 'svtEquipEventReward', 'svtEquipCampaign',
  'svtEquipChocolate', 'svtEquipExp', 'svtEquipManaExchange', 'unknown',
];
export const SORTS = ['id', 'name', 'rarity']; // clés de tri (sens : DEFAULT_DIR, inversable)
export const CHALDEA_SORTS = [...SORTS, 'date', 'tierAm', 'tierGp']; // + date d'invocation, rangs des tier lists

// Tier lists (data/tierlists.json) : AppMedia (JP) SSS → C, GamePress (EN) EX → E. Valeur de tri : 0 = meilleur
// (chaque tri ne compare que les rangs d'une même source : un ordre commun suffit).
export const TIER_ORDER = ['SSS', 'SS', 'EX', 'EX-', 'S', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E'];
export const tierValue = (rank) => { const i = TIER_ORDER.indexOf(rank); return i < 0 ? null : i; };

// Cases du bandeau « Mes Grands » : 7 classes de base + les deux catégories Extra du jeu.
// Simple regroupement d'affichage : la classe du servant ne change pas, et le Grand reste un par classe.
export const GRAND_SLOTS = [
  ...['saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker'].map((c) => ({ key: c, classes: [c] })),
  { key: 'extra1', classes: ['ruler', 'avenger', 'moonCancer', 'shielder'] },
  { key: 'extra2', classes: ['alterEgo', 'foreigner', 'pretender', 'beast'] },
];
export const extraSlotOf = (classGroup) => GRAND_SLOTS.find((g) => g.classes.length > 1 && g.classes.includes(classGroup))?.key ?? null;

export const labelKey = (facet, value) => `${facet}.${value}`;

// Facettes affichées en boutons (sélection multiple) ; les autres restent en listes déroulantes.
export const CHIP_FACETS = ['classGroup', 'rarity', 'npCard', 'npTarget', 'obtain', 'origin'];
export const SELECT_FACETS = FACETS.filter((f) => !CHIP_FACETS.includes(f));

// Icônes de classe Atlas Academy (classId du jeu, cadre doré « 3 »).
export const CLASS_ICON_IDS = {
  saber: 1, archer: 2, lancer: 3, rider: 4, caster: 5, assassin: 6, berserker: 7, shielder: 8,
  ruler: 9, alterEgo: 10, avenger: 11, moonCancer: 23, foreigner: 25, pretender: 28, beast: 33,
};
export const classIconUrl = (group) => (CLASS_ICON_IDS[group]
  ? `https://static.atlasacademy.io/JP/ClassIcons/class3_${CLASS_ICON_IDS[group]}.png` : null);

// Valeur de filtre → liste de chaînes (tableau = sélection multiple ; scalaire = ancien format).
export function selectedValues(v) {
  if (Array.isArray(v)) return v.filter((x) => x != null && x !== '').map(String);
  return v == null || v === '' ? [] : [String(v)];
}

export function toggleValue(v, value) {
  const cur = selectedValues(v);
  const s = String(value);
  return cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
}

export function facetOptions(list, facet) {
  const present = new Set(list.flatMap((s) => (Array.isArray(s[facet]) ? s[facet] : [s[facet]])).filter((v) => v != null));
  const order = ORDERS[facet] || [];
  const extra = [...present].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => present.has(v)), ...extra];
}

export function matchesQuery(item, query, fields) {
  if (!String(query ?? '').trim()) return true;
  return fields.some((f) => [item[f]].flat().some((v) => textMatches(v, query)));
}

// Surnoms courants de la communauté, absents des données du jeu (pour la recherche seulement).
const NICKNAMES = {
  3: 'Salter', 37: 'Waver', 78: 'Lalter', 86: 'MHX', 106: 'Jalter', 119: 'Lartoria', 129: 'Archtoria', 155: 'MHXA', 179: 'Maid Alter',
  209: 'Okita Alter', 215: 'Skadi Caster', 216: 'Jarcher', 219: 'Summer Jalter', 220: 'Summer BB', 222: 'MHXX', 284: 'Castoria', 386: 'Summer Castoria', 423: 'MHXX Alter',
};
// Textes où chercher un servant par son nom ; « Artoria » marche aussi pour « Altria ».
export function searchNames(s) {
  const names = [s.name, s.nameJP, ...(s.aliases || []), NICKNAMES[s.id]].filter(Boolean);
  return [...names, ...names.filter((n) => n.includes('Altria')).map((n) => n.replaceAll('Altria', 'Artoria'))];
}
export const matchesServant = (s, query) => !String(query ?? '').trim() || searchNames(s).some((v) => textMatches(v, query));

const statusOk = (id, status, owned, wanted) => {
  if (status === 'owned') return owned.has(id);
  if (status === 'missing') return !owned.has(id);
  if (status === 'wanted') return wanted.has(id);
  return true;
};

export function filterServants(list, {
  filters = {}, query = '', status = 'all', naOnly = true, owned = new Set(), wanted = new Set(), traits = [],
} = {}) {
  const wantTraits = (traits || []).filter(Boolean);
  return list.filter((s) => {
    if (naOnly && !s.naAvailable) return false;
    if (wantTraits.length && !wantTraits.every((tr) => (s.traits || []).includes(tr))) return false; // ET entre traits
    for (const f of FACETS) {
      const vals = selectedValues(filters[f]);
      const own = Array.isArray(s[f]) ? s[f].map(String) : [String(s[f])]; // facette multivaluée (obtain)
      if (vals.length && !vals.some((v) => own.includes(v))) return false;
    }
    if (!statusOk(String(s.id), status, owned, wanted)) return false;
    return matchesServant(s, query) || matchesQuery(s, query, ['illustrator', 'voice']);
  });
}

// Tri « clé-sens » : id | name | rarity, asc | desc. Anciennes valeurs 'name' / 'rarity' acceptées.
const SORT_KEYS = {
  id: (a, b) => a.id - b.id,
  name: (a, b) => a.name.localeCompare(b.name),
  rarity: (a, b) => a.rarity - b.rarity,
};
// Tris sur les valeurs de la collection (colonnes de Ma Chaldéa + date d'invocation).
export const UNIT_SORTS = ['npLevel', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5', 'bond', 'hpFou', 'atkFou', 'hp', 'atk', 'bondNext', 'bondTo10', 'tierAm', 'tierGp', 'date'];

// ATK / PV affichés en jeu (sans CE) : courbe du servant au niveau + Fou. growth = { atk: [], hp: [] } (index = niveau - 1).
export function unitStats(growth, unit) {
  if (!growth || !unit) return null;
  const at = (arr) => arr[Math.min(arr.length, Math.max(1, unit.level || 1)) - 1];
  return { atk: at(growth.atk) + (unit.atkFou || 0), hp: at(growth.hp) + (unit.hpFou || 0), ...bondInfo(growth.bond, unit.bond || 0) };
}

// Lien : curve[i] = points cumulés pour atteindre le lien i + 1. On ne connaît que le niveau (pas les points
// en cours) : « bondNext » = points du palier suivant, « bondTo10 » = reste jusqu'au lien 10 (CE de lien),
// comptés depuis le début du niveau actuel (donc au pire). null = déjà atteint / courbe inconnue.
export function bondInfo(curve, level) {
  if (!Array.isArray(curve) || !curve.length) return {};
  const cum = (l) => (l <= 0 ? 0 : curve[Math.min(l, curve.length) - 1]);
  const max = curve.length;
  return {
    bondNext: level < max ? cum(level + 1) - cum(level) : null,
    bondTo10: level < 10 ? cum(10) - cum(level) : null,
    // Barre : progression vers le lien 10 (CE de lien), puis du 10 au max.
    bondPct: level < 10 ? cum(level) / cum(10) : (max > 10 ? Math.min(1, (cum(level) - cum(10)) / (cum(max) - cum(10))) : 1),
  };
}
export const DEFAULT_DIR = { id: 'desc', name: 'asc', rarity: 'desc', ...Object.fromEntries(UNIT_SORTS.map((k) => [k, 'desc'])), bondNext: 'asc', bondTo10: 'asc', tierAm: 'asc', tierGp: 'asc' };

// Tri multiple façon Excel : « clé-sens,clé-sens,… » (1er critère, puis départage par le 2e, etc. ; 3 au plus).
export const MAX_SORTS = 3;
const parseOne = (part) => {
  const [key, dir] = String(part || '').trim().split('-');
  if (!SORT_KEYS[key] && !UNIT_SORTS.includes(key)) return null;
  return { key, dir: dir === 'asc' || dir === 'desc' ? dir : DEFAULT_DIR[key] };
};
export function parseSorts(sort) {
  const out = [];
  for (const p of String(sort || '').split(',')) { const s = parseOne(p); if (s && !out.some((o) => o.key === s.key)) out.push(s); }
  return out.length ? out.slice(0, MAX_SORTS) : [{ key: 'id', dir: 'desc' }];
}
export function parseSort(sort) { return parseSorts(sort)[0]; }
const joinSorts = (list) => list.map((s) => `${s.key}-${s.dir}`).join(',');

// Clic sur un critère : seul → inverse le sens s'il était déjà le seul critère, sinon le remplace par ce critère ;
// additif (Maj + clic) → ajoute le critère à la fin, ou inverse son sens s'il y est déjà.
export function nextSort(sort, key, additive = false) {
  const cur = parseSorts(sort);
  const flip = (d) => (d === 'asc' ? 'desc' : 'asc');
  if (!additive) return cur.length === 1 && cur[0].key === key ? `${key}-${flip(cur[0].dir)}` : `${key}-${DEFAULT_DIR[key]}`;
  const i = cur.findIndex((s) => s.key === key);
  if (i >= 0) return joinSorts(cur.map((s, j) => (j === i ? { ...s, dir: flip(s.dir) } : s)));
  return joinSorts([...cur, { key, dir: DEFAULT_DIR[key] }].slice(-MAX_SORTS));
}
// Position (1, 2, 3) et sens d'un critère dans le tri courant, ou null.
export function sortRank(sort, key) {
  const cur = parseSorts(sort);
  const i = cur.findIndex((s) => s.key === key);
  return i < 0 ? null : { pos: i + 1, dir: cur[i].dir, multi: cur.length > 1 };
}

// units : { [id]: servant de la collection } pour les tris UNIT_SORTS ; valeur absente → toujours en fin de liste.
export function sortServants(list, sort = 'id-desc', units = {}) {
  const crit = parseSorts(sort).map(({ key, dir }) => {
    const sign = dir === 'asc' ? 1 : -1;
    if (!UNIT_SORTS.includes(key)) return (a, b) => sign * SORT_KEYS[key](a, b);
    const v = (s) => units[String(s.id)]?.[key] ?? null;
    return (a, b) => {
      const x = v(a); const y = v(b);
      if (x == null || y == null) return (x == null) - (y == null); // valeur absente → en fin de liste
      return sign * (typeof x === 'string' ? x.localeCompare(y) : x - y);
    };
  });
  // départage final par n° : dans le sens du 1er critère (N°, nom, rareté), décroissant pour les colonnes de Ma Chaldéa
  const first = parseSort(sort);
  const tie = !UNIT_SORTS.includes(first.key) && first.dir === 'asc' ? (x, y) => x.id - y.id : (x, y) => y.id - x.id;
  return list.slice().sort((a, b) => { for (const c of crit) { const r = c(a, b); if (r) return r; } return tie(a, b); });
}

// Libellé lisible d'un trait Atlas (camelCase → mots) et liste des traits présents, par fréquence.
export function traitLabel(name) {
  const words = String(name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function traitOptions(list) {
  const count = new Map();
  for (const s of list) for (const tr of s.traits || []) count.set(tr, (count.get(tr) || 0) + 1);
  return [...count].map(([name, n]) => ({ name, count: n }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// effects : types d'effet exigés (tous) ; obtain : mode d'obtention ; la recherche accepte aussi le n°.
export function filterCes(list, {
  rarity = null, ceType = null, query = '', status = 'all', naOnly = true, owned = new Set(),
  effects = [], obtain = null,
} = {}) {
  const need = Array.isArray(effects) ? effects : [];
  const q = String(query || '').trim().replace(/^#/, '');
  return list.filter((c) => {
    if (naOnly && !c.naAvailable) return false;
    if (rarity != null && rarity !== '' && String(c.rarity) !== String(rarity)) return false;
    if (ceType && c.ceType !== ceType) return false;
    if (obtain && c.obtain !== obtain) return false;
    if (need.length && !need.every((e) => (c.effects || []).includes(e))) return false;
    if (/^\d+$/.test(q)) return String(c.id) === q && statusOk(String(c.id), status, owned, new Set());
    if (!statusOk(String(c.id), status, owned, new Set())) return false;
    return matchesQuery(c, query, ['name', 'nameJP', 'drop']);
  });
}

// Sortie d'une CE : JP (exacte ou ≈) ; NA connue si sortie en NA, sinon estimation JP + décalage NA.
export function ceRelease(ce, lagDays, todayIso) {
  const jp = ce.releasedJP ? { date: ce.releasedJP, approx: ce.releasedJPApprox !== false } : null;
  if (ce.naAvailable) return { jp, na: ce.releasedNA ? { date: ce.releasedNA, approx: ce.releasedNAApprox !== false } : null };
  if (!jp || !Number.isFinite(lagDays)) return { jp, na: null };
  const est = new Date(Date.parse(jp.date) + lagDays * 86400000).toISOString().slice(0, 10);
  return { jp, na: { date: est, approx: true, estimate: true, passed: est < todayIso.slice(0, 10) } };
}

// Plages de Fou (Ma Chaldéa) : { atkFou: { min, max }, hpFou: { min, max } }, bornes incluses, null = libre.
export const FOU_FIELDS = ['hpFou', 'atkFou'];
const bound = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
export function normFouRange(r) {
  const o = r && typeof r === 'object' ? r : {};
  return Object.fromEntries(FOU_FIELDS.map((f) => [f, { min: bound(o[f]?.min), max: bound(o[f]?.max) }]));
}
export function fouRangeCount(r) {
  const n = normFouRange(r);
  return FOU_FIELDS.reduce((c, f) => c + (n[f].min != null) + (n[f].max != null), 0);
}
export function filterFou(list, units, r) {
  const n = normFouRange(r);
  if (!fouRangeCount(n)) return list;
  return list.filter((s) => {
    const u = units[String(s.id)] || {};
    return FOU_FIELDS.every((f) => {
      const v = u[f] || 0;
      return (n[f].min == null || v >= n[f].min) && (n[f].max == null || v <= n[f].max);
    });
  });
}

// Nombre de filtres actifs (pour le bouton « Réinitialiser (n) ») ; le tri n'en est pas un.
export function activeFilterCount(prefs, { showStatus = true } = {}) {
  let n = 0;
  if (String(prefs.query || '').trim()) n += 1;
  for (const v of Object.values(prefs.filters || {})) if (Array.isArray(v) ? v.length : (v != null && v !== '')) n += 1;
  n += (prefs.traits || []).length;
  if (prefs.naOnly === false) n += 1;
  if (showStatus && prefs.status && prefs.status !== 'all') n += 1;
  if (prefs.fou) n += fouRangeCount(prefs.fou);
  return n;
}
export function activeCeFilterCount(prefs) {
  let n = 0;
  if (String(prefs.query || '').trim()) n += 1;
  for (const k of ['rarity', 'ceType', 'obtain']) if (prefs[k] != null && prefs[k] !== '') n += 1;
  if (prefs.status && prefs.status !== 'all') n += 1;
  if (prefs.naOnly === false) n += 1;
  n += (prefs.effects || []).length;
  return n;
}

export function costumeOptions(servant) {
  const seen = new Map();
  return (servant.costumes || []).map((c, i) => {
    const base = c.name || `#${i + 1}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return { id: c.id, label: n > 1 ? `${base} (${n})` : base };
  });
}

// Sortie NA : 'out' si déjà sortie ; sinon estimation = date JP + décalage NA actuel ('soon' si déjà dépassée).
export function naRelease(servant, lagDays, todayIso) {
  if (servant.naAvailable) return { status: 'out', date: servant.releasedNA ?? null };
  if (!servant.releasedJP || !Number.isFinite(lagDays)) return { status: 'unknown', date: null };
  const est = new Date(Date.parse(servant.releasedJP) + lagDays * 86400000).toISOString().slice(0, 10);
  return { status: est < todayIso.slice(0, 10) ? 'soon' : 'estimate', date: est };
}
