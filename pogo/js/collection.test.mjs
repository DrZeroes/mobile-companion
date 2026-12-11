import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLAGS, emptyCollection, migratePogoCollection, setFlag, setWanted, flagsOf, planImport } from './collection.mjs';

test('FLAGS / emptyCollection', () => {
  assert.deepEqual(FLAGS, ['caught', 'shiny', 'lucky', 'shadow', 'purified', 'hundo', 'dynamax', 'gmax', 'mega', 'dupe']);
  assert.deepEqual(emptyCollection('2026-12-11'), { version: 1, updated: '2026-12-11', dex: {}, wanted: {} });
});
test('setFlag : « Attrapé » implicite, décocher Attrapé retire tout, entrée vide supprimée', () => {
  let c = setFlag(emptyCollection('2026-12-11'), '6', 'shiny', true);
  assert.deepEqual(c.dex['6'], { caught: true, shiny: true });
  c = setFlag(c, '6', 'shiny', false);
  assert.deepEqual(c.dex['6'], { caught: true });
  c = setFlag(c, '6', 'lucky', true);
  c = setFlag(c, '6', 'caught', false);
  assert.equal('6' in c.dex, false);
  assert.deepEqual(flagsOf(c, '6'), {});
  assert.throws(() => setFlag(c, '6', 'bogus', true), /flag/);
});
test('migratePogoCollection : tolère n\'importe quoi, garde les vrais drapeaux, ajoute Attrapé', () => {
  assert.deepEqual(migratePogoCollection(null).dex, {});
  const m = migratePogoCollection({ updated: '2026-01-01', dex: { a: { shiny: true, bogus: true, lucky: 'x' }, b: {}, c: 'oops' } });
  assert.deepEqual(m, { version: 1, updated: '2026-01-01', dex: { a: { caught: true, shiny: true } }, wanted: {} });
});
test('planImport : remplacer ou fusionner (OU des drapeaux) ; fichier étranger refusé', () => {
  const cur = { version: 1, updated: '2026-12-11', dex: { a: { caught: true, shiny: true }, b: { caught: true } } };
  const inc = { version: 1, updated: '2026-12-10', dex: { a: { caught: true, lucky: true }, c: { caught: true } } };
  assert.deepEqual(planImport(inc, cur, { merge: true }).dex, {
    a: { caught: true, shiny: true, lucky: true }, b: { caught: true }, c: { caught: true },
  });
  assert.deepEqual(Object.keys(planImport(inc, cur, { merge: false }).dex), ['a', 'c']);
  assert.throws(() => planImport({ cards: {} }, cur), /import\.error/);
});
test('Doublon : implique Attrapé, retiré avec Attrapé ; wishlist indépendante, gardée à l’import (OU)', () => {
  let c = setFlag(emptyCollection('2026-12-11'), '25', 'dupe', true);
  assert.deepEqual(c.dex['25'], { caught: true, dupe: true });
  c = setWanted(c, '25', true);
  c = setFlag(c, '25', 'caught', false);
  assert.equal('25' in c.dex, false);
  assert.deepEqual(c.wanted, { 25: true }, 'la wishlist ne dépend pas d’Attrapé');
  c = setWanted(c, '25', false);
  assert.deepEqual(c.wanted, {});
  assert.deepEqual(migratePogoCollection({ dex: {}, wanted: { a: true, b: 'x' } }).wanted, { a: true });
  const merged = planImport({ dex: {}, wanted: { b: true } }, { dex: {}, wanted: { a: true } }, { merge: true });
  assert.deepEqual(merged.wanted, { a: true, b: true });
});
