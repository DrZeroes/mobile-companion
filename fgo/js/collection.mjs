// fgo/js/collection.mjs - collection FGO : forme, bornes, mutations immuables. Pur, sans DOM.
// Les champs servants reprennent exactement ceux de fategc.com (cf. fategc.mjs).

export const FATEGC_FIELDS = [
  'level', 'npLevel', 'bond', 'hpFou', 'atkFou', 'skill1', 'skill2', 'skill3',
  'append1', 'append2', 'append3', 'append4', 'append5', 'card1', 'card2', 'card3', 'card4', 'card5',
];

// [min, max, défaut, pas]
const BOUNDS = {
  level: [1, 120, 1, 1], npLevel: [1, 5, 1, 1], bond: [0, 15, 0, 1],
  hpFou: [0, 3000, 0, 1], atkFou: [0, 3000, 0, 1],
  skill1: [1, 10, 1, 1], skill2: [1, 10, 1, 1], skill3: [1, 10, 1, 1],
  append1: [0, 10, 0, 1], append2: [0, 10, 0, 1], append3: [0, 10, 0, 1], append4: [0, 10, 0, 1], append5: [0, 10, 0, 1],
  card1: [0, 500, 0, 20], card2: [0, 500, 0, 20], card3: [0, 500, 0, 20], card4: [0, 500, 0, 20], card5: [0, 500, 0, 20],
  ascension: [0, 4, 0, 1], grails: [0, 10, 0, 1],
};

export const SERVANT_DEFAULTS = Object.freeze({
  ...Object.fromEntries(FATEGC_FIELDS.map((f) => [f, BOUNDS[f][2]])),
  ascension: 0, grails: 0, costumes: Object.freeze([]), date: null, goal: null,
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// Paliers de la wishlist, du plus voulu au moins voulu : high = S ; normal = à classer (valeurs d'origine gardées).
export const TIERS = ['high', 'a', 'b', 'c', 'normal'];
const PRIORITIES = new Set(TIERS);
const todayIso = () => new Date().toISOString().slice(0, 10);
const key = (id) => String(id);

export function emptyCollection(today = todayIso()) {
  return { version: 1, updated: today, servants: {}, wanted: {}, ces: {}, grands: {}, grandIdeas: {}, projects: {}, items: {}, duels: {}, mysticCodes: {}, commandCodes: {}, classScore: {}, fategc: null };
}

export function clampField(field, value) {
  const [min, max, def, step] = BOUNDS[field];
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return def;
  const v = Math.min(max, Math.max(min, n));
  return step > 1 ? v - (v % step) : v;
}

export function normGoal(g) {
  if (!g || typeof g !== 'object') return null;
  return Object.fromEntries(FATEGC_FIELDS.map((f) => [f, clampField(f, g[f] ?? BOUNDS[f][2])]));
}

function normCostumes(list) {
  if (!Array.isArray(list)) return [];
  const ids = list.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)];
}

export function normServant(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const f of FATEGC_FIELDS) out[f] = clampField(f, r[f] ?? BOUNDS[f][2]);
  out.ascension = clampField('ascension', r.ascension ?? 0);
  out.grails = clampField('grails', r.grails ?? 0);
  out.costumes = normCostumes(r.costumes);
  out.date = typeof r.date === 'string' && DATE_RE.test(r.date) ? r.date : null;
  out.goal = normGoal(r.goal);
  return out;
}

function normWanted(w) {
  const o = w && typeof w === 'object' ? w : {};
  return {
    priority: PRIORITIES.has(o.priority) ? o.priority : 'normal',
    note: typeof o.note === 'string' ? o.note : '',
    ...(Number.isFinite(o.order) ? { order: o.order } : {}), // rang dans le palier (duels)
  };
}

// CE possédée : lb = limit break 0-4 (4 = MLB, « mlb » en est déduit et gardé pour compatibilité),
// niveau (1-100, null = non renseigné), exemplaires (1-99), date d'ajout ('YYYY-MM-DD' ou null).
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const CE_MAX_LEVEL = 100;
function normCe(c) {
  const o = c && typeof c === 'object' ? c : {};
  const int = (v) => (v === null || v === '' || v === undefined ? NaN : Math.round(Number(v)));
  const lbRaw = int(o.lb);
  const lb = Number.isFinite(lbRaw) ? Math.max(0, Math.min(4, lbRaw)) : (o.mlb ? 4 : 0);
  const lv = int(o.level);
  const copies = Math.floor(Number(o.copies));
  return {
    mlb: lb === 4,
    lb,
    level: Number.isFinite(lv) ? Math.max(1, Math.min(CE_MAX_LEVEL, lv)) : null,
    copies: Number.isFinite(copies) && copies >= 1 ? Math.min(99, copies) : 1,
    date: typeof o.date === 'string' && ISO_DAY.test(o.date) ? o.date : null,
  };
}

