import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildClassBoards, squareEffect } from './class-boards.mjs';

const item = (id, name) => ({ id, name, icon: `https://x/${id}.png` });
const raw = [
  {
    id: 1, name: 'Saber', classes: [{ className: 'saber' }],
    squares: [
      { id: 1, posX: 0, posY: 0, icon: 'i1', flags: ['start'], items: [{ item: item(1, 'QP'), amount: 500000 }, { item: item(50, 'Sand of Starlight'), amount: 2 }],
        targetSkill: { name: 'Buster Card Strength Up', detail: 'Increase Buster Cards Strength by 2%' } },
      { id: 2, posX: 10, posY: 5, flags: ['blank'], items: [] },
      { id: 3, posX: 20, posY: 5, flags: [], items: [{ item: item(1, 'QP'), amount: 1000 }], targetCommandSpell: { name: 'Command Spell Excitation', detail: 'Increase ATK by 10%' } },
    ],
    lines: [{ id: 1, prevSquareId: 1, nextSquareId: 2 }, { id: 2, prevSquareId: 2, nextSquareId: 3 }, { id: 3, prevSquareId: 3, nextSquareId: 3 }],
  },
  { id: 10001, name: 'JP only', classes: [], squares: [], lines: [] },
];

test('buildClassBoards : plateaux NA, coûts, effets, liens orientés', () => {
  const { boards, items } = buildClassBoards(raw);
  assert.equal(boards.length, 1);
  const [b] = boards;
  assert.deepEqual(b.classes, ['saber']);
  assert.deepEqual(b.squares[0], { id: 1, x: 0, y: 0, icon: 'i1', start: true,
    effect: { kind: 'card', name: 'Buster Card Strength Up', detail: 'Increase Buster Cards Strength by 2%', value: 2 }, cost: [500000, [[50, 2]]] });
  assert.deepEqual(b.squares[1], { id: 2, x: 10, y: 5 });
  assert.equal(b.squares[2].effect.kind, 'spell');
  assert.deepEqual(b.squares[2].cost, [1000, []]);
  assert.deepEqual(b.lines, [[1, 2], [2, 3]]);
  assert.deepEqual(items, { 50: ['Sand of Starlight', 'https://x/50.png'] });
});

test('squareEffect : type déduit du nom', () => {
  const k = (name, detail = '') => squareEffect({ targetSkill: { name, detail } })?.kind;
  assert.equal(k('NP Strength Up'), 'np');
  assert.equal(k('Quick Critical Strength Up'), 'crit');
  assert.equal(k('Critical Strength Up'), 'crit');
  assert.equal(k('C. Star Drop Rate Up'), 'star');
  assert.equal(k('Increase Extra Attack Card Effectiveness'), 'extra');
  assert.equal(k('Something else'), 'other');
  assert.equal(squareEffect({}), null);
  assert.equal(squareEffect({ targetSkill: { name: 'NP Strength Up', detail: 'Increase NP Strength by 5%' } }).value, 5);
});
