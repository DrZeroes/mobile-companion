// fgo/js/mystic.mjs - Mystic Codes (« uniformes ») : liste filtrée / triée et valeurs d'effet. Pur, sans DOM.

export const MC_SORTS = ['new', 'old', 'level'];

// prefs : { status: all|owned|missing, naOnly, sort } ; owned : { id: { level } }.
// L'id Atlas suit l'ordre de sortie en jeu : « récents » = id décroissant.
export function listMysticCodes(list, prefs, owned = {}) {
  const has = (m) => !!owned[String(m.id)];
  const lv = (m) => owned[String(m.id)]?.level ?? 0;
  const out = (list || []).filter((m) => (!prefs.naOnly || m.naAvailable)
    && (prefs.status === 'owned' ? has(m) : prefs.status === 'missing' ? !has(m) : true));
  const cmp = {
    new: (a, b) => b.id - a.id,
    old: (a, b) => a.id - b.id,
    level: (a, b) => lv(b) - lv(a) || b.id - a.id,
  }[prefs.sort] || ((a, b) => b.id - a.id);
  return out.sort(cmp);
}

// Rang de sortie (1 = le premier) dans la liste complète.
export const releaseRank = (list, id) => [...(list || [])].sort((a, b) => a.id - b.id).findIndex((m) => m.id === id) + 1;

const num = (v, lang) => new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 1 }).format(v);

// Valeur d'un effet au niveau lv (1-10), ou null s'il n'y en a pas.
export function fxValue(fx, lv, lang = 'en') {
  if (!fx?.values?.length) return null;
  const v = fx.values[Math.min(fx.values.length, Math.max(1, lv)) - 1];
  return fx.unit === 'raw' ? num(v, lang) : `${num(v, lang)} %`;
}

export const cooldown = (skill, lv) => (skill.cd?.length ? skill.cd[Math.min(skill.cd.length, Math.max(1, lv)) - 1] : null);
