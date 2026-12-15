// fgo/js/gssr.mjs - GSSR (福袋) : lots estimés pour le NA et classement selon la collection et la wishlist par paliers.
import { addDays } from './banners.mjs';
import { rankedIds, rateDuels, duelPoints, rankOf } from './duel.mjs';

// Points d'un servant tiré. « normal » = dans la wishlist mais pas encore classé.
export const TIER_POINTS = { high: 10, a: 6, b: 3, c: 1, normal: 3 };
export const NEW_POINTS = 0.5; // nouveau, hors wishlist ; un doublon hors wishlist vaut 0

// Le Nouvel An a une date fixe : même jour, deux ans plus tard. Les autres suivent le décalage mesuré.
const plusTwoYears = (iso) => `${Number(iso.slice(0, 4)) + 2}${iso.slice(4)}`;

// GSSR dont la fin NA estimée n'est pas passée, du plus proche au plus lointain.
export function upcomingGssr(list, lagDays, todayIso) {
  if (!Number.isFinite(lagDays)) return [];
  const today = todayIso.slice(0, 10);
  return (list || [])
    .map((g) => {
      const shift = gssrKind(g) === 'newYear' ? plusTwoYears : (iso) => addDays(iso, lagDays);
      return { ...g, naStart: shift(g.startJP), naEnd: shift(g.endJP) };
    })
    .filter((g) => g.naEnd >= today)
    .sort((a, b) => a.naStart.localeCompare(b.naStart));
}

// Chaque 5★ d'un lot a la même chance : les parts sont des moyennes simples.
// score = points moyens du 5★ garanti ; sort : 'score' (wishlist), 'duel' (classement des duels) ou 'fresh' (nouveaux d'abord).
// À égalité, le lot qui contient le servant le mieux classé (duels) passe devant.
export function rankPools(pools, col, sort = 'score') {
  const place = new Map(rankedIds(col.wanted).map((id, i) => [id, i]));
  const rates = sort === 'duel' ? rateDuels(col.duels) : null;
  const rows = (pools || []).filter((p) => p.servants.length).map((p, index) => {
    const servants = p.servants.map((id) => {
      const own = col.servants[String(id)];
      const tier = col.wanted[String(id)]?.priority ?? null;
      const points = rates ? duelPoints(rates.get(String(id))) : tier ? (TIER_POINTS[tier] ?? TIER_POINTS.normal) : own ? 0 : NEW_POINTS;
      const rank = rates?.get(String(id))?.games ? rankOf(points) : null;
      return { id, owned: !!own, tier, points, rank, place: place.get(String(id)) ?? 9999 };
    }).sort((a, b) => b.points - a.points || a.place - b.place);
    const n = servants.length;
    const part = (f) => servants.filter(f).length / n;
    return {
      title: p.title, index, servants, best: Math.min(...servants.map((x) => x.place)),
      score: servants.reduce((s, x) => s + x.points, 0) / n,
      wish: part((x) => x.tier), top: part((x) => x.rank === 'S' || x.rank === 'A'), fresh: part((x) => !x.owned), dupe: part((x) => x.owned && !x.tier),
    };
  });
  const [k1, k2] = sort === 'fresh' ? ['fresh', 'score'] : ['score', 'fresh'];
  return rows.sort((a, b) => b[k1] - a[k1] || b[k2] - a[k2] || a.best - b.best || a.index - b.index);
}

// Titres japonais des lots → [japonais, français, anglais]. L'ordre compte : les plus longs d'abord.
const WORDS = [
  ['単体攻撃宝具', 'NP monocible', 'ST NP'], ['全体攻撃宝具', 'NP de zone', 'AoE NP'],
  ['単体&補助宝具', 'NP monocible et soutien', 'ST & support NP'], ['単体宝具', 'NP monocible', 'ST NP'], ['全体宝具', 'NP de zone', 'AoE NP'],
  ['補助宝具', 'NP de soutien', 'Support NP'], ['宝具', 'NP', 'NP'],
  ['三騎士', 'Saber/Archer/Lancer', '3 Knights'], ['四騎士', 'Rider/Caster/Assassin/Berserker', '4 Cavalry'],
  ['セイバー', 'Saber', 'Saber'], ['アーチャー', 'Archer', 'Archer'], ['ランサー', 'Lancer', 'Lancer'], ['ライダー', 'Rider', 'Rider'],
  ['キャスター', 'Caster', 'Caster'], ['アサシン', 'Assassin', 'Assassin'], ['バーサーカー', 'Berserker', 'Berserker'],
  ['エクストラⅠ', 'Extra I', 'Extra I'], ['エクストラⅡ', 'Extra II', 'Extra II'],
  ['生徒会', 'Conseil des élèves', 'Student Council'], ['風紀委員', 'Comité de discipline', 'Disciplinary Committee'],
  ['剣道部', 'Club de kendo', 'Kendo Club'], ['弓道部', "Club de tir à l'arc", 'Archery Club'], ['テニス部', 'Club de tennis', 'Tennis Club'],
  ['バスケ部', 'Club de basket', 'Basketball Club'], ['美術部', "Club d'art", 'Art Club'], ['科学部', 'Club de sciences', 'Science Club'],
  ['喫茶部', 'Club de thé', 'Café Club'], ['メカニック部', 'Club de mécanique', 'Mechanics Club'], ['魔術研究部', 'Club de magie', 'Magecraft Club'],
  ['帰宅部', 'Sans club', 'Go-Home Club'], ['学園関係者', "Personnel de l'école", 'School Staff'],
];
const NUM = '壱弐参肆伍陸漆捌玖';
const CIRCLED = '①②③④⑤⑥⑦⑧⑨';
const CARDS = { Q: 'Quick', A: 'Arts', B: 'Buster' };

export function poolName(title, lang = 'fr') {
  const col = lang === 'fr' ? 1 : 2;
  let num = '';
  const s = String(title || '').replace(/＆/g, '&')
    .replace(/【(.)】$/, (m, c) => { const i = NUM.indexOf(c); if (i < 0) return m; num = ` ${i + 1}`; return ''; })
    .replace(/[①-⑨]$/, (c) => { num = ` ${CIRCLED.indexOf(c) + 1}`; return ''; });
  return s.split('･').map((p) => {
    if (p === '紅') return lang === 'fr' ? 'Rouge (femmes)' : 'Red (female)';
    if (p === '白') return lang === 'fr' ? 'Blanc (hommes)' : 'White (male)';
    const card = /^[QAB].*宝具/.test(p) ? CARDS[p[0]] : null;
    let out = card ? p.slice(1) : p;
    for (const w of WORDS) out = out.split(w[0]).join(` ${w[col]} `);
    out = out.replace(/&/g, ' & ').replace(/\s+/g, ' ').trim();
    return card ? `${out} ${card}` : out;
  }).join(' · ') + num;
}

// Nouvel An (début janvier) ou anniversaire (août), selon la date JP.
export const gssrKind = (g) => ({ '01': 'newYear', '08': 'anniversary' }[g.startJP.slice(5, 7)] || 'other');
