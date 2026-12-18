import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBanners, poolOf, parseRates } from './banners.mjs';

const ev = (Page, Unit, extra = {}) => ({ Page, Name: Page, EventType: 'New Heroes', StartTime: '2026-12-15 07:00:00', EndTime: '2027-01-18 06:59:59', Unit, ...extra });

test('buildBanners : regroupe les vedettes, écarte les bannières finies, trie par début', () => {
  const rows = [
    ev('Festival Roots (Focus)', 'Fortuna Snowy Feathers', { Name: 'Festival Roots' }),
    ev('Festival Roots (Focus)', 'Yuri Fading Shadow', { Name: 'Festival Roots' }),
    ev('Old', 'X', { EndTime: '2026-12-01 06:59:59' }),
    ev('Weekly', 'Camilla Light of Nohr', { StartTime: '2026-12-20 07:00:00', EventType: 'Weekly Revival' }),
    ev('Guaranteed 4★SHSR 1', '', { EventType: 'Free Summon', StartTime: '2026-08-02 07:00:00' }),
    ev('Free Summon: Arena Reward 9', '', { EventType: 'Free Summon', StartTime: '2026-08-11 07:00:00' }),
  ];
  const { banners } = buildBanners(rows, [], { nowIso: '2026-12-18T10:00:00Z' });
  assert.deepEqual(banners.map((b) => b.name), ['Guaranteed 4★SHSR 1', 'Free Summon: Arena Reward 9', 'Festival Roots', 'Weekly']);
  assert.deepEqual(banners[2], { page: 'Festival Roots (Focus)', name: 'Festival Roots', type: 'New Heroes', start: '2026-12-15T07:00:00Z', end: '2027-01-18T06:59:59Z', focus: ['Fortuna Snowy Feathers', 'Yuri Fading Shadow'], pool: null });
  assert.deepEqual(banners.map((b) => b.pool), ['SHSpecialRate', 'specialRate', null, null]);
});

test('buildBanners : listes des invocations gratuites (5★, propriété spéciale), ids traduits', () => {
  const pools = [
    { Page: 'Abel: The Panther', Rarity: '5', Property: 'specialRate' },
    { Page: 'Abel: The Panther', Rarity: '4', Property: '' },
    { Page: 'Linde: Bound by Fate', Rarity: '5', Property: 'SHSpecialRate' },
    { Page: 'Unknown: Hero', Rarity: '5', Property: 'SHSpecialRate' },
  ];
  const ids = { 'Abel: The Panther': 'Abel The Panther', 'Linde: Bound by Fate': 'Linde Bound by Fate' };
  const { pools: p } = buildBanners([], pools, { nowIso: '2026-12-18T00:00:00Z', idOfPage: (x) => ids[x] || null });
  assert.deepEqual(p, { SHSpecialRate: ['Linde Bound by Fate'], specialRate: ['Abel The Panther'], r5: [], r4: ['Abel The Panther'], r3: [] });
  const std = buildBanners([], [{ Page: 'A', Rarity: '5', Property: '' }, { Page: 'B', Rarity: '4', Property: '' }, { Page: 'C', Rarity: '3', Property: '' }], { nowIso: 'x' }).pools;
  assert.deepEqual([std.r5, std.r4, std.r3], [['A'], ['B', 'C'], ['C']]);
});

test('poolOf : seulement pour une invocation gratuite sans vedette', () => {
  assert.equal(poolOf({ focus: ['A'], type: 'Free Summon', name: 'x' }), null);
  assert.equal(poolOf({ focus: [], type: 'Special', name: 'x' }), null);
});

test('parseRates : bloc du passage en cours (sinon le dernier)', () => {
  const page = `{{#invoke:SummoningFocus|focusPage
|rarity5FocusPercent=3.00%
|rarity5Percent=3.00%
|start=2024-01-01T07:00:00Z
}}
{{#invoke:SummoningFocus|focusPage
|rarity5FocusPercent=4.00%
|rarity5Percent=2.00%
|rarity4SpecialPercent=3.00%
|rarity4Percent=55.00%
|rarity3Percent=36.00%
|start=2026-12-13T07:00:00Z
}}`;
  assert.deepEqual(parseRates(page, '2026-12-13T07:00:00Z'), { focus5: 4, r5: 2, sp4: 3, r4: 55, r3: 36 });
  assert.deepEqual(parseRates(page, '2024-01-01T07:00:00Z'), { focus5: 3, r5: 3 });
  assert.equal(parseRates(page, 'autre').focus5, 4);
  assert.equal(parseRates('rien', 'x'), null);
});
