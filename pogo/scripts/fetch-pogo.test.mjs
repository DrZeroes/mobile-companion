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
const base = (outDir, extra = {}) => ({ fetchImpl: fetchOk, now: () => new Date('2026-12-11T06:00:00Z'), minEntries: 1, outDir, ...extra });

test('run : écrit pokedex.json { generatedAt, source, count, entries }', async () => {
  const outDir = await tmpDir();
  await run(base(outDir));
  const out = JSON.parse(await readFile(new URL('pokedex.json', outDir), 'utf8'));
  assert.equal(out.count, 5);
  assert.equal(out.generatedAt, '2026-12-11T06:00:00.000Z');
  assert.equal(out.source, SOURCE_URL);
  assert.equal(out.entries.length, 5);
});
test('run : garde-fous (plancher, chute de plus de 10 %, HTTP en erreur)', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minEntries: 100 })), /refusing to write: only 5 entries/);
  await writeFile(new URL('pokedex.json', outDir), JSON.stringify({ count: 100 }));
  await assert.rejects(run(base(outDir)), /5 entries vs previous 100/);
  await assert.rejects(run(base(outDir, { fetchImpl: async () => ({ ok: false, status: 500 }) })), /HTTP 500/);
});
