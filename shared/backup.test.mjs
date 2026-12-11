import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, isBackup, restorePlan, collectionFor, BACKUP_KIND } from './backup.mjs';

const GAMES = [{ id: 'feh', lsKey: 'feh-c' }, { id: 'fgo', lsKey: 'fgo-c' }, { id: 'pogo', lsKey: 'pogo-c' }];

test('buildBackup : collections présentes et lisibles seulement', () => {
  const ls = { 'feh-c': '{"owned":{"a":1}}', 'fgo-c': '{oops', 'pogo-c': null };
  const b = buildBackup(GAMES, (k) => ls[k], new Date('2026-12-11T08:00:00Z'));
  assert.equal(b.kind, BACKUP_KIND);
  assert.equal(b.created, '2026-12-11');
  assert.deepEqual(b.games, { feh: { owned: { a: 1 } } });
});
test('restorePlan : jeux connus seulement, ordre des jeux, refuse un fichier ordinaire', () => {
  const b = { kind: BACKUP_KIND, version: 1, games: { pogo: { dex: {} }, feh: { owned: {} }, zzz: {}, fgo: [] } };
  assert.deepEqual(restorePlan(b, GAMES).map((p) => p.id), ['feh', 'pogo']);
  assert.equal(restorePlan(b, GAMES)[1].lsKey, 'pogo-c');
  assert.throws(() => restorePlan({ owned: {} }, GAMES));
  assert.equal(isBackup(null), false);
});
test('collectionFor : extrait le jeu d’une sauvegarde, laisse passer un export simple', () => {
  const b = { kind: BACKUP_KIND, games: { feh: { owned: { x: 1 } } } };
  assert.deepEqual(collectionFor(b, 'feh'), { owned: { x: 1 } });
  assert.throws(() => collectionFor(b, 'fgo'));
  const plain = { owned: {} };
  assert.equal(collectionFor(plain, 'feh'), plain);
});
