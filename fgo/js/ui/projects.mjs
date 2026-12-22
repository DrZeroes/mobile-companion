// fgo/js/ui/projects.mjs - onglet Projets + bloc projet de la fiche : objectif et ressources manquantes.
import { h, portrait, numberInput, stars } from './dom.mjs';
import { classIconUrl } from '../catalog-view.mjs';
import { projectCost, sumCosts, itemList } from '../projects.mjs';
import { PROJECT_FIELDS, PROJECT_BOUNDS, setProject, setProjectField, projectTarget, restoreProject } from '../collection.mjs';

// Matériaux (data/servant-mats.json), chargés à la première utilisation.
let matsP = null;
export function loadMats() {
  if (!matsP) {
    matsP = fetch('data/servant-mats.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    matsP.catch(() => { matsP = null; }); // nouvel essai possible
  }
  return matsP;
}

// Icônes du jeu : QP, braise 5★, graal.
export const MAIN_ICONS = {
  qp: 'https://static.atlasacademy.io/NA/Items/5.png',
  embers: 'https://static.atlasacademy.io/NA/Faces/f_97705000.png',
  embers4: 'https://static.atlasacademy.io/NA/Faces/f_97704000.png',
  grails: 'https://static.atlasacademy.io/NA/Items/7999.png',
};
export const fmt = (n) => n.toLocaleString('en-US');
export const fmtQp = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : fmt(n));

// QP, braises et graals : icône du jeu + quantité, en vert si l'inventaire suffit.
function mainChips(cost, ctx) {
  const { t } = ctx;
  const stock = ctx.state.collection.items || {};
  const parts = [['qp', fmtQp, fmt(cost.qp)], ['embers', fmt, t('project.embersHelp', { exp: fmt(cost.exp) })], ['grails', fmt, '']];
  return parts.filter(([k]) => cost[k]).map(([k, f, help]) => h('span', {
    class: `mat${(stock[k] || 0) >= cost[k] ? ' is-ok' : ''}`,
    title: [t(`project.${k}`), help, stock[k] ? t('project.inStock', { n: f(stock[k]) }) : null].filter(Boolean).join(' · '),
  }, h('img', { src: MAIN_ICONS[k], alt: t(`project.${k}`), loading: 'lazy' }), h('strong', { text: `${k === 'qp' ? '' : '×'}${f(cost[k])}` })));
}

export function costView(cost, data, ctx) {
  const { t } = ctx;
  const stock = ctx.state.collection.items || {};
  const chip = (id, icon, n, label) => h('span', { class: `mat${(stock[id] || 0) >= n ? ' is-ok' : ''}`, title: `${label} × ${n}${stock[id] ? ` (${t('project.inStock', { n: stock[id] })})` : ''}` },
    icon ? h('img', { src: icon, alt: label, loading: 'lazy' }) : h('span', { class: 'mat-name', text: label }),
    h('strong', { text: `×${n}` }));
  const main = mainChips(cost, ctx);
  return h('div', { class: 'project-cost' },
    cost.coins ? h('p', { class: 'project-line' }, h('span', { title: t('project.coinsHelp') }, `${t('project.coins')} : `, h('strong', { text: String(cost.coins) }))) : null,
    h('div', { class: 'mats' }, main, itemList(data, cost.items).map((x) => chip(x.id, x.icon, x.n, x.name))));
}

// Objectifs modifiables + coût, recalculé sur place (le champ garde le focus).
export function projectBox(s, ctx, save, onChange = () => {}) {
  const { t } = ctx;
  const id = String(s.id);
  const out = h('div', { class: 'project-out' });
  const live = () => ctx.state.collection.projects?.[id];
  const draw = () => loadMats().then((data) => {
    const p = live();
    if (!p) return;
    const cost = projectCost(data, s, ctx.state.collection.servants[id], p);
    out.replaceChildren(!cost ? h('p', { class: 'empty', text: t('project.noData') })
      : cost.done ? h('p', { class: 'project-done', text: `✓ ${t('project.done')}` }) : costView(cost, data, ctx));
  }, () => out.replaceChildren(h('p', { class: 'empty', text: t('project.error') })));
  const p = projectTarget(ctx.state.collection, id);
  const inputs = {};
  const set = (f, v) => {
    if (!live()) return;
    const next = setProjectField(ctx.state.collection, id, f, v);
    save(next);
    inputs[f].value = projectTarget(next, id)[f];
  };
  const minOf = (f) => Math.max(PROJECT_BOUNDS[f][0], ctx.state.collection.servants[id]?.[f] ?? 0);
  const fields = PROJECT_FIELDS.map((f) => {
    const max = PROJECT_BOUNDS[f][1];
    inputs[f] = numberInput(p[f], { min: minOf(f), max, label: t(`field.${f}`) }, (v) => { set(f, v); draw(); onChange(); });
    return h('label', { class: 'field', title: t(`field.${f}`) }, h('span', { text: t(`short.${f}`) }), inputs[f]);
  });
  draw();
  const box = h('div', { class: 'project-box' },
    h('div', { class: 'fields compact' }, h('span', { class: 'project-target', text: t('project.target') }), fields,
      h('button', {
        type: 'button', class: 'lang', text: t('project.appends'), title: t('project.appendsHelp'),
        onclick: () => { for (const f of ['append1', 'append2', 'append3']) set(f, 10); draw(); onChange(); },
      })),
    out);
  // L'état actuel du servant a changé (fiche) : l'objectif ne peut pas rester en dessous.
  box.refresh = () => {
    const goal = projectTarget(ctx.state.collection, id);
    if (goal) for (const f of PROJECT_FIELDS) { inputs[f].min = minOf(f); inputs[f].value = goal[f]; }
    draw();
  };
  return box;
}

