import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, EXPORTS, OBTAIN_URL, SUMMONS_URL, GRAIL_COST_PATH } from './fetch-fgo.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/atlas-sample.json', import.meta.url), 'utf8'));
const byPath = Object.fromEntries(Object.entries(EXPORTS).map(([k, p]) => [p, fx[k]]));
const fetchImpl = async (url) => {
  if (url === OBTAIN_URL) return { ok: true, status: 200, json: async () => fx.chaldeaServants };
  if (url === SUMMONS_URL) return { ok: true, status: 200, json: async () => [{ startTime: { JP: 1430000000 }, puSvt: [1] }] };
  if (url.endsWith(`/${GRAIL_COST_PATH}`)) return { ok: true, status: 200, json: async () => ({ 5: { 1: { qp: 1, addLvMax: 2 } } }) };
  const key = Object.keys(byPath).find((p) => url.endsWith(`/${p}`));
  if (!key) return { ok: false, status: 404, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => byPath[key] };
};
const tmpDir = async () => pathToFileURL(`${await mkdtemp(path.join(os.tmpdir(), 'fgo-'))}${path.sep}`);
const base = (outDir, extra = {}) => ({
  fetchImpl, sleepImpl: async () => {}, now: () => new Date('2026-12-01T06:00:00Z'),
  minServants: 1, minCes: 1, outDir, overridesPath: new URL('no-such-overrides.json', outDir), loadRoadmap: async () => null, loadCeDetails: async () => null, loadTierlists: async () => null, loadWikiNames: async () => new Map(), loadServantDates: async () => new Map(), loadMysticCodes: async () => null, loadCommandCodes: async () => null, loadFarming: async () => null, loadClassBoards: async () => null, ...extra,
});

