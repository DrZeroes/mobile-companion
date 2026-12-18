// fgo/js/command-codes.mjs - Command Codes : liste filtrée / triée et lignes d'effet. Pur, sans DOM.

export const CC_SORTS = ['new', 'old', 'rarity', 'copies'];

// prefs : { status: all|owned|missing, naOnly, rarity: null|'5'|'4'|'3', sort } ; owned : { id: exemplaires }.
export function listCommandCodes(list, prefs, owned = {}) {
  const n = (c) => owned[String(c.id)] || 0;
  const out = (list || []).filter((c) => (!prefs.naOnly || c.naAvailable)
    && (!prefs.rarity || String(c.rarity) === String(prefs.rarity))
    && (prefs.status === 'owned' ? n(c) > 0 : prefs.status === 'missing' ? !n(c) : true));
  const cmp = {
    new: (a, b) => b.no - a.no,
    old: (a, b) => a.no - b.no,
    rarity: (a, b) => b.rarity - a.rarity || b.no - a.no,
    copies: (a, b) => n(b) - n(a) || b.no - a.no,
  }[prefs.sort] || ((a, b) => b.no - a.no);
  return out.sort(cmp);
}

// Effets lisibles quand le texte anglais manque (Command Code pas encore sorti en NA) :
// nom du buff + valeur, sans les déclencheurs internes (valeurs énormes sans sens).
export function ccEffectLines(c) {
  return (c.fx || []).filter((fx) => fx.buff || fx.fn).map((fx) => {
    const v = fx.values?.[0];
    const show = v != null && (fx.unit === 'pct' || fx.unit === 'np' || (fx.unit === 'raw' && v > 0 && v < 1000));
    const val = show ? (fx.unit === 'raw' ? String(v) : `${v}%`) : null;
    return { label: fx.buff || fx.fn, value: val, turn: fx.turn, count: fx.count };
  });
}
