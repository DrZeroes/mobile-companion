// feh/js/summon.mjs - simulateur d'invocation FEH. Pur : le hasard (rng → [0, 1[) est passé en paramètre.
// Règles reproduites : sessions de 5 pierres (5, 4, 4, 4, 3 orbes) ; +0,5 % de 5★ toutes les 5 invocations sans
// 5★ en vedette (pris sur les 4★ / 3★ au prorata) ; un 5★ en vedette remet à zéro, un 5★ hors vedette non ;
// Focus Charge : après 3 héros 5★ hors vedette, leur taux passe aux vedettes ; un héros en vedette au choix
// toutes les 40 invocations sur la bannière.

export const COSTS = [5, 4, 4, 4, 3];
export const SPARK = 40;
export const CHARGE = 3;

// Catégories de tirage d'une bannière : taux (%) et héros possibles. Sans héros connus, la catégorie est ignorée.
export function classesFor(banner, pools = {}) {
  const r = banner?.rates || {};
  const out = [];
  const push = (key, rate, ids, stars, focus = false) => { if (rate > 0 && ids?.length) out.push({ key, rate, ids, stars, focus }); };
  push('focus5', r.focus5, banner?.focus, 5, true);
  push('r5', r.r5, pools.r5, 5);
  push('shsp4', r.shsp4, pools.SHSpecialRate, 4);
  push('sp4', r.sp4, pools.specialRate, 4);
  push('r4', r.r4, pools.r4, 4);
  push('r3', r.r3, pools.r3, 3);
  return out;
}

export const newState = () => ({ pulls: 0, orbs: 0, streak: 0, charge: 0, sparks: 0, sparkUsed: 0 });

// Taux du moment (%), dans l'ordre des catégories.
export function currentRates(classes, st) {
  const rates = classes.map((c) => c.rate);
  const iF = classes.findIndex((c) => c.key === 'focus5');
  const i5 = classes.findIndex((c) => c.key === 'r5');
  if (st.charge >= CHARGE && iF >= 0 && i5 >= 0) { rates[iF] += rates[i5]; rates[i5] = 0; }
  const bonus = Math.floor(st.streak / 5) * 0.5;
  const five = rates.reduce((a, r, i) => a + (classes[i].stars === 5 ? r : 0), 0);
  const rest = rates.reduce((a, r) => a + r, 0) - five;
  if (bonus > 0 && five > 0 && rest > 0) {
    const add = Math.min(bonus, rest);
    return rates.map((r, i) => (classes[i].stars === 5 ? r + (add * r) / five : r - (add * r) / rest));
  }
  return rates;
}

function pickIndex(weights, rng) {
  const total = weights.reduce((a, w) => a + w, 0);
  let x = rng() * total;
  for (let i = 0; i < weights.length; i += 1) { x -= weights[i]; if (x < 0) return i; }
  return weights.length - 1;
}

// Nouvelle session : 5 pierres tirées aux taux du moment (fixes pendant la session).
export function newSession(classes, st, rng, colorOf) {
  const rates = currentRates(classes, st);
  return {
    opened: 0,
    stones: Array.from({ length: 5 }, () => {
      const c = classes[pickIndex(rates, rng)];
      const id = c.ids[Math.floor(rng() * c.ids.length)];
      return { key: c.key, stars: c.stars, focus: c.focus, id, color: colorOf(id) || 'g', open: false };
    }),
  };
}

// Ouvre une pierre : coût, compteurs, choix gratuit tous les 40. Renvoie la pierre (ou null si déjà ouverte).
export function openStone(st, session, i) {
  const s = session.stones[i];
  if (!s || s.open) return null;
  st.orbs += COSTS[session.opened];
  session.opened += 1;
  s.open = true;
  st.pulls += 1;
  if (s.focus) { st.streak = 0; st.charge = 0; } else {
    st.streak += 1;
    if (s.stars === 5) st.charge += 1;
  }
  if (st.pulls % SPARK === 0) st.sparks += 1;
  return s;
}

// Combien d'orbes pour avoir `targetId` (vedette) : on ouvre toutes les pierres de sa couleur, sinon une seule.
// Renvoie le nombre d'orbes dépensés au moment où on l'a (choix gratuit compris si useSpark), au plus `cap`.
export function orbsUntil(classes, targetId, colorOf, { rng, useSpark = true, cap = 5000 }) {
  const st = newState();
  const color = colorOf(targetId) || 'g';
  while (st.orbs < cap) {
    const ses = newSession(classes, st, rng, colorOf);
    let idx = ses.stones.map((s, i) => (s.color === color ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) idx = [0];
    for (const i of idx) {
      const s = openStone(st, ses, i);
      if (s.id === targetId) return st.orbs;
      if (useSpark && st.sparks > 0) return st.orbs;
    }
  }
  return Infinity;
}

// Statistiques sur `runs` essais : chance d'y arriver avec `budget` orbes, médiane, 9 fois sur 10.
export function chanceStats(classes, targetId, colorOf, { budget, runs = 2000, rng, useSpark = true }) {
  const all = Array.from({ length: runs }, () => orbsUntil(classes, targetId, colorOf, { rng, useSpark })).sort((a, b) => a - b);
  const at = (q) => all[Math.min(all.length - 1, Math.floor(q * all.length))];
  return { chance: all.filter((o) => o <= budget).length / runs, median: at(0.5), p90: at(0.9) };
}

// Hasard reproductible (tests) : mulberry32.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
