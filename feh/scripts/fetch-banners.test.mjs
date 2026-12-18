import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run } from './fetch-banners.mjs';

const reply = (rows) => ({ ok: true, status: 200, json: async () => ({ cargoquery: rows.map((title) => ({ title })) }) });

test('fetch-banners : jointure, listes traduites en ids, fichier écrit', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'feh-ban-'));
  const heroesPath = pathToFileURL(path.join(dir, 'heroes.json'));
  const outPath = pathToFileURL(path.join(dir, 'banners.json'));
  await writeFile(heroesPath, JSON.stringify({ heroes: [{ id: 'Abel The Panther', name: 'Abel', title: 'The Panther' }, { id: 'Linde Bound by Fate', name: 'Linde', title: 'Bound by Fate' }] }));
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(decodeURIComponent(url));
    if (url.includes('SummoningEventFocuses')) return reply([{ Page: 'B', Name: 'B', EventType: 'Special', StartTime: '2026-12-15 07:00:00', EndTime: '2027-01-01 06:59:59', Unit: 'New Hero' }]);
    return reply([{ Page: 'Abel: The Panther', Rarity: '5', Property: 'specialRate' }, { Page: 'Linde: Bound by Fate', Rarity: '5', Property: 'SHSpecialRate' }, { Page: 'Abel: The Panther', Rarity: '5', Property: '' }, { Page: 'Linde: Bound by Fate', Rarity: '3', Property: '' }]);
  };
  const loadWikitexts = async (titles) => new Map(titles.map((t) => [t, '{{#invoke:SummoningFocus|focusPage\n|rarity5FocusPercent=3.00%\n|rarity5Percent=3.00%\n|start=2026-12-15T07:00:00Z\n}}']));
  const out = await run({ fetchImpl, sleepImpl: async () => {}, now: () => new Date('2026-12-18T10:00:00Z'), heroesPath, outPath, minPool: 1, loadWikitexts });
  assert.match(urls[0], /join_on=SummoningEvents\.WikiName=SummoningEventFocuses\.WikiName/);
  assert.match(urls[0], /EndTime > '2026-12-18 10:00:00'/);
  assert.deepEqual(out.pools, { SHSpecialRate: ['Linde Bound by Fate'], specialRate: ['Abel The Panther'], r5: ['Abel The Panther'], r4: ['Linde Bound by Fate'], r3: ['Linde Bound by Fate'] });
  assert.deepEqual(out.banners[0].rates, { focus5: 3, r5: 3 });
  // Taux indisponibles : ceux du fichier précédent sont gardés.
  const warns = [];
  const again = await run({ fetchImpl, sleepImpl: async () => {}, now: () => new Date('2026-12-18T10:00:00Z'), heroesPath, outPath, minPool: 1, warn: (m) => warns.push(m), loadWikitexts: async () => { throw new Error('panne'); } });
  assert.deepEqual(again.banners[0].rates, { focus5: 3, r5: 3 });
  assert.match(warns[0], /taux indisponibles \(panne\)/);
  assert.deepEqual(out.unknown, ['New Hero']);
  assert.equal(JSON.parse(await readFile(outPath, 'utf8')).banners[0].focus[0], 'New Hero');
  await assert.rejects(run({ fetchImpl, sleepImpl: async () => {}, heroesPath, outPath, minPool: 5, loadWikitexts }), /refusing to write/);
});
