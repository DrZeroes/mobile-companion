import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toAiMarkdown } from './ai-export.mjs';

const servants = [
  { id: 1, name: 'Mash Kyrielight', classGroup: 'shielder', rarity: 4, npCard: 'arts', npTarget: 'support', deck: ['quick', 'arts', 'arts', 'buster', 'buster'] },
  { id: 2, name: 'Altria Pendragon', classGroup: 'saber', rarity: 5, npCard: 'buster', npTarget: 'aoe', deck: ['quick', 'arts', 'buster', 'buster', 'buster'] },
  { id: 3, name: 'Not Owned', classGroup: 'saber', rarity: 5 },
];
const ces = [
  { id: 34, name: 'Kaleidoscope', rarity: 5, effects: ['npStart'] },
  { id: 1, name: 'Tenacity', rarity: 1, effects: ['defense'] },
];
const col = {
  servants: { 1: { npLevel: 5, level: 80, skill1: 10, skill2: 9, skill3: 8, append2: 10, bond: 15, atkFou: 1000, hpFou: 2000, card2: 20, card5: 100 }, 2: { npLevel: 1, level: 90 }, 999: {} },
  ces: { 34: { lb: 4, level: 100, copies: 5 }, 1: { lb: 0, copies: 1 } },
};

test('toAiMarkdown : noms, classes, NP, skills, CE avec texte selon le LB ; inconnus ignorés', () => {
  const md = toAiMarkdown(col, servants, ces, { today: '2026-12-07', details: { 34: { text: { base: ['NP 80%'], mlb: ['NP 100%'] } } } });
  assert.match(md, /## Servants \(2\)/);
  assert.match(md, /\| Altria Pendragon \| Saber \| 5 \| Buster \| AoE \| QABBB \| NP1 \| 90 \| 1\/1\/1 \| 0\/0\/0\/0\/0 \| 0 \| 0\/0 \| - \| 2 \|/);
  assert.match(md, /\| Mash Kyrielight \| Shielder \| 4 \| Arts \| support \| QAABB \| NP5 \| 80 \| 10\/9\/8 \| 0\/10\/0\/0\/0 \| 15 \| 1000\/2000 \| A\+20, B\+100 \| 1 \|/);
  assert.ok(md.indexOf('Altria') < md.indexOf('Mash'), '5★ en premier');
  assert.match(md, /\| Kaleidoscope \| 5 \| MLB \| 100 \| 5 \| NP 100% \| 34 \|/);
  assert.match(md, /\| Tenacity \| 1 \| LB0 \|  \| 1 \| defense \| 1 \|/);
  assert.doesNotMatch(md, /Not Owned/);
});

test('toAiMarkdown : section Mystic Codes avec niveau et compétences', () => {
  const col = { servants: {}, ces: {}, mysticCodes: { 20: { level: 7 } } };
  const mcs = [{ id: 20, name: 'Combat Uniform', skills: [{ name: 'Gandr', detail: 'Stun one enemy' }, { name: 'Order Change', detail: null }] }, { id: 30, name: 'Other', skills: [] }];
  const md = toAiMarkdown(col, [], [], { mysticCodes: mcs, today: '2026-12-18' });
  assert.match(md, /## Mystic Codes \(1\)/);
  assert.match(md, /\| Combat Uniform \| 7 \| Gandr: Stun one enemy; Order Change \|/);
  assert.doesNotMatch(toAiMarkdown(col, [], [], { today: '2026-12-18' }), /Mystic Codes/);
});

test('toAiMarkdown : section Class Score avec les bonus, omise sans plateau commencé', () => {
  const board = {
    id: 1, name: 'Saber', classes: ['saber'],
    squares: [
      { id: 1, x: 0, y: 0, start: true, effect: { kind: 'card', name: 'Buster Card Strength Up', detail: '', value: 2 }, cost: [1, []] },
      { id: 2, x: 1, y: 0, effect: { kind: 'spell', name: 'Command Spell Excitation', detail: '', value: null }, cost: [1, []] },
    ],
    lines: [[1, 2]],
  };
  const col = { servants: {}, ces: {}, classScore: { 1: { unlocked: [1, 2], target: [] } } };
  const md = toAiMarkdown(col, [], [], { classBoards: [board], today: '2026-12-23' });
  assert.match(md, /## Class Score \(1\)/);
  assert.match(md, /\| Saber \| Saber \| 2\/2 \| Buster Card Strength Up \+2% \| 1\/1 upgraded \|/);
  assert.match(md, /apply to every servant of the board's classes/);
  assert.doesNotMatch(toAiMarkdown({ servants: {}, ces: {} }, [], [], { classBoards: [board] }), /Class Score/);
});

test('planSections : wishlist, objectifs, matériaux manquants, stock, bannières à venir', async () => {
  const { planSections } = await import('./ai-export.mjs');
  const svts = [{ id: 2, name: 'Altria Pendragon', classGroup: 'saber', rarity: 5 }, { id: 5, name: 'Scathach', classGroup: 'lancer', rarity: 5 }];
  const mats = { servants: { 2: { exp: 0, asc: [], skill: [[100, [[6503, 3]]]], append: [] } }, exp: [[0, 10]], grails: {}, items: { 6503: ['Saber Monument', null, 100000] } };
  const col = {
    servants: { 2: { level: 1, skill1: 1, skill2: 1, skill3: 1 } },
    wanted: { 5: { priority: 'high', note: 'for farming' } },
    projects: { 2: { level: 1, skill1: 2, skill2: 1, skill3: 1, append1: 0, append2: 0, append3: 0, append4: 0, append5: 0 } },
    items: { 6503: 1, qp: 50 },
  };
  const upcoming = [{ naStart: '2026-12-24', naEnd: '2026-12-30', event: { name: 'Space Phantasmoon' }, servants: [{ s: { name: 'Phantasmoon', rarity: 5 }, wanted: true, debut: true }] }];
  const md = planSections(col, svts, { mats, upcoming }).join('\n');
  assert.match(md, /\| Scathach \| Lancer \| 5 \| S \| no \| for farming \|/);
  assert.match(md, /\| Altria Pendragon \(Saber 5★\) \| Lv1, 1\/1\/1, A 0\/0\/0\/0\/0 \| Lv1, 2\/1\/1, A 0\/0\/0\/0\/0 \|/);
  assert.match(md, /\| QP \| 100 \| 50 \| 50 \|/);
  assert.match(md, /\| Saber Monument \| 3 \| 1 \| 2 \|/);
  assert.match(md, /## Inventory \(2\)/);
  assert.match(md, /\| 2026-12-24 \| 2026-12-30 \| Space Phantasmoon \| Phantasmoon 5★ \(on my wishlist\) NEW \|/);
  assert.deepEqual(planSections({ servants: {} }, svts, {}), []);
});