const mapValues = (obj, fn) => Object.fromEntries(
  Object.entries(obj && typeof obj === 'object' ? obj : {}).map(([k, v]) => [k, fn(v)]),
);

// Projets : { id: objectif } — servant possédé ou non. Par défaut, les conditions du Grand : Nv 100, skills 10/10/10.
export const PROJECT_FIELDS = ['level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5'];
export const PROJECT_BOUNDS = Object.fromEntries(PROJECT_FIELDS.map((f) => [f, f === 'level' ? [1, 100] : BOUNDS[f].slice(0, 2)]));
export const PROJECT_DEFAULTS = Object.freeze({
  level: 100, skill1: 10, skill2: 10, skill3: 10, append1: 0, append2: 0, append3: 0, append4: 0, append5: 0,
});
function normProject(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(PROJECT_FIELDS.map((f) => {
    const n = Math.floor(Number(r[f] ?? NaN));
    const [min, max] = PROJECT_BOUNDS[f];
    return [f, Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : PROJECT_DEFAULTS[f]];
  }));
}

// Inventaire : { idObjet | 'qp' | 'embers' | 'embers4' | 'grails': quantité } ; 0 = absent.
const ITEM_KEY = /^([1-9]\d*|qp|embers|embers4|grails)$/;
const itemCount = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e12) : 0; };
function normItems(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, itemCount(v)]).filter(([k, n]) => ITEM_KEY.test(k) && n));
}

// Grands (冠位) : { classe: id } — la classe est la clé, donc un seul Grand par classe. Réservé aux servants possédés.
function normGrands(grands, servants) {
  const g = grands && typeof grands === 'object' && !Array.isArray(grands) ? grands : {};
  return Object.fromEntries(Object.entries(g).map(([cls, id]) => [cls, key(id)]).filter(([, id]) => Object.hasOwn(servants, id)));
}

// Grands envisagés : { id: true } — autant qu'on veut par classe, possédés ou non.
function normIdeas(ideas) {
  const o = ideas && typeof ideas === 'object' && !Array.isArray(ideas) ? ideas : {};
  return Object.fromEntries(Object.keys(o).filter((id) => o[id] && /^[1-9]\d*$/.test(id)).map((id) => [id, true]));
}

// Résultats des duels : { 'a-b': a, b ou 0 }, a < b.
function normDuels(duels) {
  const o = duels && typeof duels === 'object' && !Array.isArray(duels) ? duels : {};
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => {
    const m = /^([1-9]\d*)-([1-9]\d*)$/.exec(k);
    return m && Number(m[1]) < Number(m[2]) && [0, Number(m[1]), Number(m[2])].includes(v);
  }));
}

// Mystic Codes possédés : { id: { level: 1-10 } }.
export const MC_MAX_LEVEL = 10;
const mcLevel = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(MC_MAX_LEVEL, Math.max(1, n)) : 1; };
// Command Codes : { id: exemplaires (1-99) }.
export const CC_MAX_COPIES = 99;
const ccCopies = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(CC_MAX_COPIES, Math.max(0, n)) : 0; };
function normCommandCodes(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return Object.fromEntries(Object.entries(o).filter(([k]) => /^[1-9]\d*$/.test(k)).map(([k, v]) => [k, ccCopies(v)]).filter(([, n]) => n > 0));
}

