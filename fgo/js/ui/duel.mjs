// fgo/js/ui/duel.mjs - wishlist, mode duel : deux servants côte à côte, on touche celui qu'on préfère.
// File : les « à classer » de la wishlist, puis les 5★ du prochain GSSR pas encore dans la wishlist.
import { h, portrait, stars } from './dom.mjs';
import { tierBadge, ownText } from './svt-chip.mjs';
import { setWantedTier, TIERS } from '../collection.mjs';
import { rankedIds, newDuel, nextDuel, isDone, opponentIndex, maxRounds, placeAt } from '../duel.mjs';
import { classIconUrl } from '../catalog-view.mjs';
import { nextGssrServants } from './gssr.mjs';

let statsP = null;
const loadStats = () => {
  if (!statsP) statsP = fetch('data/servant-stats.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => j?.stats || {});
  return statsP;
};
const MAX_LEVEL = { 5: 90, 4: 80, 3: 70, 2: 65, 1: 60, 0: 65 };

export function renderDuel(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.wishlist;
  if (!prefs.skipped || typeof prefs.skipped !== 'object') prefs.skipped = {};
  const later = new Set(); // « plus tard » : seulement pour cette visite
  const past = []; // pour annuler : { col, duel, id }
  let suggested = [];
  let stats = {};
  let cur = null; // { id, ranked, duel }

  const box = h('section', { class: 'duel' }, h('p', { class: 'grid-count', text: t('banners.loading') }));
  root.append(box);

  const queue = () => {
    const { wanted, servants } = state.collection;
    const mine = Object.keys(wanted).filter((id) => wanted[id].priority === 'normal' && state.byId.has(id));
    const more = suggested.map((s) => String(s.id)).filter((id) => !wanted[id] && !prefs.skipped[id] && (prefs.withOwned || !servants[id]));
    return [...mine, ...more].filter((id) => !later.has(id));
  };
  const start = (id) => {
    const ranked = rankedIds(state.collection.wanted).filter((x) => x !== id && state.byId.has(x));
    cur = { id, ranked, duel: newDuel(ranked) };
  };
  const advance = () => { const id = queue()[0]; cur = null; if (id) start(id); draw(); };
  const remember = () => past.push({ col: state.collection, cur, skipped: { ...prefs.skipped }, later: [...later] });
  const answer = (better) => {
    remember();
    cur = { ...cur, duel: nextDuel(cur.duel, better) };
    if (!isDone(cur.duel)) { draw(); return; }
    ctx.save(placeAt(state.collection, cur.id, cur.duel.lo, cur.ranked));
    advance();
  };
  const direct = (tier) => { remember(); ctx.save(setWantedTier(state.collection, cur.id, tier)); advance(); };
  const undo = () => {
    const p = past.pop();
    if (!p) return;
    if (p.col !== state.collection) ctx.save(p.col);
    prefs.skipped = p.skipped;
    ctx.savePrefs();
    later.clear();
    for (const id of p.later) later.add(id);
    cur = p.cur;
    draw();
  };

  // Une carte : grande image, état (wishlist, possédé + NP), rangs des tier lists, infos de combat.
  function side(id, role, onPick) {
    const s = state.byId.get(id);
    const own = state.collection.servants[id];
    const tier = state.collection.wanted[id]?.priority;
    const r = state.tiers?.[id];
    const lv = MAX_LEVEL[s.rarity] || 90;
    const g = stats[id];
    const icon = classIconUrl(s.classGroup);
    const num = (n) => (Number.isFinite(n) ? n.toLocaleString(state.lang) : '—');
    const info = [
      h('div', { class: 'duel-tags' },
        h('span', { class: 'badge', text: t(`duel.${role}`) }),
        tier ? h('span', { class: 'badge ok duel-wish' }, `★ ${t('banners.wanted')} `, tierBadge(tier, t)) : h('span', { class: 'badge', text: t('duel.notWanted') }),
        h('span', { class: `badge${own ? ' ok' : ''}`, text: own ? t('duel.owned', { np: own.npLevel }) : t('duel.missing') }),
        s.naAvailable ? null : h('span', { class: 'badge badge-jp', text: t('card.jpOnly') })),
      h('h3', {}, icon ? h('img', { class: 'row-class-icon', src: icon, alt: t(`classGroup.${s.classGroup}`) }) : null, ` ${s.name} `, h('span', { class: 'row-stars', text: stars(s.rarity) })),
      h('dl', { class: 'duel-info' },
        h('dt', { text: 'AppMedia' }), h('dd', {}, h('b', { text: r?.am || '—' })),
        h('dt', { text: 'GamePress' }), h('dd', {}, h('b', { text: r?.gp || '—' })),
        h('dt', { text: t('duel.np') }), h('dd', { text: s.npCard ? [t(`npCard.${s.npCard}`), s.npTarget ? t(`npTarget.${s.npTarget}`) : null].filter(Boolean).join(' · ') : '—' }),
        h('dt', { text: t('detail.deck') }), h('dd', {}, s.deck.map((c) => h('span', { class: `chip np-${c ?? 'none'}`, text: c ? t(`npCard.${c}`).slice(0, 1) : '?' }))),
        h('dt', { text: t('duel.stats', { lv }) }), h('dd', { text: g ? `${num(g.hp?.[lv - 1])} ${t('duel.hp')} · ${num(g.atk?.[lv - 1])} ATK` : '—' }),
        h('dt', { text: t('detail.attribute') }), h('dd', { text: t(`attribute.${s.attribute}`) })),
    ];
    return h('article', { class: 'duel-side', dataset: { id, role } },
      h(onPick ? 'button' : 'div', onPick ? { type: 'button', class: 'duel-art', 'aria-label': t('duel.prefer', { name: s.name }), onclick: onPick } : { class: 'duel-art' },
        portrait(s.imageFull || s.image, s.name, s.name.slice(0, 2), 'duel-img')),
      h('div', { class: 'duel-panel' }, info,
        h('div', { class: 'gssr-tools' },
          onPick ? h('button', { type: 'button', class: 'duel-choose', text: t('duel.choose'), onclick: onPick }) : null,
          h('button', { type: 'button', class: 'lang', text: t('tiers.card'), onclick: () => ctx.openDetail(s.id) }))));
  }

  function draw() {
    const undoBtn = past.length ? h('button', { type: 'button', class: 'lang', text: t('duel.undo'), onclick: undo }) : null;
    const withOwned = h('label', { class: 'toggle' },
      h('input', { type: 'checkbox', checked: !!prefs.withOwned, onchange: (e) => { prefs.withOwned = e.target.checked; ctx.savePrefs(); advance(); } }),
      h('span', { text: t('tiers.withOwned') }));
    const skipped = Object.keys(prefs.skipped).length;
    const again = skipped ? h('button', { type: 'button', class: 'lang', text: t('duel.again', { n: skipped }), onclick: () => { prefs.skipped = {}; ctx.savePrefs(); advance(); } }) : null;
    if (!cur) {
      box.replaceChildren(...[h('p', { class: 'empty', text: t('duel.done') }), h('div', { class: 'gssr-tools' }, undoBtn, again, withOwned)]);
      return;
    }
    const { id, ranked, duel } = cur;
    const opp = isDone(duel) ? null : ranked[opponentIndex(duel)];
    box.replaceChildren(...[
      h('p', { class: 'duel-head' }, h('strong', { text: opp ? t('duel.round', { a: duel.round, b: maxRounds(duel) }) : t('duel.first') }), ` · ${t('duel.left', { n: queue().length })}`),
      h('div', { class: `duel-pair${opp ? '' : ' is-single'}` }, side(id, 'candidate', opp ? () => answer(true) : null), opp ? side(opp, 'ranked', () => answer(false)) : null),
      h('div', { class: 'duel-actions' },
        h('span', { text: t('duel.direct', { name: state.byId.get(id).name }) }),
        TIERS.filter((x) => x !== 'normal').map((tier) => h('button', { type: 'button', class: `tier-pick tier-${tier}`, title: t(`tierHint.${tier}`), dataset: { tier }, text: t(`tier.${tier}`), onclick: () => direct(tier) })),
        h('button', { type: 'button', class: 'lang', text: t('duel.later'), onclick: () => { remember(); later.add(id); advance(); } }),
        state.collection.wanted[id] ? null : h('button', { type: 'button', class: 'lang', text: t('duel.no'), onclick: () => { remember(); prefs.skipped = { ...prefs.skipped, [id]: true }; ctx.savePrefs(); advance(); } }),
        undoBtn),
      h('div', { class: 'gssr-tools' }, withOwned, again),
      h('p', { class: 'banner-name', text: t('duel.help') }),
    ]);
  }

  Promise.all([nextGssrServants(ctx).catch(() => []), loadStats()]).then(([list, st]) => {
    suggested = list;
    stats = st;
    advance();
  });
}
