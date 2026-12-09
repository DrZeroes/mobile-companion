// fgo/scripts/lib/tierlists.mjs - rangs de deux tier lists, rattachés aux servants du catalogue :
//   AppMedia (JP, « 最強サーヴァントランキング », SSS → C) : nom JP abrégé + classe + rareté + deck ;
//   GamePress (EN, serveur NA, EX → E) : icône « 284_Altria_Caster_Icon.png » = numéro de collection.
// On ne garde que le rang (pas les textes). Pur, sans réseau.

export const APPMEDIA_URL = 'https://appmedia.jp/fategrandorder/1351236';
export const GAMEPRESS_URL = 'https://grandorder.gamepress.gg/servant-tier-list';
export const APPMEDIA_RANKS = ['SSS', 'SS', 'S', 'A+', 'A', 'B', 'C'];
export const GAMEPRESS_RANKS = ['EX', 'EX-', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E'];

const JP_CLASS = {
  セイバー: 'saber', アーチャー: 'archer', ランサー: 'lancer', ライダー: 'rider', キャスター: 'caster', アサシン: 'assassin',
  バーサーカー: 'berserker', シールダー: 'shielder', ルーラー: 'ruler', アヴェンジャー: 'avenger', アルターエゴ: 'alterEgo',
  ムーンキャンサー: 'moonCancer', フォーリナー: 'foreigner', プリテンダー: 'pretender', ビースト: 'beast',
};

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attr = (tag, name) => { const m = tag.match(new RegExp(`${name}="([^"]*)"`)); return m ? decode(m[1]) : null; };

// AppMedia : <th class="servant_rank" data-val="S"> puis des <li data-rarity data-class_2 data-card …><img alt="名前_アイコン">
// (un logo « NEW » peut précéder le lien des servants récents).
export function parseAppMedia(html) {
  const out = [];
  let rank = null;
  const re = /<th class="servant_rank" data-val="([^"]+)"|<li\s+(data-rarity="[^>]*)>\s*(?:<img [^>]*>\s*)?<a [^>]*>\s*<img [^>]*alt="([^"]*)"/g;
  for (const m of html.matchAll(re)) {
    if (m[1]) { rank = decode(m[1]); continue; }
    if (!rank) continue;
    out.push({
      rank, name: decode(m[3]).replace(/_アイコン$/, ''),
      rarity: Number(attr(m[2], 'data-rarity')), classGroup: JP_CLASS[attr(m[2], 'data-class_2')] || null, deck: attr(m[2], 'data-card'),
    });
  }
  return out;
}

