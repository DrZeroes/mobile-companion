import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMysticCodes } from './mystic-codes.mjs';

const sv = (vals, extra = {}) => vals.map((Value) => ({ Rate: 1000, Turn: 1, Count: -1, Value, ...extra }));
const jpMc = (id, name) => ({
  id, name, maxLv: 10,
  extraAssets: { item: { male: `m${id}.png`, female: `f${id}.png` } },
  skills: [
    { id: id * 10 + 1, num: 0, name: 'JP skill', icon: 'i.png', coolDown: [15, 14], functions: [
      { funcType: 'addStateShort', funcTargetType: 'ptAll', buffs: [{ type: 'upAtk', name: 'ATK Up' }], svals: sv([200, 300]) },
      { funcType: 'gainNp', funcTargetType: 'ptOne', buffs: [], svals: sv([2000, 2500]) },
    ] },
    { id: id * 10 + 2, num: 0, name: 'Order', icon: null, coolDown: [12, 12], functions: [
      { funcType: 'replaceMember', funcTargetType: 'ptselectOneSub', buffs: [], svals: sv([1, 1]) },
      { funcType: 'addState', funcTargetType: 'ptOne', buffs: [{ type: 'guts', name: 'Guts' }], svals: sv([1000, 2000], { Count: 1 }) },
    ] },
  ],
});
const naMc = (id, name) => ({ id, name, skills: [{ id: id * 10 + 1, name: 'Buff All', detail: 'Increase ATK' }] });

test('buildMysticCodes : nom NA, effets convertis, valeurs inutiles masquées', () => {
  const [a, b] = buildMysticCodes([jpMc(20, 'Combat JP'), jpMc(470, 'Academy')], [naMc(20, 'Combat Uniform')], { today: '2026-12-18' });
  assert.equal(a.name, 'Combat Uniform');
  assert.equal(a.naAvailable, true);
  assert.equal(a.image, 'm20.png');
  assert.equal(a.skills[0].name, 'Buff All');
  assert.equal(a.skills[0].detail, 'Increase ATK');
  assert.deepEqual(a.skills[0].fx[0], { fn: 'addStateShort', buff: 'ATK Up', target: 'ptAll', unit: 'pct', values: [20, 30], turn: 1, count: null });
  assert.deepEqual(a.skills[0].fx[1].values, [20, 25]);
  assert.equal(a.skills[0].fx[1].unit, 'np');
  assert.equal(a.skills[1].fx[0].values, null);
  assert.deepEqual(a.skills[1].fx[1], { fn: 'addState', buff: 'Guts', target: 'ptOne', unit: 'raw', values: [1000, 2000], turn: 1, count: 1 });
  assert.equal(a.skills[1].detail, null);
  assert.equal(b.naAvailable, false);
  assert.equal(b.name, 'Academy');
  assert.equal(a.addedNA, null); // premier passage : date inconnue
});

test('buildMysticCodes : un Mystic Code qui arrive en NA est daté du jour, la date est ensuite gardée', () => {
  const prev = buildMysticCodes([jpMc(20, 'A'), jpMc(470, 'B')], [naMc(20, 'A')], { today: '2026-01-01' });
  const next = buildMysticCodes([jpMc(20, 'A'), jpMc(470, 'B'), jpMc(480, 'C')], [naMc(20, 'A'), naMc(470, 'B')], { prev, today: '2026-12-18' });
  assert.deepEqual(next.map((m) => m.addedNA), [null, '2026-12-18', null]);
  const later = buildMysticCodes([jpMc(470, 'B')], [naMc(470, 'B')], { prev: next, today: '2027-01-05' });
  assert.equal(later[0].addedNA, '2026-12-18');
});
