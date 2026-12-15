// fgo/js/gacha.mjs - simulateur d'invocation : tirages et probabilités. Pur (le hasard est passé en paramètre).
// groupe = { svt: servant ou CE, r: rareté, w: taux en %, pu: mis en avant, ids }

export const PITY = 330; // 5★ mis en avant garanti au 330e tirage (30 × 11), une fois par bannière
export const SQ_ONE = 3;
export const SQ_TEN = 30;
export const SQ_GSSR = 15; // quartz payants

// sim.json (listes d'ids partagées) → groupes utilisables.
export const readGroups = (pool, lists) => pool.map(([svt, r, w, pu, list]) => ({ svt: !!svt, r, w, pu: !!pu, ids: lists[list] }));

// Taux standards, pour les bannières sans taux connus : un seul 5★ mis en avant à 0,8 %.
export function standardGroups(ssrId, featured, servants, ces) {
  const perm = (list, r, f) => list.filter((x) => x.rarity === r && f(x)).map((x) => x.id);
  const isPerm = (s) => (s.obtain || []).includes('permanent');
  const sr = featured.filter((s) => s.rarity === 4).map((s) => s.id).slice(0, 3);
  const without = (ids, out) => ids.filter((id) => !out.includes(id));
  const srW = sr.length ? { 1: 1.5, 2: 2.4, 3: 2.4 }[sr.length] : 0;
  const ce = (r, w) => ({ svt: false, r, w, pu: false, ids: perm(ces, r, (c) => c.obtain === 'permanent') });
  return [
    { svt: true, r: 5, w: 0.8, pu: true, ids: [ssrId] },
    { svt: true, r: 5, w: 0.2, pu: false, ids: without(perm(servants, 5, isPerm), [ssrId]) },
    { svt: true, r: 4, w: srW, pu: true, ids: sr },
    { svt: true, r: 4, w: 3 - srW, pu: false, ids: without(perm(servants, 4, isPerm), sr) },
    { svt: true, r: 3, w: 40, pu: false, ids: perm(servants, 3, isPerm) },
    ce(5, 4), ce(4, 12), ce(3, 40),
  ].filter((g) => g.w > 0 && g.ids.length);
}

export function pullOne(groups, rng, keep = () => true) {
  const list = groups.filter((g) => g.w > 0 && g.ids.length && keep(g));
  if (!list.length) return null;
  let x = rng() * list.reduce((s, g) => s + g.w, 0);
  let g = list[list.length - 1];
  for (const c of list) { x -= c.w; if (x < 0) { g = c; break; } }
  return { svt: g.svt, r: g.r, pu: g.pu, id: g.ids[Math.floor(rng() * g.ids.length)] };
}

// Tirage de 11 : au moins une carte 4★+ et au moins un servant. Si l'un manque, une carte 3★ est remplacée
// par une CE 4★ ou un servant 3★ : les taux des servants 4★ et 5★ ne sont donc pas gonflés par ces garanties.
export function pullEleven(groups, rng) {
  const out = Array.from({ length: 11 }, () => pullOne(groups, rng));
  const first = (...tests) => tests.reduce((x, keep) => x || pullOne(groups, rng, keep), null);
  if (!out.some((x) => x.r >= 4)) out[10] = first((g) => !g.svt && g.r === 4, (g) => g.r === 4, (g) => g.r >= 4) || out[10];
  const i = out.findIndex((x) => x.r < 4);
  if (i >= 0 && !out.some((x) => x.svt)) out[i] = first((g) => g.svt && g.r === 3, (g) => g.svt) || out[i];
  return out;
}

// GSSR : un servant 5★ garanti (et un 4★ si la bannière le prévoit), le reste aux taux normaux.
export function pullGssr(groups, rng, withSr = true) {
  const sure = [pullOne(groups, rng, (g) => g.svt && g.r === 5), withSr ? pullOne(groups, rng, (g) => g.svt && g.r === 4) : null].filter(Boolean);
  return [...sure, ...Array.from({ length: 11 - sure.length }, () => pullOne(groups, rng))];
}

const isTop = (x) => x.svt && x.r === 5 && x.pu;
export const newRun = () => ({ pulls: 0, singles: 0, sq: 0, tickets: 0, hit: false, pityUsed: false, last: [], got: {} });

