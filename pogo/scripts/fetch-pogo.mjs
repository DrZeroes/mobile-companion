// pogo/scripts/fetch-pogo.mjs - télécharge le Pokédex de pokemon-go-api et écrit pogo/data/pokedex.json.
// Garde-fous : au moins minEntries entrées, et pas de chute de plus de 10 % par rapport au fichier précédent.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_UA } from '../../fgo/scripts/lib/atlas.mjs';
import { normalizePokedex } from './lib/normalize.mjs';

export const SOURCE_URL = 'https://pokemon-go-api.github.io/pokemon-go-api/api/pokedex.json';

async function previousCount(url) {
  let text;
  try { text = await readFile(url, 'utf8'); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
  const prev = JSON.parse(text);
  if (typeof prev?.count !== 'number') throw new Error('[fetch-pogo] refusing to write: previous pokedex.json is unreadable');
  return prev.count;
}

export async function run({
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  minEntries = 1000,
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
} = {}) {
  const res = await fetchImpl(SOURCE_URL, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`[fetch-pogo] HTTP ${res.status} ${SOURCE_URL}`);
  const entries = normalizePokedex(await res.json());
  if (entries.length < minEntries) {
    throw new Error(`[fetch-pogo] refusing to write: only ${entries.length} entries (floor ${minEntries})`);
  }
  const url = new URL('pokedex.json', outDir);
  const prev = await previousCount(url);
  if (prev !== null && entries.length < prev * maxDropRatio) {
    throw new Error(`[fetch-pogo] refusing to write: ${entries.length} entries vs previous ${prev}`);
  }
  const out = { generatedAt: now().toISOString(), source: SOURCE_URL, count: entries.length, entries };
  await writeFile(url, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
  return out;
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    (out) => console.log(`[fetch-pogo] ${out.count} entrées écrites dans pogo/data/pokedex.json`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
