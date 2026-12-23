// fgo/js/ai-export.mjs - export « pour IA » : texte Markdown lisible (noms, classes, rareté, NP, skills, CE + effets),
// à coller dans Gemini / ChatGPT / Claude pour demander une compo. En anglais : noms officiels NA, mieux compris des IA.
// Pur, sans DOM.
import { bonuses, classScoreCosts } from './class-score.mjs';
import { projectCost, sumCosts, itemList, otherItems, embersNeeded } from './projects.mjs';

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

const TIER = { high: 'S', a: 'A', b: 'B', c: 'C', normal: 'unranked' };
const TIER_ORDER = ['high', 'a', 'b', 'c', 'normal'];
const servantLine = (s) => `${s.name} (${CLASS[s.classGroup] || cap(s.classGroup)} ${s.rarity}★)`;

// Pour les questions « quoi invoquer / quoi farmer » : wishlist, projets, ce qui manque, stock, bannières à venir.
export function planSections(collection, servants, { classBoards = [], mats = null, upcoming = [], today = '' } = {}) {
  const out = [];
  const byId = new Map(servants.map((s) => [String(s.id), s]));
  const owned = collection.servants || {};

  const wanted = Object.entries(collection.wanted || {}).map(([id, w]) => ({ s: byId.get(id), w, id })).filter((x) => x.s)
    .sort((a, b) => TIER_ORDER.indexOf(a.w.priority) - TIER_ORDER.indexOf(b.w.priority) || (a.w.order ?? 1e9) - (b.w.order ?? 1e9) || b.s.rarity - a.s.rarity);
  if (wanted.length) {
    out.push('', `## Wishlist (${wanted.length})`, '', 'Servants I want to summon, by priority tier (S = most wanted). Owned = already in my account (I want more copies).', '',
      row(['Servant', 'Class', '★', 'Tier', 'Owned', 'Note']), row(['---', '---', '---', '---', '---', '---']));
    for (const { s, w, id } of wanted) out.push(row([s.name, CLASS[s.classGroup] || cap(s.classGroup), s.rarity, TIER[w.priority] || w.priority, owned[id] ? `yes (NP${owned[id].npLevel ?? 1})` : 'no', w.note || '']));
  }

  const projects = Object.entries(collection.projects || {}).map(([id, p]) => ({ s: byId.get(id), p, u: owned[id] || {}, id })).filter((x) => x.s);
  if (projects.length) {
    out.push('', `## Upgrade goals (${projects.length})`, '', 'Servants I am raising: current state → goal (level, skills S1/S2/S3, appends A1-A5).', '',
      row(['Servant', 'Now', 'Goal']), row(['---', '---', '---']));
    const fmtState = (o) => `Lv${o.level ?? 1}, ${o.skill1 ?? 1}/${o.skill2 ?? 1}/${o.skill3 ?? 1}, A ${[1, 2, 3, 4, 5].map((i) => o[`append${i}`] ?? 0).join('/')}`;
    for (const { s, p, u } of projects) out.push(row([servantLine(s), fmtState(u), fmtState({ ...p, level: Math.max(p.level, u.level ?? 1) })]));
  }

  if (mats) {
    const costs = projects.map(({ s, p, u }) => projectCost(mats, s, u, p));
    const sum = sumCosts([...costs, ...classScoreCosts(collection, classBoards)]);
    const have = collection.items || {};
    const names = new Map(otherItems().map((x) => [x.id, x.name]));
    const rows = [
      ['QP', sum.qp, have.qp || 0],
      ['Gold Ember (5★, same class)', embersNeeded(sum.exp, have.embers4 || 0), have.embers || 0],
      ['Holy Grail', sum.grails, have.grails || 0],
      ...itemList(mats, sum.items).map((x) => [names.get(x.id) || x.name, x.n, have[x.id] || 0]),
    ].filter(([, need, h]) => need > h);
    if (rows.length) {
      out.push('', `## Materials still missing (${rows.length})`, '', 'For all my upgrade goals and targeted Class Score squares, after what I already have. Use it to tell me what to farm.', '',
        row(['Material', 'Needed', 'Have', 'Missing']), row(['---', '---', '---', '---']));
      for (const [name, need, h] of rows) out.push(row([name, need, h, need - h]));
    }
    const stock = Object.entries(have).filter(([, n]) => n > 0).map(([id, n]) => [
      id === 'qp' ? 'QP' : id === 'embers' ? 'Gold Ember (5★)' : id === 'embers4' ? 'Silver Ember (4★)' : id === 'grails' ? 'Holy Grail' : (names.get(id) || mats.items?.[id]?.[0] || id), n]);
    if (stock.length) {
      out.push('', `## Inventory (${stock.length})`, '', row(['Item', 'Have']), row(['---', '---']));
      for (const [name, n] of stock) out.push(row([name, n]));
    }
  }

  const soon = upcoming.slice(0, 20);
  if (soon.length) {
    out.push('', `## Upcoming NA banners (estimated, next ${soon.length})`, '',
      'Estimated from the JP calendar (JP date + NA delay, adjusted to the wiki\'s NA event calendar). Dates are approximate.', '',
      row(['Start ≈', 'End ≈', 'Event', 'Featured servants']), row(['---', '---', '---', '---']));
    for (const b of soon) {
      const feat = b.servants.map((x) => `${x.s.name} ${x.s.rarity}★${x.owned ? ' (owned)' : x.wanted ? ' (on my wishlist)' : ''}${x.debut ? ' NEW' : ''}`).join(', ');
      out.push(row([b.naStart, b.naEnd, b.event?.name || '', feat]));
    }
  }
  return out;
}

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
export function toAiMarkdown(collection, servants, ces, { details = {}, mysticCodes = [], commandCodes = [], classBoards = [], mats = null, upcoming = [], today = new Date().toISOString().slice(0, 10) } = {}) {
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
  out.push(...planSections(collection, servants, { classBoards, mats, upcoming, today }));
  return `${out.join('\n')}\n`;
}
