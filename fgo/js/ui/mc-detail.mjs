// fgo/js/ui/mc-detail.mjs - fiche d'un Mystic Code : possédé / niveau, et les 3 compétences avec leurs
// valeurs au niveau choisi (le sien par défaut). Partage le panneau #detail des servants.
import { h, portrait, selectEl, numberInput, formatDate } from './dom.mjs';
import { setMysticCode, MC_MAX_LEVEL } from '../collection.mjs';
import { releaseRank, fxValue, cooldown } from '../mystic.mjs';
import { loadMysticCodes, mcCard } from './mystic-codes.mjs';

let currentId = null;
let viewLv = null; // niveau affiché (null = celui du Mystic Code possédé, sinon 10)
let dirty = false;

function skillBlock(s, lv, ctx) {
  const { t, state } = ctx;
  const cd = cooldown(s, lv);
  const lines = s.fx.map((fx) => {
    const tr = (k) => (t(k) === k ? null : t(k)); // clé absente : rien plutôt que la clé brute
    const label = fx.buff || tr(`mc.fn.${fx.fn}`) || fx.fn;
    const target = fx.target ? tr(`mc.target.${fx.target}`) : null;
    const val = fxValue(fx, lv, state.lang);
    const dur = [fx.turn ? t('mc.turns', { n: fx.turn }) : null, fx.count ? t('mc.times', { n: fx.count }) : null].filter(Boolean).join(', ');
    return h('li', {},
      h('span', { text: label }),
      target ? h('span', { class: 'mc-target', text: ` (${target})` }) : null,
      val ? h('b', { text: ` ${val}` }) : null,
      dur ? h('span', { class: 'mc-dur', text: ` · ${dur}` }) : null);
  });
  return h('section', { class: 'mc-skill' },
    h('div', { class: 'mc-skill-head' },
      s.icon ? h('img', { src: s.icon, alt: '', width: 32, height: 32, loading: 'lazy' }) : null,
      h('b', { text: s.name }),
      cd != null ? h('span', { class: 'mc-cd', text: t('mc.cooldown', { n: cd }) }) : null),
    s.detail ? h('p', { class: 'sub', text: s.detail }) : null,
    h('ul', { class: 'ce-effect' }, lines));
}

function draw(ctx, list) {
  const { t, state } = ctx;
  const body = document.getElementById('detail-body');
  const m = list.find((x) => String(x.id) === currentId);
  if (!m) { body.replaceChildren(h('p', { class: 'sub', text: list.length ? '—' : t('banners.loading') })); return; }
  const id = currentId;
  const col = () => ctx.state.collection;
  const own = col().mysticCodes?.[id];
  const lv = viewLv ?? own?.level ?? MC_MAX_LEVEL;
  const redraw = (next) => { dirty = true; ctx.save(next); draw(ctx, list); };

  const parts = [
    h('h2', { text: m.name }),
    h('p', { class: 'sub', text: `#${m.id}${m.naAvailable ? '' : ` · ${t('card.jpOnly')}`}` }),
    h('div', { class: 'mc-art' }, portrait(m.image, m.name, 'MC', 'big'), m.imageF ? portrait(m.imageF, m.name, 'MC', 'big') : null),
    h('dl', { class: 'info' },
      h('dt', { text: t('mc.rank') }), h('dd', { text: t('mc.rankText', { n: releaseRank(list, m.id), total: list.length }) }),
      ...(!m.naAvailable || m.addedNA ? [h('dt', { text: t('detail.releaseNa') }), h('dd', { text: m.naAvailable ? formatDate(m.addedNA, state.lang) : t('mc.notNa') })] : [])),
    h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: !!own,
        onchange: (e) => {
          if (!e.target.checked && !window.confirm(t('mc.confirmRemove', { name: m.name }))) { e.target.checked = true; return; }
          viewLv = null;
          redraw(setMysticCode(col(), id, e.target.checked ? 1 : null));
        },
      }),
      h('span', { text: t('detail.owned') })),
  ];
  if (own) {
    parts.push(h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', { text: t('mc.level') }),
      numberInput(own.level, { min: 1, max: MC_MAX_LEVEL, step: 1, label: t('mc.level') }, (v) => {
        if (!col().mysticCodes?.[id]) return;
        viewLv = null;
        redraw(setMysticCode(col(), id, v === '' ? 1 : v));
      }))));
  }
  parts.push(
    h('h3', { text: t('mc.skills') }),
    h('label', { class: 'field mc-lv' }, h('span', { text: t('mc.showLevel') }),
      selectEl(Array.from({ length: m.maxLv || MC_MAX_LEVEL }, (_, i) => ({ value: String(i + 1), label: t('mc.lvN', { n: i + 1 }) })), String(lv),
        (v) => { viewLv = Number(v) || null; draw(ctx, list); }, { 'aria-label': t('mc.showLevel') })),
    ...m.skills.map((s) => skillBlock(s, lv, ctx)),
  );
  body.replaceChildren(...parts);
}

export function openMcDetail(id, ctx) {
  currentId = String(id);
  viewLv = null;
  dirty = false;
  draw(ctx, []);
  document.getElementById('detail').hidden = false;
  const want = currentId;
  loadMysticCodes().then((list) => { if (currentId === want) draw(ctx, list); });
}

export function refreshMcDetail(ctx) {
  if (currentId == null) return;
  const want = currentId;
  loadMysticCodes().then((list) => { if (currentId === want) draw(ctx, list); });
}

export function closeMcDetail(ctx, { quiet = false } = {}) {
  const id = currentId;
  document.getElementById('detail').hidden = true;
  currentId = null;
  if (!dirty || quiet) { dirty = false; return; }
  dirty = false;
  if (ctx.state.view === 'mc' && id != null) {
    loadMysticCodes().then((list) => {
      const m = list.find((x) => String(x.id) === id);
      for (const el of document.getElementById('view').querySelectorAll(`.card.mc[data-id="${id}"]`)) {
        if (m) el.replaceWith(mcCard(m, ctx)); else el.remove();
      }
    });
    return;
  }
  ctx.rerender();
}
