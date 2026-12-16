import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAND_DUELS, grandRelease, nextGrands } from './grand.mjs';
import { GRAND_SLOTS } from './catalog-view.mjs';

const today = '2026-12-16T10:00:00Z';
test('une date de Grand Duel pour chaque case de « Mes Grands »', () => {
  assert.deepEqual(Object.keys(GRAND_DUELS).sort(), GRAND_SLOTS.map((s) => s.key).sort());
});
test('grandRelease : estimation, mois du wiki, date réelle, date dépassée', () => {
  const { saber, caster } = GRAND_DUELS;
  assert.deepEqual(grandRelease(saber, null, 720, today), { status: 'estimate', date: '2027-05-11', jp: '2025-05-21' });
  // Un événement seulement voisin ne compte pas ; un événement du même jour, si.
  const events = [{ page: 'Trinity', eta: '2027-04', startJP: '2025-04-30', endJP: '2025-05-31' }, { page: 'Final', eta: '2027-12', startJP: '2025-12-03' }];
  assert.equal(grandRelease(saber, { events }, 720, today).date, '2027-05-11');
  assert.equal(grandRelease(caster, { events }, 720, today).date, '2027-12-01');
  assert.equal(grandRelease(saber, { events: [{ page: saber.page, eta: '2027-06' }] }, 720, today).date, '2027-06-01');
  assert.deepEqual(grandRelease(saber, { anchors: [{ page: saber.page, naStart: '2027-05-19' }] }, 720, '2027-06-01'), { status: 'out', date: '2027-05-19', jp: saber.jp });
  assert.equal(grandRelease(saber, null, 720, '2027-05-20').status, 'soon');
  assert.equal(grandRelease(saber, null, 720, '2028-05-20').status, 'out');
  assert.equal(grandRelease(saber, null, null, today).status, 'unknown');
});
test('nextGrands : la prochaine classe, Extra I et II ensemble, rien quand tout est sorti', () => {
  assert.deepEqual(nextGrands(null, 720, today).map((x) => x.key), ['saber']);
  assert.deepEqual(nextGrands({ anchors: ['Saber', 'Berserker', 'Lancer'].map((c) => ({ page: `Grand Duel: ${c}`, naStart: '2027-05-01' })) }, 720, '2027-07-20').map((x) => x.key), ['extra1', 'extra2']);
  assert.deepEqual(nextGrands(null, 720, '2029-01-01'), []);
});
