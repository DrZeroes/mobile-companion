// pogo/js/ui/detail.mjs - fiche détail d'une entrée : images normale / chromatique, dates d'arrivée (Pokémon GO Wiki),
// cases à cocher et wishlist. Ouverte au clic sur une carte ; onChange() redessine la carte d'origine.
import { h } from './dom.mjs';
import { flagsOf } from '../collection.mjs';
import { isReleased } from '../dex-view.mjs';
import { flagButtons, wantedButton, pad, nameOf } from './dex.mjs';

let current = null; // { key, onChange }

const fmtDate = (iso, lang) => {
  if (!iso || iso === '?') return iso;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(lang === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

function picture(src, alt, cls) {
  if (!src) return h('div', { class: `fallback ${cls}`, text: '?' });
  const img = h('img', { class: cls, src, alt, decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(h('div', { class: `fallback ${cls}`, text: '?' })), { once: true });
  return img;
}

export function openDetail(key, ctx, onChange) {
  current = { key, onChange };
  draw(ctx);
  document.getElementById('detail').hidden = false;
}

export function closeDetail() {
  document.getElementById('detail').hidden = true;
  current = null;
}

function draw(ctx) {
  const { t, state } = ctx;
  const e = state.byKey.get(current.key);
  const body = document.getElementById('detail-body');
  if (!e) { body.replaceChildren(); return; }
  const changed = () => { current.onChange?.(); draw(ctx); };
  const other = state.lang === 'en' ? e.name.fr : e.name.en;
  const r = e.rel;
  const species = state.entries.find((x) => x.dex === e.dex && x.form === null) || e;
  const wikiPage = species.name.en.replace(/ \(.*\)$/, '').replace(/ /g, '_');

  const rows = [];
  const row = (label, value) => rows.push(h('dt', { text: label }), h('dd', {}, value));
  row(t('detail.number'), pad(e.dex));
  row(t('detail.gen'), t(`gen.${e.gen}`));
  row(t('detail.types'), h('span', { class: 'types' }, e.types.map((x) => h('span', { class: `type-pill type-${x}`, text: t(`type.${x}`) }))));
  row(t('detail.form'), t(`form.${e.formKind}`));

  const dates = [];
  if (r) {
    const when = (d) => (d ? fmtDate(d, state.lang) : t('detail.notYet'));
    dates.push(h('dt', { text: t('detail.released') }), h('dd', {},
      r.released ? fmtDate(r.released, state.lang) : t('detail.unreleased'),
      r.event ? h('span', { class: 'sub', text: ` · ${r.event === 'the game launch' ? t('detail.launch') : r.event}` }) : null));
    if (r.released) {
      dates.push(h('dt', { text: t('flag.shiny') }), h('dd', { text: when(r.shiny) }));
      if (e.formKind !== 'costume') {
        dates.push(h('dt', { text: t('flag.shadow') }), h('dd', { text: when(r.shadow) }));
        dates.push(h('dt', { text: t('flag.dynamax') }), h('dd', { text: when(r.dynamax) }));
        if (e.gmax) dates.push(h('dt', { text: t('flag.gmax') }), h('dd', { text: when(r.gmax) }));
      }
      if (r.untradable) dates.push(h('dt', { text: t('flag.lucky') }), h('dd', { text: t('detail.untradable') }));
    }
  }

  const f = flagsOf(state.collection, e.key);
  body.replaceChildren(
    h('h2', {}, nameOf(e, state.lang), ' ', wantedButton(e, ctx, changed)),
    h('p', { class: 'sub', text: other !== nameOf(e, state.lang) ? other : '' }),
    h('div', { class: 'detail-pics' },
      h('figure', {}, picture(e.image, nameOf(e, state.lang), 'big'), h('figcaption', { text: t('detail.normal') })),
      h('figure', {}, picture(e.shinyImage, `${nameOf(e, state.lang)} ✨`, 'big'), h('figcaption', { text: t('flag.shiny') }))),
    h('dl', { class: 'info' }, rows),
    h('h3', { text: t('detail.dates') }),
    r ? h('dl', { class: 'info' }, dates) : h('p', { class: 'sub', text: t('detail.noDates') }),
    h('h3', { text: t('detail.mine') }),
    isReleased(e) || Object.keys(f).length ? flagButtons(e, ctx, changed) : h('p', { class: 'sub', text: t('detail.unreleased') }),
    h('p', { class: 'sub' }, h('a', { href: `https://pokemongo.fandom.com/wiki/${encodeURIComponent(wikiPage)}`, target: '_blank', rel: 'noopener', text: t('detail.wiki') })),
  );
}
