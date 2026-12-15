// fgo/js/ui/svt-chip.mjs - vignette servant de la wishlist par paliers et du GSSR :
// palier de la wishlist, possédé + NP actuel, rangs des tier lists.
import { h, portrait } from './dom.mjs';

export const tierBadge = (tier, t) => h('span', { class: `wish-badge wt-${tier}`, title: t(`priority.${tier}`), text: t(`tier.${tier}`) });
export const ownText = (own, t) => (own ? `✓ NP${own.npLevel}` : t('gssr.isNew'));
export function ranksText(r, t) {
  return [r?.am ? `${t('tier.am')} ${r.am}` : null, r?.gp ? `${t('tier.gp')} ${r.gp}` : null].filter(Boolean).join(' · ');
}

export function svtChip(id, ctx, { onclick, cls = '', badge = true, marked = null, attrs = {} } = {}) {
  const { t, state } = ctx;
  const key = String(id);
  const s = state.byId.get(key);
  const name = s?.name || `#${key}`;
  const own = state.collection.servants[key];
  const tier = state.collection.wanted[key]?.priority;
  const ranks = ranksText(state.tiers?.[key], t);
  return h('button', {
    type: 'button', class: `banner-svt svt-chip${own && !tier ? ' is-owned' : ''}${(marked ?? tier) ? ' is-wanted' : ''}${cls ? ` ${cls}` : ''}`,
    title: [name, ownText(own, t), tier ? `${t('banners.wanted')} ${t(`priority.${tier}`)}` : null, ranks].filter(Boolean).join(' — '),
    dataset: { id: key }, onclick: onclick || (() => s && ctx.openDetail(s.id)), ...attrs,
  },
  portrait(s?.image, name, name.slice(0, 2), 'thumb'),
  badge && tier ? tierBadge(tier, t) : null,
  h('span', { class: 'banner-svt-name', text: name }),
  h('span', { class: `svt-own${own ? ' has' : ''}`, text: ownText(own, t) }),
  ranks ? h('span', { class: 'svt-ranks', title: 'JP = AppMedia · EN = GamePress', text: ranks }) : null);
}
