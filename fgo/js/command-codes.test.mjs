import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listCommandCodes, ccEffectLines } from './command-codes.mjs';

const L = [
  { id: 1, no: 1, rarity: 3, naAvailable: true },
  { id: 2, no: 2, rarity: 5, naAvailable: true },
  { id: 3, no: 3, rarity: 5, naAvailable: false },
];

test('listCommandCodes : filtres et tris', () => {
  const ids = (p, o) => listCommandCodes(L, p, o).map((c) => c.id);
  assert.deepEqual(ids({ sort: 'new' }), [3, 2, 1]);
  assert.deepEqual(ids({ sort: 'old', naOnly: true }), [1, 2]);
  assert.deepEqual(ids({ sort: 'new', rarity: '5' }), [3, 2]);
  assert.deepEqual(ids({ sort: 'new', status: 'owned' }, { 1: 2 }), [1]);
  assert.deepEqual(ids({ sort: 'new', status: 'missing' }, { 1: 2 }), [3, 2]);
  assert.deepEqual(ids({ sort: 'copies' }, { 1: 2, 3: 1 }), [1, 3, 2]);
});

test('ccEffectLines : valeur en %, déclencheurs internes sans valeur', () => {
  const lines = ccEffectLines({ fx: [
    { buff: 'Critical Strength Up', unit: 'pct', values: [20] },
    { buff: 'Bonus Effect with Command Code Attack', unit: 'raw', values: [995550] },
  ] });
  assert.equal(lines[0].value, '20%');
  assert.equal(lines[1].value, null);
});