test('EXPORTS : les 4 exports Atlas', () => {
  assert.deepEqual(EXPORTS, {
    servantsJP: 'JP/nice_servant_lore_lang_en.json',
    servantsNA: 'NA/basic_servant.json',
    cesJP: 'JP/basic_equip_lang_en.json',
    cesNA: 'NA/basic_equip.json',
  });
});
test('run : écrit servants.json et ces.json', async () => {
  const outDir = await tmpDir();
  const res = await run(base(outDir));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  const c = JSON.parse(await readFile(new URL('ces.json', outDir), 'utf8'));
  assert.equal(s.generatedAt, '2026-12-01T06:00:00.000Z');
  assert.match(s.source, /Atlas Academy/);
  assert.equal(s.count, 6);
  assert.deepEqual(s.servants.map((x) => x.id), [1, 10, 11, 377, 413, 444]);
  assert.equal(c.count, 4);
  assert.deepEqual(c.ces.map((x) => x.id), [1, 2, 191, 2683]);
  assert.equal(res.servants.count, 6);
  assert.ok((await readFile(new URL('servants.json', outDir), 'utf8')).endsWith('}\n'));
});
test('run : applique les overrides', async () => {
  const outDir = await tmpDir();
  const overridesPath = new URL('ov.json', outDir);
  await writeFile(overridesPath, JSON.stringify({ patch: { 444: { name: 'Olga Marie (U)' } } }));
  await run(base(outDir, { overridesPath }));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.equal(s.servants.find((x) => x.id === 444).name, 'Olga Marie (U)');
});
test('run : plancher servants non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minServants: 100 })), /refusing to write.*6 servants/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : plancher CE non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minCes: 100 })), /refusing to write.*4 CEs/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : chute > 10 % vs fichier précédent → refus, fichier précédent intact', async () => {
  const outDir = await tmpDir();
  const prev = `${JSON.stringify({ count: 100, servants: [] })}\n`;
  await writeFile(new URL('servants.json', outDir), prev);
  await assert.rejects(run(base(outDir)), /refusing to write.*6 servants vs previous 100/);
  assert.equal(await readFile(new URL('servants.json', outDir), 'utf8'), prev);
});
test('run : un export en échec → rejet, rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  const broken = async (url) => (url.endsWith('NA/basic_equip.json')
    ? { ok: false, status: 404, json: async () => ({}) } : fetchImpl(url));
  await assert.rejects(run(base(outDir, { fetchImpl: broken })), /HTTP 404.*NA\/basic_equip\.json/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : servants.json précédent corrompu → refus explicite, fichier intact', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('servants.json', outDir), '{oops');
  await assert.rejects(run(base(outDir)), /previous servants\.json is unreadable/);
  assert.equal(await readFile(new URL('servants.json', outDir), 'utf8'), '{oops');
});
test('run : chute > 10 % des CE vs fichier précédent → refus', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('ces.json', outDir), `${JSON.stringify({ count: 100, ces: [] })}\n`);
  await assert.rejects(run(base(outDir)), /refusing to write.*4 CEs vs previous 100/);
  assert.deepEqual(await readdir(outDir), ['ces.json']);
});
test('run : overrides JSON invalide → erreur nommée, rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  const overridesPath = new URL('servants.overrides.json', outDir);
  await writeFile(overridesPath, '{bad');
  await assert.rejects(run(base(outDir, { overridesPath })), /invalid JSON in servants\.overrides\.json/);
  assert.deepEqual(await readdir(outDir), ['servants.overrides.json']);
});
test('run : modes d\'obtention Chaldea intégrés', async () => {
  const outDir = await tmpDir();
  await run(base(outDir));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.deepEqual(s.servants.find((x) => x.id === 11).obtain, ['permanent', 'friendPoint']);
  assert.deepEqual(s.servants.find((x) => x.id === 413).obtain, ['limited']);
  assert.match(s.source, /Chaldea/);
});
test('run : Chaldea indisponible → obtention reprise du fichier précédent, avertissement, Atlas écrit', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('servants.json', outDir), `${JSON.stringify({ count: 6, servants: [{ id: 413, obtain: ['limited'] }] })}\n`);
  const warnings = [];
  const noChaldea = async (url) => (url === OBTAIN_URL ? { ok: false, status: 404, json: async () => ({}) } : fetchImpl(url));
  await run(base(outDir, { fetchImpl: noChaldea, warn: (m) => warnings.push(m) }));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.deepEqual(s.servants.find((x) => x.id === 413).obtain, ['limited']);
  assert.deepEqual(s.servants.find((x) => x.id === 1).obtain, []);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /obtention indisponibles/);
});
test('run : nom japonais → nom provisoire du wiki ; wiki en panne → nom précédent gardé', async () => {
  const outDir = await tmpDir();
  const asJp = async (url) => {
    const res = await fetchImpl(url);
    return { ...res, json: async () => {
      const d = await res.json();
      return Array.isArray(d) ? d.map((x) => (x.collectionNo === 413 ? { ...x, name: 'ダイダロス' } : x)) : d;
    } };
  };
  const read = async () => JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8')).servants.find((x) => x.id === 413);
  await run(base(outDir, { fetchImpl: asJp, loadWikiNames: async () => new Map([[413, 'Daedalus']]) }));
  assert.deepEqual([(await read()).name, (await read()).nameJP], ['Daedalus', 'ダイダロス']);
  const warnings = [];
  await run(base(outDir, { fetchImpl: asJp, warn: (m) => warnings.push(m), loadWikiNames: async () => { throw new Error('panne'); } }));
  assert.equal((await read()).name, 'Daedalus');
  assert.ok(warnings.some((w) => /noms provisoires/.test(w)));
});
test('run : date de sortie JP et décalage NA', async () => {
  const outDir = await tmpDir();
  await run(base(outDir));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.equal(s.servants.find((x) => x.id === 413).releasedJP, '2024-04-26');
  assert.equal(s.servants.find((x) => x.id === 1).releasedJP, '2015-04-26', 'repli bannière');
  assert.equal(s.naLagDays, 949, '2026-12-01 − 2024-04-26 (413, servant NA le plus récent avec date)');
});
test('run : banners.json écrit (bannières récentes seulement) ; Chaldea bannières KO → fichier précédent conservé', async () => {
  const recent = { id: 'r', startTime: { JP: 1795165200 }, endTime: { JP: 1796356740 }, puSvt: [413] };
  const withRecent = async (url) => (url === SUMMONS_URL
    ? { ok: true, status: 200, json: async () => [{ startTime: { JP: 1430000000 }, puSvt: [1] }, recent] } : fetchImpl(url));
  const outDir = await tmpDir();
  await run(base(outDir, { fetchImpl: withRecent }));
  const b = JSON.parse(await readFile(new URL('banners.json', outDir), 'utf8'));
  assert.equal(b.count, 1);
  assert.deepEqual(b.banners.map((x) => x.id), ['r']);

  const noSummons = async (url) => (url === SUMMONS_URL ? { ok: false, status: 500, json: async () => ({}) } : fetchImpl(url));
  await run(base(outDir, { fetchImpl: noSummons, warn: () => {}, sleepImpl: async () => {} }));
  assert.equal(JSON.parse(await readFile(new URL('banners.json', outDir), 'utf8')).count, 1);
});
test('run : calendrier du wiki → roadmap.json et décalage NA réel ; échec → avertissement, décalage simple', async () => {
  const outDir = await tmpDir();
  const roadmap = { lagDays: 727, anchors: [{ page: 'X', naStart: '2026-11-13', startJP: '2024-11-13', lag: 730 }], events: [{ page: 'E', name: 'E', eta: '2026-12' }] };
  await run(base(outDir, { loadRoadmap: async () => roadmap }));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.equal(s.naLagDays, 727);
  const r = JSON.parse(await readFile(new URL('roadmap.json', outDir), 'utf8'));
  assert.equal(r.lagDays, 727);
  assert.deepEqual(r.events, roadmap.events);
  assert.match(r.source, /fandom/);

  const warnings = [];
  await run(base(outDir, { loadRoadmap: async () => { throw new Error('HTTP 503'); }, warn: (m) => warnings.push(m) }));
  assert.equal(JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8')).naLagDays, 949);
  assert.equal(JSON.parse(await readFile(new URL('roadmap.json', outDir), 'utf8')).lagDays, 727, 'ancien calendrier conservé');
  assert.match(warnings.join(' '), /wiki indisponible/);
});
test('run : détails des CE fusionnés dans ces.json + ce-details.json ; échec → champs précédents repris', async () => {
  const outDir = await tmpDir();
  const details = new Map([[191, { lvMax: 100, effects: ['npStart'], obtain: 'permanent', text: { base: ['NP 50%'], mlb: ['NP 60%'] }, imageFull: 'https://x/191.png' }]]);
  await run(base(outDir, { loadCeDetails: async () => details }));
  const c = JSON.parse(await readFile(new URL('ces.json', outDir), 'utf8'));
  const ce = c.ces.find((x) => x.id === 191);
  assert.equal(ce.lvMax, 100);
  assert.deepEqual(ce.effects, ['npStart']);
  assert.equal(ce.obtain, 'permanent');
  assert.equal(ce.text, undefined, 'le texte reste dans ce-details.json');
  const d = JSON.parse(await readFile(new URL('ce-details.json', outDir), 'utf8'));
  assert.deepEqual(d.details[191], { text: { base: ['NP 50%'], mlb: ['NP 60%'] }, imageFull: 'https://x/191.png' });

  const warnings = [];
  await run(base(outDir, { loadCeDetails: async () => { throw new Error('HTTP 502'); }, warn: (m) => warnings.push(m) }));
  const c2 = JSON.parse(await readFile(new URL('ces.json', outDir), 'utf8'));
  assert.deepEqual(c2.ces.find((x) => x.id === 191).effects, ['npStart']);
  assert.match(warnings.join(' '), /détails des CE indisponibles/);
});

test('tier lists : écrit tierlists.json ; une source trop peu reconnue garde ses rangs précédents', async () => {
  const outDir = await tmpDir();
  const big = (rank) => new Map(Array.from({ length: 120 }, (_, i) => [i + 1, rank]));
  await run(base(outDir, { loadTierlists: async () => ({ am: { ranks: big('S'), unmatched: ['x'] }, gp: { ranks: big('A'), unmatched: [] } }) }));
  const first = JSON.parse(await readFile(new URL('tierlists.json', outDir), 'utf8'));
  assert.deepEqual(first.ranks['1'], { am: 'S', gp: 'A' });
  assert.deepEqual(first.unmatched.am, ['x']);
  const warnings = [];
  await run(base(outDir, { warn: (m) => warnings.push(m), loadTierlists: async () => ({ am: { ranks: new Map([[1, 'C']]), unmatched: [] }, gp: { ranks: big('B'), unmatched: [] } }) }));
  const second = JSON.parse(await readFile(new URL('tierlists.json', outDir), 'utf8'));
  assert.deepEqual(second.ranks['1'], { am: 'S', gp: 'B' }, 'AppMedia (1 seul reconnu) → rangs précédents');
  assert.ok(warnings.some((w) => w.includes('AppMedia')));
});

test('run : dates de sortie des servants ; source KO → celles du fichier précédent', async () => {
  const outDir = await tmpDir();
  const read = async () => JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8')).servants.find((x) => x.id === 413);
  await run(base(outDir, { loadServantDates: async () => new Map([[413, { releasedJP: '2024-04-26', releasedJPApprox: false, releasedNA: '2026-03-30' }]]) }));
  assert.equal((await read()).releasedNA, '2026-03-30');
  const warnings = [];
  await run(base(outDir, { loadServantDates: async () => { throw new Error('HTTP 502'); }, warn: (m) => warnings.push(m) }));
  assert.equal((await read()).releasedNA, '2026-03-30');
  assert.match(warnings[0], /dates de sortie/);
});

test('Mystic Codes : écrits dans mystic-codes.json ; liste trop courte ou panne → fichier gardé', async () => {
  const outDir = await tmpDir();
  const mc = (id) => ({ id, name: `MC ${id}`, maxLv: 10, extraAssets: {}, skills: [] });
  const jp = Array.from({ length: 3 }, (_, i) => mc(i + 1));
  await run(base(outDir, { minMysticCodes: 2, loadMysticCodes: async () => ({ jp, na: [jp[0]] }) }));
  const file = new URL('mystic-codes.json', outDir);
  const first = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(first.count, 3);
  assert.deepEqual(first.mysticCodes.map((m) => m.naAvailable), [true, false, false]);
  const warnings = [];
  await run(base(outDir, { minMysticCodes: 2, warn: (m) => warnings.push(m), loadMysticCodes: async () => ({ jp: jp.slice(0, 2), na: [] }) }));
  assert.equal(JSON.parse(await readFile(file, 'utf8')).count, 3);
  assert.match(warnings.join('\n'), /seulement 2 Mystic Codes/);
  await run(base(outDir, { warn: (m) => warnings.push(m), loadMysticCodes: async () => { throw new Error('HTTP 502'); } }));
  assert.equal(JSON.parse(await readFile(file, 'utf8')).count, 3);
  assert.match(warnings.join('\n'), /Mystic Codes indisponibles \(HTTP 502\)/);
});

test('Command Codes : écrits dans command-codes.json ; liste trop courte ou panne → fichier gardé', async () => {
  const outDir = await tmpDir();
  const cc = (id) => ({ id, collectionNo: id, name: `CC ${id}`, rarity: 5, extraAssets: {}, skills: [] });
  const jp = Array.from({ length: 3 }, (_, i) => cc(i + 1));
  await run(base(outDir, { minCommandCodes: 2, loadCommandCodes: async () => ({ jp, na: [jp[0]] }) }));
  const file = new URL('command-codes.json', outDir);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).commandCodes.map((c) => c.naAvailable), [true, false, false]);
  const warnings = [];
  await run(base(outDir, { minCommandCodes: 2, warn: (m) => warnings.push(m), loadCommandCodes: async () => ({ jp: jp.slice(0, 2), na: [] }) }));
  assert.equal(JSON.parse(await readFile(file, 'utf8')).count, 3);
  assert.match(warnings.join('\n'), /seulement 2 Command Codes/);
  await run(base(outDir, { warn: (m) => warnings.push(m), loadCommandCodes: async () => { throw new Error('HTTP 502'); } }));
  assert.equal(JSON.parse(await readFile(file, 'utf8')).count, 3);
  assert.match(warnings.join('\n'), /Command Codes indisponibles \(HTTP 502\)/);
});

