// ptcgp/scripts/fetch-ptcgp.mjs - régénère ptcgp/data/cards.json + sets.json.
// Données : flibustier/pokemon-tcg-pocket-database (MIT). Images : sonde TCGdex puis Limitless (1 carte par extension).
// Usage : node ptcgp/scripts/fetch-ptcgp.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fetchExport, DEFAULT_UA } from '../../fgo/scripts/lib/atlas.mjs';
import { flattenSets, buildCards, buildSets, mergePullRates } from './lib/normalize.mjs';
import { probeCandidates } from '../js/images.mjs';
import { fetchSpare, mergeSpare, previousFound, frenchNames, borrowRates } from './lib/spare.mjs';
import { addSecrets } from './lib/secrets.mjs';
import { parseThemedCollections, SEREBII_URL } from './lib/missions.mjs';

export const FLIB = 'https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist/';
export const SOURCES = {
  cardsExtra: 'cards.extra.json', cardsFr: 'cards.fr.json', sets: 'sets.json', pullRates: 'pullRates.json', rarities: 'rarities.json',
};
const SOURCE_LABEL = 'flibustier/pokemon-tcg-pocket-database (MIT) ; secours Serebii ; images TCGdex / Limitless TCG';

export async function probeImage(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(20000) });
    return !!res.ok;
  } catch {
    return false;
  }
}

async function readManual(url) {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return {};
    throw err;
  }
}

// Noms français des espèces (partie Pokémon GO du site) : pour les Pokémon sans carte déjà traduite.
const POKEDEX = new URL('../../pogo/data/pokedex.json', import.meta.url);
async function readSpecies() {
  try {
    const list = Object.values(JSON.parse(await readFile(POKEDEX, 'utf8'))).find(Array.isArray) || [];
    return list.filter((p) => !p.form && p.name?.en && p.name?.fr).map((p) => p.name);
  } catch { return []; }
}

const readPrev = (url) => readFile(url, 'utf8').then(JSON.parse).catch(() => null);

