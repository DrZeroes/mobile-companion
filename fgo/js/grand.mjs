// fgo/js/grand.mjs - quand peut-on choisir un Grand dans chaque classe ? Sorties JP des « Grand Duel »
// (Fate/Grand Order Wiki, page « Grand Duel ») et date NA : réelle si l'événement est passé, sinon estimée. Pur.
import { addDays, clampToMonth } from './banners.mjs';

// Clés de GRAND_SLOTS → page du wiki et date JP. Extra I et II sont sortis ensemble.
export const GRAND_DUELS = {
  saber: { page: 'Grand Duel: Saber', jp: '2025-05-21' },
  berserker: { page: 'Grand Duel: Berserker', jp: '2025-06-20' },
  lancer: { page: 'Grand Duel: Lancer', jp: '2025-07-16' },
  extra1: { page: 'Grand Duel: Extra', jp: '2025-08-06' },
  extra2: { page: 'Grand Duel: Extra', jp: '2025-08-06' },
  rider: { page: 'Grand Duel: Rider', jp: '2025-09-09' },
  assassin: { page: 'Grand Duel: Assassin', jp: '2025-10-15' },
  archer: { page: 'Grand Duel: Archer', jp: '2025-11-14' },
  caster: { page: 'Grand Duel: Caster', jp: '2025-12-03' },
};
// Extension des places Extra : 2 → 4.
export const GRAND_EXTRA_MORE = { page: 'Grand Substitute: Tamamo Aria', jp: '2026-10-23' };

const CONFIRM_DAYS = 120; // estimation dépassée depuis longtemps : sorti (les événements NA passés du wiki s'effacent au bout d'un an)

// roadmap : data/roadmap.json ({ events, anchors, lagDays }). → { status, date, jp } ; mêmes statuts que naRelease :
// 'out' (sorti) | 'soon' (estimation dépassée) | 'estimate' | 'unknown'.
export function grandRelease({ page, jp }, roadmap, lagDays, todayIso) {
  const today = todayIso.slice(0, 10);
  const real = (roadmap?.anchors || []).find((a) => a.page === page);
  if (real) return { status: 'out', date: real.naStart, jp };
  if (!Number.isFinite(lagDays)) return { status: 'unknown', date: null, jp };
  let date = addDays(jp, lagDays);
  // Mois annoncé par le wiki : pour ce Grand Duel, ou pour un événement sorti le même jour au Japon.
  const events = (roadmap?.events || []).filter((e) => e.eta);
  const event = events.find((e) => e.page === page) || events.find((e) => e.startJP === jp);
  if (event) [date] = clampToMonth(date, date, event.eta);
  const status = date >= today ? 'estimate' : addDays(date, CONFIRM_DAYS) < today ? 'out' : 'soon';
  return { status, date, jp };
}
// Prochaine(s) classe(s) ouverte(s) : clés dont la date estimée est la plus proche.
export function nextGrands(roadmap, lagDays, todayIso) {
  const list = Object.entries(GRAND_DUELS).map(([key, d]) => ({ key, ...grandRelease(d, roadmap, lagDays, todayIso) }))
    .filter((x) => x.status === 'estimate' || x.status === 'soon').sort((a, b) => a.date.localeCompare(b.date));
  return list.filter((x) => x.date === list[0].date);
}
