// fgo/js/ui/chaldea.mjs - onglet Ma Chaldéa : servants possédés, édition rapide en ligne.
import { h, portrait, numberInput, boundsOf, quickFill, stars, tierBadges } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { GRAND_SLOTS, filterServants, sortServants, nextSort, sortRank, CHALDEA_SORTS, classIconUrl, unitStats, filterFou, tierValue } from '../catalog-view.mjs';

// Courbes ATK / PV (data/servant-stats.json, ~600 Ko), chargées à la première ouverture de l'onglet.
let growthP = null;
let growth = null;
function loadGrowth() {
  if (!growthP) growthP = fetch('data/servant-stats.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { growth = j?.stats || {}; return growth; });
  return growthP;
}
const fmt = (n) => (n == null ? '—' : n.toLocaleString('en-US'));
// Points de lien compacts : 320k, 1.03M.
const fmtPts = (n) => (n == null ? '✓' : n >= 1e6 ? `${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
import { GRAND_EXTRA_MORE, nextGrands } from '../grand.mjs';
import { grandDate, grandSlotDate } from './release.mjs';
import { isGrand, setServantField, removeServant, maxLevel } from '../collection.mjs';

function dateInput(value, label, onChange) {
  const i = h('input', { type: 'date', class: 'date-in', value: value ?? '', 'aria-label': label });
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

// « Mes Grands » : une case par classe de base + Extra I et Extra II (un Grand par classe dedans) ; les envisagés en petit dessous.
function grandStrip(ctx) {
  const { t } = ctx;
  const { grands = {}, grandIdeas = {} } = ctx.state.collection;
  const ideas = Object.keys(grandIdeas).map((id) => ctx.state.byId.get(id)).filter((s) => s && grands[s.classGroup] !== String(s.id));
  const clsOf = (s) => t(`classGroup.${s.classGroup}`);
  const main = (s) => h('button', { type: 'button', class: 'grand-main', title: `${t('grand.title', { cls: clsOf(s) })} : ${s.name}`, onclick: () => ctx.openDetail(s.id) },
    portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'), h('strong', { text: clsOf(s) }), h('span', { class: 'grand-name', text: s.name }));
  const idea = (s) => {
    const own = !!ctx.state.collection.servants[s.id];
    const label = `${s.name} · ${clsOf(s)}${own ? '' : ` (${t('grand.notOwned')})`}`;
    return h('button', { type: 'button', class: `grand-idea${own ? '' : ' not-owned'}`, title: label, 'aria-label': label, onclick: () => ctx.openDetail(s.id) },
      portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'));
  };
  const next = nextGrands(ctx.state.roadmap, ctx.state.meta.naLagDays, new Date().toISOString()).map((x) => x.key);
  const more = grandDate(GRAND_EXTRA_MORE, ctx);
  return h('section', { class: 'grands' },
    h('h3', { text: `👑 ${t('grand.mine')}` }),
    Object.keys(grands).length || ideas.length ? null : h('p', { class: 'grid-count', text: t('grand.hint') }),
    h('p', { class: 'grand-info', text: t('grand.info', { more: more.text }) }),
    h('div', { class: 'grand-slots' }, GRAND_SLOTS.map(({ key, classes }) => {
      const extra = classes.length > 1;
      const set = classes.map((c) => ctx.state.byId.get(grands[c])).filter(Boolean);
      const list = ideas.filter((s) => classes.includes(s.classGroup));
      const name = t(extra ? `grand.${key}` : `classGroup.${key}`);
      const names = classes.map((c) => t(`classGroup.${c}`)).join(' / ');
      const date = grandSlotDate(key, ctx);
      return h('div', { class: `grand-slot${set.length ? ' is-set' : ''}${extra ? ' is-extra' : ''}` },
        extra ? h('div', { class: 'grand-cat', title: names }, h('strong', { text: name }), h('span', { class: 'grand-classes', text: names })) : null,
        h('div', { class: 'grand-row' }, set.length ? set.map(main) : h('div', { class: 'grand-main' },
          h('span', { class: 'grand-icons' }, classes.map((c) => h('img', { class: 'grand-empty', src: classIconUrl(c), alt: '', title: t(`classGroup.${c}`), loading: 'lazy' }))),
          extra ? null : h('strong', { text: name }), h('span', { class: 'grand-name', text: '—' }))),
        h('div', { class: `grand-date${next.includes(key) ? ' is-next' : ''} is-${date.status}`, title: t('grand.dateHelp', { jp: date.jpText }) },
          next.includes(key) ? h('strong', { text: t('grand.next') }) : null, h('span', { text: date.text })),
        list.length ? h('div', { class: 'grand-ideas' }, h('span', { class: 'grand-plan', text: t('grand.ideas') }), list.map(idea)) : null);
    })));
}

// Classe (icône + nom) et rareté sous le nom du servant.
function rowSub(s, t, tiers) {
  const cls = t(`classGroup.${s.classGroup}`);
  const icon = classIconUrl(s.classGroup);
  return h('span', { class: 'row-sub' },
    icon ? h('img', { class: 'row-class-icon', src: icon, alt: '', loading: 'lazy' }) : null,
    h('span', { text: cls }), h('span', { class: 'row-stars', text: stars(s.rarity) }), tierBadges(tiers?.[s.id], t));
}

const INLINE = ['npLevel', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5', 'bond', 'hpFou', 'atkFou'];

function row(s, ctx, sortHead) {
  const { t } = ctx;
  const id = String(s.id);
  const unit = ctx.state.collection.servants[id];
  // ATK / PV calculés (niveau + Fou), mis à jour quand on change le niveau ou les Fou.
  const atkOut = h('output', { class: 'stat-out c-atk' });
  const hpOut = h('output', { class: 'stat-out c-hp' });
  const nextOut = h('output', { class: 'stat-out' });
  const to10Out = h('output', { class: 'stat-out' });
  const bondBar = h('span', { class: 'bond-bar' });
  const syncStats = () => {
    const u = ctx.state.collection.servants[id];
    const st = growth ? unitStats(growth[id], u) : null;
    atkOut.textContent = fmt(st?.atk);
    hpOut.textContent = fmt(st?.hp);
    const known = st && st.bondPct != null;
    nextOut.textContent = known ? fmtPts(st.bondNext) : '—';
    to10Out.textContent = known ? fmtPts(st.bondTo10) : '—';
    nextOut.title = known && st.bondNext != null ? t('chaldea.bondNextHelp', { n: (u.bond || 0) + 1, pts: fmt(st.bondNext) }) : '';
    to10Out.title = known && st.bondTo10 != null ? t('chaldea.bondTo10Help', { pts: fmt(st.bondTo10) }) : '';
    bondBar.style.setProperty('--p', known ? String(st.bondPct) : '0');
    bondBar.title = known ? t('chaldea.bondBarHelp', { n: u.bond || 0, pct: Math.round(st.bondPct * 100) }) : '';
  };
  syncStats();
  return h('div', { class: 'row chaldea-row' },
    h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
      portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'),
      h('span', { class: 'row-id' }, h('span', { class: 'row-name', text: `${isGrand(ctx.state.collection, id, s.classGroup) ? '👑 ' : ''}${s.name}` }),
        s.aliases?.length ? h('span', { class: 'alias', title: s.aliases.join(' · '), text: s.aliases.join(' · ') }) : null, rowSub(s, t, ctx.state.tiers))),
    h('div', { class: 'fields compact' }, INLINE.map((f) => {
      const [min, max, step] = boundsOf(f);
      const input = numberInput(unit[f], { min, max, step, label: t(`field.${f}`) }, (v, el) => {
        const next = setServantField(ctx.state.collection, id, f, v);
        ctx.save(next);
        el.value = next.servants[id][f];
        syncStats();
      });
      const head = h('span', {}, sortHead(f, t(`short.${f}`)));
      if (f === 'level') {
        const top = maxLevel(s.rarity);
        head.append(' ', quickFill(t('detail.levelMax', { n: top }), top, (v) => {
          ctx.save(setServantField(ctx.state.collection, id, 'level', v));
          input.value = ctx.state.collection.servants[id].level;
          syncStats();
        }));
      }
      return h('label', { class: `field field-${f}`, title: t(`field.${f}`) }, head, input);
    }),
    // PV puis ATK dans une colonne, deux lignes de couleur (vert = PV, rouge = ATK) ; chaque en-tête trie sa valeur.
    h('div', { class: 'field field-stat', title: `${t('field.hp')} / ${t('field.atk')}` },
      h('span', { class: 'two-heads' }, h('span', { class: 'c-hp' }, sortHead('hp', t('short.hp'))), h('span', { class: 'c-atk' }, sortHead('atk', t('short.atk')))),
      h('span', { class: 'stat-pair' }, hpOut, atkOut)),
    // Lien : palier suivant / reste jusqu'au lien 10, + barre de progression.
    h('div', { class: 'field field-bond', title: t('chaldea.bondHead') },
      h('span', { class: 'two-heads' }, sortHead('bondNext', t('short.bondNext')), sortHead('bondTo10', t('short.bondTo10'))),
      h('span', { class: 'stat-pair' }, nextOut, to10Out), bondBar),
    h('label', { class: 'field', title: t('detail.date') }, h('span', {}, sortHead('date', t('short.date'))),
      dateInput(unit.date, t('detail.date'), (v) => ctx.save(setServantField(ctx.state.collection, id, 'date', v || null))))),
    h('button', {
      type: 'button', class: 'lang danger', text: t('chaldea.remove'),
      onclick: () => {
        if (!window.confirm(t('chaldea.confirmRemove', { name: s.name }))) return;
        ctx.save(removeServant(ctx.state.collection, id));
        ctx.rerender();
      },
    }));
}

export function render(root, ctx) {
  const prefs = ctx.state.prefs.chaldea;
  const results = h('div', { class: 'rows' });
  const draw = () => {
    const owned = new Set(Object.keys(ctx.state.collection.servants));
    // Valeurs de tri : unité de la collection + ATK / PV calculés.
    const units = {};
    const tiers = ctx.state.tiers || {};
    for (const [id, u] of Object.entries(ctx.state.collection.servants)) {
      units[id] = { ...u, ...(growth ? unitStats(growth[id], u) : null), tierAm: tierValue(tiers[id]?.am), tierGp: tierValue(tiers[id]?.gp) };
    }
    const list = sortServants(filterFou(filterServants(ctx.state.servants, { ...prefs, status: 'owned', owned }), units, prefs.fou), prefs.sort, units);
    results.replaceChildren(h('p', { class: 'grid-count', text: `${ctx.t('grid.count', { n: list.length })} · ${ctx.t('chaldea.sortHint')}` }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('chaldea.empty') })); return; }
    results.append(...list.map((s) => row(s, ctx, sortHead)));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  // En-têtes de colonne cliquables : 1er clic = décroissant, 2e = croissant (flèche sur la colonne triée).
  // Clic = trier sur cette colonne ; Maj + clic = l'ajouter comme critère suivant (« 1↓ 2↑ »).
  const sortHead = (key, label) => {
    const r = sortRank(prefs.sort, key);
    return h('button', {
      type: 'button', class: `col-sort${r ? ' is-on' : ''}`, title: ctx.t('filter.sortHelp'),
      onclick: (e) => {
        e.preventDefault();
        prefs.sort = nextSort(prefs.sort, key, e.shiftKey);
        ctx.rerender(); // la barre de tri en haut suit aussi
        ctx.savePrefs();
      },
    }, label, r ? ` ${r.multi ? r.pos : ''}${r.dir === 'asc' ? '↑' : '↓'}` : '');
  };
  root.append(grandStrip(ctx), filterBar(ctx, prefs, ctx.state.servants, { showStatus: false, sorts: CHALDEA_SORTS, fouRange: true }, onChange), results);
  draw();
  if (!growth) loadGrowth().then(() => { if (results.isConnected) draw(); });
}
