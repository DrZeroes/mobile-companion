import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bannerGroups, bannerHeroes, daysUntil } from './banners.mjs';

const b = (name, start, end, extra = {}) => ({ name, start, end, focus: [], pool: null, ...extra });
const data = { banners: [
  b('Weekly', '2026-12-20T07:00:00Z', '2026-12-27T06:59:59Z'),
  b('Festival', '2026-12-15T07:00:00Z', '2027-01-18T06:59:59Z'),
  b('Old', '2026-12-01T07:00:00Z', '2026-12-10T06:59:59Z'),
  b('Soon over', '2026-12-13T07:00:00Z', '2026-12-20T06:59:59Z'),
] };

test('bannerGroups : en cours (fin la plus proche d\'abord) et à venir', () => {
  const { current, upcoming } = bannerGroups(data, '2026-12-18T10:00:00Z');
  assert.deepEqual(current.map((x) => x.name), ['Soon over', 'Festival']);
  assert.deepEqual(upcoming.map((x) => x.name), ['Weekly']);
  assert.deepEqual(bannerGroups(null, '2026-12-18T10:00:00Z'), { current: [], upcoming: [] });
});

test('bannerHeroes : vedettes ou liste de l\'invocation gratuite', () => {
  const owned = new Set(['A', 'C']);
  assert.deepEqual(bannerHeroes({ focus: ['A', 'B'] }, {}, owned), { ids: ['A', 'B'], owned: ['A'], missing: ['B'], isPool: false });
  const pool = bannerHeroes({ focus: [], pool: 'SHSpecialRate' }, { SHSpecialRate: ['C', 'D'] }, owned);
  assert.deepEqual([pool.owned, pool.missing, pool.isPool], [['C'], ['D'], true]);
  assert.deepEqual(bannerHeroes({ focus: [], pool: null }, {}, owned).ids, []);
});

test('daysUntil', () => {
  assert.equal(daysUntil('2026-12-20T06:59:59Z', '2026-12-18T10:00:00Z'), 2);
  assert.equal(daysUntil('2026-12-01T00:00:00Z', '2026-12-18T10:00:00Z'), 0);
});

import { gameTab, mergeManual } from './banners.mjs';

test('gameTab : Nouveautés / Recommandés / Retours', () => {
  assert.equal(gameTab({ type: 'Weekly Revival' }), 'revival');
  assert.equal(gameTab({ type: 'Hall of Forms Revival' }), 'revival');
  assert.equal(gameTab({ type: 'New Heroes' }), 'new');
  assert.equal(gameTab({ type: 'Special' }), 'new');
  assert.equal(gameTab({ type: 'Free Summon' }), 'recommended');
  assert.equal(gameTab({ type: 'Tempest Trials' }), 'recommended');
  assert.equal(gameTab({ type: 'Weekly Revival', tab: 'new' }), 'new');
});

test('mergeManual : ajoute les bannières à la main, retirées quand le wiki les liste', () => {
  const manual = { banners: [{ name: 'Cadeau de Fortuna', hideIf: 'Fortuna', start: 'a', end: 'b', focus: ['X'] }, { name: 'incomplète' }] };
  const merged = mergeManual({ banners: [{ name: 'Weekly' }], pools: { p: [] } }, manual);
  assert.deepEqual(merged.banners.map((b) => b.name), ['Weekly', 'Cadeau de Fortuna']);
  assert.equal(merged.banners[1].manual, true);
  assert.equal(merged.banners[1].type, 'Free Summon');
  assert.deepEqual(mergeManual({ banners: [{ name: "Free Summon: Fortuna's Gift" }] }, manual).banners.length, 1);
  assert.deepEqual(mergeManual(null, null), { banners: [], pools: {} });
});
