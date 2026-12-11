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
  assert.deepEqual(m([{ kind: 'one', ids: ['A1-001'] }, { kind: 'one', ids: ['A1-002'] }]), { done: 1, total: 2, unknown: 0, status: 'started' });
  assert.equal(m([{ kind: 'one', ids: ['A1-001'] }]).status, 'done');
  assert.equal(m([{ kind: 'one', ids: ['A1-001'] }, { kind: 'text', text: 'x' }]).status, 'check');
  assert.equal(m([{ kind: 'one', ids: ['A1-002'] }]).status, 'todo');
  assert.ok(statusMatches('todo', 'started') && statusMatches('done', 'check') && !statusMatches('done', 'started'));
});
