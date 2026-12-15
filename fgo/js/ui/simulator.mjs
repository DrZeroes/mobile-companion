// fgo/js/ui/simulator.mjs - sous-onglet Simulateur : invocations fictives sur une bannière à venir ou un lot de GSSR,
// et chances d'obtenir un servant avec un budget. Ne touche jamais à la collection.
import { h, portrait, formatDate, selectEl, numberInput, stars } from './dom.mjs';
import { svtChip } from './svt-chip.mjs';
import { loadGssr } from './gssr.mjs';
import { poolName, gssrKind } from '../gssr.mjs';
import {
  readGroups, standardGroups, newRun, runOne, runEleven, runGssr, runUntil, runBudget, budgetLeft, ownedBudget, SQ_ONE, SQ_TEN, rateOf, pullsFor, chance, PITY,
} from '../gacha.mjs';

let ratesP = null;
const loadRates = () => {
  if (!ratesP) ratesP = fetch('data/gacha-rates.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return ratesP;
};

// banners : bannières à venir déjà calculées ([{ id, naStart, servants:[{ s }] }]).
export function renderSimulator(root, ctx, bannersP) {
  const { t, state } = ctx;
  const prefs = state.prefs.sim;
  const box = h('div', { class: 'rows' }, h('p', { class: 'grid-count', text: t('banners.loading') }));
  root.append(box);

  Promise.all([bannersP, loadGssr(ctx).catch(() => null), loadRates()]).then(([banners, gssr, rates]) => {
    const lists = rates?.lists || [];
    const known = rates?.banners || {};
    const name = (id) => state.byId.get(String(id))?.name || `#${id}`;
    const ssrOf = (b) => b.servants.filter((x) => x.s.rarity === 5).map((x) => x.s.id);
    const opts = [
      ...(gssr || []).map((g) => ({ id: `g:${g.id}`, g, label: `GSSR · ${t(`gssr.${gssrKind(g)}`, { year: g.naStart.slice(0, 4) })}` })),
      ...banners.filter((b) => known[b.id] || ssrOf(b).length).map((b) => {
        const top = ssrOf(b);
        const who = (top.length ? top : b.servants.map((x) => x.s.id));
        return { id: `b:${b.id}`, b, label: `${formatDate(b.naStart, state.lang, { day: 'numeric', month: 'short', year: 'numeric' })} · ${who.slice(0, 3).map(name).join(', ')}${who.length > 3 ? ` +${who.length - 3}` : ''}` };
      }),
    ];
    if (!opts.length) { box.replaceChildren(h('p', { class: 'empty', text: t('banners.unavailable') })); return; }
    const cur = opts.find((o) => o.id === prefs.id) || opts.find((o) => o.b) || opts[0];
    const sourceId = cur.id.slice(2);
    const pools = known[sourceId]?.pools || null;
    const ssr = cur.b ? ssrOf(cur.b) : [];
    // Choix du lot : titre du GSSR, ou servants mis en avant ce jour-là.
    const topOf = (groups) => groups.filter((g) => g.svt && g.r === 5 && g.pu).flatMap((g) => g.ids);
    const choices = pools
      ? pools.map((p) => readGroups(p.groups, lists)).map((groups, i) => ({
        groups, label: cur.g ? poolName(pools[i].title, state.lang) : (topOf(groups).map(name).join(', ') || t('sim.pool', { n: i + 1 })),
      }))
      : ssr.map((id) => ({ groups: standardGroups(id, cur.b.servants.map((x) => x.s), state.servants, state.ces), label: name(id) }));
    const index = Math.min(Math.max(0, prefs.pool | 0), choices.length - 1);
    const groups = choices[index].groups;
    const top = topOf(groups);
    const targets = cur.g ? groups.filter((g) => g.svt && g.r === 5).flatMap((g) => g.ids) : top;
    const target = targets.includes(prefs.target) ? prefs.target : targets[0] ?? null;
    let run = newRun();

    const set = (patch) => { Object.assign(prefs, patch); ctx.savePrefs(); ctx.rerender(); };
    const pct = (x) => `${(x * 100).toLocaleString(state.lang, { maximumFractionDigits: x > 0.0995 ? 0 : 2 })} %`;
    const rng = Math.random;

    const card = (x, i) => {
      const extra = `sim-card r${x.r}${x.svt ? ' is-svt' : ''}${x.svt && x.id === target ? ' is-target' : ''}`;
      if (x.svt) {
        const el = svtChip(x.id, ctx, { cls: extra });
        el.append(...[h('span', { class: 'banner-svt-rar', text: stars(x.r) }), x.pity ? h('span', { class: 'badge', text: t('sim.pity') }) : null, x.n > 1 ? h('span', { class: 'sim-n', text: `×${x.n}` }) : null].filter(Boolean));
        return el;
      }
      const c = state.ceById.get(String(x.id));
      const label = c?.name || `CE #${x.id}`;
      return h('button', { type: 'button', class: `banner-svt ${extra}`, title: label, dataset: { i: String(i) }, onclick: () => c && ctx.openCeDetail(c.id) },
        portrait(c?.image, label, 'CE', 'thumb'), h('span', { class: 'banner-svt-name', text: label }), h('span', { class: 'banner-svt-rar', text: `CE ${stars(x.r)}` }),
        x.n > 1 ? h('span', { class: 'sim-n', text: `×${x.n}` }) : null);
    };

    // --- Budget et chances ---
    const oddsBox = h('div', { class: 'sim-odds' });
    function drawOdds() {
      if (target == null) { oddsBox.replaceChildren(h('p', { class: 'banner-name', text: t('sim.noTarget') })); return; }
      if (cur.g) {
        const part = 1 / targets.length;
        oddsBox.replaceChildren(h('p', {}, t('sim.gssrOdds', { name: name(target), p: pct(part), n: targets.length })));
        return;
      }
      const p = rateOf(groups, target);
      const pity = top.length === 1;
      const n = pullsFor(prefs.sq, prefs.tickets);
      oddsBox.replaceChildren(
        h('p', {}, t('sim.odds', { n, name: name(target) }), ' ', h('strong', { text: pct(chance(p, n, 1, pity)) })),
        h('ul', { class: 'sim-np' }, [1, 2, 3, 4, 5].map((k) => h('li', {}, h('span', { text: k === 1 ? 'NP1' : `NP${k}` }), h('b', { text: pct(chance(p, n, k, pity)) })))),
        h('p', { class: 'banner-name', text: `${t('sim.rate', { p: pct(p) })} ${pity ? t('sim.pityOn', { n: PITY, sq: (PITY / 11) * 30 }) : t('sim.pityOff')}` }));
    }
    const num = (n) => n.toLocaleString(state.lang);
    const own = ownedBudget(state.collection.items);
    const inputs = {};
    const setBudget = (patch) => {
      Object.assign(prefs, patch);
      for (const k of Object.keys(inputs)) inputs[k].value = prefs[k];
      ctx.savePrefs();
      drawOdds();
      drawRun();
    };
    const budget = h('section', { class: 'banner-card' }, h('h3', { text: t('sim.budget') }),
      cur.g ? null : h('div', { class: 'gssr-tools' },
        ...[['sq', 'sim.sq', 99999], ['tickets', 'sim.tickets', 9999]].map(([k, key, max]) => h('label', { class: 'ce-field' }, h('span', { text: t(key) }),
          inputs[k] = numberInput(prefs[k], { min: 0, max, label: t(key) }, (v) => setBudget({ [k]: Math.min(max, Math.max(0, Math.round(Number(v)) || 0)) })))),
        own.sq || own.tickets
          ? h('button', { type: 'button', class: 'lang sim-own', text: t('sim.useOwn'), onclick: () => setBudget({ sq: own.sq, tickets: own.tickets }) })
          : h('button', { type: 'button', class: 'lang', text: t('sim.fillOwn'), onclick: () => { state.prefs.resources.show = 'all'; ctx.savePrefs(); location.hash = '#/resources'; } })),
      cur.g || !(own.sq || own.tickets) ? null : h('p', { class: 'banner-name', text: t('sim.ownDetail', { sq: num(own.free), frag: num(own.fragments), conv: num(own.fromFragments), tickets: num(own.tickets) }) }),
      cur.g ? null : h('label', { class: 'toggle' },
        h('input', { type: 'checkbox', checked: prefs.limit !== false, onchange: (e) => setBudget({ limit: e.target.checked }) }),
        h('span', { text: t('sim.limit') })),
      oddsBox);

    // --- Tirages ---
    const lastBox = h('div', { class: 'banner-svts sim-last' });
    const sumBox = h('div');
    const leftBox = h('p', { class: 'sim-left' });
    const limited = () => !cur.g && prefs.limit !== false;
    const canPay = []; // [bouton, condition sur le budget restant]
    function drawRun() {
      const left = limited() ? budgetLeft(run, prefs) : null;
      for (const [el, ok] of canPay) el.disabled = !!left && !ok(left);
      leftBox.hidden = !left;
      if (left) leftBox.replaceChildren(h('strong', { text: t('sim.left', { sq: num(left.sq), tickets: num(left.tickets) }) }), left.sq < SQ_ONE && !left.tickets ? ` · ${t('sim.empty')}` : '');
      lastBox.replaceChildren(...run.last.map(card));
      if (!run.pulls) { sumBox.replaceChildren(h('p', { class: 'banner-name', text: t('sim.start') })); return; }
      const got = Object.values(run.got);
      const best = got.filter((x) => x.svt && x.r >= 4 || x.r === 5).sort((a, b) => Number(b.svt) - Number(a.svt) || b.r - a.r || b.n - a.n);
      const count = (f) => got.filter(f).reduce((s, x) => s + x.n, 0);
      const n = target == null ? 0 : run.got[`s${target}`]?.n || 0;
      sumBox.replaceChildren(...[
        h('p', {}, h('strong', { text: t(cur.g ? 'sim.totalPaid' : run.tickets ? 'sim.totalTickets' : 'sim.total', { pulls: run.pulls, sq: num(run.sq), tickets: num(run.tickets) }) }),
          ` · ${t('sim.counts', { a: count((x) => x.svt && x.r === 5), b: count((x) => x.svt && x.r === 4), c: count((x) => !x.svt && x.r === 5) })}`),
        target == null ? null : h('p', { text: n ? t('sim.gotIt', { name: name(target), n }) : t('sim.notYet', { name: name(target) }) }),
        best.length ? h('h3', { text: t('sim.best') }) : null,
        best.length ? h('div', { class: 'banner-svts' }, best.map(card)) : null,
      ].filter(Boolean));
    }
    const go = (text, fn, cls = 'lang', ok = null) => {
      const el = h('button', { type: 'button', class: cls, text, onclick: () => { run = fn(run); drawRun(); } });
      if (ok) canPay.push([el, ok]);
      return el;
    };
    const any = (left) => left.tickets > 0 || left.sq >= SQ_ONE;
    const buttons = h('div', { class: 'gssr-tools' },
      cur.g
        ? go(t('sim.gssr'), () => runGssr(newRun(), groups, rng, groups.some((g) => g.svt && g.r === 4)), 'duel-choose')
        : [
          go(t('sim.eleven'), (r) => runEleven(r, groups, rng), 'duel-choose', (left) => left.sq >= SQ_TEN),
          go(t('sim.one'), (r) => runOne(r, groups, rng), 'lang', (left) => left.sq >= SQ_ONE),
          go(t('sim.ticket'), (r) => runOne(r, groups, rng, true), 'lang', (left) => left.tickets > 0),
          target == null ? null : go(t('sim.until', { name: name(target) }), (r) => (limited() ? runBudget(r, prefs, groups, rng, target) : runUntil(r, groups, rng, target)), 'lang', any),
          go(t('sim.spend'), (r) => runBudget(r, prefs, groups, rng), 'lang', any),
        ],
      go(t('sim.reset'), () => newRun()));

    const field = (key, el) => h('label', { class: 'field sim-field' }, h('span', { text: t(key) }), el);
    box.replaceChildren(
      h('p', { class: 'banner-name', text: t('sim.intro') }),
      h('div', { class: 'sim-choices' },
        field('sim.banner', selectEl(opts.map((o) => ({ value: o.id, label: o.label })), cur.id, (v) => set({ id: v, pool: 0, target: null }))),
        choices.length > 1 ? field(cur.g || pools ? 'sim.lot' : 'sim.featured', selectEl(choices.map((c, i) => ({ value: String(i), label: c.label })), String(index), (v) => set({ pool: Number(v), target: null }))) : '',
        targets.length > 1 ? field('sim.target', selectEl(targets.map((id) => ({ value: String(id), label: name(id) })), String(target), (v) => set({ target: Number(v) }))) : ''),
      pools ? '' : h('p', { class: 'sim-warn', text: t('sim.standard') }),
      budget,
      h('section', { class: 'banner-card' }, h('h3', { text: t('sim.pulls') }), leftBox, buttons, lastBox, sumBox));
    drawOdds();
    drawRun();
  }).catch((err) => { console.error(err); box.replaceChildren(h('p', { class: 'empty', text: t('banners.unavailable') })); });
}
