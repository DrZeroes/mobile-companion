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

// Prochain duel : le servant le moins vu, contre celui de force la plus proche (parmi les moins vus), jamais deux fois
// la même paire. null quand chacun a eu `rounds` duels.
export function nextPair(duels, rates, ids, rounds = ROUNDS) {
  const live = ids.map(String).filter((id) => !rates.get(id)?.out);
  const games = (id) => rates.get(id)?.games || 0;
  const order = live.filter((id) => games(id) < rounds).sort((a, b) => games(a) - games(b) || shuffle(a) - shuffle(b));
  for (const a of order) {
    const pa = Math.log(rates.get(a)?.p ?? 1);
    let best = null;
    for (const b of live) {
      if (b === a || duelKey(a, b) in (duels || {})) continue;
      const cost = [Math.max(0, games(b) - games(a)), Math.abs(Math.log(rates.get(b)?.p ?? 1) - pa), shuffle(b)];
      const d = best ? cost[0] - best.cost[0] || cost[1] - best.cost[1] || cost[2] - best.cost[2] : -1;
      if (d < 0) best = { b, cost };
    }
    if (best) return [a, best.b];
  }
  return null;
}

// Avancement : manche en cours, duels restants (environ) jusqu'à `rounds` duels par servant, et % fait
// (les servants écartés comptent comme terminés ; 100 % seulement quand il ne reste rien).
export function progress(rates, ids, rounds = ROUNDS) {
  const live = ids.map(String).filter((id) => !rates.get(id)?.out);
  const games = live.map((id) => rates.get(id)?.games || 0);
  const left = Math.ceil(games.reduce((s, g) => s + Math.max(0, rounds - g), 0) / 2);
  const total = Math.ceil((ids.length * rounds) / 2);
  return {
    round: Math.min(rounds, (games.length ? Math.min(...games) : rounds) + 1),
    left,
    pct: left && total ? Math.max(0, Math.floor((1 - left / total) * 100)) : 100,
  };
}