function current(s, ctx) {
  const u = ctx.state.collection.servants[s.id];
  if (!u) return ctx.t('project.notOwned');
  const appends = [u.append1, u.append2, u.append3, u.append4, u.append5].map((n) => n || 0);
  return ctx.t('project.current', { level: u.level, skills: [u.skill1, u.skill2, u.skill3].join('/') })
    + (appends.some(Boolean) ? ` · ${ctx.t('project.currentAppends', { list: appends.join('/') })}` : '');
}

// Besoins additionnés de tous les projets : { list, costs, sum }.
export function projectTotals(ctx, data) {
  const { state } = ctx;
  const projects = state.collection.projects || {};
  const list = Object.keys(projects).map((id) => state.byId.get(id)).filter(Boolean);
  const costs = list.map((s) => projectCost(data, s, state.collection.servants[s.id], projects[s.id]));
  return { list, costs, sum: sumCosts(costs) };
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const col = () => state.collection;
  const list = Object.keys(col().projects || {}).map((id) => state.byId.get(id)).filter(Boolean);
  const grandIds = [...Object.values(col().grands || {}), ...Object.keys(col().grandIdeas || {})]
    .filter((id) => state.byId.has(id) && !col().projects?.[id]);
  const total = h('p', { class: 'project-line project-sum' });
  const drawTotal = () => loadMats().then((data) => {
    const { list: left, sum } = projectTotals(ctx, data);
    const chips = mainChips(sum, ctx);
    total.replaceChildren(h('strong', { text: `${t('project.total', { n: left.length })} : ` }), ...(chips.length ? chips : [`✓ ${t('project.done')}`]));
  }, () => {}); // l'erreur est déjà affichée sur chaque projet

  root.append(h('section', { class: 'projects-head' },
    h('p', { class: 'grid-count', text: t('project.help') }),
    grandIds.length ? h('button', {
      type: 'button', class: 'lang', text: `👑 ${t('project.addGrands', { n: grandIds.length })}`,
      onclick: () => { ctx.save(grandIds.reduce((c, id) => setProject(c, id, true), col())); ctx.rerender(); },
    }) : null));
  if (!list.length) { root.append(h('p', { class: 'empty', text: t('project.empty') })); return; }
  // « Retirer » se rattrape : la ligne reste, avec « Annuler », jusqu'à ce qu'on quitte l'onglet.
  const removedRow = (s, saved) => {
    const el = h('div', { class: 'row project-removed' }, h('span', { text: t('project.removed', { name: s.name }) }),
      h('button', {
        type: 'button', class: 'lang', text: `↩ ${t('project.undo')}`,
        onclick: () => { ctx.save(restoreProject(col(), s.id, saved)); el.replaceWith(projectRow(s)); drawTotal(); },
      }));
    return el;
  };
  const projectRow = (s) => {
    const el = h('div', { class: 'row project-row' },
      h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
        portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'),
        h('span', { class: 'row-id' }, h('span', { class: 'row-name', text: s.name }),
          h('span', { class: 'row-sub' }, classIconUrl(s.classGroup) ? h('img', { class: 'row-class-icon', src: classIconUrl(s.classGroup), alt: '', loading: 'lazy' }) : null,
            h('span', { text: t(`classGroup.${s.classGroup}`) }), h('span', { class: 'row-stars', text: stars(s.rarity) })),
          h('span', { class: 'row-sub', text: current(s, ctx) }))),
      projectBox(s, ctx, (next) => ctx.save(next), drawTotal),
      h('button', {
        type: 'button', class: 'lang danger', text: t('project.remove'),
        onclick: () => {
          const saved = col().projects?.[s.id];
          if (!saved) { ctx.rerender(); return; }
          ctx.save(setProject(col(), s.id, false));
          el.replaceWith(removedRow(s, saved));
          drawTotal();
        },
      }));
    return el;
  };
  drawTotal();
  root.append(h('section', { class: 'project-total' }, total,
    h('button', { type: 'button', class: 'lang', text: `🎒 ${t('project.seeResources')}`, onclick: () => document.querySelector('.tab[data-view="resources"]').click() })),
  h('div', { class: 'rows' }, list.map(projectRow)));
}
