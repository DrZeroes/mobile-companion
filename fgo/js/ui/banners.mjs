// fgo/js/ui/banners.mjs - onglet Bannières à venir : bannières JP décalées à la date NA estimée,
// servants mis en avant annotés (possédé, wishlist, nouveau en NA) pour repérer celles qui intéressent.
import { h, portrait, formatDate, stars } from './dom.mjs';
import { renderGssr } from './gssr.mjs';
import { renderSimulator } from './simulator.mjs';
import { svtFilter } from './svt-filter.mjs';
import { upcomingBanners, upcomingEvents, hasServants } from '../banners.mjs';

// banners.json et roadmap.json ne sont chargés qu'à la première ouverture de l'onglet.
const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
let cache = null;
function loadData() {
  if (!cache) cache = Promise.all([getJson('data/banners.json'), getJson('data/roadmap.json')]);
  return cache;
}
// Bannières à venir pour le simulateur (liste vide si données absentes).
async function upcoming(ctx) {
  const { state } = ctx;
  const [bj, roadmap] = await loadData();
  const lag = Number.isFinite(roadmap?.lagDays) ? roadmap.lagDays : state.meta.naLagDays;
  return upcomingBanners(bj?.banners || [], lag, new Date().toISOString(), state.collection, state.byId, roadmap?.events || []);
}
// Ouvre le simulateur sur une bannière (« b:id ») ou un lot de GSSR (« g:id »).
export function openSimulator(ctx, id, pool = 0) {
  ctx.state.prefs.banners.tab = 'sim';
  Object.assign(ctx.state.prefs.sim, { id, pool, target: null });
  ctx.savePrefs();
  ctx.rerender();
  window.scrollTo(0, 0);
}
const FOLD_KEY = 'fgo-roadmap-open';
const readOpen = () => { try { return localStorage.getItem(FOLD_KEY) === '1'; } catch { return false; } };
const writeOpen = (v) => { try { localStorage.setItem(FOLD_KEY, v ? '1' : '0'); } catch { /* ignoré */ } };

function roadmapSection(events, ctx) {
  const { t, state } = ctx;
  const month = (ym) => formatDate(`${ym}-01`, state.lang, { month: 'long', year: 'numeric' });
  const box = h('details', { class: 'roadmap', open: readOpen() },
    h('summary', {}, h('strong', { text: t('banners.roadmap', { n: events.length }) })),
    h('ul', { class: 'roadmap-list' }, events.map((e) => h('li', { class: 'roadmap-item' },
      h('span', { class: 'roadmap-eta', text: month(e.eta) }),
      e.image ? h('img', { class: 'roadmap-img', loading: 'lazy', alt: '', src: e.image, referrerpolicy: 'no-referrer', onerror: (ev) => ev.target.remove() }) : null,
      h('a', { class: 'roadmap-name', href: `https://fategrandorder.fandom.com/wiki/${encodeURIComponent(e.page.replace(/ /g, '_'))}`, target: '_blank', rel: 'noopener', text: e.name }),
      e.startJP ? h('span', { class: 'banner-jp', text: t('banners.jpDates', { start: formatDate(e.startJP, state.lang), end: formatDate(e.endJP, state.lang) }) }) : null))),
    h('p', { class: 'banner-name', text: t('banners.roadmapSource') }));
  box.addEventListener('toggle', () => writeOpen(box.open));
  return box;
}

