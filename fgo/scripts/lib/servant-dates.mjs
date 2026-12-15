// fgo/scripts/lib/servant-dates.mjs - dates de sortie des servants, JP (complétées) et NA (calculées).
// Aucune source ne donne la date NA d'un servant. Les événements et invocations ont le même n° en JP et en
// NA dans les exports Atlas : date NA = date JP + décalage observé sur ceux ouverts au même moment en JP.
// Une vraie bannière NA qui met le servant en vedette plus tôt (sortie anticipée) l'emporte.
// L'export NA ne garde pas toujours la toute première bannière : la date NA est fiable au mois près, pas au jour.
import { JP_LAUNCH, NA_LAUNCH } from './ce-details.mjs';

const DAY = 86400;
const secOf = (iso) => Date.parse(`${iso}T00:00:00Z`) / 1000;
const iso = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);
const jst = (sec) => iso(sec + 9 * 3600);
const plausible = (lag) => lag >= 300 && lag <= 800;

// Présents au lancement du jeu (n° 1 à 58, sauf Zhuge Liang) : leur première bannière est bien plus tardive.
const atLaunch = (id) => id <= 58 && id !== 37;

// → [{ jp: secondes, lag: jours }] trié par date JP.
export function lagPairs(jpList, naList, field) {
  const na = new Map((naList || []).map((e) => [e.id, e[field]]));
  return (jpList || []).filter((e) => e[field] > 0 && na.get(e.id) > 0)
    .map((e) => ({ jp: e[field], lag: (na.get(e.id) - e[field]) / DAY }))
    .filter((p) => plausible(p.lag)).sort((a, b) => a.jp - b.jp);
}
// Décalage à une date JP : médiane des repères à 2 jours près, sinon des 9 plus proches.
export function lagAt(pairs, sec) {
  const gap = (p) => Math.abs(p.jp - sec);
  const same = pairs.filter((p) => gap(p) <= 2 * DAY);
  const pool = (same.length ? same : [...pairs].sort((a, b) => gap(a) - gap(b)).slice(0, 9)).map((p) => p.lag).sort((a, b) => a - b);
  return pool.length ? pool[pool.length >> 1] : null;
}

// Ajout des servants dans les données du jeu (Chaldea) ; l'import initial du 14/12/2019 n'est pas une sortie.
export function svtTimes(list) {
  const items = (list || []).filter((x) => (x?.type === 1 || x?.type === 2) && x.collectionNo > 0 && x.timestamp > 0);
  const first = Math.min(...items.map((x) => x.timestamp));
  return new Map(items.filter((x) => x.timestamp > first + DAY).map((x) => [x.collectionNo, x.timestamp]));
}

// → Map(n° → { releasedJP, releasedJPApprox, releasedNA })
export function servantDates({ servants, jpEvents, naEvents, jpGachas, naGachas, times = [] }) {
  const pairs = [...lagPairs(jpEvents, naEvents, 'startedAt'), ...lagPairs(jpGachas, naGachas, 'openedAt')];
  const added = svtTimes(times);
  const featured = new Map();
  for (const g of naGachas || []) for (const id of g.featuredSvtIds || []) if (g.openedAt > 0 && !(featured.get(id) <= g.openedAt)) featured.set(id, g.openedAt);
  const out = new Map();
  let next = null; // plus petite date JP parmi les n° supérieurs : les n° suivent à peu près l'ordre de sortie
  for (const s of [...servants].sort((a, b) => b.id - a.id)) {
    const known = s.releasedJPApprox || atLaunch(s.id) ? null : s.releasedJP;
    const data = added.has(s.id) ? jst(added.get(s.id)) : null;
    const jp = known || (atLaunch(s.id) ? JP_LAUNCH : data || next);
    if (known && (!next || known < next)) next = known;
    const r = { releasedJP: jp, releasedJPApprox: !known && !!jp, releasedNA: null };
    if (s.naAvailable && jp) {
      const lag = lagAt(pairs, secOf(jp));
      const est = lag == null ? null : atLaunch(s.id) ? secOf(NA_LAUNCH) : Math.max(secOf(jp) + lag * DAY, secOf(NA_LAUNCH));
      const real = featured.get(s.svtId);
      if (real && plausible((real - secOf(jp)) / DAY) && (est == null || real <= est + 7 * DAY)) r.releasedNA = iso(real);
      else if (est != null) r.releasedNA = iso(est);
    }
    out.set(s.id, r);
  }
  return out;
}
