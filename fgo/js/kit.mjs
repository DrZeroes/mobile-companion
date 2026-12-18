// fgo/js/kit.mjs - compétences et Noble Phantasm d'un servant, depuis l'API Atlas Academy. Pur (sauf fetchKit).
import { CARD } from '../scripts/lib/normalize.mjs';

export const kitUrl = (s) => `https://api.atlasacademy.io/nice/${s.naAvailable ? 'NA' : 'JP'}/servant/${s.id}?lang=en`;

const cache = new Map();
export const cachedKit = (id) => cache.get(id) ?? null;
export async function fetchKit(s, fetchImpl = globalThis.fetch) {
  if (cache.has(s.id)) return cache.get(s.id);
  const res = await fetchImpl(kitUrl(s));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const kit = buildKit(await res.json());
  cache.set(s.id, kit);
  return kit;
}

const num = (n) => String(Math.round(n * 100) / 100);
const pct = (div) => (v) => `${num(v / div)} %`;
const PLAIN = num;

// Unité de « Value » selon le type d'effet. Un type inconnu reste sans valeur : mieux vaut rien qu'un chiffre faux.
const FUNC_UNIT = {
  gainNp: pct(100), lossNp: pct(100), gainNpBuffIndividualSum: pct(100), gainNpIndividualSum: pct(100), gainNpTargetSum: pct(100),
  gainMultiplyNp: pct(10), gainHpPer: pct(10),
  gainStar: PLAIN, lossStar: PLAIN, gainHp: PLAIN, lossHp: PLAIN, lossHpSafe: PLAIN,
  hastenNpturn: PLAIN, delayNpturn: PLAIN, shortenSkill: PLAIN, extendSkill: PLAIN, extendBuffturn: PLAIN,
};
const BUFF_UNIT = {
  regainNp: pct(100), gutsRatio: pct(10), buffRate: pct(10), masterSkillValueUp: pct(10),
  upChagetd: PLAIN, downNpturnval: PLAIN, regainStar: PLAIN, regainHp: PLAIN, reduceHp: PLAIN, guts: PLAIN,
  addMaxhp: PLAIN, subMaxhp: PLAIN, subSelfdamage: PLAIN, addDamage: PLAIN, addSelfdamage: PLAIN, shortenSkillAfterUseSkill: PLAIN,
};
const isDamage = (f) => /^damageNp/.test(f.funcType);
// Libellés traduits par le site : l'API les laisse en japonais pour les servants pas encore sortis en NA.
const KINDS = {
  gainHp: 'heal', gainHpPer: 'heal', gainHpFromTargets: 'heal', gainNp: 'npUp', lossNp: 'npDown', gainStar: 'starUp', lossStar: 'starDown',
  lossHp: 'hpDown', lossHpSafe: 'hpDown', hastenNpturn: 'chargeUp', delayNpturn: 'chargeDown', shortenSkill: 'skillCd',
  instantDeath: 'death', forceInstantDeath: 'sacrifice',
};
// Dégâts avec bonus contre un trait : « Correction » est le multiplicateur.
const SPECIAL = new Set(['damageNpIndividual', 'damageNpStateIndividualFix', 'damageNpRare', 'damageNpAndOrCheckIndividuality']);

function unitOf(f) {
  const buff = f.buffs?.[0];
  if (buff) return BUFF_UNIT[buff.type] ?? (/^(up|down)[A-Z]/.test(buff.type) ? pct(10) : null);
  return isDamage(f) ? pct(10) : FUNC_UNIT[f.funcType] ?? null;
}

function cellOf(f, unit) {
  const death = /nstantDeath$/.test(f.funcType);
  return (v) => {
    if (!v) return '';
    if (unit && v.Value) return unit(v.Value);
    const rate = Math.abs(v.Rate ?? 1000);
    return (death || !unit) && rate < 1000 ? `${num(rate / 10)} %` : '';
  };
}

const varies = (xs) => xs.some((x) => x !== xs[0]);
const compact = (cells) => (cells.every((c) => !c) ? null : cells);

