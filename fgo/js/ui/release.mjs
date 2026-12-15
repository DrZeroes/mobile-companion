// fgo/js/ui/release.mjs - dates d'ajout au jeu d'un servant, en texte (fiche et duels). « ≈ » = date calculée.
import { formatDate } from './dom.mjs';
import { naRelease } from '../catalog-view.mjs';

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
