import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCommandCodes } from './command-codes.mjs';

const cc = (id, no, extra = {}) => ({
  id, collectionNo: no, name: `CC ${no}`, rarity: 5, illustrator: 'X',
  extraAssets: { faces: { cc: { [id]: `face${id}.png` } }, charaGraph: { cc: { [id]: `art${id}.png` } } },
  skills: [{ id: 1, detail: 'JP text', functions: [{ funcType: 'addStateShort', buffs: [{ name: 'Critical Strength Up', type: 'upCriticaldamage' }], svals: [{ Value: 200, Turn: -1, Count: -1 }] }] }],
  ...extra,
});

test('buildCommandCodes : JP complet, texte anglais si sorti en NA, tri par n°', () => {
  const jp = [cc(20, 2), cc(10, 1)];
  const na = [{ ...cc(10, 1), name: 'NA name', skills: [{ id: 1, detail: 'Increase crit by 20%' }] }];
  const list = buildCommandCodes(jp, na);
  assert.deepEqual(list.map((c) => c.no), [1, 2]);
  assert.equal(list[0].name, 'NA name');
  assert.equal(list[0].detail, 'Increase crit by 20%');
  assert.equal(list[0].naAvailable, true);
  assert.equal(list[1].detail, null);
  assert.equal(list[1].naAvailable, false);
  assert.equal(list[1].image, 'face20.png');
  assert.equal(list[1].art, 'art20.png');
  assert.deepEqual(list[1].fx[0].values, [20]);
  assert.equal(list[1].fx[0].buff, 'Critical Strength Up');
});
