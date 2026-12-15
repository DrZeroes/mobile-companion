// fgo/js/ui/tiers.mjs - wishlist par paliers : S / A / B / C / à classer. Glisser-déposer, ou toucher un servant puis un palier.
import { h } from './dom.mjs';
import { svtChip } from './svt-chip.mjs';
import { setWanted, setWantedTier, TIERS } from '../collection.mjs';
import { rankedIds } from '../duel.mjs';
import { matchesQuery } from '../catalog-view.mjs';
import { nextGssrServants } from './gssr.mjs';

const MAX_RESULTS = 60;

export function renderTiers(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.wishlist;
  let selected = null;
  let query = '';
  let suggested = []; // 5★ du prochain GSSR

  const bar = h('div', { class: 'tier-bar', hidden: true });
  const board = h('div', { class: 'tier-board' });
  const results = h('div', { class: 'banner-svts' });
  const count = h('p', { class: 'banner-name' });
  const keepScroll = (fn) => { const y = window.scrollY; fn(); window.scrollTo(0, y); };

  const place = (id, tier) => {
    ctx.save(tier ? setWantedTier(state.collection, id, tier) : setWanted(state.collection, id, false));
    selected = null;
    keepScroll(draw);
  };
  const chip = (id, badge = false) => {
    const el = svtChip(id, ctx, {
      badge, cls: selected === id ? 'is-picked' : '', attrs: { draggable: 'true', 'aria-pressed': String(selected === id) },
      onclick: () => { selected = selected === id ? null : id; keepScroll(draw); },
    });
    el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; });
    return el;
  };
  const row = (tier, ids) => {
    const el = h('section', { class: 'tier-row', dataset: { tier } },
      h('div', { class: `tier-label tier-${tier}` }, h('strong', { text: t(`tier.${tier}`) }), h('small', { text: t(`tierHint.${tier}`) })),
      h('div', { class: 'banner-svts' }, ids.length ? ids.map((id) => chip(id)) : h('p', { class: 'banner-name', text: t('tiers.emptyRow') })));
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('is-over'); });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('is-over'); });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('is-over');
      const id = e.dataTransfer.getData('text/plain');
      if (state.byId.has(id)) place(id, tier);
    });
    return el;
  };
  function drawResults() {
    const { wanted, servants } = state.collection;
    const q = query.trim();
    const pool = q ? state.servants.filter((s) => s.rarity >= 4 && matchesQuery(s, q, ['name', 'aliases'])) : suggested;
    const list = pool.filter((s) => q || (!wanted[String(s.id)] && (prefs.withOwned || !servants[String(s.id)])));
    count.textContent = t(q ? 'tiers.found' : 'tiers.suggested', { n: list.length });
    results.replaceChildren(...(q ? list.slice(0, MAX_RESULTS) : list).map((s) => chip(String(s.id), true)));
  }
  function draw() {
    const { wanted, servants } = state.collection;
    const unranked = Object.keys(wanted).filter((id) => wanted[id].priority === 'normal').sort((a, b) => Number(b) - Number(a));
    const ids = [...rankedIds(wanted), ...unranked].filter((id) => state.byId.has(id) && !(prefs.missingOnly && servants[id]));
    board.replaceChildren(...TIERS.map((tier) => row(tier, ids.filter((id) => wanted[id].priority === tier))));
    drawResults();
    const s = selected && state.byId.get(selected);
    bar.hidden = !s;
    if (!s) return;
    bar.replaceChildren(...[
      h('strong', { text: s.name }),
      ...TIERS.map((tier) => h('button', {
        type: 'button', class: `tier-pick tier-${tier}`, title: t(`tierHint.${tier}`), dataset: { tier }, text: t(`tier.${tier}`), onclick: () => place(selected, tier),
      })),
      wanted[selected] ? h('button', { type: 'button', class: 'lang danger', text: t('wishlist.remove'), onclick: () => place(selected, null) }) : null,
      h('button', { type: 'button', class: 'lang', text: t('tiers.card'), onclick: () => ctx.openDetail(s.id) }),
    ].filter(Boolean));
  }

  root.append(
    h('p', { class: 'about', text: t('tiers.intro') }),
    board,
    h('section', { class: 'tier-add' },
      h('h3', { text: t('tiers.add') }),
      h('div', { class: 'gssr-tools' },
        h('input', { type: 'search', placeholder: t('tiers.search'), 'aria-label': t('tiers.search'), oninput: (e) => { query = e.target.value; drawResults(); } }),
        h('label', { class: 'toggle' },
          h('input', { type: 'checkbox', checked: !!prefs.withOwned, onchange: (e) => { prefs.withOwned = e.target.checked; ctx.savePrefs(); drawResults(); } }),
          h('span', { text: t('tiers.withOwned') }))),
      count, results),
    bar);
  draw();
  nextGssrServants(ctx).then((list) => { suggested = list; drawResults(); }).catch((err) => console.error(err));
}
