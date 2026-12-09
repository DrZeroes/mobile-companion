// fgo/js/ui/chaldea.mjs - onglet Ma Chaldéa : servants possédés, édition rapide en ligne.
import { h, portrait, numberInput, boundsOf, quickFill, stars } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { filterServants, sortServants, parseSort, CHALDEA_SORTS, DEFAULT_DIR, classIconUrl, unitStats } from '../catalog-view.mjs';

// Courbes ATK / PV (data/servant-stats.json, ~600 Ko), chargées à la première ouverture de l'onglet.
let growthP = null;
let growth = null;
function loadGrowth() {
  if (!growthP) growthP = fetch('data/servant-stats.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { growth = j?.stats || {}; return growth; });
  return growthP;
}
const fmt = (n) => (n == null ? '—' : n.toLocaleString('en-US'));
import { setServantField, removeServant, maxLevel } from '../collection.mjs';

function dateInput(value, label, onChange) {
  const i = h('input', { type: 'date', class: 'date-in', value: value ?? '', 'aria-label': label });
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

// Classe (icône + nom) et rareté sous le nom du servant.
function rowSub(s, t) {
  const cls = t(`classGroup.${s.classGroup}`);
  const icon = classIconUrl(s.classGroup);
  return h('span', { class: 'row-sub' },
    icon ? h('img', { class: 'row-class-icon', src: icon, alt: '', loading: 'lazy' }) : null,
    h('span', { text: cls }), h('span', { class: 'row-stars', text: stars(s.rarity) }));
}

const INLINE = ['npLevel', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5', 'bond', 'atkFou', 'hpFou'];

function row(s, ctx, sortHead) {
  const { t } = ctx;
  const id = String(s.id);
  const unit = ctx.state.collection.servants[id];
  // ATK / PV calculés (niveau + Fou), mis à jour quand on change le niveau ou les Fou.
  const atkOut = h('output', { class: 'stat-out' });
  const hpOut = h('output', { class: 'stat-out' });
  const syncStats = () => {
    const st = growth ? unitStats(growth[id], ctx.state.collection.servants[id]) : null;
    atkOut.textContent = fmt(st?.atk);
    hpOut.textContent = fmt(st?.hp);
  };
  syncStats();
  return h('div', { class: 'row chaldea-row' },
    h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
      portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'),
      h('span', { class: 'row-id' }, h('span', { class: 'row-name', text: s.name }), rowSub(s, t))),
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
    h('div', { class: 'field field-stat', title: t('field.atk') }, h('span', {}, sortHead('atk', t('short.atk'))), atkOut),
    h('div', { class: 'field field-stat', title: t('field.hp') }, h('span', {}, sortHead('hp', t('short.hp'))), hpOut),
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
    for (const [id, u] of Object.entries(ctx.state.collection.servants)) units[id] = { ...u, ...(growth ? unitStats(growth[id], u) : null) };
    const list = sortServants(filterServants(ctx.state.servants, { ...prefs, status: 'owned', owned }), prefs.sort, units);
    results.replaceChildren(h('p', { class: 'grid-count', text: `${ctx.t('grid.count', { n: list.length })} · ${ctx.t('chaldea.sortHint')}` }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('chaldea.empty') })); return; }
    results.append(...list.map((s) => row(s, ctx, sortHead)));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  // En-têtes de colonne cliquables : 1er clic = décroissant, 2e = croissant (flèche sur la colonne triée).
  const sortHead = (key, label) => {
    const cur = parseSort(prefs.sort);
    const on = cur.key === key;
    return h('button', {
      type: 'button', class: `col-sort${on ? ' is-on' : ''}`, title: ctx.t('filter.sort'),
      onclick: (e) => {
        e.preventDefault();
        prefs.sort = `${key}-${on ? (cur.dir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[key]}`;
        ctx.rerender(); // la barre de tri en haut suit aussi
        ctx.savePrefs();
      },
    }, label, on ? (cur.dir === 'asc' ? ' ↑' : ' ↓') : '');
  };
  root.append(filterBar(ctx, prefs, ctx.state.servants, { showStatus: false, sorts: CHALDEA_SORTS }, onChange), results);
  draw();
  if (!growth) loadGrowth().then(() => { if (results.isConnected) draw(); });
}
