// feh/scripts/fetch-banners.mjs - bannières en cours / à venir + listes des invocations gratuites -> data/banners.json.
// Usage : node feh/scripts/fetch-banners.mjs (après fetch-heroes : les ids viennent de data/heroes.json).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cargoQuery } from './lib/cargo.mjs';
import { normalizePageName, pageNameFor } from './lib/normalize.mjs';
import { buildBanners, parseRates } from './lib/banners.mjs';

const cargoTime = (iso) => iso.slice(0, 19).replace('T', ' ');
const API = 'https://feheroes.fandom.com/api.php';
const UA = 'mobile-companion/1.0 (+https://github.com/DrZeroes/mobile-companion) feh banners updater';
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Texte des pages (50 par requête), pour les taux de chaque bannière. Le wiki limite parfois : on patiente.
export async function fetchWikitexts(titles, { fetchImpl = globalThis.fetch, sleepImpl = defaultSleep, pauseMs = 2500, maxRetries = 5 } = {}) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const params = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', format: 'json', formatversion: '2', titles: titles.slice(i, i + 50).join('|') });
    for (let attempt = 0; ; attempt += 1) {
      const res = await fetchImpl(`${API}?${params}`, { headers: { 'User-Agent': UA } });
      const json = res.ok ? await res.json() : null;
      if (json?.query?.pages) {
        for (const p of json.query.pages) out.set(p.title, p.revisions?.[0]?.slots?.main?.content || '');
        break;
      }
      if (attempt >= maxRetries) throw new Error(`wiki pages unavailable (${res.status}${json?.error ? ` ${json.error.code}` : ''})`);
      await sleepImpl(pauseMs * 2 ** (attempt + 1));
    }
    if (i + 50 < titles.length) await sleepImpl(pauseMs);
  }
  return out;
}

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  heroesPath = new URL('../data/heroes.json', import.meta.url),
  outPath = new URL('../data/banners.json', import.meta.url),
  minPool = 50,
  warn = (m) => console.warn(m),
  loadWikitexts = null,
} = {}) {
  const common = { fetchImpl };
  if (sleepImpl) common.sleepImpl = sleepImpl;
  if (pauseMs !== undefined) common.pauseMs = pauseMs;
  const nowIso = now().toISOString();
  const since = cargoTime(nowIso);

  const heroes = JSON.parse(await readFile(heroesPath, 'utf8')).heroes || [];
  const idByPage = new Map(heroes.map((h) => [normalizePageName(pageNameFor(h.name, h.title)), h.id]));
  const ids = new Set(heroes.map((h) => h.id));

  const events = await cargoQuery({
    ...common,
    table: 'SummoningEvents,SummoningEventFocuses',
    joinOn: 'SummoningEvents.WikiName=SummoningEventFocuses.WikiName',
    fields: 'SummoningEvents._pageName=Page,SummoningEvents.Name=Name,SummoningEvents.EventType=EventType,SummoningEvents.StartTime=StartTime,SummoningEvents.EndTime=EndTime,SummoningEventFocuses.Unit=Unit',
    where: `SummoningEvents.EndTime > '${since}'`,
    orderBy: 'SummoningEvents.StartTime',
  });
  const poolRows = await cargoQuery({
    ...common, table: 'SummoningAvailability',
    fields: '_pageName=Page,Rarity,Property',
    where: `EndTime > '${since}'`,
  });
  const { banners, pools } = buildBanners(events, poolRows, { nowIso, idOfPage: (p) => idByPage.get(normalizePageName(p)) || null });
  // Héros en vedette absents du catalogue (sortis après le dernier passage) : gardés, l'appli les affiche par leur nom.
  const unknown = [...new Set(banners.flatMap((b) => b.focus).filter((id) => !ids.has(id)))];
  // Taux de chaque bannière (simulateur) : en cas d'échec, ceux du fichier précédent.
  let texts = null;
  try { texts = await (loadWikitexts || ((t) => fetchWikitexts(t, common)))(banners.map((b) => b.page)); } catch (err) { warn(`[fetch-banners] taux indisponibles (${err.message}) — taux précédents gardés`); }
  const prev = await readFile(outPath, 'utf8').then(JSON.parse, () => null);
  const prevRates = new Map((prev?.banners || []).filter((b) => b.rates).map((b) => [`${b.page}|${b.start}`, b.rates]));
  for (const b of banners) {
    const r = texts ? parseRates(texts.get(b.page), b.start) : null;
    b.rates = r || prevRates.get(`${b.page}|${b.start}`) || null;
  }
  for (const k of ['SHSpecialRate', 'specialRate', 'r5', 'r4', 'r3']) {
    const floor = k === 'r5' ? Math.ceil(minPool / 5) : minPool; // peu de 5★ hors vedette (une vingtaine)
    if (pools[k].length < floor) throw new Error(`[fetch-banners] refusing to write: only ${pools[k].length} heroes in pool ${k} (floor ${floor})`);
  }
  const out = { generatedAt: nowIso, source: 'feheroes.fandom.com Cargo API (SummoningEvents + SummoningEventFocuses + SummoningAvailability)', unknown, banners, pools };
  await writeFile(outPath, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
  return out;
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    (o) => console.log(`[fetch-banners] ${o.banners.length} bannières, listes ${o.pools.SHSpecialRate.length} / ${o.pools.specialRate.length} héros`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
