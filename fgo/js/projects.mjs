// fgo/js/projects.mjs - projets d'amélioration : ressources pour passer de l'état actuel à l'objectif. Pur, sans DOM.
// data = data/servant-mats.json (Atlas Academy) ; target = { level, skill1..3, append1..5 }.

// Niveau max par ascension (0 à 4), selon la rareté.
const CAPS = {
  0: [25, 35, 45, 55, 65], 1: [20, 30, 40, 50, 60], 2: [25, 35, 45, 55, 65],
  3: [30, 40, 50, 60, 70], 4: [40, 50, 60, 70, 80], 5: [50, 60, 70, 80, 90],
};
// Braise 5★ (Tous / même classe : +20 %).
export const EMBER_EXP = 97200;
export const EMBER4_EXP = 32400; // braise 4★ de la même classe
// Braises 5★ encore nécessaires pour {exp} EXP, une fois comptées les braises 4★ en stock.
export const embersNeeded = (exp, have4 = 0) => Math.ceil(Math.max(0, exp - have4 * EMBER4_EXP) / EMBER_EXP);
export const APPEND_COINS = 120; // pièces du servant pour débloquer un append
const START = { level: 1, skill1: 1, skill2: 1, skill3: 1 };

// Ascensions nécessaires pour atteindre un niveau (au plus 4 ; au-delà : graals).
const ascFor = (caps, level) => { const i = caps.findIndex((c) => level <= c); return i < 0 ? 4 : i; };

export function projectCost(data, servant, unit, target) {
  const u = { ...START, ...(unit || {}) };
  const out = { qp: 0, items: {}, exp: 0, embers: 0, grails: 0, coins: 0, done: true };
  const m = data?.servants?.[servant.id];
  if (!m || !target) return null;
  const add = (step) => {
    if (!step) return;
    out.done = false;
    out.qp += step[0];
    for (const [id, n] of step[1]) out.items[id] = (out.items[id] || 0) + n;
  };
  // Mash s'arrête au Nv 90 (courbe plus courte) et ne prend pas de graal.
  const curve = data.exp[m.exp || 0];
  const from = Math.min(curve.length, Math.max(1, u.level || 1));
  const to = Math.min(curve.length, Math.max(from, target.level || 1));
  if (to > from) {
    out.done = false;
    const caps = CAPS[servant.rarity];
    for (let a = Math.max(ascFor(caps, from), u.ascension || 0); a < ascFor(caps, to); a += 1) add(m.asc[a]);
    out.exp = curve[to - 1] - curve[from - 1];
    out.embers = Math.ceil(out.exp / EMBER_EXP);
    const steps = data.grails[servant.rarity]; // [[qp, niveaux max ajoutés], …]
    const need = (lv) => (lv <= caps[4] || curve.length <= 90 ? 0 : steps.findIndex((g) => caps[4] + g[1] >= lv) + 1);
    for (let g = Math.max(need(from), u.grails || 0); g < need(to); g += 1) { out.grails += 1; out.qp += steps[g][0]; }
  }
  for (const f of ['skill1', 'skill2', 'skill3']) for (let l = Math.max(1, u[f] || 1); l < (target[f] || 1); l += 1) add(m.skill[l - 1]);
  for (const f of ['append1', 'append2', 'append3', 'append4', 'append5']) {
    const cur = u[f] || 0;
    const goal = target[f] || 0;
    if (goal > 0 && cur === 0) { out.coins += APPEND_COINS; out.done = false; }
    for (let l = Math.max(1, cur); l < goal; l += 1) add(m.append[l - 1]);
  }
  return out;
}

// Ressources dépensées entre deux états d'un même servant (avant → après : niveau, compétences, appends).
const SPENT_FIELDS = ['level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5'];
export function spentCost(data, servant, before, after) {
  if (!before || !after) return null;
  const target = Object.fromEntries(SPENT_FIELDS.map((f) => [f, after[f] || 0]));
  return projectCost(data, servant, before, target);
}

// Total de plusieurs projets. Les pièces de servant ne se partagent pas : elles ne sont pas additionnées.
export function sumCosts(costs) {
  const out = { qp: 0, items: {}, exp: 0, embers: 0, grails: 0 };
  for (const c of costs) {
    if (!c) continue;
    for (const k of ['qp', 'exp', 'embers', 'grails']) out[k] += c[k];
    for (const [id, n] of Object.entries(c.items)) out.items[id] = (out.items[id] || 0) + n;
  }
  return out;
}

