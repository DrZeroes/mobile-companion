// fgo/scripts/lib/mystic-codes.mjs - Mystic Codes (« uniformes ») depuis les exports Atlas Academy
// (JP nice_mystic_code_lang_en + NA nice_mystic_code). Pur : les exports sont passés en argument.
// Valeurs des effets déjà converties pour l'affichage : % (pct, np) ou valeur brute (PV, niveau d'overcharge…).

export const MC_EXPORTS = { jp: 'JP/nice_mystic_code_lang_en.json', na: 'NA/nice_mystic_code.json' };

// Buffs dont la valeur n'est pas un pourcentage (‰ chez Atlas).
const RAW_BUFFS = new Set(['addMaxhp', 'regainHp', 'guts', 'upChagetd']);

function unitOf(fn) {
  const buff = fn.buffs?.[0];
  if (buff) return RAW_BUFFS.has(buff.type) ? 'raw' : 'pct';
  return fn.funcType === 'gainNp' ? 'np' : 'raw';
}

const conv = { pct: (v) => v / 10, np: (v) => v / 100, raw: (v) => v };

export function effect(fn) {
  const unit = unitOf(fn);
  const svals = fn.svals || [];
  const has = svals.some((s) => typeof s.Value === 'number');
  // Valeurs 0/1 sans intérêt (changement d'ordre, mélange des cartes) : pas de nombre affiché.
  const values = has && !['replaceMember', 'cardReset'].includes(fn.funcType) ? svals.map((s) => conv[unit](s.Value ?? 0)) : null;
  const first = svals[0] || {};
  return {
    fn: fn.funcType,
    buff: fn.buffs?.[0]?.name || null,
    target: fn.funcTargetType || null,
    unit: values ? unit : null,
    values,
    turn: first.Turn > 0 ? first.Turn : null,
    count: first.Count > 0 ? first.Count : null,
  };
}

function skill(s, naSkill) {
  return {
    name: naSkill?.name || s.name,
    icon: s.icon || null,
    detail: naSkill?.detail || null, // texte anglais : seulement si le Mystic Code est sorti en NA
    cd: s.coolDown || [],
    fx: (s.functions || []).map(effect),
  };
}

// prev : liste du fichier précédent (pour garder addedNA) ; today : 'YYYY-MM-DD'.
// addedNA = jour où le robot a vu le Mystic Code arriver en NA (inconnu pour ceux déjà là au premier passage).
export function buildMysticCodes(jp, na, { prev = null, today } = {}) {
  const naById = new Map((na || []).map((m) => [m.id, m]));
  const prevById = new Map((prev || []).map((m) => [m.id, m]));
  return (jp || []).map((m) => {
    const n = naById.get(m.id);
    const p = prevById.get(m.id);
    let addedNA = p?.addedNA ?? null;
    if (n && !addedNA && prev?.length && !p?.naAvailable) addedNA = today;
    const naSkills = new Map((n?.skills || []).map((s) => [s.id, s]));
    return {
      id: m.id,
      name: n?.name || m.name,
      image: m.extraAssets?.item?.male || null,
      imageF: m.extraAssets?.item?.female || null,
      naAvailable: !!n,
      maxLv: m.maxLv || 10,
      addedNA,
      skills: (m.skills || []).map((s) => skill(s, naSkills.get(s.id))),
    };
  }).sort((a, b) => a.id - b.id);
}
