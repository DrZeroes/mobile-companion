// fgo/js/class-score.mjs - plateaux Class Score : chemin, coût, bonus obtenus, conseils. Pur, sans DOM.
// board = un plateau de data/class-boards.json ; unlocked / target = listes d'ids de cases.
// Les liens sont orientés (case précédente → suivante) ; les cases « start » s'ouvrent sans rien.

// Intérêt par type d'effet (conseils, ordre des bonus).
export const WEIGHTS = { spell: 10, np: 9, card: 6, crit: 4, star: 2, extra: 1, other: 1 };
// Valeur la plus forte d'une case, par type : une case à +2 % vaut la moitié d'une case à +4 %.
const BEST = { np: 5, card: 4, crit: 8, star: 10, extra: 10 };

// Relais : ni effet ni coût, il fait seulement partie du chemin.
export const isFree = (sq) => !sq?.effect && !sq?.cost;
const byIdOf = (board) => new Map(board.squares.map((s) => [s.id, s]));

function nextMap(board) {
  const next = new Map([[0, board.squares.filter((s) => s.start).map((s) => s.id)]]); // 0 = avant les cases de départ
  for (const [a, b] of board.lines) next.set(a, [...(next.get(a) || []), b]);
  return next;
}

// Cases à débloquer pour atteindre id, dans l'ordre ; [] si déjà débloquée, null si injoignable.
export function pathTo(board, unlocked, id) {
  const done = new Set(unlocked);
  if (done.has(id)) return [];
  const next = nextMap(board);
  const prev = new Map();
  const seen = new Set([0, ...done]);
  const queue = [0, ...done];
  while (queue.length) {
    const cur = queue.shift();
    for (const n of next.get(cur) || []) {
      if (seen.has(n)) continue;
      seen.add(n);
      prev.set(n, cur);
      if (n === id) {
        const path = [];
        for (let p = n; p !== 0 && !done.has(p); p = prev.get(p)) path.unshift(p);
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

const sorted = (ids) => [...new Set(ids)].sort((a, b) => a - b);

export function unlockWithPath(board, unlocked, id) {
  const added = pathTo(board, unlocked, id);
  return added ? { unlocked: sorted([...unlocked, ...added]), added } : null;
}

// Reverrouille une case, et ce qui n'est plus relié au départ par des cases débloquées.
export function relock(board, unlocked, id) {
  const keep = new Set(unlocked.filter((x) => x !== id));
  const next = nextMap(board);
  const reached = new Set();
  const queue = [0];
  while (queue.length) {
    for (const n of next.get(queue.shift()) || []) {
      if (keep.has(n) && !reached.has(n)) {
        reached.add(n);
        queue.push(n);
      }
    }
  }
  return sorted([...reached]);
}

// Toutes les cases à payer pour atteindre les cases visées (chemins partagés comptés une fois).
export function targetPathIds(board, unlocked, target) {
  let cur = [...unlocked];
  const out = [];
  for (const id of target) {
    const r = unlockWithPath(board, cur, id);
    if (!r) continue;
    out.push(...r.added);
    cur = r.unlocked;
  }
  return out;
}

// Même forme que projectCost (sumCosts, spendItems).
export function boardCost(board, ids) {
  const byId = byIdOf(board);
  const out = { qp: 0, items: {}, exp: 0, embers: 0, grails: 0 };
  for (const id of ids) {
    const c = byId.get(id)?.cost;
    if (!c) continue;
    out.qp += c[0];
    for (const [item, n] of c[1]) out.items[item] = (out.items[item] || 0) + n;
  }
  return out;
}

// Un coût par plateau qui a des cases visées (pour l'onglet Ressources).
export function classScoreCosts(collection, boards) {
  return (boards || []).map((b) => {
    const cs = collection.classScore?.[b.id];
    return cs?.target?.length ? boardCost(b, targetPathIds(b, cs.unlocked, cs.target)) : null;
  }).filter(Boolean);
}

const colorOf = (name) => (/buster/i.test(name) ? 'buster' : /arts/i.test(name) ? 'arts' : /quick/i.test(name) ? 'quick' : null);

export function bonuses(board, unlocked) {
  const done = new Set(unlocked);
  const sums = new Map();
  let spells = 0;
  let spellTotal = 0;
  let total = 0;
  let count = 0;
  for (const s of board.squares) {
    if (s.cost) {
      total += 1;
      if (done.has(s.id)) count += 1;
    }
    if (!s.effect) continue;
    if (s.effect.kind === 'spell') {
      spellTotal += 1;
      if (done.has(s.id)) spells += 1;
      continue;
    }
    if (s.effect.value == null) continue;
    const cur = sums.get(s.effect.name) || { label: s.effect.name, kind: s.effect.kind, color: colorOf(s.effect.name), value: 0, max: 0 };
    cur.max = Math.round((cur.max + s.effect.value) * 100) / 100;
    if (done.has(s.id)) cur.value = Math.round((cur.value + s.effect.value) * 100) / 100;
    sums.set(s.effect.name, cur);
  }
  // Tous les effets du plateau (value = obtenu, max = tout le plateau), les plus utiles d'abord.
  const list = [...sums.values()].sort((a, b) => WEIGHTS[b.kind] - WEIGHTS[a.kind] || a.label.localeCompare(b.label));
  return { list, spells, spellTotal, done: count, total };
}

// Prochaines cases conseillées : effet utile et proche d'abord ; ce qu'on ne peut pas payer passe après.
export function advice(board, unlocked, stock = {}, n = 5) {
  const done = new Set(unlocked);
  const byId = byIdOf(board);
  const out = [];
  for (const s of board.squares) {
    if (done.has(s.id) || !s.effect) continue;
    const path = pathTo(board, unlocked, s.id);
    if (!path) continue;
    const cost = boardCost(board, path);
    const missing = Object.entries(cost.items)
      .map(([id, k]) => ({ id, n: k - (stock[id] || 0) }))
      .filter((m) => m.n > 0);
    const qpShort = Math.max(0, cost.qp - (stock.qp || 0));
    const value = s.effect.value == null || !BEST[s.effect.kind] ? 1 : Math.min(1, s.effect.value / BEST[s.effect.kind]);
    const steps = path.filter((id) => !isFree(byId.get(id))).length || 1;
    out.push({ id: s.id, square: s, path, cost, missing, qpShort, ready: !missing.length && !qpShort, score: (WEIGHTS[s.effect.kind] * value) / steps });
  }
  return out.sort((a, b) => Number(b.ready) - Number(a.ready) || b.score - a.score || a.id - b.id).slice(0, n);
}
