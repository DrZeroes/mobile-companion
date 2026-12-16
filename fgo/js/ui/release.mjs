// fgo/js/ui/release.mjs - dates d'ajout au jeu d'un servant, en texte (fiche et duels). « ≈ » = date calculée.
import { formatDate } from './dom.mjs';
import { naRelease } from '../catalog-view.mjs';
import { GRAND_DUELS, grandRelease } from '../grand.mjs';

const monthOf = (iso, lang) => formatDate(iso, lang, { month: 'long', year: 'numeric' });
const dateText = (iso, approx, lang) => (approx ? `≈ ${monthOf(iso, lang)}` : formatDate(iso, lang));

export const jpReleaseText = (s, { state }) => (s.releasedJP ? dateText(s.releasedJP, s.releasedJPApprox, state.lang) : '—');
export function naReleaseText(s, { t, state }) {
  const r = naRelease(s, state.meta.naLagDays, new Date().toISOString());
  if (r.status === 'out') return r.date ? dateText(r.date, true, state.lang) : t('release.out');
  if (r.status === 'unknown') return t('release.unknown');
  const date = monthOf(r.date, state.lang);
  return r.status === 'soon' ? t('release.soon', { date }) : t('release.estimate', { date });
}

// Date NA à partir de laquelle on peut choisir un Grand (duel : entrée de GRAND_DUELS), texte court pour une case.
export function grandDate(duel, { t, state }) {
  const r = grandRelease(duel, state.roadmap, state.meta.naLagDays, new Date().toISOString());
  const month = r.date ? monthOf(r.date, state.lang) : '';
  const text = { out: t('release.out'), soon: t('grand.soon'), unknown: t('release.unknown'), estimate: `≈ ${month}` }[r.status];
  return { ...r, month, text, jpText: formatDate(r.jp, state.lang) };
}
export const grandSlotDate = (key, ctx) => grandDate(GRAND_DUELS[key], ctx);
