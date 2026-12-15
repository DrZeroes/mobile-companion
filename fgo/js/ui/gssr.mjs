// fgo/js/ui/gssr.mjs - sous-onglet GSSR : lots du prochain GSSR classés selon la collection et les paliers de la wishlist.
import { h, formatDate } from './dom.mjs';
import { svtChip } from './svt-chip.mjs';
import { upcomingGssr, rankPools, poolName, gssrKind } from '../gssr.mjs';

const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const TOP = 8;
let cache = null;

// GSSR à venir (aussi utilisé par la wishlist pour proposer des servants) ; null si données absentes.
export async function loadGssr(ctx) {
  if (!cache) cache = Promise.all([getJson('data/gssr.json'), getJson('data/roadmap.json')]);
  const [g, roadmap] = await cache;
  if (!g) { cache = null; return null; }
  const lag = Number.isFinite(roadmap?.lagDays) ? roadmap.lagDays : ctx.state.meta.naLagDays;
  return upcomingGssr(g.gssr, lag, new Date().toISOString());
}

// 5★ du prochain GSSR, sans doublon, rangés par classe.
export async function nextGssrServants(ctx) {
  const list = await loadGssr(ctx);
  const ids = [...new Set((list?.[0]?.pools || []).flatMap((p) => p.servants))];
  return ids.map((id) => ctx.state.byId.get(String(id))).filter(Boolean)
    .sort((a, b) => a.classGroup.localeCompare(b.classGroup) || a.id - b.id);
}

const pct = (x) => `${Math.round(x * 100)} %`;

export function renderGssr(root, ctx, simulate) {
  const { t, state } = ctx;
  const prefs = state.prefs.gssr;
  const box = h('div', { class: 'rows' }, h('p', { class: 'grid-count', text: t('banners.loading') }));
  root.append(box);
  const none = () => box.replaceChildren(h('p', { class: 'empty', text: t('gssr.none') }));

  loadGssr(ctx).then((list) => {
    if (!list?.length) { none(); return; }
    const g = list.find((x) => x.id === prefs.id) || list[0];
    const label = (x) => t(`gssr.${gssrKind(x)}`, { year: x.naStart.slice(0, 4) });
    const seg = (items, current, pick, aria) => h('div', { class: 'segmented', role: 'group', 'aria-label': aria }, items.map(([v, text]) => h('button', {
      type: 'button', class: 'seg-btn', 'aria-pressed': String(v === current), text,
      onclick: () => { pick(v); ctx.savePrefs(); ctx.rerender(); },
    })));
    const pools = rankPools(g.pools, state.collection, prefs.sort);
    const unranked = Object.values(state.collection.wanted).filter((w) => w.priority === 'normal').length;
    // Selon la tier list d'envie : rang et note des duels à la place du palier de la wishlist.
    const byDuel = prefs.sort === 'duel';
    const note = (n) => n.toLocaleString(state.lang, { maximumFractionDigits: 1 });
    const duelChip = (x) => {
      const el = svtChip(x.id, ctx, { badge: false, marked: x.rank === 'S' || x.rank === 'A' });
      if (x.rank) el.append(h('span', { class: `wish-badge wt-${x.rank.toLowerCase()}`, text: x.rank }));
      el.append(h('span', { class: 'svt-ranks', text: x.rank ? t('duel.note', { n: note(x.points) }) : t('gssr.noDuel') }));
      return el;
    };
    const card = (p, i) => h('article', { class: `banner-card${(byDuel ? p.top : p.wish) ? ' is-wanted' : ''}`, dataset: { pool: p.title } },
      h('div', { class: 'banner-head' },
        h('strong', { class: 'banner-date', text: `${i + 1}. ${poolName(p.title, state.lang)}` }),
        byDuel && p.top ? h('span', { class: 'badge ok', text: t('gssr.top', { p: pct(p.top) }) }) : null,
        !byDuel && p.wish ? h('span', { class: 'badge ok', text: t('gssr.wish', { p: pct(p.wish) }) }) : null,
        h('span', { class: 'badge', text: t('gssr.fresh', { p: pct(p.fresh) }) }),
        p.dupe ? h('span', { class: 'badge', text: t('gssr.dupe', { p: pct(p.dupe) }) }) : null,
        h('span', { class: 'banner-jp', text: t('gssr.score', { n: note(p.score) }) })),
      h('div', { class: 'banner-svts' }, p.servants.map((x) => (byDuel ? duelChip(x) : svtChip(x.id, ctx)))),
      simulate ? h('button', { type: 'button', class: 'lang sim-open', text: t('sim.open'), onclick: () => simulate(g.id, p.index) }) : null);
    const more = pools.length > TOP ? h('button', { type: 'button', class: 'more', text: t('gssr.more', { n: pools.length - TOP }) }) : null;
    more?.addEventListener('click', () => more.replaceWith(...pools.slice(TOP).map((p, i) => card(p, i + TOP))));
    const toWishlist = (view) => { state.prefs.wishlist.view = view; ctx.savePrefs(); location.hash = '#/wishlist'; };
    box.replaceChildren(...[
      seg(list.map((x) => [x.id, label(x)]), g.id, (v) => { prefs.id = v; }, 'GSSR'),
      h('p', { class: 'gssr-intro' }, h('strong', { text: `≈ ${formatDate(g.naStart, state.lang)} → ${formatDate(g.naEnd, state.lang)}` }), ` · ${t('gssr.pools', { n: pools.length })}`),
      h('p', { class: 'banner-name', text: t('gssr.intro') }),
      h('div', { class: 'gssr-tools' },
        seg([['score', t('gssr.byWish')], ['duel', t('gssr.byDuel')], ['fresh', t('gssr.byNew')]], prefs.sort, (v) => { prefs.sort = v; }, t('gssr.sort')),
        h('button', { type: 'button', class: 'lang', text: unranked ? t('gssr.rankN', { n: unranked }) : t('gssr.rank'), onclick: () => toWishlist('tiers') }),
        h('button', { type: 'button', class: 'lang', text: t('gssr.duel'), onclick: () => toWishlist('duel') })),
      ...pools.slice(0, TOP).map(card), more,
      h('p', { class: 'banner-name', text: t(prefs.sort === 'duel' ? 'gssr.duelPoints' : 'gssr.points') }),
    ].filter(Boolean));
  }).catch((err) => { console.error(err); none(); });
}
