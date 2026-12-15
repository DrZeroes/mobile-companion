import test from 'node:test';
import assert from 'node:assert/strict';
import { lagAt, lagPairs, servantDates, svtTimes } from './servant-dates.mjs';

const at = (d) => Date.parse(`${d}T00:00:00Z`) / 1000;
const jpEvents = [{ id: 1, startedAt: at('2020-01-10') }, { id: 2, startedAt: at('2021-01-10') }, { id: 3, startedAt: at('2022-01-10') }];
const naEvents = [{ id: 1, startedAt: at('2022-01-09') }, { id: 2, startedAt: at('2022-12-11') }, { id: 3, startedAt: at('2022-02-01') }];

test('lagPairs : même n° en JP et NA, décalages aberrants écartés ; lagAt : repère du même moment', () => {
  const p = lagPairs(jpEvents, naEvents, 'startedAt');
  assert.deepEqual(p.map((x) => x.lag), [730, 700]);
  assert.equal(lagAt(p, at('2021-01-11')), 700);
  assert.equal(lagAt([], at('2021-01-11')), null);
});

test('svtTimes : import initial ignoré, CE ignorées', () => {
  const t = svtTimes([{ type: 1, collectionNo: 1, timestamp: 1000 }, { type: 1, collectionNo: 2, timestamp: 9e6 }, { type: 6, collectionNo: 3, timestamp: 9e6 }]);
  assert.deepEqual([...t.keys()], [2]);
});

test('servantDates : calculée, vraie bannière NA, date JP manquante, pas encore en NA', () => {
  const servants = [
    { id: 2, svtId: 10, naAvailable: true, releasedJP: '2020-01-10' }, { id: 61, svtId: 11, naAvailable: true, releasedJP: null }, { id: 62, svtId: 12, naAvailable: true, releasedJP: '2020-01-10' },
    { id: 63, svtId: 13, naAvailable: true, releasedJP: '2021-01-10' }, { id: 64, svtId: 14, naAvailable: false, releasedJP: '2025-01-10' },
  ];
  const naGachas = [{ id: 9, openedAt: at('2022-02-01'), featuredSvtIds: [13] }, { id: 10, openedAt: at('2025-06-01'), featuredSvtIds: [12, 13] }];
  const d = servantDates({ servants, jpEvents, naEvents, naGachas });
  assert.deepEqual(d.get(61), { releasedJP: '2020-01-10', releasedJPApprox: true, releasedNA: '2022-01-09' });
  assert.deepEqual(d.get(62), { releasedJP: '2020-01-10', releasedJPApprox: false, releasedNA: '2022-01-09' }, 'rediffusion ignorée');
  assert.deepEqual(d.get(63), { releasedJP: '2021-01-10', releasedJPApprox: false, releasedNA: '2022-02-01' });
  assert.equal(d.get(64).releasedNA, null);
  assert.deepEqual(d.get(2), { releasedJP: '2015-07-30', releasedJPApprox: true, releasedNA: '2017-06-25' }, 'servant du lancement');
});
