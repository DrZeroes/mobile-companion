// fgo/js/ai-export.mjs - export « pour IA » : texte Markdown lisible (noms, classes, rareté, NP, skills, CE + effets),
// à coller dans Gemini / ChatGPT / Claude pour demander une compo. En anglais : noms officiels NA, mieux compris des IA.
// Pur, sans DOM.
import { bonuses } from './class-score.mjs';

const CLASS = {
  saber: 'Saber', archer: 'Archer', lancer: 'Lancer', rider: 'Rider', caster: 'Caster', assassin: 'Assassin',
  berserker: 'Berserker', shielder: 'Shielder', ruler: 'Ruler', avenger: 'Avenger', alterEgo: 'Alter Ego',
  moonCancer: 'Moon Cancer', foreigner: 'Foreigner', pretender: 'Pretender', beast: 'Beast',
};
const TARGET = { st: 'single-target', aoe: 'AoE', support: 'support' };
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '?');
const deckStr = (deck) => (deck || []).map((c) => c[0].toUpperCase()).join('');
const cell = (v) => String(v ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const row = (cells) => `| ${cells.map(cell).join(' | ')} |`;

// Renforcements de cartes : « B+100, A+20 » (lettre de la carte du deck), « - » si aucun.
const cardBoosts = (s, u) => [1, 2, 3, 4, 5].map((i) => [(s.deck?.[i - 1] || '?')[0].toUpperCase(), u[`card${i}`] || 0])
  .filter(([, n]) => n > 0).map(([c, n]) => `${c}+${n}`).join(', ') || '-';

export function servantRows(collection, servants) {
  const byId = new Map(servants.map((s) => [String(s.id), s]));
  return Object.entries(collection.servants || {})
    .map(([id, u]) => ({ s: byId.get(id), u, id }))
    .filter((x) => x.s)
    .sort((a, b) => b.s.rarity - a.s.rarity || (CLASS[a.s.classGroup] || '').localeCompare(CLASS[b.s.classGroup] || '') || a.s.name.localeCompare(b.s.name));
}

export function ceRows(collection, ces) {
  const byId = new Map(ces.map((c) => [String(c.id), c]));
  return Object.entries(collection.ces || {})
    .map(([id, u]) => ({ c: byId.get(id), u, id }))
    .filter((x) => x.c)
    .sort((a, b) => (b.u.lb ?? 0) - (a.u.lb ?? 0) || b.c.rarity - a.c.rarity || a.c.id - b.c.id);
}

// details : { [ceId]: { text: { base: [], mlb: [] } } } (ce-details.json), facultatif.
// mysticCodes : liste de mystic-codes.json, facultative (section omise sans elle).
export function toAiMarkdown(collection, servants, ces, { details = {}, mysticCodes = [], commandCodes = [], classBoards = [], today = new Date().toISOString().slice(0, 10) } = {}) {
  const sv = servantRows(collection, servants);
  const ce = ceRows(collection, ces);
  const out = [
    `# My Fate/Grand Order account (NA server) — ${today}`,
    '',
    'Exported from my collection tracker. Use it to suggest team compositions for quests: only use the Servants and Craft Essences listed below (plus a friend support, which you can name).',
    '',
    'Columns: NP = Noble Phantasm level (NP1-NP5). Skills = active skill levels S1/S2/S3 (max 10). Appends = append skill levels A1-A5 (0 = locked; A2 = NP charge at battle start: Lv10 = 20%). Lv = Servant level. Deck = command cards (Q/A/B). (GRAND) = my Grand Servant for that class. Fou = ATK/HP Fou (max 2000/2000 with gold Fou). Card boosts = command card enhancements (Card Strength, by card of the deck; - = none).',
    '',
    `## Servants (${sv.length})`,
    '',
    row(['Servant', 'Class', '★', 'NP card', 'NP type', 'Deck', 'NP', 'Lv', 'Skills', 'Appends', 'Bond', 'Fou', 'Card boosts', 'Atlas id']),
    row(['---', '---', '---', '---', '---', '---', '---', '---', '---', '---', '---', '---', '---', '---']),
  ];
  for (const { s, u, id } of sv) {
    out.push(row([
      collection.grands?.[s.classGroup] === id ? `${s.name} (GRAND)` : s.name, CLASS[s.classGroup] || cap(s.classGroup), s.rarity, cap(s.npCard), TARGET[s.npTarget] || s.npTarget || '?',
      deckStr(s.deck), `NP${u.npLevel ?? 1}`, u.level ?? 1,
      `${u.skill1 ?? 1}/${u.skill2 ?? 1}/${u.skill3 ?? 1}`,
      [1, 2, 3, 4, 5].map((i) => u[`append${i}`] ?? 0).join('/'), u.bond ?? 0,
      `${u.atkFou ?? 0}/${u.hpFou ?? 0}`, cardBoosts(s, u), id,
    ]));
  }
  out.push('', `## Craft Essences (${ce.length})`, '',
    'LB = limit break (MLB = max limit break, uses the stronger effect). Effect shown is the one matching my limit break when known.', '',
    row(['Craft Essence', '★', 'LB', 'Lv', 'Copies', 'Effect', 'No.']),
    row(['---', '---', '---', '---', '---', '---', '---']));
  for (const { c, u, id } of ce) {
    const lb = u.lb ?? (u.mlb ? 4 : 0);
    const text = details[id]?.text;
    const lines = text ? (lb === 4 && text.mlb?.length ? text.mlb : text.base) : null;
    const effect = lines?.length ? lines.join('; ') : (c.effects || []).join(', ');
    out.push(row([c.name, c.rarity, lb === 4 ? 'MLB' : `LB${lb}`, u.level ?? '', u.copies ?? 1, effect, id]));
  }
  const mcs = mysticCodes.filter((m) => collection.mysticCodes?.[String(m.id)]);
  if (mcs.length) {
    out.push('', `## Mystic Codes (${mcs.length})`, '', row(['Mystic Code', 'Lv', 'Skills']), row(['---', '---', '---']));
    for (const m of mcs) out.push(row([m.name, collection.mysticCodes[String(m.id)].level, m.skills.map((s) => (s.detail ? `${s.name}: ${s.detail}` : s.name)).join('; ')]));
  }
  const ccs = commandCodes.filter((c) => collection.commandCodes?.[String(c.id)]);
  if (ccs.length) {
    out.push('', `## Command Codes (${ccs.length})`, '', row(['Command Code', '★', 'Copies', 'Effect']), row(['---', '---', '---', '---']));
    for (const c of ccs) out.push(row([c.name, c.rarity, collection.commandCodes[String(c.id)], c.detail || (c.fx || []).map((f) => f.buff).filter(Boolean).join(', ')]));
  }
  const started = classBoards.filter((b) => collection.classScore?.[String(b.id)]?.unlocked?.length);
  if (started.length) {
    out.push('', `## Class Score (${started.length})`, '', row(['Board', 'Classes', 'Squares', 'Bonuses', 'Command spells']), row(['---', '---', '---', '---', '---']));
    for (const b of started) {
      const r = bonuses(b, collection.classScore[String(b.id)].unlocked);
      out.push(row([b.name, b.classes.map((c) => CLASS[c] || cap(c)).join(', '), `${r.done}/${r.total}`,
        r.list.filter((x) => x.value).map((x) => `${x.label} +${x.value}%`).join(', ') || '-', `${r.spells}/${r.spellTotal} upgraded`]));
    }
    out.push('', "Class Score bonuses apply to every servant of the board's classes (and command spell upgrades to every battle).");
  }
  return `${out.join('\n')}\n`;
}
