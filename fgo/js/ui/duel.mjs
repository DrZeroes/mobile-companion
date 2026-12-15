// fgo/js/ui/duel.mjs - mode duel : deux servants côte à côte, on touche celui qu'on préfère. La « tier list d'envie » en est déduite ;
// la wishlist n'est ni lue pour choisir les servants, ni modifiée.
import { h, portrait, stars, selectEl } from './dom.mjs';
import { jpReleaseText, naReleaseText } from './release.mjs';
import { tierBadge, svtChip } from './svt-chip.mjs';
import { setDuel, undoDuel, duelKey, rateDuels, duelPoints, ranking, nextPair, progress, rankOf, scopeServants, SCOPES, WISH_RANKS, ROUNDS } from '../duel.mjs';
import { classIconUrl } from '../catalog-view.mjs';
import { nextGssrServants } from './gssr.mjs';

let statsP = null;
const loadStats = () => {
  if (!statsP) statsP = fetch('data/servant-stats.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => j?.stats || {});
  return statsP;
};
const MAX_LEVEL = { 5: 90, 4: 80, 3: 70, 2: 65, 1: 60, 0: 65 };
const TOP = 10; // servants montrés par rang avant « voir tout »

export function renderDuel(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.duel;
  const past = []; // paires jouées pendant cette visite, pour annuler
  let nextGssr = [];
  let stats = {};
  let pair = null;
  let showAll = false;

  const box = h('section', { class: 'duel' }, h('p', { class: 'grid-count', text: t('banners.loading') }));
  root.append(box);

  const scope = () => (SCOPES.includes(prefs.scope) && (prefs.scope !== 'gssr' || nextGssr.length) ? prefs.scope : SCOPES[0]);
  const inScope = (v) => scopeServants(state.servants, v, { naOnly: prefs.naOnly !== false, gssr: nextGssr });
  const ids = () => inScope(scope()).map((s) => String(s.id));
  const jpIds = () => new Set(inScope(scope()).filter((s) => !s.naAvailable).map((s) => String(s.id)));
  const play = (winner) => {
    if (!pair) return;
    past.push(duelKey(...pair));
    ctx.save(setDuel(state.collection, ...pair, winner));
    draw();
  };
  const undo = () => {
    const key = past.pop();
    if (!key) return;
    ctx.save(undoDuel(state.collection, key));
    draw(key.split('-'));
  };
  const onKey = (e) => {
    if (!box.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (!pair || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName) || !document.querySelector('#detail')?.hidden) return;
    const act = { ArrowLeft: () => play(pair[0]), ArrowRight: () => play(pair[1]), ArrowDown: () => play(0), Backspace: undo }[e.key];
    if (act) { e.preventDefault(); act(); }
  };
  document.addEventListener('keydown', onKey);

  // Une carte : grande image, état (wishlist, possédé + NP), rangs des tier lists, infos de combat.
  function side(id, onPick) {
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
        tier ? h('span', { class: 'badge ok duel-wish' }, `★ ${t('banners.wanted')} `, tierBadge(tier, t)) : h('span', { class: 'badge', text: t('duel.notWanted') }),
        h('span', { class: `badge${own ? ' ok' : ''}`, text: own ? t('duel.owned', { np: own.npLevel }) : t('duel.missing') }),
        s.naAvailable ? null : h('span', { class: 'badge badge-jp', text: t('card.jpOnly') })),
      h('h3', {}, icon ? h('img', { class: 'row-class-icon', src: icon, alt: t(`classGroup.${s.classGroup}`) }) : null, ` ${s.name} `, h('span', { class: 'row-stars', text: stars(s.rarity) })),
      h('dl', { class: 'duel-info' },
        h('dt', { text: t('duel.tierlists') }), h('dd', { class: 'duel-ranks' }, 'AppMedia ', h('b', { text: r?.am || '—' }), ' · GamePress ', h('b', { text: r?.gp || '—' })),
        h('dt', { text: t('duel.np') }), h('dd', { text: s.npCard ? [t(`npCard.${s.npCard}`), s.npTarget ? t(`npTarget.${s.npTarget}`) : null].filter(Boolean).join(' · ') : '—' }),
        h('dt', { text: t('detail.deck') }), h('dd', {}, s.deck.map((c) => h('span', { class: `chip np-${c ?? 'none'}`, text: c ? t(`npCard.${c}`).slice(0, 1) : '?' }))),
        h('dt', { text: t('duel.stats', { lv }) }), h('dd', { text: g ? `${num(g.hp?.[lv - 1])} ${t('duel.hp')} · ${num(g.atk?.[lv - 1])} ATK` : '—' }),
        h('dt', { text: t('detail.attribute') }), h('dd', { text: t(`attribute.${s.attribute}`) }),
        h('dt', { text: t('detail.releaseJp') }), h('dd', { text: jpReleaseText(s, ctx) }),
        h('dt', { text: t('detail.releaseNa') }), h('dd', { text: naReleaseText(s, ctx) })),
    ];
    return h('article', { class: 'duel-side', dataset: { id } },
      h('button', { type: 'button', class: 'duel-art', 'aria-label': t('duel.prefer', { name: s.name }), onclick: onPick },
        portrait(s.imageFull || s.image, s.name, s.name.slice(0, 2), 'duel-img')),
      h('div', { class: 'duel-panel' }, info,
        h('div', { class: 'gssr-tools' },
          h('button', { type: 'button', class: 'duel-choose', text: t('duel.choose'), onclick: onPick }),
          h('button', { type: 'button', class: 'lang', text: t('tiers.card'), onclick: () => ctx.openDetail(s.id) }))));
  }


  // forced : paire à reproposer (après « annuler »).
  function draw(forced = null) {
    const list = ids();
    const { duels } = state.collection;
    const rates = rateDuels(duels, list);
    const rounds = Math.max(ROUNDS, prefs.rounds | 0);
    const jp = jpIds();
    pair = forced || nextPair(duels, rates, list, rounds, jp);
    const { round, left, pct, bridge } = progress(duels, rates, list, rounds, jp);
    const change = (patch) => { Object.assign(prefs, patch, { rounds: ROUNDS }); ctx.savePrefs(); draw(); };
    const choices = SCOPES.filter((v) => v !== 'gssr' || nextGssr.length).map((v) => ({ value: v, label: t(`duel.scope.${v}`, { n: inScope(v).length }) }));
    const tools = [
      h('label', { class: 'field sim-field' }, h('span', { text: t('duel.scope') }), selectEl(choices, scope(), (v) => change({ scope: v }))),
      scope() === 'gssr' ? null : h('label', { class: 'toggle' },
        h('input', { type: 'checkbox', checked: prefs.naOnly !== false, onchange: (e) => change({ naOnly: e.target.checked }) }),
        h('span', { text: t('duel.naOnly') })),
    ];
    const undoBtn = past.length ? h('button', { type: 'button', class: 'lang', text: t('duel.undo'), onclick: undo }) : null;
    const order = ranking(rates, list);
    const rankChip = (id, i) => {
      const el = svtChip(id, ctx, { badge: false });
      el.prepend(h('span', { class: 'sim-n', text: rates.get(id).out ? '—' : String(i + 1) }));
      el.append(h('span', { class: 'svt-ranks', text: t('duel.note', { n: duelPoints(rates.get(id)).toLocaleString(state.lang, { maximumFractionDigits: 1 }) }) }));
      return el;
    };
    const place = new Map(order.map((id, i) => [id, i]));
    const rows = WISH_RANKS.map((rank) => ({ rank, list: order.filter((id) => rankOf(duelPoints(rates.get(id))) === rank) }));
    const result = order.length ? h('section', { class: 'banner-card' },
      h('div', { class: 'banner-head' }, h('h3', { text: t('duel.ranking') }),
        h('button', { type: 'button', class: 'lang', text: t('duel.toGssr'), onclick: () => { state.prefs.gssr.sort = 'duel'; state.prefs.banners.tab = 'gssr'; ctx.savePrefs(); location.hash = '#/banners'; } }),
        h('button', {
          type: 'button', class: 'lang danger', text: t('duel.reset'),
          onclick: () => { if (!window.confirm(t('duel.resetConfirm'))) return; past.length = 0; prefs.rounds = ROUNDS; ctx.savePrefs(); ctx.save({ ...state.collection, duels: {} }); draw(); },
        })),
      h('p', { class: 'banner-name', text: t('duel.rankingHelp') }),
      h('div', { class: 'tier-board wish-board' }, rows.map(({ rank, list: in_ }) => h('section', { class: 'tier-row', dataset: { rank } },
        h('div', { class: `tier-label wt-${rank.toLowerCase()}` }, h('strong', { text: rank }), h('small', { text: String(in_.length) })),
        h('div', { class: 'banner-svts' },
          in_.length ? (showAll ? in_ : in_.slice(0, TOP)).map((id) => rankChip(id, place.get(id))) : h('p', { class: 'banner-name', text: t('tiers.emptyRow') }),
          !showAll && in_.length > TOP ? h('span', { class: 'wish-more', text: `+${in_.length - TOP}` }) : null)))),
      showAll || rows.some((r) => r.list.length > TOP) ? h('button', { type: 'button', class: 'lang sim-open', text: t(showAll ? 'duel.less' : 'duel.more', { n: order.length }), onclick: () => { showAll = !showAll; draw(pair); } }) : null) : null;
    const game = pair ? [
      h('p', { class: 'duel-head' }, h('strong', { text: bridge ? t('duel.bridge') : t('duel.round', { a: round, b: rounds }) }), ` · ${t('duel.left', { n: left })}`),
      h('div', { class: 'duel-progress' }, h('progress', { max: '100', value: String(pct), 'aria-label': t('duel.progress') }), h('b', { text: `${pct} %` })),
      h('div', { class: 'duel-pair' }, side(pair[0], () => play(pair[0])), side(pair[1], () => play(pair[1]))),
      h('div', { class: 'duel-actions' }, h('button', { type: 'button', class: 'lang', text: t('duel.none'), onclick: () => play(0) }), undoBtn),
      h('p', { class: 'banner-name', text: t('duel.help') }),
    ] : [
      h('p', { class: 'empty', text: t('duel.done') }),
      h('div', { class: 'duel-actions' }, h('button', { type: 'button', class: 'lang', text: t('duel.again'), onclick: () => { prefs.rounds = rounds + 1; ctx.savePrefs(); draw(); } }), undoBtn),
    ];
    box.replaceChildren(...[h('div', { class: 'gssr-tools duel-tools' }, tools), ...game, result].filter(Boolean));
  }

  Promise.all([nextGssrServants(ctx).catch(() => []), loadStats()]).then(([list, st]) => {
    nextGssr = list;
    stats = st;
    draw();
  }).catch((err) => { console.error(err); box.replaceChildren(h('p', { class: 'empty', text: t('error.view') })); });
}
