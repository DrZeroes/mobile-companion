// fgo/scripts/lib/class-boards.mjs - plateaux Class Score depuis l'export Atlas Academy NA nice_class_board.
// Pur : l'export est passé en argument. Ne garde que l'utile (position, liens, effet, coût).
export const CB_EXPORT = 'NA/nice_class_board.json';

// Type d'effet, pour les conseils et les totaux (ordre : le premier qui correspond).
const KINDS = [[/NP Strength/i, 'np'], [/Critical Strength/i, 'crit'], [/Card Strength/i, 'card'], [/Star Drop/i, 'star'], [/Extra Attack/i, 'extra']];
const percent = (text) => {
  const m = /by (\d+(?:\.\d+)?)%/i.exec(text || '');
  return m ? Number(m[1]) : null;
};

export function squareEffect(sq) {
  const cs = sq.targetCommandSpell;
  if (cs) return { kind: 'spell', name: cs.name, detail: cs.detail || '', value: null };
  const s = sq.targetSkill;
  if (!s) return null;
  const detail = s.detail || s.unmodifiedDetail || '';
  const kind = (KINDS.find(([re]) => re.test(s.name)) || [null, 'other'])[1];
  return { kind, name: s.name, detail, value: percent(detail) };
}

// → { boards, items } ; items = { id: [nom, icône] } des matériaux demandés (hors QP).
export function buildClassBoards(raw) {
  const items = {};
  const boards = (raw || []).filter((b) => b.id < 10000 && Array.isArray(b.squares)).map((b) => ({
    id: b.id,
    name: b.name,
    classes: (b.classes || []).map((c) => c?.className).filter(Boolean),
    squares: b.squares.map((sq) => {
      let qp = 0;
      const mats = [];
      for (const { item, amount } of sq.items || []) {
        if (item.id === 1) qp += amount;
        else {
          mats.push([item.id, amount]);
          items[item.id] = [item.name, item.icon];
        }
      }
      const out = { id: sq.id, x: sq.posX, y: sq.posY };
      if (sq.icon) out.icon = sq.icon;
      if (sq.flags?.includes('start')) out.start = true;
      const effect = squareEffect(sq);
      if (effect) out.effect = effect;
      if (qp || mats.length) out.cost = [qp, mats];
      return out;
    }),
    lines: (b.lines || []).map((l) => [l.prevSquareId, l.nextSquareId]).filter(([a, c]) => a !== c),
  })).sort((a, b) => a.id - b.id);
  return { boards, items };
}
