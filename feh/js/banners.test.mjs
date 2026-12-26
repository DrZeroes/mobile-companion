import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bannerGroups, bannerHeroes, daysUntil, bannerTitle } from './banners.mjs';

const b = (name, start, end, extra = {}) => ({ name, start, end, focus: [], pool: null, ...extra });
const data = { banners: [
  b('Weekly', '2026-12-20T07:00:00Z', '2026-12-27T06:59:59Z'),
  b('Festival', '2026-12-15T07:00:00Z', '2027-01-18T06:59:59Z'),
  b('Old', '2026-12-01T07:00:00Z', '2026-12-10T06:59:59Z'),
  b('Soon over', '2026-12-13T07:00:00Z', '2026-12-20T06:59:59Z'),
] };

test('bannerGroups : en cours (la plus récente d\'abord) et à venir', () => {
  const { current, upcoming } = bannerGroups(data, '2026-12-18T10:00:00Z');
  assert.deepEqual(current.map((x) => x.name), ['Festival', 'Soon over']); // la plus récente d'abord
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
  assert.equal(gameTab({ type: 'Hall of Forms' }), 'revival');
  assert.equal(gameTab({ type: 'New Heroes' }), 'new');
  assert.equal(gameTab({ type: 'Special' }), 'new');
  assert.equal(gameTab({ type: 'Free Summon' }), 'recommended');
  assert.equal(gameTab({ type: 'Tempest Trials' }), 'revival');
  assert.equal(gameTab({ type: 'New Power' }), 'revival');
  assert.equal(gameTab({ type: 'Other' }), 'recommended');
  assert.equal(gameTab({ type: 'Free Summon', name: 'Free Summon: Arena Reward 9' }), 'revival');
  assert.equal(gameTab({ type: 'Weekly Revival', tab: 'new' }), 'new');
});

test('gameTab : bannières saisonnières rediffusées en Retours, premières en Nouveautés', () => {
  const heroes = new Map([['Old', { releaseDate: '2025-12-15' }], ['New', { releaseDate: '2026-12-25' }]]);
  const b = (type, ...focus) => ({ type, focus, start: '2026-12-25T07:00:00Z' });
  assert.equal(gameTab(b('Special', 'Old'), heroes), 'revival');
  assert.equal(gameTab(b('New Heroes', 'Old'), heroes), 'revival');
  assert.equal(gameTab(b('Special', 'Old', 'New'), heroes), 'new');
  assert.equal(gameTab(b('Emblem', 'New', 'Old'), heroes), 'new');
  assert.equal(gameTab(b('Special', 'Old', 'Inconnu'), heroes), 'new');
  assert.equal(gameTab(b('Skill', 'Old'), heroes), 'revival');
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

import { sortByColor } from './banners.mjs';
test('sortByColor : couleur, arme, nom ; inconnus à la fin', () => {
  const heroes = new Map([
    ['G1', { name: 'Zed', color: 'v', weapon: 'axe' }],
    ['R2', { name: 'Bea', color: 'r', weapon: 'tome' }],
    ['R1', { name: 'Ann', color: 'r', weapon: 'sword' }],
    ['V1', { name: 'Al', color: 'g', weapon: 'bow' }],
    ['B1', { name: 'Cy', color: 'b', weapon: 'lance' }],
  ]);
  assert.deepEqual(sortByColor(['?', 'G1', 'V1', 'R2', 'B1', 'R1'], heroes), ['R1', 'R2', 'B1', 'G1', 'V1', '?']);
});

import { bannerKey } from './banners.mjs';
test('bannerKey / mergeManual : même bannière à la main puis sur le wiki (autre nom, mêmes héros)', () => {
  assert.equal(bannerKey({ focus: ['B', 'A'], page: 'x' }), 'focus:A|B');
  assert.equal(bannerKey({ focus: [], page: 'Free 1' }), 'page:Free 1');
  const manual = { banners: [{ name: 'Cadeau', hideIf: 'Fortuna', start: 'a', end: 'b', focus: ['A', 'B'] }] };
  assert.equal(mergeManual({ banners: [{ name: 'Winter Gift', focus: ['B', 'A'] }] }, manual).banners.length, 1);
  assert.equal(mergeManual({ banners: [{ name: 'Winter Gift', focus: ['A'] }] }, manual).banners.length, 2);
});

test('bannerTitle : traduit les noms connus en français, garde l\'anglais sinon', () => {
  assert.equal(bannerTitle({ name: 'Focus: Hall of Forms' }, 'fr'), "Focus : tour de l'éveil");
  assert.equal(bannerTitle({ name: 'Focus: Hall of Forms Revival' }, 'fr'), "Focus : tour de l'éveil (retour)");
  assert.equal(bannerTitle({ name: 'Focus: Tempest Trials' }, 'fr'), 'Focus : tourmente');
  assert.equal(bannerTitle({ name: 'Free Summon: Arena Reward 9' }, 'fr'), "Invocation gratuite : récompense d'arène 9");
  assert.equal(bannerTitle({ name: 'Focus: New Power' }, 'fr'), 'Focus : nouveau pouvoir');
  assert.equal(bannerTitle({ name: 'Focus: Weekly Revival 52' }, 'fr'), 'Focus : retour hebdomadaire 52');
  assert.equal(bannerTitle({ name: 'Focus: Hall of Forms' }, 'en'), 'Focus: Hall of Forms');
});
