import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathTo, unlockWithPath, relock, targetPathIds, boardCost, bonuses, advice, classScoreCosts, isFree } from './class-score.mjs';
import { emptyCollection, migrateFgoCollection, setClassScore } from './collection.mjs';

// 1 (départ) → 2 (relais) → 3 (NP) ; 1 → 4 (sort) ; 32 (départ) → 33 (cartes).
const board = {
  id: 1, name: 'Saber', classes: ['saber'],
  squares: [
    { id: 1, x: 0, y: 0, start: true, effect: { kind: 'card', name: 'Buster Card Strength Up', detail: '', value: 2 }, cost: [100, [[50, 2]]] },
    { id: 2, x: 1, y: 0 },
    { id: 3, x: 2, y: 0, effect: { kind: 'np', name: 'NP Strength Up', detail: '', value: 5 }, cost: [10, [[7, 1]]] },
    { id: 4, x: 0, y: 1, effect: { kind: 'spell', name: 'Command Spell Excitation', detail: '', value: null }, cost: [5, []] },
    { id: 32, x: 5, y: 5, start: true, effect: { kind: 'card', name: 'Buster Card Strength Up', detail: '', value: 4 }, cost: [1, []] },
    { id: 33, x: 6, y: 5, effect: { kind: 'star', name: 'C. Star Drop Rate Up', detail: '', value: 5 }, cost: [1, []] },
  ],
  lines: [[1, 2], [2, 3], [1, 4], [32, 33]],
};

test('pathTo : depuis les cases de départ, relais compris, liens orientés', () => {
  assert.deepEqual(pathTo(board, [], 3), [1, 2, 3]);
  assert.deepEqual(pathTo(board, [1], 3), [2, 3]);
  assert.deepEqual(pathTo(board, [1, 2, 3], 3), []);
  assert.deepEqual(pathTo(board, [], 32), [32]);
  assert.deepEqual(pathTo(board, [], 33), [32, 33]);
  assert.ok(isFree(board.squares[1]));
});

test('unlockWithPath et relock', () => {
  assert.deepEqual(unlockWithPath(board, [], 3), { unlocked: [1, 2, 3], added: [1, 2, 3] });
  assert.deepEqual(relock(board, [1, 2, 3, 4], 1), [], 'plus rien n\'est relié au départ');
  assert.deepEqual(relock(board, [1, 2, 3, 4], 2), [1, 4]);
});

test('coût : chemin des cases visées, sans compter deux fois', () => {
  assert.deepEqual(targetPathIds(board, [], [3, 4]), [1, 2, 3, 4]);
  assert.deepEqual(boardCost(board, [1, 2, 3, 4]), { qp: 115, items: { 50: 2, 7: 1 }, exp: 0, embers: 0, grails: 0 });
  const col = setClassScore(emptyCollection(), 1, { unlocked: [1], target: [3] });
  assert.deepEqual(classScoreCosts(col, [board]), [{ qp: 10, items: { 7: 1 }, exp: 0, embers: 0, grails: 0 }]);
});

test('bonuses : totaux par effet, sorts de commande, progression sur les cases payantes', () => {
  const r = bonuses(board, [1, 2, 3, 32]);
  assert.deepEqual(r.list, [
    { label: 'NP Strength Up', kind: 'np', color: null, value: 5, max: 5 },
    { label: 'Buster Card Strength Up', kind: 'card', color: 'buster', value: 6, max: 6 },
    { label: 'C. Star Drop Rate Up', kind: 'star', color: null, value: 0, max: 5 },
  ]);
  assert.deepEqual([r.spells, r.spellTotal, r.done, r.total], [0, 1, 3, 5]);
});

test('advice : sort de commande devant, matériau manquant rétrogradé', () => {
  const all = advice(board, [1], { 7: 1, qp: 1000 });
  assert.deepEqual(all.map((a) => a.id), [4, 3, 32, 33]);
  const short = advice(board, [1], { qp: 1000 });
  assert.deepEqual(short.map((a) => a.id), [4, 32, 33, 3]);
  assert.deepEqual(short.at(-1).missing, [{ id: '7', n: 1 }]);
  assert.equal(advice(board, [1], {}, 2).length, 2);
});

test('collection : classScore normalisé', () => {
  assert.deepEqual(emptyCollection().classScore, {});
  const c = migrateFgoCollection({ classScore: { 1: { unlocked: [3, '1', 1, 'x'], target: [3, 4] }, bad: {}, 2: { unlocked: [] } } });
  assert.deepEqual(c.classScore, { 1: { unlocked: [1, 3], target: [4] } });
  assert.deepEqual(setClassScore(c, 1, { unlocked: [], target: [] }).classScore, {});
});
