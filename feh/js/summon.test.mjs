import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classesFor, newState, currentRates, newSession, openStone, orbsUntil, chanceStats, seeded, COSTS } from './summon.mjs';

const banner = { focus: ['F1', 'F2'], rates: { focus5: 3, r5: 3, sp4: 3, r4: 55, r3: 36 } };
const pools = { r5: ['S1'], specialRate: ['P1'], SHSpecialRate: [], r4: ['A', 'B'], r3: ['A'] };
const colors = { F1: 'r', F2: 'b', S1: 'g', P1: 'c', A: 'r', B: 'b' };
const colorOf = (id) => colors[id];
const sum = (xs) => xs.reduce((a, x) => a + x, 0);

test('classesFor : catégories avec héros connus seulement', () => {
  assert.deepEqual(classesFor(banner, pools).map((c) => c.key), ['focus5', 'r5', 'sp4', 'r4', 'r3']);
  assert.deepEqual(classesFor({ focus: [], rates: { focus5: 3 } }, {}), []);
});

test('currentRates : +0,5 % par 5 invocations sans vedette, Focus Charge', () => {
  const cls = classesFor(banner, pools);
  assert.deepEqual(currentRates(cls, newState()), [3, 3, 3, 55, 36]);
  const r = currentRates(cls, { ...newState(), streak: 10 }); // +1 %
  assert.ok(Math.abs(r[0] - 3.5) < 1e-9 && Math.abs(r[1] - 3.5) < 1e-9);
  assert.ok(Math.abs(sum(r) - 100) < 1e-9);
  const ch = currentRates(cls, { ...newState(), charge: 3 });
  assert.deepEqual([ch[0], ch[1]], [6, 0]);
});

test('openStone : coûts 5/4/4/4/3, compteurs, choix gratuit à 40', () => {
  const cls = classesFor(banner, pools);
  const st = newState();
  const ses = newSession(cls, st, seeded(1), colorOf);
  for (let i = 0; i < 5; i += 1) openStone(st, ses, i);
  assert.equal(st.orbs, 20);
  assert.equal(sum(COSTS), 20);
  assert.equal(openStone(st, ses, 0), null);
  st.pulls = 39;
  const s2 = newSession(cls, st, seeded(2), colorOf);
  openStone(st, s2, 0);
  assert.equal(st.sparks, 1);
  // vedette : remise à zéro
  const st3 = { ...newState(), streak: 12, charge: 2 };
  openStone(st3, { opened: 0, stones: [{ focus: true, stars: 5, open: false }] }, 0);
  assert.deepEqual([st3.streak, st3.charge], [0, 0]);
  const st4 = { ...newState(), streak: 12 };
  openStone(st4, { opened: 0, stones: [{ focus: false, stars: 5, open: false }] }, 0);
  assert.deepEqual([st4.streak, st4.charge], [13, 1]);
});

test('orbsUntil / chanceStats : le choix gratuit borne la dépense', () => {
  const cls = classesFor(banner, pools);
  const rng = seeded(42);
  for (let i = 0; i < 50; i += 1) assert.ok(orbsUntil(cls, 'F1', colorOf, { rng }) <= 40 * 5);
  const st = chanceStats(cls, 'F1', colorOf, { budget: 200, runs: 300, rng: seeded(7) });
  assert.equal(st.chance, 1);
  assert.ok(st.median > 0 && st.median <= st.p90);
  const noSpark = chanceStats(cls, 'F1', colorOf, { budget: 20, runs: 300, rng: seeded(7), useSpark: false });
  assert.ok(noSpark.chance > 0 && noSpark.chance < 0.5);
});
