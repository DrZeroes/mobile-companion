// fgo/js/duel.mjs - duels entre servants : seuls les résultats sont gardés ({ 'a-b': gagnant, ou 0 si aucun des deux
// n'intéresse }, a < b) ; notes, classement et prochain duel en sont déduits. Sans lien avec la wishlist. Pur.
import { TIERS } from './collection.mjs';

export const ROUNDS = 7; // duels par servant pour un classement fiable

// Wishlist classée par paliers (hors « à classer »), du plus voulu au moins voulu.
export function rankedIds(wanted) {
  return Object.entries(wanted || {}).filter(([, w]) => w.priority !== 'normal')
    .sort(([ia, a], [ib, b]) => TIERS.indexOf(a.priority) - TIERS.indexOf(b.priority)
      || (a.order ?? Infinity) - (b.order ?? Infinity) || Number(ib) - Number(ia))
    .map(([id]) => id);
}

// Listes proposées. « Limité » = invocable seulement pendant certaines bannières.
export const SCOPES = ['ssr', 'ssrLimited', 'limited', 'all', 'gssr'];
const isLimited = (s) => (s.obtain || []).includes('limited');
// naOnly : seulement ceux déjà sortis sur NA (sans effet sur le GSSR, dont la liste est déjà fixée).
export function scopeServants(servants, scope, { naOnly = true, gssr = [] } = {}) {
  if (scope === 'gssr') return gssr;
  return servants.filter((s) => (!naOnly || s.naAvailable)
    && (!scope.startsWith('ssr') || s.rarity === 5)
    && (!scope.toLowerCase().endsWith('limited') || isLimited(s)));
}

export const duelKey = (a, b) => (Number(a) < Number(b) ? `${a}-${b}` : `${b}-${a}`);
export const setDuel = (col, a, b, winner) => ({ ...col, duels: { ...col.duels, [duelKey(a, b)]: Number(winner) || 0 } });
export function undoDuel(col, key) {
  const { [key]: _drop, ...duels } = col.duels;
  return { ...col, duels };
}

// id → { games, wins, out, p } ; p = force (modèle de Bradley-Terry), 1 = moyenne.
// out : écarté par « aucun des deux », sauf s'il a gagné ailleurs. Deux duels fictifs contre la moyenne (un gagné,
// un perdu) évitent les notes extrêmes après peu de duels.
export function rateDuels(duels, ids = []) {
  const rows = new Map();
  const row = (id) => {
    const k = String(id);
    if (!rows.has(k)) rows.set(k, { games: 0, wins: 0, none: 0, p: 1, vs: [] });
    return rows.get(k);
  };
  ids.forEach(row);
  for (const [key, winner] of Object.entries(duels || {})) {
    const [a, b] = key.split('-');
    const [ra, rb] = [row(a), row(b)];
    ra.games += 1;
    rb.games += 1;
    if (!winner) { ra.none += 1; rb.none += 1; continue; }
    (String(winner) === a ? ra : rb).wins += 1;
    ra.vs.push(rb);
    rb.vs.push(ra);
  }
  for (let i = 0; i < 40; i++) {
    const next = [...rows.values()].map((r) => (r.wins + 1) / (2 / (r.p + 1) + r.vs.reduce((s, o) => s + 1 / (r.p + o.p), 0)));
    [...rows.values()].forEach((r, k) => { r.p = next[k]; });
  }
  return new Map([...rows].map(([id, r]) => [id, { games: r.games, wins: r.wins, p: r.p, out: r.none > 0 && !r.wins }]));
}

// Note sur 10 : chances de battre un servant moyen. Jamais vu en duel = 5 ; écarté = 0.
export const duelPoints = (r) => (!r ? 5 : r.out ? 0 : (10 * r.p) / (1 + r.p));

// Tier list d'envie : rang selon la note.
export const WISH_RANKS = ['S', 'A', 'B', 'C', 'D'];
const RANK_MIN = { S: 8, A: 6.2, B: 4, C: 2, D: 0 };
export const rankOf = (points) => WISH_RANKS.find((r) => points >= RANK_MIN[r]);

// Classement des servants déjà vus en duel, du préféré au moins aimé (écartés à la fin).
export function ranking(rates, ids) {
  return ids.map(String).filter((id) => rates.get(id)?.games)
    .sort((a, b) => duelPoints(rates.get(b)) - duelPoints(rates.get(a)) || rates.get(b).wins - rates.get(a).wins || Number(a) - Number(b));
}

