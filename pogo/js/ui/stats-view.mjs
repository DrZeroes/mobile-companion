// pogo/js/ui/stats-view.mjs - onglet Stats : une jauge par case (ensemble + par génération).
import { h } from './dom.mjs';
import { barBlock } from '../../../shared/stats-bars.mjs';
import { FLAGS } from '../collection.mjs';
import { GENS, progress } from '../dex-view.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const dex = state.collection.dex;
  const open = state.prefs.stats.open || (state.prefs.stats.open = {});
  const all = progress(state.entries, dex, 'caught');
  root.append(h('p', { class: 'stats-total', text: t('stats.total', {
    owned: all.owned, total: all.total, pct: all.total ? Math.round((all.owned * 100) / all.total) : 0,
  }) }));
  for (const flag of FLAGS) {
    const rows = [{ label: t('stats.global'), ...progress(state.entries, dex, flag) }];
    for (const g of GENS) {
      const p = progress(state.entries.filter((e) => e.gen === g), dex, flag);
      if (p.total) rows.push({ label: t(`gen.${g}`), ...p });
    }
    root.append(barBlock(t(`flag.${flag}`), rows, {
      open: open[flag] ?? flag === 'caught',
      onToggle: (o) => { open[flag] = o; ctx.savePrefs(); },
    }));
  }
}