function bannerImage(b) {
  if (!b.image) return null;
  const img = h('img', { class: 'banner-img', loading: 'lazy', alt: b.name, src: b.image, referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => {
    if (b.imageAlt && img.src !== b.imageAlt) img.src = b.imageAlt; else img.remove();
  });
  return b.link ? h('a', { href: b.link, target: '_blank', rel: 'noopener' }, img) : img;
}

function servantChip(x, ctx) {
  const { t } = ctx;
  const picked = ctx.state.prefs.banners.svts.includes(String(x.s.id));
  const cls = `banner-svt${picked ? ' is-picked' : ''}${x.owned ? ' is-owned' : ''}${x.wanted ? ' is-wanted' : ''}`;
  const marks = [x.owned ? '✓' : '', x.wanted ? '★' : ''].join('');
  return h('button', {
    type: 'button', class: cls, onclick: () => ctx.openDetail(x.s.id),
    title: `${x.s.name} ${stars(x.s.rarity)}${x.owned ? ` — ${t('wishlist.owned')}` : ''}${x.wanted ? ` — ${t('banners.wanted')}` : ''}`,
  },
  portrait(x.s.image, x.s.name, x.s.name.slice(0, 2), 'thumb'),
  marks ? h('span', { class: 'banner-mark', text: marks }) : null,
  x.debut ? h('span', { class: 'badge badge-jp', text: t('banners.new') }) : null,
  h('span', { class: 'banner-svt-name', text: x.s.name }),
  h('span', { class: 'banner-svt-rar', text: stars(x.s.rarity) }));
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.banners;
  const tab = ['gssr', 'sim'].includes(prefs.tab) ? prefs.tab : 'list';
  root.append(h('section', { class: 'controls' }, h('div', { class: 'segmented', role: 'group' }, ['list', 'gssr', 'sim'].map((v) => h('button', {
    type: 'button', class: 'seg-btn', 'aria-pressed': String(tab === v), text: t(`banners.tab.${v}`),
    onclick: () => { prefs.tab = v; ctx.savePrefs(); ctx.rerender(); },
  })))));
  if (tab === 'gssr') { renderGssr(root, ctx, (id, pool) => openSimulator(ctx, `g:${id}`, pool)); return; }
  if (tab === 'sim') { renderSimulator(root, ctx, upcoming(ctx)); return; }
  const lag = state.meta.naLagDays;
  const intro = h('p', { class: 'about', text: t('banners.intro', { days: lag ?? '—', months: Number.isFinite(lag) ? Math.round(lag / 30.4) : '—' }) });
  const roadmapSlot = h('div');
  const filterSlot = h('div');
  const toggles = h('section', { class: 'controls' }, h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: prefs.interestingOnly,
        onchange: (e) => { prefs.interestingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
      }),
      h('span', { text: t('banners.interestingOnly') })),
    h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: prefs.newOnly,
        onchange: (e) => { prefs.newOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
      }),
      h('span', { text: t('banners.newOnly') })));
  root.append(intro, roadmapSlot, filterSlot, toggles);
  const list = h('div', { class: 'rows' }, h('p', { class: 'grid-count', text: t('banners.loading') }));
  root.append(list);

  loadData().then(([bj, roadmap]) => {
    const banners = bj?.banners;
    if (!banners) { list.replaceChildren(h('p', { class: 'empty', text: t('banners.unavailable') })); return; }
    const now = new Date().toISOString();
    const events = roadmap?.events || [];
    const lagDays = Number.isFinite(roadmap?.lagDays) ? roadmap.lagDays : lag;
    if (Number.isFinite(roadmap?.lagDays)) {
      intro.textContent = t('banners.introWiki', { days: lagDays, n: roadmap.anchors?.length ?? 0 });
    }
    const next = upcomingEvents(events, now);
    if (next.length) roadmapSlot.replaceChildren(roadmapSection(next, ctx));
    const all = upcomingBanners(banners, lagDays, now, state.collection, state.byId, events);
    const fmt = (iso) => formatDate(iso, state.lang);
    const idsOf = (b) => b.servants.map((x) => x.s.id);
    const draw = () => {
      // Des servants choisis : on montre toutes leurs bannières, les cases à cocher ne comptent plus.
      const byServant = prefs.svts.length > 0;
      toggles.hidden = byServant;
      const shown = all.filter((b) => (byServant ? hasServants(idsOf(b), prefs.svts, prefs.svtsAll) : (!prefs.interestingOnly || b.interesting) && (!prefs.newOnly || b.debut)));
      list.replaceChildren(h('p', { class: 'grid-count', text: t('banners.count', { n: shown.length }) }));
      if (!shown.length) { list.append(h('p', { class: 'empty', text: t(byServant ? 'svtFilter.noBanner' : 'banners.empty') })); return; }
      list.append(...shown.map((b) => h('article', { class: `banner-card${b.wanted ? ' is-wanted' : ''}${b.interesting ? '' : ' is-dull'}` },
        h('div', { class: 'banner-head' },
          h('strong', { class: 'banner-date', text: `≈ ${fmt(b.naStart)} → ${fmt(b.naEnd)}` }),
          b.live ? h('span', { class: 'badge', text: t('banners.live') }) : null,
          b.wanted ? h('span', { class: 'badge ok', text: `★ ${t('banners.wanted')}` }) : null,
          h('span', { class: 'banner-jp', text: t('banners.jpDates', { start: fmt(b.startJP), end: fmt(b.endJP) }) })),
        b.event ? h('p', { class: 'banner-event' }, h('span', { class: 'badge', text: t('banners.event') }), ' ', h('strong', { text: b.event.name }),
          ` — ${t('banners.wikiEta', { month: formatDate(`${b.event.eta}-01`, state.lang, { month: 'long', year: 'numeric' }) })}`) : null,
        bannerImage(b),
        b.name ? h('p', { class: 'banner-name', lang: 'ja', text: b.name }) : null,
        h('div', { class: 'banner-svts' }, b.servants.map((x) => servantChip(x, ctx))),
        b.servants.some((x) => x.s.rarity === 5) ? h('button', { type: 'button', class: 'lang sim-open', text: t('sim.open'), onclick: () => openSimulator(ctx, `b:${b.id}`) }) : null)));
    };
    filterSlot.replaceChildren(svtFilter(ctx, all.map(idsOf), draw));
    draw();
  }).catch((err) => { console.error(err); list.replaceChildren(h('p', { class: 'empty', text: t('error.view') })); });
}