// Ordre mélangé mais stable, pour ne pas voir les classes à la suite.
const shuffle = (id) => { let x = Math.imul(Number(id) + 1, 0x9E3779B1); x = Math.imul(x ^ (x >>> 15), 0x85EBCA6B); return (x ^ (x >>> 13)) >>> 0; };

// État des duels pour une liste. jp : ids pas encore sortis sur NA ; chacun doit avoir affronté au moins BRIDGE
// servants déjà sortis, sinon les deux groupes ne sont pas comparables entre eux.
export const BRIDGE = 3;
function standing(duels, rates, ids, jp) {
  const live = ids.map(String).filter((id) => !rates.get(id)?.out);
  const games = (id) => rates.get(id)?.games || 0;
  const sorted = live.map(games).sort((a, b) => a - b);
  const median = sorted.length ? sorted[sorted.length >> 1] : 0;
  const cross = new Map();
  for (const key of Object.keys(duels || {})) {
    const [a, b] = key.split('-');
    if (jp.has(a) !== jp.has(b)) { const id = jp.has(a) ? a : b; cross.set(id, (cross.get(id) || 0) + 1); }
  }
  const bridge = live.filter((id) => !jp.has(id)).length >= BRIDGE;
  return {
    live, games,
    isNew: (id) => median - games(id) >= 2, // ajouté alors que les autres sont déjà classés
    toBridge: (id) => (bridge && jp.has(id) ? Math.max(0, BRIDGE - (cross.get(id) || 0)) : 0),
  };
}

// Prochain duel : le servant le moins vu, contre celui de force la plus proche, jamais deux fois la même paire.
// Adversaire pris parmi les moins vus ; pour un nouveau venu, parmi les servants déjà classés (sinon les nouveaux
// ne se battraient qu'entre eux). null quand chacun a eu `rounds` duels.
export function nextPair(duels, rates, ids, rounds = ROUNDS, jp = new Set()) {
  const { live, games, isNew, toBridge } = standing(duels, rates, ids, jp);
  const force = (id) => Math.log(rates.get(id)?.p ?? 1);
  const order = live.filter((id) => games(id) < rounds || toBridge(id)).sort((a, b) => games(a) - games(b) || shuffle(a) - shuffle(b));
  for (const a of order) {
    const bridging = toBridge(a) > 0 && (games(a) >= rounds || isNew(a));
    const known = bridging || isNew(a);
    let best = null;
    for (const b of live) {
      if (b === a || duelKey(a, b) in (duels || {}) || (bridging && jp.has(b))) continue;
      const far = Math.abs(force(b) - force(a));
      const cost = known
        ? [isNew(b) ? 1 : 0, far + 0.15 * Math.max(0, games(b) - rounds), shuffle(b)] // varie les adversaires
        : [Math.max(0, games(b) - games(a)), far, shuffle(b)];
      const d = best ? cost[0] - best.cost[0] || cost[1] - best.cost[1] || cost[2] - best.cost[2] : -1;
      if (d < 0) best = { b, cost };
    }
    if (best) return [a, best.b];
  }
  return null;
}

// Avancement : manche en cours, duels restants (environ) jusqu'à `rounds` duels par servant, et % fait
// (les servants écartés comptent comme terminés ; 100 % seulement quand il ne reste rien).
// bridge : il ne reste que des duels entre servants JP et NA.
export function progress(duels, rates, ids, rounds = ROUNDS, jp = new Set()) {
  const { live, games, isNew, toBridge } = standing(duels, rates, ids, jp);
  let half = 0; // duels qui en font avancer deux à la fois
  let single = 0;
  for (const id of live) {
    const miss = Math.max(0, rounds - games(id));
    if (isNew(id)) single += Math.max(miss, toBridge(id));
    else { half += miss; single += Math.max(0, toBridge(id) - miss); }
  }
  const left = Math.ceil(half / 2 + single);
  const total = Math.ceil((ids.length * rounds) / 2);
  const least = live.length ? Math.min(...live.map(games)) : rounds;
  return {
    round: Math.min(rounds, least + 1),
    left,
    pct: left && total ? Math.max(0, Math.floor((1 - left / total) * 100)) : 100,
    bridge: left > 0 && least >= rounds,
  };
}
