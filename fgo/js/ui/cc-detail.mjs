// fgo/js/ui/cc-detail.mjs - fiche d'un Command Code : illustration, effet, exemplaires possédés.
// Partage le panneau #detail des servants.
import { h, portrait, numberInput } from './dom.mjs';
import { setCommandCode, CC_MAX_COPIES } from '../collection.mjs';
import { ccEffectLines } from '../command-codes.mjs';
import { loadCommandCodes, ccCard } from './command-codes.mjs';

let currentId = null;
let dirty = false;

function draw(ctx, list) {
  const { t } = ctx;
  const body = document.getElementById('detail-body');
  const c = list.find((x) => String(x.id) === currentId);
  if (!c) { body.replaceChildren(h('p', { class: 'sub', text: list.length ? '—' : t('banners.loading') })); return; }
  const id = currentId;
  const col = () => ctx.state.collection;
  const n = col().commandCodes?.[id] || 0;
  const redraw = (next) => { dirty = true; ctx.save(next); draw(ctx, list); };
  const effect = c.detail
    ? h('p', { class: 'cc-detail-text', text: c.detail })
    : h('ul', { class: 'ce-effect' }, ccEffectLines(c).map((l) => h('li', {},
      h('span', { text: l.label }), l.value ? h('b', { text: ` ${l.value}` }) : null,
      l.turn ? h('span', { class: 'mc-dur', text: ` · ${t('mc.turns', { n: l.turn })}` }) : null)));
  const parts = [
    h('h2', { text: c.name }),
    h('p', { class: 'sub', text: [`${'★'.repeat(c.rarity)}`, `#${c.no}`, c.naAvailable ? null : t('card.jpOnly')].filter(Boolean).join(' · ') }),
    h('div', { class: 'cc-art' }, portrait(c.art || c.image, c.name, 'CC', 'big')),
    h('h3', { text: t('cc.effect') }),
    effect,
    c.detail ? null : h('p', { class: 'sub', text: t('cc.jpEffect') }),
    c.illustrator ? h('dl', { class: 'info' }, h('dt', { text: t('cc.illustrator') }), h('dd', { text: c.illustrator })) : null,
    h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: n > 0,
        onchange: (e) => {
          if (!e.target.checked && !window.confirm(t('cc.confirmRemove', { name: c.name }))) { e.target.checked = true; return; }
          redraw(setCommandCode(col(), id, e.target.checked ? 1 : null));
        },
      }),
      h('span', { text: t('detail.owned') })),
  ];
  if (n) {
    parts.push(h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', { text: t('cc.copies') }),
      numberInput(n, { min: 0, max: CC_MAX_COPIES, step: 1, label: t('cc.copies') }, (v) => redraw(setCommandCode(col(), id, v === '' ? 0 : v))))));
  }
  body.replaceChildren(...parts.filter(Boolean));
}

export function openCcDetail(id, ctx) {
  currentId = String(id);
  dirty = false;
  draw(ctx, []);
  document.getElementById('detail').hidden = false;
  const want = currentId;
  loadCommandCodes().then((list) => { if (currentId === want) draw(ctx, list); });
}

export function refreshCcDetail(ctx) {
  if (currentId == null) return;
  const want = currentId;
  loadCommandCodes().then((list) => { if (currentId === want) draw(ctx, list); });
}

export function closeCcDetail(ctx, { quiet = false } = {}) {
  const id = currentId;
  document.getElementById('detail').hidden = true;
  currentId = null;
  if (!dirty || quiet) { dirty = false; return; }
  dirty = false;
  if (ctx.state.view === 'cc' && id != null) {
    loadCommandCodes().then((list) => {
      const c = list.find((x) => String(x.id) === id);
      for (const el of document.getElementById('view').querySelectorAll(`.card.cc[data-id="${id}"]`)) {
        if (c) el.replaceWith(ccCard(c, ctx)); else el.remove();
      }
    });
    return;
  }
  ctx.rerender();
}
