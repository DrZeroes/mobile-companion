import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readGroups, standardGroups, pullOne, pullEleven, pullGssr, newRun, runEleven, runOne, runUntil, runGssr, rateOf, pullsFor, atLeast, chance, PITY,
} from './gacha.mjs';

// Hasard reproductible (mulberry32).
const seeded = (a) => () => {
  a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const G = [
  { svt: true, r: 5, w: 0.8, pu: true, ids: [1] }, { svt: true, r: 5, w: 0.2, pu: false, ids: [2, 3] }, { svt: true, r: 4, w: 3, pu: false, ids: [4] },
  { svt: true, r: 3, w: 40, pu: false, ids: [5] }, { svt: false, r: 5, w: 4, pu: false, ids: [6] }, { svt: false, r: 4, w: 12, pu: false, ids: [7] }, { svt: false, r: 3, w: 40, pu: false, ids: [8] },
];
const near = (a, b, e) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('taux respectés sur un grand nombre de tirages', () => {
  const rng = seeded(1);
  const n = 200000;
  let top = 0; let svt3 = 0;
  for (let i = 0; i < n; i++) { const x = pullOne(G, rng); if (x.id === 1 && x.svt) top += 1; if (x.svt && x.r === 3) svt3 += 1; }
  near(top / n, 0.008, 0.001);
  near(svt3 / n, 0.4, 0.01);
  near(rateOf(G, 2), 0.001, 1e-12);
});

test('tirage de 11 : toujours une carte 4★+ et un servant ; GSSR : 5★ et 4★ garantis', () => {
  const rng = seeded(2);
  for (let i = 0; i < 3000; i++) {
    const c = pullEleven(G, rng);
    assert.equal(c.length, 11);
    assert.ok(c.some((x) => x.r >= 4) && c.some((x) => x.svt));
  }
  const g = pullGssr(G, rng);
  assert.equal(g.length, 11);
  assert.deepEqual([g[0].svt, g[0].r, g[1].svt, g[1].r], [true, 5, true, 4]);
  assert.equal(runGssr(newRun(), G, rng, true).sq, 15);
});

test('garantie au 330e tirage, une seule fois', () => {
  const never = G.filter((g) => !g.pu).concat({ svt: true, r: 5, w: 1e-12, pu: true, ids: [1] });
  const rng = seeded(3);
  let r = newRun();
  for (let i = 0; i < 29; i++) r = runEleven(r, never, rng);
  assert.equal(r.hit, false);
  r = runEleven(r, never, rng);
  assert.deepEqual([r.pulls, r.sq, r.got.s1.n, r.pityUsed, r.last[10].pity], [PITY, 900, 1, true, true]);
  for (let i = 0; i < 30; i++) r = runEleven(r, never, rng);
  assert.equal(r.got.s1.n, 1);
  assert.equal(runUntil(newRun(), never, rng, 1).sq, 900);
});

test('à l’unité : 11e offert', () => {
  const rng = seeded(4);
  let r = newRun();
  for (let i = 0; i < 10; i++) r = runOne(r, G, rng);
  assert.deepEqual([r.pulls, r.sq, r.last.length], [11, 30, 2]);
  assert.deepEqual([pullsFor(30, 0), pullsFor(29, 1), pullsFor(900, 0), pullsFor(0, 0)], [11, 11, PITY, 0]);
});

test('probabilités : formule, garantie, cohérentes avec la simulation', () => {
  near(atLeast(0.008, 100, 1), 1 - 0.992 ** 100, 1e-12);
  near(atLeast(0.5, 3, 2), 0.5, 1e-12);
  near(chance(0.008, PITY, 1), 1, 1e-9);
  assert.ok(chance(0.008, PITY - 1, 1) < 0.94);
  near(chance(0.008, PITY, 1, false), 1 - 0.992 ** 330, 1e-12);
  // NP2 ou plus en 440 tirages, garantie comprise.
  const rng = seeded(5);
  const solo = [{ svt: true, r: 5, w: 0.8, pu: true, ids: [1] }, { svt: false, r: 4, w: 59.2, pu: false, ids: [7] }, { svt: true, r: 3, w: 40, pu: false, ids: [5] }];
  let ok = 0;
  const n = 1500;
  for (let i = 0; i < n; i++) { let r = newRun(); for (let k = 0; k < 40; k++) r = runEleven(r, solo, rng); if (r.got.s1.n >= 2) ok += 1; }
  near(ok / n, chance(0.008, 440, 2), 0.04);
});

test('standardGroups / readGroups : total 100 %', () => {
  const S = [{ id: 1, rarity: 5, obtain: ['limited'] }, { id: 2, rarity: 5, obtain: ['permanent'] }, { id: 4, rarity: 4, obtain: ['permanent'] }, { id: 9, rarity: 4, obtain: ['permanent'] }, { id: 5, rarity: 3, obtain: ['permanent'] }];
  const C = [3, 4, 5].map((r) => ({ id: r, rarity: r, obtain: 'permanent' }));
  const g = standardGroups(1, [S[0], S[2]], S, C);
  near(g.reduce((s, x) => s + x.w, 0), 100, 1e-9);
  near(rateOf(g, 1), 0.008, 1e-12);
  near(rateOf(g, 4), 0.015, 1e-12);
  assert.deepEqual(readGroups([[1, 5, 0.8, 1, 0]], [[7]]), [{ svt: true, r: 5, w: 0.8, pu: true, ids: [7] }]);
});

test('budget réel : tickets puis quartz, jamais dépassé, même total que pullsFor', async () => {
  const { runBudget, budgetLeft, ownedBudget } = await import('./gacha.mjs');
  const groups = [{ svt: true, r: 5, w: 1, pu: false, ids: [1] }, { svt: true, r: 4, w: 99, pu: false, ids: [2] }];
  for (const budget of [{ sq: 395, tickets: 250 }, { sq: 29, tickets: 1 }, { sq: 2, tickets: 0 }, { sq: 900, tickets: 0 }]) {
    const r = runBudget(newRun(), budget, groups, () => 0.5);
    assert.equal(r.pulls, pullsFor(budget.sq, budget.tickets));
    assert.deepEqual(budgetLeft(r, budget), { sq: budget.sq % 3, tickets: 0 });
  }
  const hit = runBudget(newRun(), { sq: 300, tickets: 5 }, groups, () => 0, 1);
  assert.deepEqual([hit.pulls, hit.tickets, hit.sq], [1, 1, 0]);
  assert.deepEqual(ownedBudget({ 2: 345, 11: 351, 4001: 250 }), { sq: 395, tickets: 250, free: 345, fragments: 351, fromFragments: 50 });
  assert.deepEqual([ownedBudget().sq, ownedBudget().tickets], [0, 0]);
});

test('tirage de 11 : les garanties ne gonflent pas les taux des 5★ et des servants 4★', () => {
  const groups = [[1, 5, 0.8, 1], [1, 5, 0.2, 2], [1, 4, 3, 3], [1, 3, 40, 4], [0, 5, 4, 5], [0, 4, 12, 6], [0, 3, 40, 7]].map(([svt, r, w, id]) => ({ svt: !!svt, r, w, pu: id === 1, ids: [id] }));
  let seed = 7;
  const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const N = 200000;
  const n = {};
  let multi = 0;
  for (let k = 0; k < N; k++) {
    const out = pullEleven(groups, rand);
    if (!(out.some((x) => x.r >= 4) && out.some((x) => x.svt))) assert.fail('garantie manquante');
    for (const x of out) n[x.id] = (n[x.id] || 0) + 1;
    if (out.some((x) => x.id === 1)) multi += 1;
  }
  const near = (got, want, tol) => assert.ok(Math.abs(got - want) < tol, `${got} au lieu de ${want}`);
  near((100 * n[1]) / (N * 11), 0.8, 0.02);
  near((100 * n[3]) / (N * 11), 3, 0.05);
  near((100 * n[5]) / (N * 11), 4, 0.05);
  near(100 * (multi / N), 100 * chance(0.008, 11), 0.2);
});
