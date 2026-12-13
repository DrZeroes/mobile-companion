import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge3, same } from './cloud-merge.mjs';
import { syncGame, setOwner, otherOwner, baseKey } from './cloud-sync.mjs';

const G = { id: 'pogo', lsKey: 'c' };
const device = (init = {}) => {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return { get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); return true; }, remove: (k) => m.delete(k),
    put(v) { m.set('c', JSON.stringify(v)); }, col() { return m.has('c') ? JSON.parse(m.get('c')) : null; } };
};
const cloud = () => ({ data: null, writes: 0,
  async update(id, fn) { const v = fn(this.data); if (v !== null) { this.data = v; this.writes += 1; } } });

test('same : ordre des clés indifférent', () => {
  assert.ok(same({ a: 1, b: [{ c: 2 }] }, { b: [{ c: 2 }], a: 1 }));
  assert.ok(!same({ a: 1 }, { a: 1, b: 2 }));
  assert.ok(!same([1], { 0: 1 }));
});
test('merge3 : ajouts des deux côtés, suppression respectée, modification > suppression', () => {
  const base = { dex: { a: 1, b: 1, c: { n: 1 } } };
  const local = { dex: { b: 1, c: { n: 1 }, x: 1 } }; // a supprimé, x ajouté
  const remote = { dex: { a: 1, b: 1, c: { n: 2 }, y: 1 } };
  assert.deepEqual(merge3(base, local, remote), { dex: { b: 1, c: { n: 2 }, x: 1, y: 1 } });
  assert.deepEqual(merge3({ a: 1 }, {}, { a: 2 }), { a: 2 });
});
test('merge3 : conflit sur un champ : local avec base, en ligne sans base', () => {
  assert.deepEqual(merge3({ n: 1 }, { n: 2 }, { n: 3 }), { n: 2 });
  assert.deepEqual(merge3(undefined, { n: 2, l: 1 }, { n: 3, r: 1 }), { n: 3, l: 1, r: 1 });
});
test('syncGame : téléphone et PC convergent, suppressions comprises', async () => {
  const net = cloud(); const pc = device({ c: { dex: { a: 1 } } }); const tel = device({ c: { dex: { b: 1 } } });
  assert.equal(await syncGame(G, { store: pc, remote: net }), false);
  assert.equal(await syncGame(G, { store: tel, remote: net }), true);
  assert.equal(await syncGame(G, { store: pc, remote: net }), true);
  assert.deepEqual(pc.col(), { dex: { b: 1, a: 1 } });
  tel.put({ dex: { b: 1 } });
  await syncGame(G, { store: tel, remote: net });
  await syncGame(G, { store: pc, remote: net });
  assert.deepEqual(pc.col(), { dex: { b: 1 } });
  const n = net.writes;
  await syncGame(G, { store: pc, remote: net });
  assert.equal(net.writes, n, 'rien de neuf : aucune écriture');
});
test('syncGame : navigateur vidé → restauré, jamais effacé en ligne', async () => {
  const net = cloud(); net.data = '{"dex":{"a":1}}';
  const neuf = device();
  await syncGame(G, { store: neuf, remote: net });
  assert.deepEqual(neuf.col(), { dex: { a: 1 } });
  const perdu = device({ [baseKey('pogo')]: { dex: { a: 1 } } });
  await syncGame(G, { store: perdu, remote: net });
  assert.deepEqual(perdu.col(), { dex: { a: 1 } });
  assert.equal(net.data, '{"dex":{"a":1}}');
});
test('syncGame : modification pendant l’échange conservée puis envoyée', async () => {
  const net = cloud(); net.data = '{"dex":{"r":1}}';
  const d = device({ c: { dex: { a: 1 } } });
  const lent = { async update(id, fn) { await net.update(id, fn); d.put({ dex: { a: 1, z: 1 } }); } };
  await syncGame(G, { store: d, remote: lent });
  assert.deepEqual(d.col(), { dex: { r: 1, a: 1, z: 1 } });
  await syncGame(G, { store: d, remote: net });
  assert.deepEqual(JSON.parse(net.data), { dex: { r: 1, a: 1, z: 1 } });
});
test('syncGame : erreur réseau → rien ne change en local', async () => {
  const d = device({ c: { dex: { a: 1 } } });
  await assert.rejects(syncGame(G, { store: d, remote: { update: async () => { throw new Error('offline'); } } }));
  assert.deepEqual(d.col(), { dex: { a: 1 } });
  assert.equal(d.get(baseKey('pogo')), null);
});
test('changement de compte : détecté, copies de base oubliées', () => {
  const d = device({ [baseKey('pogo')]: { dex: {} } });
  assert.equal(otherOwner(d, 'A'), false);
  setOwner(d, 'A', [G]);
  assert.equal(d.get(baseKey('pogo')), null);
  assert.equal(otherOwner(d, 'B'), true);
  assert.equal(otherOwner(d, 'A'), false);
});
