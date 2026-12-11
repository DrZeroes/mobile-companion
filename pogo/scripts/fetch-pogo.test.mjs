import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, SOURCE_URL } from './fetch-pogo.mjs';

const raw = JSON.parse(await readFile(new URL('./fixtures/pokedex-sample.json', import.meta.url), 'utf8'));
const fetchOk = async (url) => {
  assert.equal(url, SOURCE_URL);
  return { ok: true, status: 200, json: async () => raw };
};
const tmpDir = async () => pathToFileURL(`${await mkdtemp(path.join(os.tmpdir(), 'pogo-'))}${path.sep}`);
const base = (outDir, extra = {}) => ({ fetchImpl: fetchOk, now: () => new Date('2026-12-11T06:00:00Z'), minEntries: 1, minWikiRatio: 0, fetchWiki: async () => new Map([['Rattata', '{{Trivia/Release|July|6|2016|the game launch}}']]), outDir, ...extra });

test('run : écrit pokedex.json { generatedAt, source, count, entries }', async () => {
  const outDir = await tmpDir();
  await run(base(outDir));
  const out = JSON.parse(await readFile(new URL('pokedex.json', outDir), 'utf8'));
  assert.equal(out.count, 8);
  assert.equal(out.generatedAt, '2026-12-11T06:00:00.000Z');
  assert.equal(out.source, SOURCE_URL);
  assert.equal(out.entries.length, 8);
  assert.equal(out.entries.find((e) => e.key === '19').rel.released, '2016-07-06');
  assert.equal(out.entries.find((e) => e.key === '6').rel, undefined);
});
test('run : garde-fous (plancher, chute de plus de 10 %, HTTP en erreur)', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minEntries: 100 })), /refusing to write: only 8 entries/);
  await writeFile(new URL('pokedex.json', outDir), JSON.stringify({ count: 100 }));
  await assert.rejects(run(base(outDir)), /8 entries vs previous 100/);
  await assert.rejects(run(base(outDir, { fetchImpl: async () => ({ ok: false, status: 500 }) })), /HTTP 500/);
  await assert.rejects(run(base(outDir, { minWikiRatio: 0.9 })), /species dated by the wiki/);
});
