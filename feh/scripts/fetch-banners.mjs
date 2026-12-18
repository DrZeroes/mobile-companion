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

// Requête « query » du wiki sur des titres (50 par requête, suites comprises) ; le wiki limite parfois : on patiente.
// Renvoie toutes les pages reçues (formatversion 2).
async function queryPages(titles, extra, { fetchImpl = globalThis.fetch, sleepImpl = defaultSleep, pauseMs = 2500, maxRetries = 5 } = {}) {
  const pages = [];
  for (let i = 0; i < titles.length; i += 50) {
    let cont = {};
    for (;;) {
      const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', titles: titles.slice(i, i + 50).join('|'), ...extra, ...cont });
      let json = null;
      for (let attempt = 0; ; attempt += 1) {
        const res = await fetchImpl(`${API}?${params}`, { headers: { 'User-Agent': UA } });
        json = res.ok ? await res.json() : null;
        if (json?.query?.pages) break;
        if (attempt >= maxRetries) throw new Error(`wiki pages unavailable (${res.status}${json?.error ? ` ${json.error.code}` : ''})`);
        await sleepImpl(pauseMs * 2 ** (attempt + 1));
      }
      pages.push(...json.query.pages);
      if (!json.continue) break;
      cont = json.continue;
      await sleepImpl(pauseMs);
    }
    if (i + 50 < titles.length) await sleepImpl(pauseMs);
  }
  return pages;
}

// Texte des pages, pour les taux de chaque bannière.
export async function fetchWikitexts(titles, opts) {
  const out = new Map();
  for (const p of await queryPages(titles, { prop: 'revisions', rvprop: 'content', rvslots: 'main' }, opts)) {
    const text = p.revisions?.[0]?.slots?.main?.content;
    if (text) out.set(p.title, text);
  }
  return out;
}

// Image de chaque bannière (« Banner Focus … » de sa page), en vignette de 640 px.
export async function fetchBannerImages(titles, opts) {
  const fileOf = new Map();
  for (const p of await queryPages(titles, { prop: 'images', imlimit: 'max' }, opts)) {
    const imgs = (p.images || []).map((i) => i.title).filter((x) => /^File:Banner Focus .+\.(png|webp)$/i.test(x));
    const f = imgs.find((x) => /\.png$/i.test(x)) || imgs[0];
    if (f && !fileOf.has(p.title)) fileOf.set(p.title, f);
  }
  const urls = new Map();
  for (const p of await queryPages([...new Set(fileOf.values())], { prop: 'imageinfo', iiprop: 'url', iiurlwidth: '640' }, opts)) {
    const u = p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url;
    if (u) urls.set(p.title, u);
  }
  return new Map([...fileOf].filter(([, f]) => urls.has(f)).map(([page, f]) => [page, urls.get(f)]));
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
  loadImages = null,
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
  // Images des bannières : en cas d'échec, celles du fichier précédent.
  let images = null;
  try { images = await (loadImages || ((t) => fetchBannerImages(t, common)))(banners.map((b) => b.page)); } catch (err) { warn(`[fetch-banners] images indisponibles (${err.message}) — images précédentes gardées`); }
  const prevImages = new Map((prev?.banners || []).filter((b) => b.image).map((b) => [b.page, b.image]));
  for (const b of banners) b.image = images?.get(b.page) || prevImages.get(b.page) || null;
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
