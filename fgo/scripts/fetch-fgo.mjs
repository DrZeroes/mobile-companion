// fgo/scripts/fetch-fgo.mjs - régénère fgo/data/servants.json + ces.json depuis Atlas Academy.
// Usage : node fgo/scripts/fetch-fgo.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchExport } from './lib/atlas.mjs';
import { fetchRoadmap, WIKI } from './lib/fandom.mjs';
import { ceDetails, svtIdMap, eventAnchors, shopAnchors, dataTimes, releaseDates, mergeMin } from './lib/ce-details.mjs';
import { fetchTierlists, mergeRanks, APPMEDIA_URL, GAMEPRESS_URL } from './lib/tierlists.mjs';
import { fetchWikiNames, applyWikiNames, isJapanese } from './lib/wiki-names.mjs';
import { servantDates } from './lib/servant-dates.mjs';
import { buildMysticCodes, MC_EXPORTS } from './lib/mystic-codes.mjs';
import { buildCommandCodes, CC_EXPORTS } from './lib/command-codes.mjs';
import { DROP_URL, bestQuests, fetchQuests, buildFarming } from './lib/farming.mjs';
import { CB_EXPORT, buildClassBoards } from './lib/class-boards.mjs';
import { buildServants, buildCes, obtainMap, releaseMap, naLagDays, bannerList, gssrList, gachaRates, statsMap, materialsData } from './lib/normalize.mjs';

export const EXPORTS = {
  servantsJP: 'JP/nice_servant_lore_lang_en.json',
  servantsNA: 'NA/basic_servant.json',
  cesJP: 'JP/basic_equip_lang_en.json',
  cesNA: 'NA/basic_equip.json',
};
const SOURCE_SERVANTS = 'Atlas Academy exports (JP nice_servant_lore_lang_en + NA basic_servant) + Chaldea (chaldea-center/chaldea-data, obtain)';
const SOURCE_CES = 'Atlas Academy exports (JP basic_equip_lang_en + NA basic_equip)';

async function readJsonOr(url, fallback) {
  let text;
  try {
    text = await readFile(url, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error(`[fetch-fgo] invalid JSON in ${path.basename(fileURLToPath(url))}: ${err.message}`);
    }
    throw err;
  }
}

