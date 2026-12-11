// pogo/js/ui/about.mjs - onglet À propos.
import { h } from './dom.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const date = state.meta.generatedAt ? state.meta.generatedAt.slice(0, 10) : '—';
  const sec = (title, body) => h('section', { class: 'about' }, h('h3', { text: title }), h('p', { text: body }));
  root.append(
    sec(t('about.source'), t('about.sourceBody', { count: state.meta.count ?? 0, date })),
    h('p', { class: 'about' },
      h('a', { href: 'https://github.com/pokemon-go-api/pokemon-go-api', target: '_blank', rel: 'noopener', text: 'pokemon-go-api' }),
      ' · ', h('a', { href: 'https://pokemongo.fandom.com/', target: '_blank', rel: 'noopener', text: 'Pokémon GO Wiki (CC BY-SA)' })),
    sec(t('about.usage'), t('about.usageBody')),
    sec(t('about.privacy'), t('about.privacyBody')),
    sec(t('about.legal'), t('about.fanSite')),
  );
}
