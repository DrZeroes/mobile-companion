// fgo/js/ui/farm-detail.mjs - fiche d'une ressource : stock, manque, meilleures quêtes où la farmer.
// Partage le panneau #detail des servants.
import { h, portrait } from './dom.mjs';
import { farmSpots, apFor, dropCes, withBonus, CE_DROP_BONUS } from '../farming.mjs';
import { loadMats, projectTotals, fmt } from './projects.mjs';

let farmP = null;
export function loadFarming() {
  if (!farmP) {
    farmP = fetch('data/farming.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    farmP.catch(() => { farmP = null; });
  }
  return farmP;
}

let currentId = null;

function draw(ctx, data, farm) {
  const { t } = ctx;
  const body = document.getElementById('detail-body');
  const id = currentId;
  const item = data?.items?.[id];
  const name = item?.[0] || id;
  const have = ctx.state.collection.items?.[id] || 0;
  const need = data ? (projectTotals(ctx, data).sum.items[id] || 0) : 0;
  const miss = Math.max(0, need - have);
  const spots = farmSpots(farm, id);
  const best = spots.find((s) => s.na) || spots[0];
  const parts = [
    h('h2', { class: 'farm-title' }, item?.[1] ? h('img', { src: item[1], alt: '', class: 'farm-icon' }) : null, h('span', { text: name })),
    h('p', { class: 'sub', text: [t('farm.have', { n: fmt(have) }), need ? t('farm.need', { n: fmt(need) }) : null].filter(Boolean).join(' · ') }),
    miss && best ? h('p', { class: 'farm-miss' }, h('strong', { text: t('farm.missing', { n: fmt(miss) }) }), ' ', t('farm.estimate', { ap: fmt(apFor(miss, best)), quest: best.name })) : null,
    h('h3', { text: t('farm.where') }),
  ];
  if (!farm) parts.push(h('p', { class: 'sub', text: t('banners.loading') }));
  else if (!spots.length) parts.push(h('p', { class: 'sub', text: t('farm.none') }));
  else {
    parts.push(h('ol', { class: 'farm-list' }, spots.map((s) => h('li', { class: s.na ? '' : 'farm-jp' },
      h('strong', { text: s.name }), s.na ? null : h('span', { class: 'chip', text: ` ${t('card.jpOnly')}` }),
      h('div', { class: 'farm-where', text: [s.war, s.spot].filter(Boolean).join(' · ') }),
      h('div', { class: 'farm-num' },
        h('b', { text: t('farm.apPerDrop', { n: s.apPerDrop.toFixed(1) }) }),
        ` · ${t('farm.run', { ap: s.ap, rate: s.rate })}`,
        s.daily ? ` · ${t('farm.daily')}` : '')))));
  }
  // CE qui augmentent le drop de ce matériau (nom anglais = champ drop des CE).
  const ces = dropCes(ctx.state.ces, item?.[0]);
  parts.push(h('h3', { text: t('farm.ceTitle') }));
  if (!ces.length) parts.push(h('p', { class: 'sub', text: t('farm.ceNone') }));
  for (const c of ces) {
    const own = ctx.state.collection.ces?.[String(c.id)];
    const mlb = own && own.lb >= 4;
    parts.push(h('button', { type: 'button', class: 'farm-ce', onclick: () => ctx.openCeDetail(c.id) },
      portrait(c.image, c.name, 'CE', 'thumb'),
      h('span', {},
        h('strong', { text: c.name }), c.naAvailable ? null : h('span', { class: 'chip', text: ` ${t('card.jpOnly')}` }),
        h('div', { class: 'farm-num', text: t('farm.ceBonus', CE_DROP_BONUS) }),
        h('div', { class: 'farm-where', text: own ? (mlb ? t('farm.ceOwnedMlb') : t('farm.ceOwned', { lb: own.lb || 0 })) : t('farm.ceNotOwned') }),
        best ? h('div', { class: 'farm-num', text: t('farm.ceWith', { n: withBonus(best, CE_DROP_BONUS.mlb).toFixed(1), quest: best.name }) }) : null)));
  }
  parts.push(
    h('p', { class: 'sub', text: t('farm.ceHelp') }),
    h('p', { class: 'grid-count', text: t('farm.source') }),
  );
  body.replaceChildren(...parts.filter(Boolean));
}

export function openFarmDetail(id, ctx) {
  currentId = String(id);
  document.getElementById('detail').hidden = false;
  const want = currentId;
  draw(ctx, null, null);
  Promise.all([loadMats(), loadFarming().catch(() => ({ items: {}, quests: {} }))])
    .then(([data, farm]) => { if (currentId === want) draw(ctx, data, farm); }, () => {});
}

export function refreshFarmDetail(ctx) { if (currentId != null) openFarmDetail(currentId, ctx); }

export function closeFarmDetail() {
  document.getElementById('detail').hidden = true;
  currentId = null;
}
