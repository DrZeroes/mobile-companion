// fgo/js/duel.mjs - classement de la wishlist par duels : on insère un servant dans la liste déjà classée
// en le comparant au milieu de l'intervalle restant (≈ log2(n) duels). Pur.
import { TIERS, setWantedTier } from './collection.mjs';

const UNRANKED = 'normal';

// Servants classés (hors « à classer »), du plus voulu au moins voulu. Sans ordre connu : en fin de palier.
export function rankedIds(wanted) {
  return Object.entries(wanted || {}).filter(([, w]) => w.priority !== UNRANKED)
    .sort(([ia, a], [ib, b]) => TIERS.indexOf(a.priority) - TIERS.indexOf(b.priority)
      || (a.order ?? Infinity) - (b.order ?? Infinity) || 0 || Number(ib) - Number(ia))
    .map(([id]) => id);
}

export const newDuel = (ranked) => ({ lo: 0, hi: ranked.length, round: 1 });
export const isDone = (d) => d.lo >= d.hi;
export const opponentIndex = (d) => (d.lo + d.hi) >> 1;
export const nextDuel = (d, better) => {
  const mid = opponentIndex(d);
  return better ? { lo: d.lo, hi: mid, round: d.round + 1 } : { lo: mid + 1, hi: d.hi, round: d.round + 1 };
};
// Nombre de manches au plus, manche en cours comprise.
export const maxRounds = (d) => d.round - 1 + Math.ceil(Math.log2(d.hi - d.lo + 1));

// Place le servant à la position `pos` de la liste classée. Il prend le palier de celui qu'il vient de battre
// (le suivant dans la liste), ou celui du dernier s'il finit en bas.
export function placeAt(col, id, pos, ranked) {
  const key = String(id);
  const list = ranked.filter((x) => x !== key);
  if (!list.length) return col;
  const tier = col.wanted[list[Math.min(pos, list.length - 1)]].priority;
  let next = setWantedTier(col, key, tier);
  const ordered = [...list.slice(0, pos), key, ...list.slice(pos)].filter((x) => next.wanted[x].priority === tier);
  const wanted = { ...next.wanted };
  ordered.forEach((x, i) => { wanted[x] = { ...wanted[x], order: i + 1 }; });
  next = { ...next, wanted };
  return next;
}
