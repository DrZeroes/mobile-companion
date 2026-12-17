// ptcgp/scripts/lib/spare.mjs - secours : la source principale (flibustier) est tenue à la main et peut avoir du
// retard sur le jeu. On prend sur Serebii les extensions et cartes qu'elle n'a pas encore ; le code d'une extension
// inconnue (« C2 ») vient de Bulbapedia. Pur, sauf les fonctions fetch*.
import { cardId, isPromoSet } from './normalize.mjs';
import { decode } from './missions.mjs';

export const SEREBII = 'https://www.serebii.net/tcgpocket';
export const BULBAPEDIA = 'https://bulbapedia.bulbagarden.net/w/api.php';
export const VIA = 'serebii';
const UA = 'mobile-companion/1.0 (+https://github.com/DrZeroes/mobile-companion) ptcgp catalog updater';

const norm = (s) => decode(String(s ?? '')).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const text = (html) => decode(String(html ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
export const seriesOf = (code) => (/^SP\d/.test(code) ? 'Special' : code.match(/^(?:PROMO-)?([A-Z])/)?.[1] ?? 'Special');

// « December 16th 2026 » → 2026-12-16
const isoDate = (s) => {
  const m = String(s ?? '').match(/([A-Z][a-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})/);
  const d = m && new Date(`${m[1]} ${m[2]}, ${m[3]} UTC`);
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;
};

// Page « Sets » → [{ slug, name, total, releaseDate }] ; promos et packs spéciaux n'ont pas de total (null).
export function parseSetList(html) {
  return String(html).split(/<tr[^>]*>/).map((row) => {
    const m = row.match(/<a href="\/tcgpocket\/([^"/]+)\/?"><u>([^<]+)<\/u>/);
    const cells = row.split(/<td[^>]*>/).map(text);
    const total = Number(cells.find((c) => /^\d+$/.test(c))) || null;
    return m ? { slug: m[1], name: text(m[2]), total, releaseDate: isoDate(row) } : null;
  }).filter(Boolean);
}

const RARITY = { diamond1: 'C', diamond2: 'U', diamond3: 'R', diamond4: 'RR', star1: 'AR', star2: 'SR', star3: 'IM', crown: 'UR', shiny1: 'S', shiny2: 'SSR' };
const ELEMENT = { electric: 'lightning' };
const KINDS = { Trainer: 'item', Item: 'item', 'Pokémon Tool': 'tool', Supporter: 'supporter', Stadium: 'stadium' };

// Page d'une extension → { packs: [{ name, image }], cards }
export function parseSetPage(html, { slug, code, name }) {
  const promo = isPromoSet(code);
  const imgs = [...html.matchAll(/<img src="([a-z0-9' -]+)\.jpg" height="300"[^>]*alt="([^"]+)"/gi)].map((m) => {
    const alt = text(m[2]); // « Dual Fusion - Pikachu » ; « … - Booster » quand il n'y en a qu'un
    return { slug: m[1], name: / - Booster$/.test(alt) ? alt.slice(0, -10) : alt.replace(' - ', ' '), image: `${SEREBII}/${slug}/${m[1]}.jpg` };
  });
  const packs = promo ? [] : imgs;
  const seen = new Set();
  const cards = html.split(/<td class="cen"><a href="\/tcgpocket\/[^"/]+\/?">/).slice(1).map((row) => {
    const number = Number(row.match(/\/th\/[^"/]+\/(\d+)\.jpg/)?.[1]);
    const label = text(row.match(/<td class="cen" width="20%"><a [^>]*>([\s\S]*?)<\/a>/)?.[1]).replace(/'/g, '’');
    if (!number || !label) return null;
    let rarity = RARITY[row.match(/\/image\/((?:diamond|star|shiny)\d|crown)\.png/)?.[1]] ?? null;
    // Deux étoiles : la seconde illustration d'une même carte est une « Special Art Rare ».
    if (rarity === 'SR') { if (seen.has(label)) rarity = 'SAR'; seen.add(label); }
    const kind = text(row.match(/<div align="right">([^<]*)<\/div>/)?.[1]);
    const hp = row.match(/<b>(\d+)HP<\/b>\s*<img[^>]*\/image\/([a-z]+)\.png/);
    const inPacks = [...row.matchAll(/<a href="([^"/]+)\.shtml"><img/g)].map((m) => m[1]);
    return {
      id: cardId(code, number), set: code, number, name: label,
      rarity: promo ? 'PROMO' : rarity, rarityCode: rarity,
      packs: packs.length === 1 ? [packs[0].name] : packs.filter((p) => inPacks.includes(p.slug)).map((p) => p.name),
      element: hp ? ELEMENT[hp[2]] ?? hp[2] : null, type: hp ? 'pokemon' : KINDS[kind] ?? null,
      stage: null, health: hp ? Number(hp[1]) : null, print: null, img: `${SEREBII}/${slug}/${number}.jpg`, via: VIA,
    };
  }).filter(Boolean);
  // Une rareté oubliée : celle de la carte d'avant (elles sont rangées par groupes).
  const gaps = cards.filter((c) => !promo && (!c.rarity || !c.type)).length;
  cards.forEach((c, i) => { if (!c.rarity && i) c.rarity = c.rarityCode = cards[i - 1].rarity; });
  // Page réécrite ou à moitié remplie : on ne prend rien plutôt que des données fausses.
  const ids = new Set(cards.map((c) => c.id));
  if (ids.size !== cards.length || !cards.length || gaps > cards.length * 0.05 || (!promo && !cards[0].rarity)) {
    throw new Error(`page ${name ?? code} illisible (${cards.length} cartes lues)`);
  }
  return { packs, cards };
}

// Code d'une extension dans la page Bulbapedia : « |setlogo=C2 Set Logo EN.png »
export const parseSetCode = (wikitext) => String(wikitext ?? '').match(/\|\s*setlogo\s*=\s*([A-Z]{1,2}\d+[a-z]?) Set Logo/)?.[1] ?? null;

// Nom français : celui d'une carte déjà connue, sinon construit sur le nom du Pokémon, sinon le nom anglais.
const REGIONS = { Alolan: 'd’Alola', Galarian: 'de Galar', Paldean: 'de Paldea', Hisuian: 'de Hisui' };
export function frenchNames(knownCards, species = [], manual = {}) {
  const known = new Map([...species.map((s) => [s.en, s.fr]), ...knownCards.filter((c) => c.name.fr !== c.name.en).map((c) => [c.name.en, c.name.fr]), ...Object.entries(manual)]);
  return (en) => {
    if (known.has(en)) return known.get(en);
    const [, mega, region, base, ex] = en.match(/^(Mega )?(?:(Alolan|Galarian|Paldean|Hisuian) )?(.+?)( ex)?$/);
    const fr = known.get(base);
    return fr ? `${mega ? 'Méga-' : ''}${fr}${region ? ` ${REGIONS[region]}` : ''}${ex ? '-ex' : ''}` : en;
  };
}

// Extensions que Serebii a en plus, ou plus complètes que chez nous.
// complete : codes que la source principale donne pour complets (on ne les touche pas).
export function incomplete(listed, cards, complete = new Set()) {
  const n = new Map();
  for (const c of cards) n.set(c.set, (n.get(c.set) || 0) + 1);
  // Sans total : une extension inconnue, ou la série de promos en cours (la première de la liste).
  const promo = listed.find((z) => z.code && isPromoSet(z.code));
  return listed.filter((z) => !complete.has(z.code) && (z.total ? z.total > (n.get(z.code) || 0) : !z.code || z === promo));
}

// Ajoute extensions et cartes manquantes ; ce que la source principale connaît n'est jamais modifié.
export function mergeSpare({ sets, cards }, found, { fr = (x) => x, setNames = {} } = {}) {
  const have = new Set(cards.map((c) => c.id));
  const stages = new Map(cards.filter((c) => c.stage).map((c) => [c.name?.en, c.stage]));
  const outSets = [...sets];
  const added = [];
  for (const { set: z, packs, cards: list } of found) {
    const known = outSets.find((s) => s.code === z.code);
    // Extension déjà connue : noms de boosters de la source principale (« All » = tous, si l'on ne sait pas lequel).
    const inKnown = (c) => (!known || !c.packs.length || c.packs.every((p) => known.packs.includes(p)) ? c : { ...c, packs: known.packs.length === 1 ? known.packs : ['All'] });
    const extra = list.filter((c) => !have.has(c.id)).map(inKnown);
    if (!extra.length) continue;
    for (const c of extra) have.add(c.id); // la même extension peut revenir (lue aujourd'hui + dernier passage)
    added.push(...extra.map((c) => (typeof c.name === 'string' ? { ...c, name: { en: c.name, fr: fr(c.name) }, stage: stages.get(c.name) ?? null } : c)));
    if (known) continue;
    const series = seriesOf(z.code);
    const row = {
      code: z.code, series, releaseDate: z.releaseDate, count: z.total ?? extra.length, name: { en: z.name, fr: setNames[z.code] ?? z.name },
      packs: isPromoSet(z.code) ? [] : packs.map((p) => p.name), packImages: Object.fromEntries(packs.filter((p) => p.image).map((p) => [p.name, p.image])), via: VIA,
    };
    // Dans sa série, avant les promos.
    const promo = outSets.findIndex((s) => s.series === series && isPromoSet(s.code));
    const last = outSets.findLastIndex((s) => s.series === series);
    const special = outSets.findIndex((s) => s.series === 'Special');
    const at = promo >= 0 && !isPromoSet(z.code) ? promo : last >= 0 ? last + 1 : special >= 0 ? special : outSets.length;
    outSets.splice(at, 0, row);
  }
  const order = new Map(outSets.map((s, i) => [s.code, i]));
  return { sets: outSets, cards: [...cards, ...added].sort((a, b) => order.get(a.set) - order.get(b.set) || a.number - b.number), added };
}

// Ce que le secours avait apporté au dernier passage : gardé si Serebii est en panne.
export function previousFound(prevSets = [], prevCards = []) {
  const by = new Map();
  for (const c of prevCards) if (c.via === VIA) by.set(c.set, [...(by.get(c.set) || []), c]);
  return [...by].map(([code, cards]) => {
    const s = prevSets.find((x) => x.code === code);
    return {
      set: { code, name: s?.name.en ?? code, releaseDate: s?.releaseDate ?? null, total: s?.count ?? cards.length },
      packs: (s?.packs || []).map((name) => ({ name, image: s.packImages?.[name] ?? null })), cards,
    };
  });
}

// Taux provisoires d'une extension toute neuve : ceux de la dernière extension de même série aux mêmes raretés.
// Quelle que soit la source des cartes : la source principale ajoute parfois une extension avant ses taux.
export function borrowRates(sets, cards) {
  const rarities = (code) => [...new Set(cards.filter((c) => c.set === code).map((c) => c.rarity))].sort().join();
  return sets.map((s) => {
    if (s.pullRates || isPromoSet(s.code)) return s;
    const like = sets.filter((x) => x.pullRates && !x.pullRatesFrom && x.series === s.series && rarities(x.code) === rarities(s.code))
      .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))[0];
    return like ? { ...s, pullRates: like.pullRates, pullRatesFrom: like.code } : s;
  });
}

