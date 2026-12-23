// fgo/js/ui/class-score.mjs - onglet Class Score : plateau par classe, cases débloquées / visées, coût, conseils.
import { h } from './dom.mjs';
import { loadMats, fmt, fmtQp, MAIN_ICONS } from './projects.mjs';
import { pathTo, unlockWithPath, relock, targetPathIds, boardCost, bonuses, advice, isFree } from '../class-score.mjs';
import { setClassScore, spendItems } from '../collection.mjs';
import { otherItems } from '../projects.mjs';

let boardsP = null;
export function loadBoards() {
  if (!boardsP) {
    boardsP = fetch('data/class-boards.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    boardsP.catch(() => { boardsP = null; });
  }
  return boardsP;
}

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
  for (const c of children.flat()) if (c) el.append(c);
  return el;
};
const R = 34;

// Résumé lisible : progression, tableau cartes / critiques par couleur, puis les autres bonus.
const pct = (x) => h('span', { class: `cs-pct${x.value >= x.max ? ' is-max' : ''}`, title: `max +${x.max} %` }, `+${x.value} %`, h('small', { text: ` / ${x.max}` }));
function summaryView(r, t) {
  const find = (kind, color) => r.list.find((x) => x.kind === kind && x.color === color);
  const COLORS = ['buster', 'arts', 'quick'];
  const row = (kind) => {
    const all = find(kind, null);
    if (!COLORS.some((c) => find(kind, c)) && !all) return null;
    return h('tr', {}, h('th', { scope: 'row', text: t(`cs.kind.${kind}`) }),
      COLORS.map((c) => h('td', {}, find(kind, c) ? pct(find(kind, c)) : '')), h('td', {}, all ? pct(all) : ''));
  };
  const table = h('table', { class: 'cs-table' },
    h('thead', {}, h('tr', {}, h('th', {}), COLORS.map((c) => h('th', { class: `cs-${c}`, text: t(`cs.color.${c}`) })), h('th', { text: t('cs.color.all') }))),
    h('tbody', {}, row('card'), row('crit')));
  const others = r.list.filter((x) => !['card', 'crit'].includes(x.kind) || (x.kind === 'card' && !x.color));
  return h('div', { class: 'cs-summary' },
    h('p', { class: 'cs-progress' },
      h('strong', { text: t('cs.progress', { done: r.done, total: r.total }) }),
      h('progress', { max: r.total, value: r.done }),
      h('span', { text: t('cs.spells', { n: r.spells, total: r.spellTotal }) })),
    table,
    h('div', { class: 'cs-chips' }, others.map((x) => h('span', { class: 'cs-chip' }, `${t(`cs.kind.${x.kind}`)} `, pct(x)))));
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.classScore || (state.prefs.classScore = { board: 1 });
  const body = h('div', { class: 'cs' }, h('p', { class: 'empty', text: t('cs.loading') }));
  root.append(h('p', { class: 'grid-count resources-help', text: t('cs.help') }), body);

  Promise.all([loadBoards(), loadMats().catch(() => ({ items: {} }))]).then(([cb, mats]) => {
    const others = new Map(otherItems().map((x) => [x.id, x]));
    const itemInfo = (id) => {
      const k = String(id);
      const m = mats.items?.[k];
      if (m) return { name: m[0], icon: m[1] };
      const o = others.get(k);
      if (o) return { name: o.name, icon: o.icon };
      const c = cb.items?.[k];
      return { name: c?.[0] ?? k, icon: c?.[1] ?? null };
    };
    let selected = null;
    let showAdvice = false;

    const draw = () => {
      const board = cb.boards.find((b) => b.id === prefs.board) || cb.boards[0];
      const score = () => state.collection.classScore?.[board.id] || { unlocked: [], target: [] };
      const { unlocked, target } = score();
      const done = new Set(unlocked);
      const aimed = new Set(target);
      const byId = new Map(board.squares.map((s) => [s.id, s]));
      const save = (next) => { ctx.save(setClassScore(state.collection, board.id, next)); draw(); };

      const costView = (cost) => h('span', { class: 'cs-cost' },
        cost.qp ? h('span', { class: 'cs-item' }, h('img', { src: MAIN_ICONS.qp, alt: '' }), fmtQp(cost.qp)) : null,
        Object.entries(cost.items).map(([id, n]) => {
          const it = itemInfo(id);
          const have = state.collection.items?.[id] || 0;
          return h('span', { class: `cs-item${have < n ? ' is-short' : ''}`, title: `${it.name} : ${t('cs.have', { n: fmt(have) })}` },
            it.icon ? h('img', { src: it.icon, alt: it.name, loading: 'lazy' }) : `${it.name} `, `×${fmt(n)}`,
            have < n ? h('button', { type: 'button', class: 'stock-farm', text: '📍', title: t('farm.open', { name: it.name }), onclick: () => ctx.openFarmDetail(id) }) : null);
        }));

      // Boutons des plateaux.
      const tabs = h('div', { class: 'segmented cs-boards', role: 'group' }, cb.boards.map((b) => {
        const r = bonuses(b, state.collection.classScore?.[b.id]?.unlocked || []);
        return h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(b.id === board.id), text: `${b.name} ${r.done}/${r.total}`,
          onclick: () => { prefs.board = b.id; ctx.savePrefs(); selected = null; draw(); } });
      }));

      // Résumé.
      const r = bonuses(board, unlocked);
      const summary = summaryView(r, t);

      // Plateau.
      const xs = board.squares.map((s) => s.x);
      // Atlas compte y vers le haut, le SVG vers le bas : on retourne l'axe pour coller au jeu.
      const Y = (s) => -s.y;
      const ys = board.squares.map(Y);
      const pad = R + 6;
      const vb = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad];
      // Atteint : débloqué, ou point de liaison (gratuit) au bout d'une case atteinte.
      const reached = new Set(done);
      for (let grew = true; grew;) {
        grew = false;
        for (const [a, b] of board.lines) if (reached.has(a) && !reached.has(b) && isFree(byId.get(b))) { reached.add(b); grew = true; }
      }
      // Débloquable : il ne manque qu'une case payante (les points de liaison ne comptent pas).
      const open = new Set(board.squares.filter((s) => !done.has(s.id) && !isFree(s)
        && pathTo(board, unlocked, s.id)?.filter((id) => !isFree(byId.get(id))).length === 1).map((s) => s.id));
      const lines = board.lines.map(([a, b]) => {
        const A = byId.get(a);
        const B = byId.get(b);
        if (!A || !B) return null;
        const st = reached.has(a) && reached.has(b) ? ' is-done' : reached.has(a) && (open.has(b) || isFree(B)) ? ' is-open' : '';
        return svg('line', { x1: A.x, y1: Y(A), x2: B.x, y2: Y(B), class: `cs-line${st}` });
      });
      const nodes = board.squares.map((s) => {
        if (isFree(s)) return svg('circle', { cx: s.x, cy: Y(s), r: 6, class: `cs-free${reached.has(s.id) ? ' is-done' : ''}` });
        const st = done.has(s.id) ? 'is-done' : aimed.has(s.id) ? 'is-target' : open.has(s.id) || (s.start && !done.has(s.id)) ? 'is-open' : 'is-locked';
        const g = svg('g', { class: `cs-node ${st}${selected === s.id ? ' is-selected' : ''}`, tabindex: 0, role: 'button', 'aria-label': s.effect?.detail || s.effect?.name || String(s.id) },
          svg('circle', { cx: s.x, cy: Y(s), r: R }),
          s.icon ? svg('image', { href: s.icon, x: s.x - R * 0.75, y: Y(s) - R * 0.75, width: R * 1.5, height: R * 1.5 }) : null,
          svg('title', {}, document.createTextNode(s.effect?.detail || s.effect?.name || '')));
        const pick = () => { selected = s.id; draw(); };
        g.addEventListener('click', pick);
        g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        return g;
      });
      // La lune du jeu, entre les deux cases de départ.
      const starts = board.squares.filter((q) => q.start);
      const moon = starts.length === 2 ? svg('circle', { class: 'cs-moon', cx: (starts[0].x + starts[1].x) / 2, cy: (Y(starts[0]) + Y(starts[1])) / 2,
        r: Math.hypot(starts[0].x - starts[1].x, Y(starts[0]) - Y(starts[1])) * 0.3 }) : null;
      const plate = svg('svg', { class: 'cs-board', viewBox: vb.join(' '), role: 'img', 'aria-label': board.name }, moon, lines, nodes);

      // Case choisie.
      let panel = null;
      const s = byId.get(selected);
      if (s && !isFree(s)) {
        const path = pathTo(board, unlocked, s.id);
        const cost = path ? boardCost(board, path) : null;
        // spend = false : déjà fait dans le jeu, stock déjà à jour (rattrapage) : on coche seulement.
        const unlock = (spend) => {
          const res = unlockWithPath(board, unlocked, s.id);
          if (!res) return;
          if (!spend) { save({ unlocked: res.unlocked, target }); return; }
          const c = boardCost(board, res.added);
          const lines = [c.qp ? `QP ${fmtQp(c.qp)}` : null, ...Object.entries(c.items).map(([id, n]) => `${itemInfo(id).name} ×${fmt(n)}`)].filter(Boolean);
          if (!window.confirm(t('cs.confirmUnlock', { n: res.added.filter((id) => !isFree(byId.get(id))).length, cost: lines.join('\n') || '-' }))) return;
          ctx.save(spendItems(state.collection, c));
          save({ unlocked: res.unlocked, target });
        };
        panel = h('section', { class: 'cs-panel' },
          h('h3', { text: s.effect?.name || `#${s.id}` }),
          s.effect?.detail ? h('p', { text: s.effect.detail }) : null,
          done.has(s.id)
            ? h('p', { class: 'cs-state', text: t('cs.unlocked') })
            : path ? h('p', {}, t('cs.pathCost', { n: path.filter((id) => !isFree(byId.get(id))).length }), ' ', costView(cost)) : h('p', { text: t('cs.unreachable') }),
          h('div', { class: 'cs-actions' },
            !done.has(s.id) && path ? h('button', { type: 'button', class: 'lang', text: t('cs.unlock'), title: t('cs.unlockHelp'), onclick: () => unlock(true) }) : null,
            !done.has(s.id) && path ? h('button', { type: 'button', class: 'lang', text: t('cs.already'), title: t('cs.alreadyHelp'), onclick: () => unlock(false) }) : null,
            !done.has(s.id) ? h('button', { type: 'button', class: 'lang', text: t(aimed.has(s.id) ? 'cs.untarget' : 'cs.target'),
              onclick: () => save({ unlocked, target: aimed.has(s.id) ? target.filter((x) => x !== s.id) : [...target, s.id] }) }) : null,
            done.has(s.id) ? h('button', { type: 'button', class: 'lang', text: t('cs.relock'), onclick: () => save({ unlocked: relock(board, unlocked, s.id), target }) }) : null));
      }

      // Cases visées.
      const aimedCost = target.length ? boardCost(board, targetPathIds(board, unlocked, target)) : null;
      const aimedLine = aimedCost ? h('p', { class: 'cs-aimed' }, t('cs.aimed', { n: target.length }), ' ', costView(aimedCost)) : null;

      // Conseils.
      const adviceBtn = h('button', { type: 'button', class: 'lang', 'aria-expanded': String(showAdvice), text: t('cs.advice'), onclick: () => { showAdvice = !showAdvice; draw(); } });
      const adviceList = showAdvice ? h('ol', { class: 'cs-advice' }, advice(board, unlocked, state.collection.items || {}).map((a) => h('li', {},
        h('strong', { text: a.square.effect.detail || a.square.effect.name }), ' ',
        h('span', { class: 'cs-steps', text: t('cs.steps', { n: a.path.filter((id) => !isFree(byId.get(id))).length }) }), ' ',
        costView(a.cost), ' ',
        a.ready ? null : h('em', { text: t('cs.short') }), ' ',
        h('button', { type: 'button', class: 'lang', text: t('cs.show'), onclick: () => { selected = a.id; draw(); } }),
        aimed.has(a.id) ? null : h('button', { type: 'button', class: 'lang', text: t('cs.target'), onclick: () => save({ unlocked, target: [...target, a.id] }) })))) : null;

      // replaceChildren écrirait « null » en texte : on retire les blocs absents.
      body.replaceChildren(...[tabs, summary, h('div', { class: 'cs-layout' }, plate, panel), aimedLine, h('div', { class: 'cs-actions' }, adviceBtn), adviceList].filter(Boolean));
    };
    draw();
  }, () => body.replaceChildren(h('p', { class: 'empty', text: t('cs.error') })));
}
