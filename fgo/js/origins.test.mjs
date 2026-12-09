import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ORIGINS, ORIGIN_ORDER, originOf } from './origins.mjs';

test('origins : chaque servant listé existe, une seule œuvre, œuvres connues ; défaut fgo', () => {
  const raw = JSON.parse(readFileSync(new URL('../data/servants.json', import.meta.url), 'utf8'));
  const ids = new Set((Array.isArray(raw) ? raw : raw.servants).map((s) => s.id));
  for (const [id, work] of Object.entries(ORIGINS)) {
    assert.ok(ids.has(Number(id)), `servant ${id} inconnu`);
    assert.ok(ORIGIN_ORDER.includes(work), work);
  }
  assert.equal(originOf(413), 'mahoyo');
  assert.equal(originOf(136), 'kaleid');
  assert.equal(originOf(1), 'fgo');
});
