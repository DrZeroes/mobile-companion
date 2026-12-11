// pogo/scripts/fetch-pogo.mjs - télécharge le Pokédex de pokemon-go-api et écrit pogo/data/pokedex.json.
// Dates de sortie (rel) : Pokémon GO Wiki, fiches lues par lots de 50 (lib/wiki.mjs).
// Garde-fous : au moins minEntries entrées, pas de chute de plus de 10 %, et au moins minWikiRatio des espèces datées.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_UA } from '../../fgo/scripts/lib/atlas.mjs';
import { normalizePokedex } from './lib/normalize.mjs';
import { API as WIKI_API, WIKI, applyReleases } from './lib/wiki.mjs';

export const SOURCE_URL = 'https://pokemon-go-api.github.io/pokemon-go-api/api/pokedex.json';

// Contenu des fiches du wiki : Map(titre demandé → wikitext), redirections suivies.
export async function fetchWikiPages(titles, fetchImpl = globalThis.fetch, pause = 800) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const params = new URLSearchParams({
      action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1',
      format: 'json', formatversion: '2', titles: titles.slice(i, i + 50).join('|'),
    });
    const r = await fetchImpl(`${WIKI_API}?${params}`, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`[fetch-pogo] wiki HTTP ${r.status}`);
    const q = (await r.json()).query || {};
    const back = new Map();
    for (const x of [...(q.normalized || []), ...(q.redirects || [])]) back.set(x.to, back.get(x.from) || x.from);
    for (const p of q.pages || []) {
      const content = p.revisions?.[0]?.slots?.main?.content;
      if (content) out.set(back.get(p.title) || p.title, content);
    }
    if (pause && i + 50 < titles.length) await new Promise((res) => setTimeout(res, pause));
  }
  return out;
}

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
  minWikiRatio = 0.8,
  fetchWiki = (titles) => fetchWikiPages(titles, fetchImpl),
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
} = {}) {
  const res = await fetchImpl(SOURCE_URL, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`[fetch-pogo] HTTP ${res.status} ${SOURCE_URL}`);
  const raw = await res.json();
  const entries = normalizePokedex(raw);
  const speciesName = new Map(raw.map((p) => [p.dexNr, p.names?.English ?? p.id]));
  const dated = applyReleases(entries, speciesName, await fetchWiki([...new Set(speciesName.values())]));
  if (dated < speciesName.size * minWikiRatio) {
    throw new Error(`[fetch-pogo] refusing to write: only ${dated} / ${speciesName.size} species dated by the wiki`);
  }
  if (entries.length < minEntries) {
    throw new Error(`[fetch-pogo] refusing to write: only ${entries.length} entries (floor ${minEntries})`);
  }
  const url = new URL('pokedex.json', outDir);
  const prev = await previousCount(url);
  if (prev !== null && entries.length < prev * maxDropRatio) {
    throw new Error(`[fetch-pogo] refusing to write: ${entries.length} entries vs previous ${prev}`);
  }
  const out = { generatedAt: now().toISOString(), source: SOURCE_URL, wiki: WIKI, count: entries.length, entries };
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