// Un effet : { label, kind, target, turns, count, chance, fixed, levels, oc }
// fixed = valeur unique ; levels = une valeur par niveau ; oc = une valeur par palier d'Overcharge.
export function effectRows(f, { np = false } = {}) {
  if (f.funcTargetTeam === 'enemy' || f.funcType === 'none') return []; // effet réservé aux servants ennemis
  const svals = f.svals || [];
  const first = svals[0] || {};
  const popup = f.funcPopupText && f.funcPopupText !== 'None' ? f.funcPopupText : '';
  const kind = isDamage(f) ? 'damage' : KINDS[f.funcType] ?? null;
  const label = (f.buffs?.[0]?.name || popup).replace(/\s+/g, ' ').trim();
  if (!label && !kind) return [];
  const unit = unitOf(f);
  const ocs = np ? [f.svals, f.svals2, f.svals3, f.svals4, f.svals5].filter((x) => x?.length) : [];
  const row = (cell, extra) => {
    const levels = compact(svals.map(cell));
    const oc = ocs.length > 1 ? compact(ocs.map((x) => cell(x[0]))) : null;
    const out = {
      label, kind, target: f.funcTargetType,
      turns: first.Turn > 0 ? first.Turn : null, count: first.Count > 0 ? first.Count : null,
      chance: null, fixed: null, levels: null, oc: null, ...extra,
    };
    if (levels && varies(levels)) out.levels = levels;
    if (oc && varies(oc)) out.oc = oc;
    if (levels && !out.levels && !out.oc) out.fixed = levels[0];
    return out;
  };
  const main = row(cellOf(f, unit));
  // Probabilité d'un effet chiffré (« 60 % de chances ») ; sans chiffre, elle est déjà la valeur.
  const rates = svals.map((v) => Math.abs(v.Rate ?? 1000));
  if (unit && first.Value && rates.some((r) => r < 1000)) {
    const a = num(Math.min(1000, rates[0]) / 10); const b = num(Math.min(1000, rates.at(-1)) / 10);
    main.chance = a === b ? `${a} %` : `${a} → ${b} %`;
  }
  // Nombre d'utilisations qui augmente avec l'Overcharge (« 1 fois » → « 5 fois »).
  const uses = ocs.map((x) => x[0]?.Count ?? -1);
  if (!main.oc && uses[0] > 0 && varies(uses)) { main.oc = uses.map((n) => `× ${n}`); main.count = null; }
  // Nombre d'utilisations qui augmente avec le niveau (Append 5 « Skill Reload » : 1 fois, 2 au Nv 6-9, 3 au Nv 10).
  const lvUses = svals.map((v) => v?.Count ?? -1);
  if (main.count && lvUses.every((n) => n > 0) && varies(lvUses)) {
    const base = main.levels; // valeur constante (ex. 1 tour de recharge en moins) : seul le nombre change
    main.levels = lvUses.map((n, i) => (base?.[i] ? `${base[i]} × ${n}` : `× ${n}`));
    main.fixed = null;
    main.count = null;
  }
  const rows = [main];
  if (SPECIAL.has(f.funcType) && first.Correction) rows.push(row((v) => (v?.Correction ? `× ${num(v.Correction / 1000)}` : ''), { kind: 'special', label: '' }));
  return rows;
}

// Descriptions à trous : {{1:Value:m}} = valeur / 10, {{1:Value:y}} = valeur / 100 (niveau 1 – niveau max).
export function fillText(text, functions) {
  const svals = functions?.[0]?.svals || [];
  return String(text || '').replace(/\{\{\d+:(\w+):(\w)\}\}/g, (_, key, u) => {
    const at = (v) => (v?.[key] == null ? null : num(v[key] / ({ m: 10, y: 100 }[u] ?? 1)));
    const a = at(svals[0]); const b = at(svals.at(-1));
    return a == null ? '?' : a === b ? a : `${a} – ${b}`;
  }).replace(/\{\d+\}/g, '').replace(/\s*\[\]/g, '').replace(/\s+/g, ' ').trim();
}

const entry = (x, np = false) => ({
  name: x.name, icon: x.icon ?? null, text: fillText(x.detail, x.functions),
  effects: (x.functions || []).flatMap((f) => effectRows(f, { np })),
});
const skillEntry = (x) => ({ ...entry(x), cooldown: x.coolDown || [] });
const npEntry = (x) => ({
  ...entry(x, true), rank: x.rank || '', type: x.type || '', card: CARD[x.card] ?? null,
  hits: (x.functions || []).some(isDamage) ? x.npDistribution?.length || 0 : 0, // NP de soutien : pas de coups
});
const byPriority = (a, b) => (b.priority ?? 0) - (a.priority ?? 0);
const unique = (list, key) => { const seen = new Set(); return list.filter((x) => !seen.has(key(x)) && seen.add(key(x))); };
const sameText = (x) => [x.name, x.card, x.rank, x.detail].join('|');

// { skills: [{num, current, others}], nps: {current: [], others: []}, passives, appends }
export function buildKit(data) {
  const skills = [];
  for (const no of [...new Set((data.skills || []).map((x) => x.num))].sort((a, b) => a - b)) {
    const [cur, ...rest] = unique(data.skills.filter((x) => x.num === no).sort(byPriority), sameText);
    skills.push({ num: no, current: skillEntry(cur), others: rest.map(skillEntry) });
  }
  // num ≥ 90 : même NP joué avec une autre carte. strengthStatus 0 partout = NP différents selon l'ascension
  // (Mélusine), tous d'actualité ; sinon ce sont des améliorations, la plus prioritaire est l'actuelle.
  const all = unique([...(data.noblePhantasms || [])].sort(byPriority), sameText);
  const normal = all.filter((x) => x.num < 90 && !/^[?？]+$/.test(x.name)); // « ??? » : version du scénario
  const upgraded = normal.some((x) => x.strengthStatus > 0);
  const current = upgraded ? normal.slice(0, 1) : normal;
  return {
    skills,
    nps: { current: current.map(npEntry), others: all.filter((x) => !current.includes(x)).map(npEntry) },
    passives: (data.classPassive || []).map((x) => entry(x)),
    appends: [...(data.appendPassive || [])].sort((a, b) => a.num - b.num).map((x) => entry(x.skill)),
  };
}
