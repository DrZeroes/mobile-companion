import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestQuests, questInfo, fetchQuests, buildFarming } from './farming.mjs';

const domus = {
  itemIds: [6503, 6516], questIds: [1, 2, 3], apCosts: [40, 20, 10],
  sparseMatrix: { 0: { 0: 50, 1: 10, 2: 1 }, 1: { 2: 20 } },
};

test('bestQuests : trié par PA par objet', () => {
  const b = bestQuests(domus);
  assert.deepEqual(b[6503], [[1, 50], [2, 10], [3, 1]]); // 0,8 · 2 · 10 PA/objet
  assert.deepEqual(b[6516], [[3, 20]]);
  assert.equal(bestQuests(domus, 1)[6503].length, 1);
  assert.deepEqual(bestQuests(null), {});
});

test('questInfo : nom sur une ligne', () => {
  assert.deepEqual(questInfo({ name: 'Daily:\nArcher', spotName: 'Spot', warLongName: 'War\nX', consume: 40 }, true), ['Daily: Archer', 'Spot', 'War X', 40, 1]);
});

test('fetchQuests : NA, sinon JP, sinon ancien ; NA connu non redemandé', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const ok = (b) => ({ ok: true, status: 200, json: async () => b });
    if (url.includes('/NA/quest/1')) return ok({ name: 'A', spotName: 's', warLongName: 'w', consume: 40 });
    if (url.includes('/JP/quest/2')) return ok({ name: 'B', spotName: 's', warLongName: 'w', consume: 20 });
    return { ok: false, status: 404 };
  };
  const q = await fetchQuests([1, 2, 3, 4], { 3: ['C', 's', 'w', 10, 0], 4: ['D', 's', 'w', 5, 1] }, { fetchImpl, sleepImpl: async () => {} });
  assert.deepEqual(q[1], ['A', 's', 'w', 40, 1]);
  assert.deepEqual(q[2], ['B', 's', 'w', 20, 0]);
  assert.deepEqual(q[3], ['C', 's', 'w', 10, 0]);
  assert.deepEqual(q[4], ['D', 's', 'w', 5, 1]);
  assert.ok(!calls.some((u) => u.includes('/quest/4')));
});

test('buildFarming : quêtes inconnues retirées', () => {
  const f = buildFarming(domus, { 1: ['A', 's', 'w', 40, 1], 3: ['C', 's', 'w', 10, 0] });
  assert.deepEqual(f.items[6503], [[1, 50], [3, 1]]);
  assert.deepEqual(Object.keys(f.quests).sort(), ['1', '3']);
});