test('run : lieux de farm écrits, gardés si trop peu ou en échec', async () => {
  const outDir = await tmpDir();
  const farm = { quests: { 1: ['A', 's', 'w', 40, 1] }, items: { 6503: [[1, 50]], 6516: [[1, 20]] } };
  await run(base(outDir, { minFarmItems: 2, loadFarming: async () => farm }));
  const url = new URL('farming.json', outDir);
  const written = JSON.parse(await readFile(url, 'utf8'));
  assert.equal(written.count, 2);
  assert.deepEqual(written.items[6503], [[1, 50]]);
  const warnings = [];
  await run(base(outDir, { minFarmItems: 2, warn: (m) => warnings.push(m), loadFarming: async () => ({ quests: {}, items: { 6503: [[1, 50]] } }) }));
  assert.equal(JSON.parse(await readFile(url, 'utf8')).count, 2);
  await run(base(outDir, { warn: (m) => warnings.push(m), loadFarming: async () => { throw new Error('HTTP 502'); } }));
  assert.equal(JSON.parse(await readFile(url, 'utf8')).count, 2);
  assert.ok(warnings.some((m) => m.includes('farming.json gardé')));
});

test('Class Score : écrit dans class-boards.json ; trop peu ou panne → fichier gardé', async () => {
  const outDir = await tmpDir();
  const board = (id) => ({ id, name: `B${id}`, classes: [], squares: [{ id: 1, posX: 0, posY: 0, flags: ['start'], items: [{ item: { id: 1, name: 'QP' }, amount: 10 }] }], lines: [] });
  await run(base(outDir, { minClassBoards: 2, loadClassBoards: async () => [board(1), board(2)] }));
  const file = new URL('class-boards.json', outDir);
  const text = await readFile(file, 'utf8');
  assert.equal(JSON.parse(text).count, 2);
  assert.match(text, /\n "generatedAt": /, 'generatedAt seul sur sa ligne (git diff -I du workflow)');
  const warnings = [];
  await run(base(outDir, { minClassBoards: 2, warn: (m) => warnings.push(m), loadClassBoards: async () => [board(1)] }));
  assert.equal(JSON.parse(await readFile(file, 'utf8')).count, 2);
  assert.match(warnings.join('\n'), /seulement 1 plateaux Class Score/);
  await run(base(outDir, { warn: (m) => warnings.push(m), loadClassBoards: async () => { throw new Error('HTTP 502'); } }));
  assert.match(warnings.join('\n'), /Class Score indisponible \(HTTP 502\)/);
});