// GamePress : <div …font-bold">EX</div> puis des <a href="/c/servants/slug"><img src="…/grandorder/284_Nom_Icon.png">.
// Le numéro en tête du nom d'icône est le numéro de collection : pas besoin de rapprocher les noms.
export function parseGamePress(html) {
  const out = [];
  let rank = null;
  const re = /font-bold">\s*(EX-?|[A-E][+-]?)\s*<\/div>|href="\/c\/servants\/([^"]+)"><img [^>]*src="https:\/\/img\.gamepress\.gg\/grandorder\/(\d+)_/g;
  for (const m of html.matchAll(re)) {
    if (m[1]) { rank = m[1]; continue; }
    if (rank) out.push({ rank, slug: m[2], id: Number(m[3]) });
  }
  return out;
}

// --- rattachement aux servants ---
const fold = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/ŋ/g, 'n').replace(/[^\p{L}\p{N}]+/gu, '');
function bigrams(s) { const b = new Map(); for (let i = 0; i < s.length - 1; i += 1) { const k = s.slice(i, i + 2); b.set(k, (b.get(k) || 0) + 1); } return b; }
export function similarity(a, b) {
  const x = fold(a); const y = fold(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  const bx = bigrams(x); const by = bigrams(y);
  let inter = 0;
  for (const [k, n] of bx) inter += Math.min(n, by.get(k) || 0);
  return (2 * inter) / (x.length - 1 + y.length - 1);
}
// Surnoms AppMedia : « 水着X » (version été), « 剣X » / « 槍X » / « キャスX »… (classe en préfixe) → on cherche X dans le nom JP.
const NICK_PREFIX = /^(水着|剣|弓|槍|騎|術|殺|狂|セイバー|アーチャー|ランサー|ライダー|キャスター|キャス|アサシン|バーサーカー|ルーラー|アヴェンジャー|プロト|ミド)/;
const stripNick = (name) => String(name).replace(/[(（].*?[)）]/g, '').replace(NICK_PREFIX, '').replace(NICK_PREFIX, '');
// Part des bigrammes du surnom présents dans le nom complet (inclusion, pas similarité symétrique).
function containment(short, full) {
  if (short.length < 2 || !full) return 0;
  const bs = bigrams(short); const bf = bigrams(full);
  let inter = 0; let total = 0;
  for (const [k, n] of bs) { total += n; inter += Math.min(n, bf.get(k) || 0); }
  return inter / total;
}
const deckKey = (deck) => (Array.isArray(deck) ? deck.map((c) => c[0].toUpperCase()).sort().join('') : String(deck || '').split('').sort().join(''));

// servants : catalogue (id, name NA, classGroup, rarity, deck, naAvailable) ; jpNames : Map id → nom JP (Atlas JP basic_servant).
// Renvoie { ranks: Map id → rang, unmatched: [noms] }.
// Surnoms trop éloignés du nom JP officiel (vérifiés à la main, 2026-12) ; appliqués seulement si classe et rareté collent.
const AM_ALIASES = {
  キャスギル: 145, ランサーオルタ: 78, バーヴァンシー: 311, バーゲスト: 310, メリュジーヌ: 312, プロトクーフーリン: 20,
  サモさん: 132, 水着沖田: 267, メイドオルタ: 179, 水着獅子王: 265,
  アズライール: 474, シエル: 418, アルクェイド: 351, ジナコ: 244, '阿曇磯良(ひびちか)': 416, ミドキャス: 194,
  '岸波白野(男)': 424, '岸波白野(女)': 425, ラムダリリス: 266, レジライ: 172, 松永弾正: 486,
  水着両儀式: 448, 水着バーヴァンシー: 392, // Jade Rabbit, Cait Cú MikoCer (mêmes voix / illustrateurs)
};

export function matchAppMedia(entries, servants, jpNames) {
  const ranks = new Map(); const unmatched = [];
  const byId = new Map(servants.map((s) => [s.id, s]));
  for (const e of entries) {
    const alias = byId.get(AM_ALIASES[e.name]);
    if (alias && alias.rarity === e.rarity && (!e.classGroup || alias.classGroup === e.classGroup) && !ranks.has(alias.id)) { ranks.set(alias.id, e.rank); continue; }
    const pool = servants.filter((s) => s.rarity === e.rarity && (!e.classGroup || s.classGroup === e.classGroup) && !ranks.has(s.id));
    const sameDeck = pool.filter((s) => !e.deck || deckKey(s.deck) === deckKey(e.deck));
    const cands = sameDeck.length ? sameDeck : pool;
    const core = fold(stripNick(e.name));
    const score = (s) => {
      const jp = fold(jpNames.get(s.id) || ''); const short = fold(e.name);
      if (jp === short) return 2;
      if (jp && short && (jp.startsWith(short) || jp.includes(short))) return 1 + short.length / jp.length / 2;
      if (jp && core.length >= 2 && jp.includes(core)) return 1;
      return Math.max(similarity(jp, short), containment(core, jp));
    };
    const scored = cands.map((s) => ({ s, v: score(s) })).sort((a, b) => b.v - a.v);
    const [best, next] = scored;
    // seul candidat de sa classe / rareté / deck, ou nom nettement plus proche que le suivant
    if (best && (scored.length === 1 ? best.v >= 0.2 : best.v >= 0.5 && best.v - (next?.v ?? 0) >= 0.1)) ranks.set(best.s.id, e.rank);
    else unmatched.push(e.name);
  }
  return { ranks, unmatched };
}

// servants : catalogue ; un numéro inconnu (ou déjà classé) est mis de côté.
export function matchGamePress(entries, servants) {
  const ids = new Set(servants.map((s) => s.id));
  const ranks = new Map(); const unmatched = [];
  for (const e of entries) {
    if (ids.has(e.id) && !ranks.has(e.id)) ranks.set(e.id, e.rank);
    else if (!ids.has(e.id)) unmatched.push(e.slug);
  }
  return { ranks, unmatched };
}

// { [id]: { am: 'S', gp: 'A+' } } (clés absentes si non classé).
export function mergeRanks(am, gp) {
  const out = {};
  for (const [id, r] of am || []) (out[id] ||= {}).am = r;
  for (const [id, r] of gp || []) (out[id] ||= {}).gp = r;
  return out;
}

// Récupère les deux pages + les noms JP (Atlas) et renvoie { ranks, counts, unmatched } ; une source en échec est ignorée.
export async function fetchTierlists({ fetchImpl = globalThis.fetch, servants, warn = () => {} }) {
  const UA = { 'user-agent': 'Mozilla/5.0 (compatible; fgo-companion data update)' };
  const text = async (url) => { const r = await fetchImpl(url, { headers: UA }); if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`); return r.text(); };
  let am = null; let gp = null;
  try {
    const [html, jp] = await Promise.all([text(APPMEDIA_URL), fetchImpl('https://api.atlasacademy.io/export/JP/basic_servant.json').then((r) => r.json())]);
    const jpNames = new Map(jp.filter((s) => s.collectionNo > 0).map((s) => [s.collectionNo, s.name]));
    am = matchAppMedia(parseAppMedia(html), servants, jpNames);
  } catch (err) { warn(`[tierlists] AppMedia indisponible (${err.message})`); }
  try { gp = matchGamePress(parseGamePress(await text(GAMEPRESS_URL)), servants); } catch (err) { warn(`[tierlists] GamePress indisponible (${err.message})`); }
  return { am, gp };
}
