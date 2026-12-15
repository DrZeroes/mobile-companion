// fgo/js/ui/svt-filter.mjs - « avec ces servants » : choix de servants pour filtrer les bannières et les lots de GSSR.
// Le choix est commun aux deux sous-onglets (prefs.banners.svts). Sans rien taper, les servants à venir sont
// proposés directement : tier list d'envie, wishlist ou tous, par rareté et par classe.
import { h, stars } from './dom.mjs';
import { svtChip } from './svt-chip.mjs';
import { matchesServant, classIconUrl, ORDERS } from '../catalog-view.mjs';
import { countServants } from '../banners.mjs';
import { rateDuels, duelPoints, rankOf } from '../duel.mjs';

const RARITIES = { 5: (r) => r === 5, 4: (r) => r === 4, 3: (r) => r <= 3, all: () => true };

// lists : listes d'ids à venir (une par bannière ou par lot) ; onChange : redessiner la liste filtrée.
export function svtFilter(ctx, lists, onChange) {
  const { t, state } = ctx;
  const prefs = state.prefs.banners;
  const { pick } = prefs;
  const counts = countServants(lists);
  const coming = state.servants.filter((s) => counts.has(String(s.id)));
  const rates = rateDuels(state.collection.duels);
  const points = (s) => duelPoints(rates.get(String(s.id)));
  const sources = {
    duel: coming.filter((s) => rates.get(String(s.id))?.games && ['S', 'A'].includes(rankOf(points(s)))).sort((a, b) => points(b) - points(a)),
    wish: coming.filter((s) => state.collection.wanted[String(s.id)]),
    all: coming,
  };
  for (const k of ['wish', 'all']) sources[k].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name) || a.id - b.id);
  let query = '';
  const source = () => (sources[pick.source]?.length ? pick.source : ['duel', 'wish'].find((k) => sources[k].length) || 'all');

  const chosen = h('div', { class: 'banner-svts' });
  const results = h('div', { class: 'banner-svts svt-choices' });
  const info = h('p', { class: 'banner-name' });
  const options = h('div', { class: 'gssr-tools' });
  const quick = h('div', { class: 'gssr-tools' });
  const classes = h('div', { class: 'svt-classes', role: 'group', 'aria-label': t('svtFilter.class') });
  const input = h('input', { type: 'search', placeholder: t('svtFilter.search'), 'aria-label': t('svtFilter.search'), oninput: (e) => { query = e.target.value; results.scrollTop = 0; drawResults(); } });

  const toggle = (id) => { prefs.svts = prefs.svts.includes(id) ? prefs.svts.filter((x) => x !== id) : [...prefs.svts, id]; ctx.savePrefs(); draw(); onChange(); };
  const chip = (id, removable = false) => {
    const picked = prefs.svts.includes(id);
    const s = state.byId.get(id);
    const el = svtChip(id, ctx, { badge: false, cls: picked ? 'is-picked' : '', attrs: { 'aria-pressed': String(picked) }, onclick: () => toggle(id) });
    el.append(h('span', { class: 'svt-ranks', text: [s ? t(`classGroup.${s.classGroup}`) : null, t('svtFilter.count', { n: counts.get(id) || 0 })].filter(Boolean).join(' · ') }));
    if (picked) el.append(h('span', { class: 'svt-remove', 'aria-hidden': 'true', text: removable ? '✕' : '✓' }));
    return el;
  };
  const set = (patch) => { Object.assign(pick, patch); ctx.savePrefs(); results.scrollTop = 0; drawResults(); };
  const seg = (items, current, key, label) => h('div', { class: 'segmented', role: 'group', 'aria-label': label }, items.map(([v, text]) => h('button', {
    type: 'button', class: 'seg-btn', 'aria-pressed': String(v === current), text, onclick: () => set({ [key]: v }),
  })));

  // Boutons rapides, puis servants proposés. Une recherche passe outre les boutons.
  function drawResults() {
    const q = query.trim();
    quick.hidden = classes.hidden = !!q;
    const keep = results.scrollTop;
    let list;
    let absent = [];
    if (q) {
      const found = state.servants.filter((s) => matchesServant(s, q)).sort((a, b) => b.rarity - a.rarity || b.id - a.id);
      list = found.filter((s) => counts.has(String(s.id)));
      absent = found.filter((s) => !counts.has(String(s.id)));
    } else {
      const from = sources[source()];
      // Seulement les raretés présentes (les lots de GSSR n'ont que des 5★).
      const rarities = [['5', '5★'], ['4', '4★'], ['3', '1-3★'], ['all', t('svtFilter.anyRarity')]].filter(([k]) => from.some((s) => RARITIES[k](s.rarity)));
      const rarity = rarities.some(([k]) => k === String(pick.rarity)) ? String(pick.rarity) : 'all';
      const byRarity = from.filter((s) => RARITIES[rarity](s.rarity));
      const groups = ORDERS.classGroup.filter((c) => byRarity.some((s) => s.classGroup === c));
      const cls = groups.includes(pick.cls) ? pick.cls : null;
      list = byRarity.filter((s) => !cls || s.classGroup === cls);
      quick.replaceChildren(
        seg(['duel', 'wish', 'all'].filter((k) => sources[k].length).map((k) => [k, t(`svtFilter.${k}`)]), source(), 'source', t('svtFilter.source')),
        seg(rarities, rarity, 'rarity', t('svtFilter.rarity')));
      classes.replaceChildren(...groups.map((c) => h('button', {
        type: 'button', class: 'svt-class', 'aria-pressed': String(c === cls), title: t(`classGroup.${c}`), 'aria-label': t(`classGroup.${c}`), onclick: () => set({ cls: c === cls ? null : c }),
      }, classIconUrl(c) ? h('img', { src: classIconUrl(c), alt: '' }) : t(`classGroup.${c}`))));
    }
    results.replaceChildren(...list.map((s) => chip(String(s.id))));
    results.hidden = !list.length;
    results.scrollTop = keep;
    const text = absent.length ? t('svtFilter.absent', { names: absent.slice(0, 6).map((s) => `${s.name} ${stars(s.rarity)}`).join(', ') + (absent.length > 6 ? '…' : '') })
      : list.length ? '' : t('svtFilter.unknown');
    info.textContent = text;
    info.hidden = !text;
  }
  function draw() {
    const n = prefs.svts.length;
    chosen.hidden = !n;
    chosen.replaceChildren(...prefs.svts.map((id) => chip(id, true)));
    options.hidden = !n;
    options.replaceChildren(...[
      n > 1 ? h('label', { class: 'toggle' },
        h('input', { type: 'checkbox', checked: !!prefs.svtsAll, onchange: (e) => { prefs.svtsAll = e.target.checked; ctx.savePrefs(); onChange(); } }),
        h('span', { text: t('svtFilter.all_') })) : null,
      h('button', { type: 'button', class: 'lang', text: t('svtFilter.clear'), onclick: () => { prefs.svts = []; ctx.savePrefs(); draw(); onChange(); } }),
    ].filter(Boolean));
    drawResults();
  }
  draw();
  const picker = h('details', { open: pick.open !== false }, h('summary', { text: t('svtFilter.choose') }), h('div', { class: 'svt-picker' }, input, quick, classes, info, results));
  picker.addEventListener('toggle', () => { if (pick.open !== picker.open) { pick.open = picker.open; ctx.savePrefs(); } });
  return h('section', { class: 'svt-filter' }, h('strong', { text: t('svtFilter.title') }), chosen, options, picker);
}