// Ajoute un lot de tirages au compteur. Garantie : au 330e tirage sans 5★ mis en avant, il tombe à coup sûr.
function add(run, cards, sq, groups, rng) {
  const out = cards.slice();
  let { pulls, hit, pityUsed } = run;
  const got = { ...run.got };
  const top = groups.find((g) => g.svt && g.r === 5 && g.pu);
  out.forEach((x, i) => {
    pulls += 1;
    if (top && !hit && pulls === PITY && !isTop(x)) { out[i] = { ...pullOne([top], rng), pity: true }; pityUsed = true; }
    if (isTop(out[i])) hit = true;
    const k = `${out[i].svt ? 's' : 'c'}${out[i].id}`;
    got[k] = { ...out[i], n: (got[k]?.n || 0) + 1 };
  });
  return { ...run, pulls, hit, pityUsed, sq: run.sq + sq, last: out, got };
}

export function runEleven(run, groups, rng) { return add(run, pullEleven(groups, rng), SQ_TEN, groups, rng); }
// À l'unité (3 quartz ou 1 ticket) : le 11e tirage est offert tous les 10.
export function runOne(run, groups, rng, ticket = false) {
  const singles = run.singles + 1;
  const n = singles % 10 === 0 ? 2 : 1;
  return { ...add(run, Array.from({ length: n }, () => pullOne(groups, rng)), ticket ? 0 : SQ_ONE, groups, rng), singles, tickets: run.tickets + (ticket ? 1 : 0) };
}
export function runGssr(run, groups, rng, withSr) { return add(run, pullGssr(groups, rng, withSr), SQ_GSSR, [], rng); }
// Par 11 jusqu'à obtenir la cible (au plus `max` fois).
export function runUntil(run, groups, rng, targetId, max = 100) {
  const key = `s${targetId}`;
  const before = run.got[key]?.n || 0;
  let r = run;
  for (let i = 0; i < max && (r.got[key]?.n || 0) === before; i++) r = runEleven(r, groups, rng);
  return r;
}

// Budget réel : { sq, tickets }. Ce qu'il en reste après les tirages déjà faits.
export const budgetLeft = (run, budget) => ({ sq: Math.max(0, (budget.sq || 0) - run.sq), tickets: Math.max(0, (budget.tickets || 0) - run.tickets) });
// Dépense le budget (tickets d'abord, puis quartz par 11, puis à l'unité) jusqu'à la cible, ou jusqu'au bout si
// targetId est null.
export function runBudget(run, budget, groups, rng, targetId = null) {
  const key = `s${targetId}`;
  const before = run.got[key]?.n || 0;
  let r = run;
  while (targetId == null || (r.got[key]?.n || 0) === before) {
    const left = budgetLeft(r, budget);
    if (left.tickets > 0) r = runOne(r, groups, rng, true);
    else if (left.sq >= SQ_TEN) r = runEleven(r, groups, rng);
    else if (left.sq >= SQ_ONE) r = runOne(r, groups, rng);
    else break;
  }
  return r;
}

// Ressources de l'inventaire utilisables pour invoquer : quartz (7 fragments = 1 quartz) et tickets.
export const FRAGMENTS_PER_SQ = 7;
export function ownedBudget(items = {}) {
  const fragments = items['11'] || 0;
  const fromFragments = Math.floor(fragments / FRAGMENTS_PER_SQ);
  return { sq: (items['2'] || 0) + fromFragments, tickets: items['4001'] || 0, free: items['2'] || 0, fragments, fromFragments };
}

// Taux d'un servant par tirage (0 à 1).
export function rateOf(groups, id) {
  return groups.reduce((s, g) => s + (g.svt && g.ids.includes(id) ? g.w / g.ids.length : 0), 0) / 100;
}
// Tirages possibles avec un budget (11e offert tous les 10).
export function pullsFor(sq, tickets) {
  const paid = Math.floor(Math.max(0, sq || 0) / SQ_ONE) + Math.max(0, Math.floor(tickets || 0));
  return paid + Math.floor(paid / 10);
}
// P(au moins k succès en n tirages).
export function atLeast(p, n, k) {
  if (k <= 0) return 1;
  if (n < k || p <= 0) return 0;
  let term = (1 - p) ** n;
  let below = term;
  for (let i = 1; i < k; i++) { term *= ((n - i + 1) / i) * (p / (1 - p)); below += term; }
  return Math.max(0, 1 - below);
}
// Idem avec la garantie du 330e tirage (seulement si la cible est le seul 5★ mis en avant).
export function chance(p, n, k = 1, pity = true) {
  if (!pity || n < PITY) return atLeast(p, n, k);
  const none = (1 - p) ** (PITY - 1);
  return none * atLeast(p, n - PITY, k - 1) + atLeast(p, n, k) - none * atLeast(p, n - PITY + 1, k);
}
