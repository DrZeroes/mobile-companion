import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reqDone, missionProgress, statusMatches } from './missions.mjs';

test('reqDone / missionProgress : une parmi, n parmi, quantité, texte', () => {
  const cards = { 'A1-001': 1, 'A1-033': 2, 'A1-036': 1 };
  assert.equal(reqDone({ kind: 'one', ids: ['A1-002', 'A1-001'] }, cards), true);
  assert.equal(reqDone({ kind: 'one', ids: ['A1-002'] }, cards), false);
  assert.equal(reqDone({ kind: 'count', n: 2, ids: ['A1-033', 'A1-036', 'A1-099'] }, cards), true);
  assert.equal(reqDone({ kind: 'count', n: 3, ids: ['A1-033', 'A1-036', 'A1-099'] }, cards), false);
  assert.equal(reqDone({ kind: 'qty', qty: 2, ids: ['A1-033'] }, cards), true);
  assert.equal(reqDone({ kind: 'text', text: 'x' }, cards), null);
  const m = (reqs) => missionProgress({ reqs }, cards);
  assert.deepEqual(m([{ kind: 'one', ids: ['A1-001'] }, { kind: 'one', ids: ['A1-002'] }]), { done: 1, total: 2, unknown: 0, status: 'started', manual: false });
  assert.equal(m([{ kind: 'one', ids: ['A1-001'] }]).status, 'done');
  assert.equal(m([{ kind: 'one', ids: ['A1-001'] }, { kind: 'text', text: 'x' }]).status, 'check');
  assert.equal(m([{ kind: 'one', ids: ['A1-002'] }]).status, 'todo');
  assert.ok(statusMatches('todo', 'started') && statusMatches('done', 'check') && !statusMatches('done', 'started'));
});

test('missions cochées à la main : terminées même sans les cartes ; enregistrées dans la collection', async () => {
  const { missionKey } = await import('./missions.mjs');
  const { setMissionDone, migratePtcgpCollection, emptyCollection } = await import('./collection.mjs');
  const mission = { set: 'A1', name: 'First Choice', reqs: [{ kind: 'one', ids: ['A1-001'] }, { kind: 'text', text: 'x' }] };
  assert.equal(missionKey(mission), 'A1|First Choice');
  let col = setMissionDone(emptyCollection('2026-12-11'), missionKey(mission), true);
  assert.deepEqual(col.missions, { 'A1|First Choice': true });
  const p = missionProgress(mission, {}, col.missions);
  assert.equal(p.status, 'done');
  assert.equal(p.manual, true);
  assert.deepEqual(migratePtcgpCollection({ missions: { a: true, b: 'oui' } }).missions, { a: true });
  col = setMissionDone(col, missionKey(mission), false);
  assert.deepEqual(col.missions, {});
});

test('statuts multiples : cumul, retrait, retour à « toutes »', async () => {
  const { toggleStatus, anyStatusMatches } = await import('./missions.mjs');
  assert.deepEqual(toggleStatus([], 'done'), ['done']);
  assert.deepEqual(toggleStatus(['done'], 'started'), ['done', 'started']);
  assert.deepEqual(toggleStatus(['done', 'started'], 'done'), ['started']);
  assert.deepEqual(toggleStatus(['done', 'started'], 'todo'), []);
  assert.deepEqual(toggleStatus(['done'], 'all'), []);
  assert.equal(anyStatusMatches([], 'todo'), true);
  assert.equal(anyStatusMatches(['done', 'started'], 'done'), true);
  assert.equal(anyStatusMatches(['done'], 'todo'), false);
});
