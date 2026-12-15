// fgo/js/ui/projects.mjs - onglet Projets + bloc projet de la fiche : objectif et ressources manquantes.
import { h, portrait, numberInput, stars } from './dom.mjs';
import { classIconUrl } from '../catalog-view.mjs';
import { projectCost, sumCosts, itemList } from '../projects.mjs';
import { PROJECT_FIELDS, PROJECT_BOUNDS, setProject, setProjectField } from '../collection.mjs';

// Matériaux (data/servant-mats.json), chargés à la première utilisation.
let matsP = null;
function loadMats() {
  if (!matsP) {
    matsP = fetch('data/servant-mats.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    matsP.catch(() => { matsP = null; }); // nouvel essai possible
  }
  return matsP;
}

const fmt = (n) => n.toLocaleString('en-US');
const fmtQp = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : fmt(n));

function costView(cost, data, t, { names = false } = {}) {
  const chip = (icon, n, label) => h('span', { class: 'mat', title: `${label} × ${n}` },
    icon ? h('img', { src: icon, alt: label, loading: 'lazy' }) : h('span', { class: 'mat-name', text: label }),
    h('strong', { text: `×${n}` }), names && icon ? h('span', { class: 'mat-name', text: label }) : null);
  const line = [
    [t('project.qp'), cost.qp && fmtQp(cost.qp), fmt(cost.qp)],
    [t('project.embers'), cost.embers && fmt(cost.embers), t('project.embersHelp', { exp: fmt(cost.exp) })],
    [t('project.grails'), cost.grails, ''],
    [t('project.coins'), cost.coins, t('project.coinsHelp')],
  ].filter(([, v]) => v);
  return h('div', { class: 'project-cost' },
    h('p', { class: 'project-line' }, line.flatMap(([k, v, help], i) => [i ? ' · ' : null, h('span', { title: help }, `${k} : `, h('strong', { text: String(v) }))])),
    h('div', { class: `mats${names ? ' with-names' : ''}` }, itemList(data, cost.items).map((x) => chip(x.icon, x.n, x.name))));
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
      : cost.done ? h('p', { class: 'project-done', text: `✓ ${t('project.done')}` }) : costView(cost, data, t));
  }, () => out.replaceChildren(h('p', { class: 'empty', text: t('project.error') })));
  const p = live();
  const inputs = {};
  const set = (f, v) => {
    if (!live()) return;
    const next = setProjectField(ctx.state.collection, id, f, v);
    save(next);
    inputs[f].value = next.projects[id][f];
  };
  const fields = PROJECT_FIELDS.map((f) => {
    const [min, max] = PROJECT_BOUNDS[f];
    inputs[f] = numberInput(p[f], { min, max, label: t(`field.${f}`) }, (v) => { set(f, v); draw(); onChange(); });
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
  box.refresh = draw; // l'état actuel du servant a changé (fiche)
  return box;
}

function current(s, ctx) {
  const u = ctx.state.collection.servants[s.id];
  if (!u) return ctx.t('project.notOwned');
  return ctx.t('project.current', { level: u.level, skills: [u.skill1, u.skill2, u.skill3].join('/') });
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const col = () => state.collection;
  const list = Object.keys(col().projects || {}).map((id) => state.byId.get(id)).filter(Boolean);
  const grandIds = [...Object.values(col().grands || {}), ...Object.keys(col().grandIdeas || {})]
    .filter((id) => state.byId.has(id) && !col().projects?.[id]);
  const total = h('section', { class: 'project-total' });
  const drawTotal = () => loadMats().then((data) => {
    const costs = list.map((s) => projectCost(data, s, col().servants[s.id], col().projects?.[s.id]));
    const sum = sumCosts(costs);
    total.replaceChildren(h('h3', { text: t('project.total', { n: list.length }) }),
      costs.every((c) => !c || c.done) ? h('p', { class: 'project-done', text: `✓ ${t('project.done')}` }) : costView(sum, data, t, { names: true }));
  }, () => {}); // l'erreur est déjà affichée sur chaque projet

  root.append(h('section', { class: 'projects-head' },
    h('p', { class: 'grid-count', text: t('project.help') }),
    grandIds.length ? h('button', {
      type: 'button', class: 'lang', text: `👑 ${t('project.addGrands', { n: grandIds.length })}`,
      onclick: () => { ctx.save(grandIds.reduce((c, id) => setProject(c, id, true), col())); ctx.rerender(); },
    }) : null));
  if (!list.length) { root.append(h('p', { class: 'empty', text: t('project.empty') })); return; }
  drawTotal();
  root.append(total, h('div', { class: 'rows' }, list.map((s) => h('div', { class: 'row project-row' },
    h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
      portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'),
      h('span', { class: 'row-id' }, h('span', { class: 'row-name', text: s.name }),
        h('span', { class: 'row-sub' }, classIconUrl(s.classGroup) ? h('img', { class: 'row-class-icon', src: classIconUrl(s.classGroup), alt: '', loading: 'lazy' }) : null,
          h('span', { text: t(`classGroup.${s.classGroup}`) }), h('span', { class: 'row-stars', text: stars(s.rarity) })),
        h('span', { class: 'row-sub', text: current(s, ctx) }))),
    projectBox(s, ctx, (next) => ctx.save(next), drawTotal),
    h('button', {
      type: 'button', class: 'lang danger', text: t('project.remove'),
      onclick: () => { ctx.save(setProject(col(), s.id, false)); ctx.rerender(); },
    })))));
}