async function previousCount(url) {
  let text;
  try {
    text = await readFile(url, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  let prev;
  try {
    prev = JSON.parse(text);
  } catch (err) {
    throw new Error(`[fetch-ptcgp] refusing to write: previous cards.json is unreadable (${err.message}) — fix or delete it`);
  }
  if (typeof prev?.count !== 'number') {
    throw new Error('[fetch-ptcgp] refusing to write: previous cards.json is unreadable (no numeric count) — fix or delete it');
  }
  return prev.count;
}

async function fetchSerebii(fetchImpl) {
  const res = await fetchImpl(SEREBII_URL, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${SEREBII_URL}`);
  return new TextDecoder('windows-1252').decode(await res.arrayBuffer()); // page sans charset, entités HTML pour l'accentué
}

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  minCards = 4000,
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
  warn = (msg) => console.warn(msg),
  loadMissions, // (fetchImpl) → HTML de la page Serebii ; remplaçable en test
  minMissions = 300,
  loadSecrets = (missions, previous, sets) => addSecrets(missions, previous, sets, { fetchImpl, warn, ...(sleepImpl ? { wait: sleepImpl } : {}) }),
  loadSpare = (input) => fetchSpare(input, { fetchImpl, warn, ...(sleepImpl ? { wait: sleepImpl } : {}) }),
} = {}) {
  const opts = { fetchImpl, expect: 'any' };
  if (sleepImpl) opts.sleepImpl = sleepImpl;
  if (pauseMs !== undefined) opts.pauseMs = pauseMs;

  const raw = {};
  for (const [key, file] of Object.entries(SOURCES)) raw[key] = await fetchExport(FLIB + file, opts);

  const listed = flattenSets(raw.sets);
  const main = buildCards(raw.cardsExtra, raw.cardsFr, listed);
  // Secours : extensions et cartes que la source principale n'a pas encore (ou celles du dernier passage si panne).
  const cardsUrl = new URL('cards.json', outDir);
  const setsUrl = new URL('sets.json', outDir);
  const prevSets = (await readPrev(setsUrl))?.sets ?? [];
  const names = await readManual(new URL('names.manual.json', outDir));
  const complete = new Set(listed.filter((s) => s.count && main.filter((c) => c.set === s.code).length >= s.count).map((s) => s.code));
  const found = [];
  try { found.push(...await loadSpare({ known: [...prevSets, ...listed], cards: main, codes: names.codes, complete })); } catch (err) { warn(`[fetch-ptcgp] Serebii indisponible (${err.message}) — ajouts précédents gardés`); }
  found.push(...previousFound(prevSets, (await readPrev(cardsUrl))?.cards));
  const merged = mergeSpare({ sets: listed, cards: main }, found, { fr: frenchNames(main, await readSpecies(), names.cards), setNames: names.sets });
  const flat = merged.sets;
  const cards = merged.cards;
  if (merged.added.length) warn(`[fetch-ptcgp] ${merged.added.length} cartes ajoutées depuis Serebii (${[...new Set(merged.added.map((c) => c.set))].join(', ')})`);
  const images = new Map();
  for (const s of flat) {
    for (const cand of probeCandidates(s.code)) {
      if (await probeImage(cand.url, fetchImpl)) { images.set(s.code, { source: cand.source, set: cand.set }); break; }
    }
    if (!images.has(s.code)) warn(`[fetch-ptcgp] aucune image trouvée pour ${s.code} — vignettes de repli`);
  }
  const manual = await readManual(new URL('pullRates.manual.json', outDir));
  const sets = borrowRates(buildSets(flat, mergePullRates(raw.pullRates, manual), images), cards);

  if (cards.length < minCards) {
    throw new Error(`[fetch-ptcgp] refusing to write: only ${cards.length} cards (floor ${minCards}) — likely a partial source`);
  }
  const prev = await previousCount(cardsUrl);
  if (prev !== null && cards.length < prev * maxDropRatio) {
    throw new Error(`[fetch-ptcgp] refusing to write: ${cards.length} cards vs previous ${prev} (> ${Math.round((1 - maxDropRatio) * 100)}% drop)`);
  }

  const generatedAt = now().toISOString();
  const cardsCatalog = { generatedAt, source: SOURCE_LABEL, count: cards.length, cards };
  const setsCatalog = { generatedAt, source: SOURCE_LABEL, rarities: raw.rarities, sets };
  await writeFile(cardsUrl, `${JSON.stringify(cardsCatalog, null, 2)}\n`, 'utf8');
  await writeFile(setsUrl, `${JSON.stringify(setsCatalog, null, 2)}\n`, 'utf8');

  // Missions de collection (Serebii) : en cas d'échec ou de liste trop courte, on garde le fichier précédent.
  try {
    const html = await (loadMissions || fetchSerebii)(fetchImpl);
    if (html != null) {
      const missionsUrl = new URL('missions.json', outDir);
      const { missions: listed, unknownSets } = parseThemedCollections(html, sets, cards);
      const missions = listed.length >= minMissions ? await loadSecrets(listed, (await readPrev(missionsUrl))?.missions, sets) : listed;
      if (unknownSets.length) warn(`[fetch-ptcgp] missions : extensions inconnues ignorées (${unknownSets.join(', ')})`);
      if (missions.length >= minMissions) {
        await writeFile(missionsUrl, `${JSON.stringify({ generatedAt, source: SEREBII_URL, count: missions.length, missions }, null, 1)}\n`, 'utf8');
      } else warn(`[fetch-ptcgp] missions : seulement ${missions.length} lues — fichier précédent gardé`);
    }
  } catch (err) { warn(`[fetch-ptcgp] missions indisponibles (${err.message})`); }
  return { cards: cardsCatalog, sets: setsCatalog };
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    ({ cards, sets }) => console.log(`[fetch-ptcgp] ${cards.count} cartes, ${sets.sets.length} extensions écrites dans ptcgp/data/`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
