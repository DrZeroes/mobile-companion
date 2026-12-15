// fgo/js/ui/svt-kit.mjs - bloc « Plus de détails » de la fiche servant : compétences, NP, passifs, appends.
import { h } from './dom.mjs';
import { cachedKit, fetchKit } from '../kit.mjs';
import { SKILL_FIELDS, APPEND_FIELDS } from '../collection.mjs';
import { isJapanese } from '../../scripts/lib/wiki-names.mjs';

const TARGETS = {
  self: 'self', ptAll: 'allies', ptFull: 'allies', ptOne: 'ally', ptOneOther: 'ally', ptOther: 'others', ptOtherFull: 'others',
  enemy: 'enemy', enemyAll: 'enemies',
};
const translateUrl = (text, lang) => `https://translate.google.com/?sl=ja&tl=${lang === 'fr' ? 'fr' : 'en'}&text=${encodeURIComponent(text)}`;

function effectTitle(e, t) {
  const tags = [
    TARGETS[e.target] && e.kind !== 'special' ? t(`kit.target.${TARGETS[e.target]}`) : null,
    e.turns ? t(e.turns > 1 ? 'kit.turns' : 'kit.turn', { n: e.turns }) : null,
    e.count ? t('kit.count', { n: e.count }) : null,
    e.chance ? t('kit.chance', { n: e.chance }) : null,
  ].filter(Boolean).join(' · ');
  return [h('span', { class: 'kit-eff-name', text: e.kind ? t(`kit.fn.${e.kind}`) : e.label }), tags ? h('small', { text: tags }) : null];
}

// Tableau des effets : une colonne par niveau, niveau du joueur surligné.
function effectTable(rows, heads, level, t) {
  if (!rows.length) return null;
  return h('div', { class: 'kit-scroll' }, h('table', { class: 'kit-table' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }), heads.map((x, i) => h('th', { scope: 'col', class: level === i + 1 ? 'me' : null, text: x })))),
    h('tbody', {}, rows.map(({ head, cells }) => h('tr', {}, h('th', { scope: 'row' }, head),
      heads.map((_, i) => h('td', { class: level === i + 1 ? 'me' : null, text: cells[i] || '—' })))))));
}

function effectsBlock(x, { level = null, np = false }, t) {
  const fixed = x.effects.filter((e) => !e.levels && !e.oc);
  const byLevel = x.effects.filter((e) => e.levels).map((e) => ({ head: effectTitle(e, t), cells: e.levels }));
  const byOc = x.effects.filter((e) => e.oc).map((e) => ({ head: effectTitle(e, t), cells: e.oc }));
  if (x.cooldown?.length && new Set(x.cooldown).size > 1) byLevel.push({ head: [h('span', { class: 'kit-eff-name', text: t('kit.cooldown') })], cells: x.cooldown.map(String) });
  return [
    fixed.length ? h('ul', { class: 'kit-fixed' }, fixed.map((e) => h('li', {}, effectTitle(e, t), e.fixed ? h('b', { text: e.fixed }) : null))) : null,
    effectTable(byLevel, Array.from({ length: np ? 5 : 10 }, (_, i) => (np ? `NP${i + 1}` : String(i + 1))), level, t),
    effectTable(byOc, ['100 %', '200 %', '300 %', '400 %', '500 %'].map((p) => `OC ${p}`), null, t),
  ];
}

function textBlock(text, ctx) {
  if (!text) return null;
  if (!isJapanese(text)) return h('p', { class: 'kit-text', text });
  return h('p', { class: 'kit-text' }, text, ' ',
    h('a', { href: translateUrl(text, ctx.state.lang), target: '_blank', rel: 'noopener', text: ctx.t('kit.translate') }));
}

const icon = (src) => (src ? h('img', { class: 'kit-icon', src, alt: '', loading: 'lazy' }) : null);
const others = (list, draw, t) => (list.length
  ? h('details', { class: 'kit-others' }, h('summary', { text: t('kit.others', { n: list.length }) }), list.map(draw)) : null);

function skillBlock(x, title, level, ctx) {
  const { t } = ctx;
  return h('section', { class: 'kit-item' },
    h('header', {}, icon(x.icon), h('div', {}, title ? h('small', { text: title }) : null, h('strong', { text: x.name }))),
    textBlock(x.text, ctx), effectsBlock(x, { level }, t));
}

function npBlock(x, level, ctx) {
  const { t } = ctx;
  const sub = [x.card ? t(`npCard.${x.card}`) : null, x.rank ? t('kit.rank', { n: x.rank }) : null, x.type, x.hits ? t(x.hits > 1 ? 'kit.hits' : 'kit.hit', { n: x.hits }) : null];
  return h('section', { class: `kit-item kit-np kit-${x.card || 'none'}` },
    h('header', {}, h('div', {}, h('small', { text: sub.filter(Boolean).join(' · ') }), h('strong', { text: x.name }))),
    textBlock(x.text, ctx), effectsBlock(x, { level, np: true }, t));
}

function content(kit, own, ctx) {
  const { t } = ctx;
  const brief = (x) => h('section', { class: 'kit-item kit-brief' }, h('header', {}, icon(x.icon), h('div', {}, h('strong', { text: x.name }))), textBlock(x.text, ctx),
    effectsBlock(x, {}, t));
  return [
    h('h3', { text: t('kit.skills') }),
    ...kit.skills.map(({ num, current, others: rest }) => h('div', {},
      skillBlock(current, t('kit.skillN', { n: num }), own?.[SKILL_FIELDS[num - 1]] ?? null, ctx),
      others(rest, (x) => skillBlock(x, null, null, ctx), t))),
    h('h3', { text: t('kit.np') }),
    ...kit.nps.current.map((x) => npBlock(x, own?.npLevel ?? null, ctx)),
    others(kit.nps.others, (x) => npBlock(x, null, ctx), t),
    ...(kit.passives.length ? [h('h3', { text: t('kit.passives') }), ...kit.passives.map(brief)] : []),
    ...(kit.appends.length ? [h('h3', { text: t('kit.appends') }), ...kit.appends.map((x, i) => skillBlock(x, t('kit.appendN', { n: i + 1 }), own?.[APPEND_FIELDS[i]] || null, ctx))] : []),
    h('p', { class: 'sub', text: t('kit.source') }),
  ].filter(Boolean);
}

// Le bloc se remplit seul quand les données arrivent, sans redessiner la fiche (un champ peut avoir le focus).
export function kitBlock(s, ctx) {
  const { t } = ctx;
  const box = h('div', { class: 'detail-kit', 'aria-live': 'polite' });
  const own = () => ctx.state.collection.servants[s.id];
  const show = (kit) => box.replaceChildren(...content(kit, own(), ctx));
  const load = () => {
    box.replaceChildren(h('p', { class: 'sub', text: t('banners.loading') }));
    fetchKit(s).then(show).catch((err) => {
      console.error(err);
      box.replaceChildren(h('p', { class: 'sub', text: t('kit.error') }), h('button', { type: 'button', class: 'lang', text: t('kit.retry'), onclick: load }));
    });
  };
  const ready = cachedKit(s.id);
  if (ready) show(ready); else load();
  return box;
}