export async function getPage(url, fetchImpl, { tries = 3, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetchImpl(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return await res.arrayBuffer();
    } catch (err) {
      if (i >= tries) throw err;
      await wait(3000 * i);
    }
  }
}
const page = async (url, fetchImpl, opts) => new TextDecoder('windows-1252').decode(await getPage(url, fetchImpl, opts));

export async function fetchSetList(fetchImpl = globalThis.fetch, opts) {
  const list = parseSetList(await page(`${SEREBII}/sets.shtml`, fetchImpl, opts));
  if (list.filter((s) => s.total).length < 20) throw new Error(`liste des extensions illisible (${list.length} lues)`);
  return list;
}

export async function fetchSetCode(name, fetchImpl = globalThis.fetch, opts) {
  const url = `${BULBAPEDIA}?action=parse&prop=wikitext&format=json&redirects=1&page=${encodeURIComponent(`${name} (TCG Pocket)`)}`;
  const code = parseSetCode(JSON.parse(new TextDecoder().decode(await getPage(url, fetchImpl, opts)))?.parse?.wikitext?.['*']);
  if (!code) throw new Error('code absent de Bulbapedia');
  return code;
}

// Associe à chaque extension de Serebii son code, par le nom ; codes : { nom → code } saisis à la main.
export function withCodes(list, sets, codes = {}) {
  const byName = new Map([...sets.map((s) => [norm(s.name.en), s.code]), ...Object.entries(codes).map(([n, c]) => [norm(n), c])]);
  const loose = (n) => [...byName].find(([k]) => k.endsWith(n))?.[1]; // « Special Pack: First Partners » = « First Partners »
  return list.map((s) => ({ ...s, code: /^promo-[a-z]$/.test(s.slug) ? s.slug.toUpperCase() : byName.get(norm(s.name)) ?? loose(norm(s.name)) ?? null }));
}

// Lit seulement les extensions incomplètes. known : extensions connues (source principale + dernier passage).
export async function fetchSpare({ known, cards, codes, complete }, { fetchImpl = globalThis.fetch, warn = () => {}, ...opts } = {}) {
  const found = [];
  for (const set of incomplete(withCodes(await fetchSetList(fetchImpl, opts), known, codes), cards, complete)) {
    try {
      const code = set.code ?? await fetchSetCode(set.name, fetchImpl, opts);
      found.push({ set: { ...set, code }, ...parseSetPage(await page(`${SEREBII}/${set.slug}/`, fetchImpl, opts), { ...set, code }) });
    } catch (err) { warn(`[fetch-ptcgp] ${set.name} : incomplète chez nous, illisible ailleurs (${err.message})`); }
  }
  return found;
}
