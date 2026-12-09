// fgo/scripts/lib/tierlists.mjs - rangs de deux tier lists, rattachés aux servants du catalogue :
//   AppMedia (JP, « 最強サーヴァントランキング », SSS → C) : nom JP abrégé + classe + rareté + deck ;
//   game.guide (EN, synthèse de 6 tier lists, S → D) : nom anglais.
// On ne garde que le rang (pas les textes). Pur, sans réseau.

export const APPMEDIA_URL = 'https://appmedia.jp/fategrandorder/1351236';
export const GAMEGUIDE_URL = 'https://www.game.guide/fate-grand-order-tier-list';
export const APPMEDIA_RANKS = ['SSS', 'SS', 'S', 'A+', 'A', 'B', 'C'];
export const GAMEGUIDE_RANKS = ['S', 'A', 'B', 'C', 'D'];

const JP_CLASS = {
  セイバー: 'saber', アーチャー: 'archer', ランサー: 'lancer', ライダー: 'rider', キャスター: 'caster', アサシン: 'assassin',
  バーサーカー: 'berserker', シールダー: 'shielder', ルーラー: 'ruler', アヴェンジャー: 'avenger', アルターエゴ: 'alterEgo',
  ムーンキャンサー: 'moonCancer', フォーリナー: 'foreigner', プリテンダー: 'pretender', ビースト: 'beast',
};

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attr = (tag, name) => { const m = tag.match(new RegExp(`${name}="([^"]*)"`)); return m ? decode(m[1]) : null; };

// AppMedia : <th class="servant_rank" data-val="S"> puis des <li data-rarity data-class_2 data-card …><img alt="名前_アイコン">.
export function parseAppMedia(html) {
  const out = [];
  let rank = null;
  const re = /<th class="servant_rank" data-val="([^"]+)"|<li\s+(data-rarity="[^>]*)>\s*<a [^>]*>\s*<img [^>]*alt="([^"]*)"/g;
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

// game.guide : <div class="tier-row"> … <div class="tier-label …>S</div> … <img alt="Nom">.
export function parseGameGuide(html) {
  const out = [];
  for (const row of html.split('class="tier-row"').slice(1)) {
    const label = row.match(/class="tier-label[^"]*"[^>]*>([^<]+)</);
    if (!label) continue;
    const rank = decode(label[1]).trim();
    const body = row.slice(row.indexOf('class="tier-items'));
    for (const m of body.matchAll(/<img [^>]*alt="([^"]+)"/g)) out.push({ rank, name: decode(m[1]).trim() });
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

// Noms NA de game.guide absents du catalogue (noms Atlas « Tam Lin … ») ou sans classe en suffixe.
const GG_ALIASES = { baobhansith: 311, barghest: 310, demonkingnobunaga: 250, bbsummer: 220 };
const CLASS_WORDS = {
  saber: 'saber', archer: 'archer', lancer: 'lancer', rider: 'rider', caster: 'caster', assassin: 'assassin', berserker: 'berserker',
  shielder: 'shielder', ruler: 'ruler', avenger: 'avenger', alterego: 'alterEgo', mooncancer: 'moonCancer', foreigner: 'foreigner',
  pretender: 'pretender', beast: 'beast',
};

// Ordre : (1) alias, nom exact unique, « Nom (Classe …) » ; (2) noms exacts en double (ex. « Gilgamesh » sans suffixe
// = la version d'origine, la plus ancienne non encore prise) ; (3) nom approchant, sans ambiguïté.
export function matchGameGuide(entries, servants) {
  const ranks = new Map(); const unmatched = [];
  const byId = new Map(servants.map((s) => [s.id, s]));
  const byName = new Map();
  for (const s of servants) { const k = fold(s.name); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(s); }
  const free = (list) => list.filter((s) => !ranks.has(s.id));
  const take = (s, e) => { ranks.set(s.id, e.rank); return true; };
  const later = [];
  for (const e of entries) {
    const key = fold(e.name);
    if (GG_ALIASES[key] && byId.has(GG_ALIASES[key])) { take(byId.get(GG_ALIASES[key]), e); continue; }
    const exact = byName.get(key) || [];
    if (exact.length === 1) { take(exact[0], e); continue; }
    const q = e.name.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    const qWords = q ? q[2].split(/\s+/).map(fold) : [];
    const cls = qWords.map((w) => CLASS_WORDS[w]).find(Boolean);
    if (q && cls) {
      const base = fold(q[1]);
      const extra = qWords.filter((w) => !CLASS_WORDS[w]);
      let cands = free(servants.filter((s) => s.classGroup === cls && (fold(s.name).startsWith(base) || similarity(s.name, q[1]) >= 0.6)));
      if (cands.length > 1 && extra.length) { const withExtra = cands.filter((s) => extra.every((w) => fold(s.name).includes(w))); if (withExtra.length) cands = withExtra; }
      if (cands.length > 1) { const exactBase = cands.filter((s) => fold(s.name) === base); if (exactBase.length) cands = exactBase; }
      if (cands.length) { take(cands.sort((a, b) => a.id - b.id)[0], e); continue; }
    }
    later.push(e);
  }
  const fuzzy = [];
  for (const e of later) {
    const exact = free(byName.get(fold(e.name)) || []);
    if (exact.length) { const na = exact.filter((s) => s.naAvailable); take((na.length ? na : exact).sort((a, b) => a.id - b.id)[0], e); } else fuzzy.push(e);
  }
  for (const e of fuzzy) {
    const scored = free(servants).map((s) => ({ s, v: similarity(s.name, e.name) })).sort((a, b) => b.v - a.v);
    if (scored[0]?.v >= 0.85 && scored[0].v - (scored[1]?.v ?? 0) >= 0.05) take(scored[0].s, e);
    else unmatched.push(e.name);
  }
  return { ranks, unmatched };
}

// { [id]: { am: 'S', gg: 'A' } } (clés absentes si non classé).
export function mergeRanks(am, gg) {
  const out = {};
  for (const [id, r] of am || []) (out[id] ||= {}).am = r;
  for (const [id, r] of gg || []) (out[id] ||= {}).gg = r;
  return out;
}

// Récupère les deux pages + les noms JP (Atlas) et renvoie { ranks, counts, unmatched } ; une source en échec est ignorée.
export async function fetchTierlists({ fetchImpl = globalThis.fetch, servants, warn = () => {} }) {
  const UA = { 'user-agent': 'Mozilla/5.0 (compatible; fgo-companion data update)' };
  const text = async (url) => { const r = await fetchImpl(url, { headers: UA }); if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`); return r.text(); };
  let am = null; let gg = null;
  try {
    const [html, jp] = await Promise.all([text(APPMEDIA_URL), fetchImpl('https://api.atlasacademy.io/export/JP/basic_servant.json').then((r) => r.json())]);
    const jpNames = new Map(jp.filter((s) => s.collectionNo > 0).map((s) => [s.collectionNo, s.name]));
    am = matchAppMedia(parseAppMedia(html), servants, jpNames);
  } catch (err) { warn(`[tierlists] AppMedia indisponible (${err.message})`); }
  try { gg = matchGameGuide(parseGameGuide(await text(GAMEGUIDE_URL)), servants); } catch (err) { warn(`[tierlists] game.guide indisponible (${err.message})`); }
  return { am, gg };
}