// Class Score : { idPlateau: { unlocked: [ids], target: [ids] } } ; une case débloquée n'est plus visée.
const squareIds = (a) => [...new Set((Array.isArray(a) ? a : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((x, y) => x - y);
function normBoardScore(v) {
  const unlocked = squareIds(v?.unlocked);
  const done = new Set(unlocked);
  return { unlocked, target: squareIds(v?.target).filter((id) => !done.has(id)) };
}
function normClassScore(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return Object.fromEntries(Object.entries(o).filter(([k]) => /^[1-9]\d*$/.test(k)).map(([k, v]) => [k, normBoardScore(v)])
    .filter(([, v]) => v.unlocked.length || v.target.length));
}

function normMysticCodes(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[1-9]\d*$/.test(k) && v).map(([k, v]) => [k, { level: mcLevel(v.level) }]));
}

export function migrateFgoCollection(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const servants = mapValues(r.servants, normServant);
  return {
    version: 1,
    updated: typeof r.updated === 'string' ? r.updated : todayIso(),
    servants,
    wanted: mapValues(r.wanted, normWanted),
    ces: mapValues(r.ces, normCe),
    grands: normGrands(r.grands, servants),
    grandIdeas: normIdeas(r.grandIdeas),
    projects: mapValues(r.projects, normProject),
    items: normItems(r.items),
    duels: normDuels(r.duels),
    mysticCodes: normMysticCodes(r.mysticCodes),
    commandCodes: normCommandCodes(r.commandCodes),
    classScore: normClassScore(r.classScore),
    fategc: r.fategc && typeof r.fategc === 'object' ? r.fategc : null,
  };
}

const withSection = (col, section, value) => ({ ...col, [section]: value });
const without = (obj, k) => {
  const { [k]: _drop, ...rest } = obj;
  return rest;
};

// Nouveau servant : date d'invocation = aujourd'hui (modifiable ensuite).
export function addServant(col, id, today = todayIso()) {
  if (col.servants[key(id)]) return col;
  return withSection(col, 'servants', { ...col.servants, [key(id)]: normServant({ date: today }) });
}

export function removeServant(col, id) {
  const servants = without(col.servants, key(id));
  return { ...col, servants, grands: normGrands(col.grands, servants) };
}

export const isGrand = (col, id, cls) => col.grands?.[cls] === key(id);

// Désigne le Grand d'une classe (remplace le précédent) ou lui retire le titre. Choisi → il n'est plus « envisagé ».
export function setGrand(col, id, cls, on) {
  if (!cls || !col.servants[key(id)] || isGrand(col, id, cls) === !!on) return col;
  if (!on) return withSection(col, 'grands', without(col.grands, cls));
  return { ...col, grands: { ...col.grands, [cls]: key(id) }, grandIdeas: without(col.grandIdeas || {}, key(id)) };
}

// Objectif réel d'un projet : jamais en dessous de l'état actuel du servant.
export function projectTarget(col, id) {
  const p = col.projects?.[key(id)];
  if (!p) return null;
  const u = col.servants?.[key(id)];
  return Object.fromEntries(PROJECT_FIELDS.map((f) => [f, Math.max(p[f], u?.[f] ?? 0)]));
}

// Remet un projet retiré, avec ses objectifs.
export const restoreProject = (col, id, project) => withSection(col, 'projects', { ...col.projects, [key(id)]: normProject(project) });

export function setProject(col, id, on) {
  if (!!col.projects?.[key(id)] === !!on) return col;
  return withSection(col, 'projects', on ? { ...col.projects, [key(id)]: normProject({}) } : without(col.projects, key(id)));
}

export function setProjectField(col, id, field, value) {
  const cur = col.projects?.[key(id)];
  if (!cur || !PROJECT_FIELDS.includes(field)) return col;
  const next = normProject({ ...cur, [field]: value === '' ? null : value });
  next[field] = Math.max(next[field], col.servants?.[key(id)]?.[field] ?? 0);
  return withSection(col, 'projects', { ...col.projects, [key(id)]: next });
}

export function setItem(col, id, value) {
  if (!ITEM_KEY.test(key(id))) return col;
  const n = itemCount(value);
  return withSection(col, 'items', n ? { ...col.items, [key(id)]: n } : without(col.items || {}, key(id)));
}

// Retire du stock ce qui a été dépensé (QP, braises 5★, graals, matériaux), sans descendre sous 0.
export function spendItems(col, cost) {
  if (!cost) return col;
  const items = { ...(col.items || {}) };
  const take = (k, n) => {
    if (!n) return;
    const left = (items[k] || 0) - n;
    if (left > 0) items[k] = left; else delete items[k];
  };
  take('qp', cost.qp);
  take('embers', cost.embers);
  take('grails', cost.grails);
  for (const [id, n] of Object.entries(cost.items || {})) take(String(id), n);
  return withSection(col, 'items', items);
}

export function setClassScore(col, boardId, value) {
  const k = key(boardId);
  const v = normBoardScore(value);
  const rest = without(col.classScore || {}, k);
  return withSection(col, 'classScore', v.unlocked.length || v.target.length ? { ...rest, [k]: v } : rest);
}

export const isGrandIdea = (col, id) => !!col.grandIdeas?.[key(id)];

export function setGrandIdea(col, id, on) {
  if (isGrandIdea(col, id) === !!on) return col;
  return withSection(col, 'grandIdeas', on ? { ...col.grandIdeas, [key(id)]: true } : without(col.grandIdeas, key(id)));
}

const EDITABLE = new Set([...FATEGC_FIELDS, 'ascension', 'grails', 'costumes', 'date']);

export function setServantField(col, id, field, value) {
  const cur = col.servants[key(id)];
  if (!cur || !EDITABLE.has(field)) return col;
  const next = normServant({ ...cur, [field]: value });
  return withSection(col, 'servants', { ...col.servants, [key(id)]: next });
}

export function setGoal(col, id, goal) {
  const cur = col.servants[key(id)];
  if (!cur) return col;
  return withSection(col, 'servants', { ...col.servants, [key(id)]: { ...cur, goal: normGoal(goal) } });
}

export function setWanted(col, id, on) {
  const has = !!col.wanted[key(id)];
  if (on && has) return col;
  if (on) return withSection(col, 'wanted', { ...col.wanted, [key(id)]: normWanted({}) });
  return withSection(col, 'wanted', without(col.wanted, key(id)));
}

export function setWantedPriority(col, id, priority) {
  const cur = col.wanted[key(id)];
  if (!cur || !PRIORITIES.has(priority)) return col;
  if (cur.priority === priority) return col;
  const { order, ...rest } = cur; // nouveau palier : en fin de palier
  return withSection(col, 'wanted', { ...col.wanted, [key(id)]: { ...rest, priority } });
}

// Ajoute à la wishlist si besoin, directement dans un palier.
export const setWantedTier = (col, id, tier) => (PRIORITIES.has(tier) ? setWantedPriority(setWanted(col, id, true), id, tier) : col);

export function setWantedNote(col, id, note) {
  const cur = col.wanted[key(id)];
  if (!cur) return col;
  return withSection(col, 'wanted', { ...col.wanted, [key(id)]: { ...cur, note: String(note ?? '') } });
}

export function setCe(col, id, patch = {}) {
  const cur = col.ces[key(id)] || { lb: 0, copies: 1 };
  const p = { ...patch };
  // Ancien réglage « MLB oui/non » : il pilote le limit break.
  if ('mlb' in p && !('lb' in p)) p.lb = p.mlb ? 4 : (cur.lb === 4 ? 0 : cur.lb);
  delete p.mlb;
  return withSection(col, 'ces', { ...col.ces, [key(id)]: normCe({ ...cur, ...p }) });
}

// Niveaux saisis par erreur dans « Exemplaires » (la case n'avait pas de nom) : CE sans niveau avec au moins `min` exemplaires,
// ou dont les exemplaires (6 et plus) dépassent le niveau noté : niveau 54, puis 55 tapé à côté.
export function misplacedCeLevels(col, min) {
  return Object.keys(col.ces).filter((id) => {
    const { level, copies } = col.ces[id];
    return copies >= min && (level === null || (copies >= 6 && copies > level));
  });
}
// Déplace les CE choisies dans le niveau (borné au max de la CE), exemplaires remis à 1. Les exemplaires plafonnaient à 99 : 99 = 100 saisi.
export function moveCopiesToLevel(col, ids, lvMaxOf = () => CE_MAX_LEVEL) {
  const ces = { ...col.ces };
  for (const id of ids) {
    if (!ces[id]) continue;
    const n = ces[id].copies === 99 ? CE_MAX_LEVEL : ces[id].copies;
    ces[id] = normCe({ ...ces[id], level: Math.min(n, lvMaxOf(id) || CE_MAX_LEVEL), copies: 1 });
  }
  return withSection(col, 'ces', ces);
}

// Ajout d'une CE à la collection, datée du jour.
export function addCe(col, id, today = todayIso()) {
  return setCe(col, id, { date: today });
}

export function removeCe(col, id) {
  return withSection(col, 'ces', without(col.ces, key(id)));
}

// level null = retiré ; sinon possédé à ce niveau (1-10).
// copies : nombre d'exemplaires ; 0 ou null = retiré.
export function setCommandCode(col, id, copies) {
  const ccs = col.commandCodes || {};
  const n = copies == null ? 0 : ccCopies(copies);
  return withSection(col, 'commandCodes', n ? { ...ccs, [key(id)]: n } : without(ccs, key(id)));
}

export function setMysticCode(col, id, level) {
  const mcs = col.mysticCodes || {};
  if (level === null) return withSection(col, 'mysticCodes', without(mcs, key(id)));
  return withSection(col, 'mysticCodes', { ...mcs, [key(id)]: { level: mcLevel(level) } });
}

export function ownedIds(col) {
  return new Set(Object.keys(col.servants));
}

export const SKILL_FIELDS = ['skill1', 'skill2', 'skill3'];
export const APPEND_FIELDS = ['append1', 'append2', 'append3', 'append4', 'append5'];

// « Tous à N » : met plusieurs champs d'un servant à la même valeur (bornée champ par champ).
export function setFields(col, id, fields, value) {
  const cur = col.servants[key(id)];
  if (!cur) return col;
  const patch = Object.fromEntries(fields.filter((f) => EDITABLE.has(f)).map((f) => [f, value]));
  return withSection(col, 'servants', { ...col.servants, [key(id)]: normServant({ ...cur, ...patch }) });
}

// Niveau max sans graal selon la rareté (0★ 65, 1★ 60, 2★ 65, 3★ 70, 4★ 80, 5★ 90).
const MAX_LEVEL = { 0: 65, 1: 60, 2: 65, 3: 70, 4: 80, 5: 90 };
export const maxLevel = (rarity) => MAX_LEVEL[rarity] ?? 90;