// Saisie d'une quantité : « 120M », « 1,5M », « 300k », « 1 200 000 » → nombre (0 si vide ou illisible).
export function parseAmount(text) {
  const m = String(text ?? '').trim().replace(/[\s\u00a0\u202f]/g, '').match(/^(\d[\d.,]*)([kmg])?$/i);
  if (!m) return 0;
  const n = m[2] ? Number(m[1].replace(',', '.')) : Number(m[1].replace(/[.,]/g, ''));
  return Number.isFinite(n) ? Math.round(n * ({ k: 1e3, m: 1e6, g: 1e9 }[m[2]?.toLowerCase()] ?? 1)) : 0;
}

// Groupes de l'onglet Ressources, d'après l'ordre des objets (voir materialsData) ; gemmes à part.
export const RESOURCE_GROUPS = ['main', 'summon', 'ap', 'enhance', 'gems', 'bronze', 'silver', 'gold', 'pieces', 'event'];
export function resourceGroup({ id, order, group }) {
  if (group) return group;
  if (['qp', 'embers', 'embers4', 'grails', '6999'].includes(String(id))) return 'main'; // 6999 = Crystallized Lore, rangée avec les ressources rares
  if (id >= 6001 && id <= 6299) return 'gems';
  if (order >= 2e5) return 'event';
  if (order >= 1e5) return 'pieces';
  return ['bronze', 'silver', 'gold'][Math.floor(order / 1e4) - 1] ?? 'gold';
}

// Objets hors matériaux de servants : aucun projet n'en demande, ils servent seulement à noter ce qu'on a.
// [id Atlas, nom en jeu, n° d'icône si différent]. Leyline Stone et Teapot changent d'id à chaque
// distribution (durée limitée) : un seul compteur chacun, sous l'id de leur icône.
const OTHER_ITEMS = {
  summon: [[2, 'Saint Quartz (Free)', 6], [11, 'Saint Quartz Fragment', 16], [4001, 'Summon Ticket'], [4, 'Friend Point', 12], [3, 'Mana Prism', 7], [46, 'Pure Prism'],
    [18, 'Rare Prism'], [94137703, 'Pure Prism Exchange Restock Ticket'], [48, 'Leaf of Evocation']],
  ap: [[103, 'Bronze Sapling'], [102, 'Bronze Fruit'], [104, 'Bronzed Cobalt Fruit'], [101, 'Silver Fruit'], [100, 'Golden Fruit'],
    [94054401, 'Leyline Stone'], [94065901, "Stargazer's Teapot"]],
  enhance: [[7998, 'Tear of the Holy Grail'], [5000, 'Quick Code Opener'], [5001, 'Arts Code Opener'], [5002, 'Buster Code Opener'], [5003, 'Code Remover'],
    [1000, 'Lantern of Chaldea'], [2000, "Beast's Footprint"], [50, 'Sand of Starlight'], [51, 'Torch of Nova'], [52, 'Torch of the Morning Star'], [53, 'Torch of the Polar Star']],
};
export const otherItems = () => Object.entries(OTHER_ITEMS).flatMap(([group, list]) => list.map(([id, name, icon]) => (
  { id: String(id), name, icon: `https://static.atlasacademy.io/NA/Items/${icon ?? id}.png`, n: 0, group })));

// Tout l'inventaire : objets communs à plusieurs servants (sans les objets d'ascension des événements).
export const commonItems = (data) => itemList(data, Object.fromEntries(Object.keys(data.items).map((id) => [id, 0]))).filter((x) => x.order < 2e5);

// { id: quantité } → [{ id, name, icon, n }] dans l'ordre du jeu (bronze, argent, or, pièces…).
export function itemList(data, items) {
  return Object.entries(items)
    .map(([id, n]) => ({ id, n, name: data.items[id]?.[0] ?? id, icon: data.items[id]?.[1] ?? null, order: data.items[id]?.[2] ?? 1e9 }))
    .sort((a, b) => a.order - b.order || Number(a.id) - Number(b.id));
}
