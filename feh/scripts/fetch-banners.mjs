// feh/scripts/fetch-banners.mjs - bannières en cours / à venir + listes des invocations gratuites -> data/banners.json.
// Usage : node feh/scripts/fetch-banners.mjs (après fetch-heroes : les ids viennent de data/heroes.json).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cargoQuery } from './lib/cargo.mjs';
import { normalizePageName, pageNameFor } from './lib/normalize.mjs';
import { buildBanners } from './lib/banners.mjs';

const cargoTime = (iso) => iso.slice(0, 19).replace('T', ' ');

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  heroesPath = new URL('../data/heroes.json', import.meta.url),
  outPath = new URL('../data/banners.json', import.meta.url),
  minPool = 50,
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
    where: `EndTime > '${since}' AND Rarity = 5 AND Property IN ('specialRate','SHSpecialRate')`,
  });
  const { banners, pools } = buildBanners(events, poolRows, { nowIso, idOfPage: (p) => idByPage.get(normalizePageName(p)) || null });
  // Héros en vedette absents du catalogue (sortis après le dernier passage) : gardés, l'appli les affiche par leur nom.
  const unknown = [...new Set(banners.flatMap((b) => b.focus).filter((id) => !ids.has(id)))];
  for (const [k, list] of Object.entries(pools)) {
    if (list.length < minPool) throw new Error(`[fetch-banners] refusing to write: only ${list.length} heroes in pool ${k} (floor ${minPool})`);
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