async function previousCount(url, label) {
  let prev;
  try {
    prev = JSON.parse(await readFile(url, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new Error(`[fetch-fgo] refusing to write: previous ${label} is unreadable (${err.message}) — fix or delete it`);
  }
  if (typeof prev?.count !== 'number') {
    throw new Error(`[fetch-fgo] refusing to write: previous ${label} is unreadable (no numeric count) — fix or delete it`);
  }
  return prev.count;
}

function checkFloor(label, count, min) {
  if (count < min) {
    throw new Error(`[fetch-fgo] refusing to write: only ${count} ${label} (floor ${min}) — likely a partial export`);
  }
}

function checkDrop(label, count, prev, maxDropRatio) {
  if (prev !== null && count < prev * maxDropRatio) {
    throw new Error(`[fetch-fgo] refusing to write: ${count} ${label} vs previous ${prev} (> ${Math.round((1 - maxDropRatio) * 100)}% drop)`);
  }
}

// Modes d'obtention : source secondaire (Chaldea). En cas d'échec on garde ceux du catalogue précédent
// plutôt que de bloquer la mise à jour Atlas.
export const OBTAIN_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/servants.json';
export const BANNER_WINDOW_DAYS = 900;
export const SUMMONS_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/summons.json';

// Détails des CE (effets, niveau max, obtention) : exports Atlas complets + Chaldea. Facultatif.
export const CE_DETAIL_EXPORTS = {
  jp: 'JP/nice_equip_lang_en.json', na: 'NA/nice_equip.json',
  jpEvents: 'JP/nice_event.json', naEvents: 'NA/nice_event.json', jpShops: 'JP/nice_shop.json', naShops: 'NA/nice_shop.json',
};
export const CE_OBTAIN_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/craftEssences.json';
export const CE_RELEASE_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/svt_release_time.json';
// Dates de sortie des servants : mêmes événements / invocations en JP et en NA. Facultatif.
export const GACHA_EXPORTS = { jpGachas: 'JP/nice_gacha.json', naGachas: 'NA/nice_gacha.json' };
const SVT_DATE_FIELDS = ['releasedJP', 'releasedJPApprox', 'releasedNA'];
async function fetchServantDates(servants, opts) {
  const x = {};
  for (const [k, path] of Object.entries({ jpEvents: CE_DETAIL_EXPORTS.jpEvents, naEvents: CE_DETAIL_EXPORTS.naEvents, ...GACHA_EXPORTS })) x[k] = await fetchExport(path, opts);
  const times = await fetchExport(CE_RELEASE_URL, opts).catch(() => []);
  return servantDates({ servants, times, ...x });
}
async function fetchCeDetails(opts) {
  const x = {};
  for (const [k, path] of Object.entries(CE_DETAIL_EXPORTS)) x[k] = await fetchExport(path, opts);
  const chaldea = await fetchExport(CE_OBTAIN_URL, opts).catch(() => []);
  const times = await fetchExport(CE_RELEASE_URL, opts).catch(() => []);
  const ids = svtIdMap(x.jp, x.na);
  const isCe = (c) => c.type === 'servantEquip' && c.collectionNo > 0;
  const releases = releaseDates({
    jpNos: x.jp.filter(isCe).map((c) => c.collectionNo),
    naNos: x.na.filter(isCe).map((c) => c.collectionNo),
    data: dataTimes(times),
    jpAnchors: mergeMin(eventAnchors(x.jpEvents, ids), shopAnchors(x.jpShops, ids)),
    naAnchors: mergeMin(eventAnchors(x.naEvents, ids), shopAnchors(x.naShops, ids)),
  });
  return ceDetails(x.jp, x.na, chaldea, releases);
}
// Coût en QP des graals par rareté (Projets). Facultatif : en cas d'échec on garde l'ancien servant-mats.json.
export const GRAIL_COST_PATH = 'JP/NiceSvtGrailCost.json';
const CE_LIST_FIELDS = ['lvMax', 'effects', 'obtain', 'releasedJP', 'releasedJPApprox', 'releasedNA', 'releasedNAApprox'];

// Données Chaldea : modes d'obtention + date de sortie JP (bannières en repli, facultatives).
async function loadChaldea(opts, servantsUrl, warn) {
  try {
    const list = await fetchExport(OBTAIN_URL, opts);
    const summons = await fetchExport(SUMMONS_URL, opts).catch((err) => {
      warn(`[fetch-fgo] bannières Chaldea indisponibles (${err.message}) — dates JP sans repli`);
      return null;
    });
    return { obtains: obtainMap(list), released: releaseMap(list, summons || []), summons };
  } catch (err) {
    warn(`[fetch-fgo] modes d'obtention indisponibles (${err.message}) — reprise du catalogue précédent`);
    const prev = (await readFile(servantsUrl, 'utf8').then(JSON.parse, () => null))?.servants || [];
    return {
      obtains: new Map(prev.filter((s) => Array.isArray(s.obtain)).map((s) => [s.id, s.obtain])),
      released: new Map(prev.filter((s) => s.releasedJP && !s.releasedJPApprox).map((s) => [s.id, s.releasedJP])),
      summons: null,
    };
  }
}

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  minServants = 400,
  minCes = 2000,
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
  overridesPath = new URL('../data/servants.overrides.json', import.meta.url),
  warn = (msg) => console.warn(msg),
  loadRoadmap = () => fetchRoadmap({ fetchImpl, now: now() }),
  loadCeDetails = null,
  loadServantDates = null,
  loadTierlists = null,
  loadMysticCodes = null,
  minMysticCodes = 20,
  loadCommandCodes = null,
  minCommandCodes = 50,
  loadFarming = null,
  minFarmItems = 50,
  loadClassBoards = null,
  minClassBoards = 9,
  loadWikiNames = (kind, ids) => fetchWikiNames(kind, ids, { fetchImpl }),
} = {}) {
  const opts = { fetchImpl };
  if (sleepImpl) opts.sleepImpl = sleepImpl;
  if (pauseMs !== undefined) opts.pauseMs = pauseMs;
  const getCeDetails = loadCeDetails || (() => fetchCeDetails(opts));

  const raw = {};
  for (const [key, path] of Object.entries(EXPORTS)) raw[key] = await fetchExport(path, opts);

  const servantsUrl = new URL('servants.json', outDir);
  const cesUrl = new URL('ces.json', outDir);
  const { obtains, released, summons } = await loadChaldea(opts, servantsUrl, warn);

  const overrides = await readJsonOr(overridesPath, {});
  const servants = buildServants(raw.servantsJP, raw.servantsNA, overrides, obtains, released);
  // En cas d'échec, dates du catalogue précédent.
  let dates = null;
  try { dates = await (loadServantDates || ((list) => fetchServantDates(list, opts)))(servants); } catch (err) {
    warn(`[fetch-fgo] dates de sortie des servants indisponibles (${err.message}) — reprise du catalogue précédent`);
    const prev = (await readFile(servantsUrl, 'utf8').then(JSON.parse).catch(() => null))?.servants || [];
    dates = new Map(prev.filter((s) => s.releasedNA || s.releasedJPApprox).map((s) => [s.id, s]));
  }
  for (const s of servants) { const d = dates.get(s.id); if (d) for (const f of SVT_DATE_FIELDS) if (d[f] != null) s[f] = d[f]; }
  const ces = buildCes(raw.cesJP, raw.cesNA);
  // Détails CE : en cas d'échec, on reprend ceux du catalogue précédent (et on garde ce-details.json).
  let details = null;
  try { details = await getCeDetails(); } catch (err) { warn(`[fetch-fgo] détails des CE indisponibles (${err.message}) — reprise du catalogue précédent`); }
  if (details) {
    for (const c of ces) {
      const d = details.get(c.id);
      if (d) for (const f of CE_LIST_FIELDS) c[f] = d[f];
      if (d?.drop) c.drop = d.drop; // matériau visé (CE de drop)
    }
  } else {
    const prev = new Map(((await readFile(cesUrl, 'utf8').then(JSON.parse, () => null))?.ces || []).map((c) => [c.id, c]));
    for (const c of ces) {
      const o = prev.get(c.id);
      if (o) for (const f of [...CE_LIST_FIELDS, 'drop']) if (o[f] !== undefined) c[f] = o[f];
    }
  }
  checkFloor('servants', servants.length, minServants);
  checkFloor('CEs', ces.length, minCes);
  checkDrop('servants', servants.length, await previousCount(servantsUrl, 'servants.json'), maxDropRatio);
  checkDrop('CEs', ces.length, await previousCount(cesUrl, 'ces.json'), maxDropRatio);

  // Calendrier NA du wiki : décalage réel mesuré (remplace l'estimation par le dernier servant NA) ;
  // en cas d'échec on garde l'ancien roadmap.json et l'estimation simple.
  let roadmap = null;
  try { roadmap = await loadRoadmap(); } catch (err) { warn(`[fetch-fgo] calendrier du wiki indisponible (${err.message})`); }

  // Noms provisoires du wiki, au plus tard : les tier lists reconnaissent les servants par leur nom d'origine.
  // En cas d'échec, noms du catalogue précédent.
  const withNames = async (kind, list, url) => {
    const ids = list.filter((x) => isJapanese(x.name)).map((x) => x.id);
    if (!ids.length) return list;
    const prev = (await readFile(url, 'utf8').then(JSON.parse).catch(() => null))?.[kind] || [];
    const names = new Map(prev.filter((x) => x.nameJP).map((x) => [x.id, x.name]));
    try { for (const [id, name] of await loadWikiNames(kind, ids)) names.set(id, name); } catch (err) {
      warn(`[fetch-fgo] noms provisoires du wiki indisponibles (${err.message}) — reprise du catalogue précédent`);
    }
    return applyWikiNames(list, names);
  };
  const namedServants = await withNames('servants', servants, servantsUrl);
  const namedCes = await withNames('ces', ces, cesUrl);

  const generatedAt = now().toISOString();
  const servantsCatalog = {
    generatedAt, source: SOURCE_SERVANTS, count: servants.length, naLagDays: roadmap?.lagDays ?? naLagDays(servants, generatedAt), servants: namedServants,
  };
  const cesCatalog = { generatedAt, source: SOURCE_CES, count: ces.length, ces: namedCes };
  await writeFile(servantsUrl, `${JSON.stringify(servantsCatalog, null, 2)}\n`, 'utf8');
  await writeFile(cesUrl, `${JSON.stringify(cesCatalog, null, 2)}\n`, 'utf8');
  const grailCost = await fetchExport(GRAIL_COST_PATH, { ...opts, expect: 'object' }).catch((err) => { warn(`[fetch-fgo] coût des graals indisponible (${err.message}) — servant-mats.json gardé`); return null; });
  if (grailCost?.['5']) {
    const mats = materialsData(raw.servantsJP, grailCost);
    if (Object.keys(mats.servants).length >= minServants) await writeFile(new URL('servant-mats.json', outDir), `${JSON.stringify({ generatedAt, source: 'Atlas Academy JP nice_servant (materials) + NiceSvtGrailCost', ...mats })}\n`, 'utf8');
  }
  const stats = statsMap(raw.servantsJP);
  if (Object.keys(stats).length) await writeFile(new URL('servant-stats.json', outDir), `${JSON.stringify({ generatedAt, source: 'Atlas Academy JP nice_servant (atkGrowth / hpGrowth)', stats })}\n`, 'utf8');
  if (details) {
    const byId = {};
    for (const c of ces) {
      const d = details.get(c.id);
      if (d && (d.text || d.imageFull || d.lvByLb)) byId[c.id] = { text: d.text, imageFull: d.imageFull, lvByLb: d.lvByLb };
    }
    await writeFile(new URL('ce-details.json', outDir), `${JSON.stringify({ generatedAt, source: SOURCE_CES, details: byId })}\n`, 'utf8');
  }
  // Bannières JP récentes (couvre le décalage NA) ; si Chaldea est indisponible on garde l'ancien fichier.
  if (roadmap) {
    const out = { generatedAt, source: `${WIKI} (Event List (US), CC BY-SA)`, lagDays: roadmap.lagDays, anchors: roadmap.anchors, events: roadmap.events };
    await writeFile(new URL('roadmap.json', outDir), `${JSON.stringify(out, null, 2)}
`, 'utf8');
  }
  if (summons) {
    const since = Math.floor(Date.parse(generatedAt) / 1000) - BANNER_WINDOW_DAYS * 86400;
    const gssr = gssrList(summons, since);
    if (gssr.length) await writeFile(new URL('gssr.json', outDir), `${JSON.stringify({ generatedAt, source: SUMMONS_URL, count: gssr.length, gssr })}\n`, 'utf8');
    const rates = gachaRates(summons, since);
    if (Object.keys(rates.banners).length) await writeFile(new URL('gacha-rates.json', outDir), `${JSON.stringify({ generatedAt, source: SUMMONS_URL, ...rates })}\n`, 'utf8');
    const banners = bannerList(summons, since);
    await writeFile(new URL('banners.json', outDir), `${JSON.stringify({ generatedAt, source: SUMMONS_URL, count: banners.length, banners }, null, 2)}\n`, 'utf8');
  }
  // Tier lists (AppMedia JP, GamePress EN) : une source en échec ou trop peu reconnue garde ses rangs précédents.
  const tl = await (loadTierlists || ((list) => fetchTierlists({ fetchImpl, servants: list, warn })))(servants).catch((err) => { warn(`[fetch-fgo] tier lists indisponibles (${err.message})`); return null; });
  if (tl) {
    const tlUrl = new URL('tierlists.json', outDir);
    const prev = await readFile(tlUrl, 'utf8').then(JSON.parse, () => null);
    const prevOf = (k) => new Map(Object.entries(prev?.ranks || {}).filter(([, r]) => r[k]).map(([id, r]) => [Number(id), r[k]]));
    const ok = (x) => x && x.ranks.size >= 100;
    if (tl.am && !ok(tl.am)) warn(`[fetch-fgo] AppMedia : seulement ${tl.am.ranks.size} servants reconnus — rangs précédents gardés`);
    if (tl.gp && !ok(tl.gp)) warn(`[fetch-fgo] GamePress : seulement ${tl.gp.ranks.size} servants reconnus — rangs précédents gardés`);
    const am = ok(tl.am) ? tl.am.ranks : prevOf('am');
    const gp = ok(tl.gp) ? tl.gp.ranks : prevOf('gp');
    if (am.size || gp.size) {
      const out = {
        generatedAt,
        sources: { am: APPMEDIA_URL, gp: GAMEPRESS_URL },
        unmatched: { am: ok(tl.am) ? tl.am.unmatched : prev?.unmatched?.am ?? [], gp: ok(tl.gp) ? tl.gp.unmatched : prev?.unmatched?.gp ?? [] },
        ranks: mergeRanks(am, gp),
      };
      await writeFile(tlUrl, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
    }
  }
  // Mystic Codes (« uniformes ») : en cas d'échec ou de liste trop courte, l'ancien fichier est gardé.
  const mcUrl = new URL('mystic-codes.json', outDir);
  try {
    const prevMc = (await readFile(mcUrl, 'utf8').then(JSON.parse, () => null))?.mysticCodes || null;
    const mcRaw = await (loadMysticCodes || (async () => ({ jp: await fetchExport(MC_EXPORTS.jp, opts), na: await fetchExport(MC_EXPORTS.na, opts) })))();
    if (mcRaw) {
      const list = buildMysticCodes(mcRaw.jp, mcRaw.na, { prev: prevMc, today: generatedAt.slice(0, 10) });
      if (list.length < Math.max(minMysticCodes, (prevMc?.length || 0) * maxDropRatio)) {
        warn(`[fetch-fgo] seulement ${list.length} Mystic Codes — mystic-codes.json gardé`);
      } else {
        const out = { generatedAt, source: `Atlas Academy exports (${MC_EXPORTS.jp} + ${MC_EXPORTS.na})`, count: list.length, mysticCodes: list };
        await writeFile(mcUrl, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
      }
    }
  } catch (err) { warn(`[fetch-fgo] Mystic Codes indisponibles (${err.message}) — mystic-codes.json gardé`); }
  // Command Codes : même principe (ancien fichier gardé si échec ou liste trop courte).
  const ccUrl = new URL('command-codes.json', outDir);
  try {
    const prevCc = (await readFile(ccUrl, 'utf8').then(JSON.parse, () => null))?.commandCodes || null;
    const ccRaw = await (loadCommandCodes || (async () => ({ jp: await fetchExport(CC_EXPORTS.jp, opts), na: await fetchExport(CC_EXPORTS.na, opts) })))();
    if (ccRaw) {
      const list = buildCommandCodes(ccRaw.jp, ccRaw.na);
      if (list.length < Math.max(minCommandCodes, (prevCc?.length || 0) * maxDropRatio)) {
        warn(`[fetch-fgo] seulement ${list.length} Command Codes — command-codes.json gardé`);
      } else {
        const out = { generatedAt, source: `Atlas Academy exports (${CC_EXPORTS.jp} + ${CC_EXPORTS.na})`, count: list.length, commandCodes: list };
        await writeFile(ccUrl, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
      }
    }
  } catch (err) { warn(`[fetch-fgo] Command Codes indisponibles (${err.message}) — command-codes.json gardé`); }
  // Où farmer : taux de drop (Chaldea) + noms des quêtes (Atlas). Ancien fichier gardé si échec.
  const farmUrl = new URL('farming.json', outDir);
  try {
    const prevFarm = await readFile(farmUrl, 'utf8').then(JSON.parse, () => null);
    const farm = await (loadFarming || (async () => {
      const domus = (await fetchExport(DROP_URL, { ...opts, expect: 'object' }))?.domusAurea;
      const ids = [...new Set(Object.values(bestQuests(domus)).flat().map(([q]) => q))];
      return buildFarming(domus, await fetchQuests(ids, prevFarm?.quests || {}, opts));
    }))(prevFarm);
    if (farm) {
      const n = Object.keys(farm.items).length;
      if (n < Math.max(minFarmItems, Object.keys(prevFarm?.items || {}).length * maxDropRatio)) {
        warn(`[fetch-fgo] seulement ${n} matériaux à farmer — farming.json gardé`);
      } else {
        const out = { generatedAt, source: 'Chaldea dropData (Domus Aurea) + Atlas Academy quests', count: n, ...farm };
        await writeFile(farmUrl, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
      }
    }
  } catch (err) { warn(`[fetch-fgo] lieux de farm indisponibles (${err.message}) — farming.json gardé`); }
  // Plateaux Class Score (NA) : ancien fichier gardé si échec ou trop peu de plateaux.
  const cbUrl = new URL('class-boards.json', outDir);
  try {
    const cbRaw = await (loadClassBoards || (() => fetchExport(CB_EXPORT, opts)))();
    if (cbRaw) {
      const { boards, items } = buildClassBoards(cbRaw);
      if (boards.length < minClassBoards) {
        warn(`[fetch-fgo] seulement ${boards.length} plateaux Class Score : class-boards.json gardé`);
      } else {
        const out = { generatedAt, source: `Atlas Academy export ${CB_EXPORT}`, count: boards.length, boards, items };
        await writeFile(cbUrl, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
      }
    }
  } catch (err) { warn(`[fetch-fgo] Class Score indisponible (${err.message}) : class-boards.json gardé`); }
  return { servants: servantsCatalog, ces: cesCatalog };
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    ({ servants, ces }) => console.log(`[fetch-fgo] ${servants.count} servants, ${ces.count} CEs écrits dans fgo/data/`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
