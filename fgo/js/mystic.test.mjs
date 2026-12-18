import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listMysticCodes, releaseRank, fxValue, cooldown } from './mystic.mjs';

const list = [{ id: 1, naAvailable: true }, { id: 470, naAvailable: false }, { id: 20, naAvailable: true }];

test('listMysticCodes : filtres et tris', () => {
  const ids = (p, o) => listMysticCodes(list, p, o).map((m) => m.id);
  assert.deepEqual(ids({ status: 'all', naOnly: false, sort: 'new' }), [470, 20, 1]);
  assert.deepEqual(ids({ status: 'all', naOnly: true, sort: 'old' }), [1, 20]);
  const owned = { 1: { level: 10 }, 20: { level: 3 } };
  assert.deepEqual(ids({ status: 'owned', naOnly: false, sort: 'level' }, owned), [1, 20]);
  assert.deepEqual(ids({ status: 'missing', naOnly: false, sort: 'new' }, owned), [470]);
  assert.equal(list[0].id, 1); // liste d'origine non triée sur place
});

test('releaseRank, fxValue, cooldown', () => {
  assert.equal(releaseRank(list, 470), 3);
  assert.equal(fxValue({ unit: 'pct', values: [20, 22.5] }, 2, 'fr'), '22,5 %');
  assert.equal(fxValue({ unit: 'raw', values: [1000, 3000] }, 10, 'en'), '3,000');
  assert.equal(fxValue({ unit: null, values: null }, 1), null);
  assert.equal(cooldown({ cd: [15, 14, 13] }, 2), 14);
  assert.equal(cooldown({ cd: [] }, 2), null);
});
