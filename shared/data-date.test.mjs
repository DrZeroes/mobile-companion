import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataDateText } from './data-date.mjs';

const t = (k, p) => `${k}|${p.date}|${p.time}`;
test('dataDateText : date et heure dans le fuseau demandé, vide si absente', () => {
  assert.equal(dataDateText('2026-12-15T10:05:00.000Z', 'fr', t, 'Europe/Paris'), 'data.updated|15 déc. 2026|11:05');
  assert.equal(dataDateText('2026-12-15T10:05:00.000Z', 'en', t, 'UTC'), 'data.updated|15 Dec 2026|10:05');
  assert.equal(dataDateText(null, 'fr', t), '');
  assert.equal(dataDateText('n/a', 'fr', t), '');
});
