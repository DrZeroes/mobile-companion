import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { farmSpots, apFor } from './farming.mjs';

const farm = {
  quests: { 1: ['A', 'Spot', 'War', 40, 1], 2: ['B', 'Daily Quest', 'Daily Quests', 10, 1], 3: ['C', 'S', 'W', 20, 0] },
  items: { 6503: [[1, 50], [2, 10], [3, 40], [9, 99]] },
};

test('farmSpots : trié par PA par objet, quêtes inconnues ignorées', () => {
  const s = farmSpots(farm, 6503);
  assert.deepEqual(s.map((x) => x.id), ['3', '1', '2']); // 50 · 80 · 100 PA/objet
  assert.equal(s[0].na, false);
  assert.equal(s[2].daily, true);
  assert.equal(farmSpots(farm, 6503, 1).length, 1);
  assert.deepEqual(farmSpots(farm, 1), []);
  assert.deepEqual(farmSpots(null, 6503), []);
});

test('apFor : PA pour n objets', () => {
  const [best] = farmSpots(farm, 6503);
  assert.equal(apFor(3, best), 150);
  assert.equal(apFor(-1, best), 0);
});

test('farming.json : matériaux courants présents', async () => {
  const data = JSON.parse(await readFile(new URL('../data/farming.json', import.meta.url), 'utf8'));
  assert.ok(data.count >= 50);
  assert.ok(farmSpots(data, 6503).length > 0, 'Proof of Hero');
});
