// ptcgp/js/ui/missions.mjs - onglet Missions : missions de collection (secrètes ou non) par extension, avec
// prérequis cochés d'après la collection et récompenses. Données : data/missions.json (Serebii, mis à jour par le script).
import { h } from './dom.mjs';
import { reqDone, missionProgress, missionKey, MISSION_STATUSES, statusMatches, toggleStatus, anyStatusMatches } from '../missions.mjs';
import { setMissionDone } from '../collection.mjs';

let cache = null;
const load = () => (cache ||= fetch('data/missions.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));

export async function render(view, ctx) {
  const { t, state } = ctx;
  const root = h('div', { class: 'missions-view' });
  view.append(root);
  const data = await load();
  if (!root.isConnected) return; // onglet changé pendant le chargement
  if (!data?.missions?.length) { root.append(h('p', { class: 'empty', text: t('missions.unavailable') })); return; }
  const prefs = (state.prefs.missions ||= { sets: [], statuses: [], query: '' });
  const cards = state.collection.cards;
  const cardName = (id) => { const c = state.byId.get(id); return c ? (state.lang === 'en' ? c.name.en : c.name.fr || c.name.en) : id; };
  const setName = (code) => { const s = state.setByCode.get(code); return s ? (state.lang === 'en' ? s.name.en : s.name.fr || s.name.en) : code; };
  const setByEnName = new Map(state.sets.map((s) => [s.name.en.toLowerCase().replace(/[^a-z0-9]/g, ''), s.code]));
  const rewardLabel = (r) => {
    if (r.card) return `${t('missions.rewardCard')} : ${cardName(r.card)}`;
    const raw = r.item ?? r.text;
    let m;
    if ((m = raw.match(/^Emblem Ticket \((.+)\)$/))) {
      const code = setByEnName.get(m[1].toLowerCase().replace(/[^a-z0-9]/g, ''));
      return `${t('missions.item.emblemTicket', { set: code ? setName(code) : m[1] })} × ${r.qty}`;
    }
    if ((m = raw.match(/^(.+) \(Icon\)$/))) return `${t('missions.icon')} : ${m[1]}`;
    if ((m = raw.match(/^(.+) Emblem$/))) return `${t('missions.emblem')} : ${m[1]}`;
    const key = { 'Wonder Hourglass': 'wonderHourglass', 'Pack Hourglass': 'packHourglass', 'Shop Ticket': 'shopTicket' }[raw];
    const label = key ? t(`missions.item.${key}`) : raw.replace(/ card$/, '');
    return r.qty ? `${label} × ${r.qty}` : label;
  };

  // Restes d'encodage de la source (« PokÃ© », « &star; »). À l'affichage seulement : le nom brut sert de clé.
  const missionName = (m) => m.name.replace(/Ã©|\\u00e9/g, 'é').replace(/&star;/g, '★');

  let all = [];
  const compute = () => { all = data.missions.map((m) => ({ m, p: missionProgress(m, cards, state.collection.missions || {}) })); };
  compute();
  const codes = [...new Set(data.missions.map((m) => m.set))];

  // prefs : { sets: [codes], statuses: [], query, openSets: { code: bool } } ; anciens « set » et « status » uniques repris.
  if (prefs.set && !prefs.sets) prefs.sets = [prefs.set];
  delete prefs.set;
  prefs.sets ||= [];
  prefs.statuses ||= prefs.status && prefs.status !== 'all' ? [prefs.status] : [];
  delete prefs.status;
  prefs.openSets ||= {};
  // « En cours » / « Terminées » : extensions ouvertes d'office. Celles repliées entre-temps ne sont retenues que
  // pour ce filtre, sans toucher aux choix faits dans « Toutes ».
  let statusOpen = {};
  const autoOpen = () => prefs.statuses.length > 0 && !prefs.statuses.includes('todo');
  const inSets = (m) => !prefs.sets.length || prefs.sets.includes(m.set);
  const isDone = (p) => p.status === 'done' || p.status === 'check';

  const query = h('input', { type: 'search', class: 'ctl-search', placeholder: t('missions.search'), value: prefs.query || '' });
  const statusBox = h('div', { class: 'segmented', role: 'group', 'aria-label': t('missions.statusLabel') });
  const list = h('div', { class: 'missions' });
  const summary = h('p', { class: 'grid-count' });
  const open = new Set(); // missions dépliées, gardées ouvertes quand on redessine

  const drawStatus = () => {
    const scope = all.filter(({ m }) => inSets(m));
    statusBox.replaceChildren(...MISSION_STATUSES.map((st) => {
      const n = scope.filter(({ p }) => statusMatches(st, p.status)).length;
      return h('button', {
        type: 'button', class: 'seg-btn', 'aria-pressed': String(st === 'all' ? !prefs.statuses.length : prefs.statuses.includes(st)),
        onclick: () => { prefs.statuses = toggleStatus(prefs.statuses, st); statusOpen = {}; syncReset(); ctx.savePrefs(); draw(); },
      }, h('span', { text: t(`missions.filter.${st}`) }), h('span', { class: 'seg-count', text: ` ${n}` }));
    }));
  };

  const draw = () => {
    drawStatus();
    const q = (prefs.query || '').trim().toLowerCase();
    const shown = all.filter(({ m, p }) => inSets(m) && anyStatusMatches(prefs.statuses, p.status)
      && (!q || m.name.toLowerCase().includes(q) || m.reqs.some((r) => (r.ids || []).some((id) => cardName(id).toLowerCase().includes(q)))));
    const scope = all.filter(({ m }) => inSets(m));
    summary.textContent = t('missions.summary', { shown: shown.length, done: scope.filter(({ p }) => isDone(p)).length, total: scope.length });
    list.replaceChildren();
    if (!shown.length) { list.append(h('p', { class: 'empty', text: t('missions.empty') })); return; }
    const filtering = !!q || prefs.sets.length > 0;
    for (const code of codes) {
      const group = shown.filter(({ m }) => m.set === code);
      if (!group.length) continue;
      const setAll = all.filter(({ m }) => m.set === code);
      const setDone = setAll.filter(({ p }) => isDone(p)).length;
      const pct = Math.round((100 * setDone) / setAll.length);
      const sec = h('details', { class: 'mission-group', open: autoOpen() ? statusOpen[code] ?? true : prefs.openSets[code] ?? (filtering || code === codes[0]) },
        h('summary', {},
          h('span', { class: 'mission-group-name' }, h('strong', { text: setName(code) }), h('span', { class: 'mission-group-code', text: code })),
          h('span', { class: 'mission-bar', style: `--p:${pct}%`, title: `${pct} %` }),
          h('span', { class: 'mission-group-count', text: `${setDone} / ${setAll.length}` })),
        // Aucune information : on le dit, plutôt que de laisser croire qu'il n'y en a pas.
        setAll.every(({ m }) => m.secret === undefined) ? h('p', { class: 'mission-secret-unknown', text: t('missions.secretUnknown') }) : null,
        h('div', { class: 'mission-list' }, group.map(({ m, p }) => missionCard(m, p))));
      // Au clic (et non sur « toggle », émis aussi à l'affichage d'un groupe déjà ouvert) : seul le choix du joueur compte.
      sec.firstChild.addEventListener('click', () => {
        if (autoOpen()) statusOpen[code] = !sec.open;
        else { prefs.openSets[code] = !sec.open; ctx.savePrefs(); }
      });
      list.append(sec);
    }
  };

  // Panneau « Filtres ⇅ » : un bouton par extension (sélection multiple), comme la liste des cartes.
  const panel = h('details', { class: 'filter-panel', open: prefs.panelOpen === true });
  panel.addEventListener('toggle', () => { prefs.panelOpen = panel.open; ctx.savePrefs(); });
  // Même présentation que la liste des cartes : code seul, ordre des extensions (A1 → …), nom en info-bulle.
  const chipCodes = state.sets.map((x) => x.code).filter((c) => codes.includes(c));
  const setChips = h('div', { class: 'chip-group chip-set' }, chipCodes.map((code) => {
    const btn = h('button', { type: 'button', class: 'chip-btn', title: setName(code), 'aria-pressed': String(prefs.sets.includes(code)) },
      h('span', { text: code }));
    btn.addEventListener('click', () => {
      prefs.sets = prefs.sets.includes(code) ? prefs.sets.filter((c) => c !== code) : [...prefs.sets, code];
      btn.setAttribute('aria-pressed', String(prefs.sets.includes(code)));
      syncReset(); ctx.savePrefs(); draw();
    });
    return btn;
  }));
  const reset = h('button', { type: 'button', class: 'reset', text: t('filter.reset'), onclick: () => {
    Object.assign(prefs, { sets: [], statuses: [], query: '' }); ctx.savePrefs(); ctx.rerender();
  } });
  const syncReset = () => { reset.hidden = !prefs.sets.length && !prefs.query && !prefs.statuses.length; };
  panel.append(h('summary', {}, h('span', { text: t('filter.title') }), h('span', { class: 'filter-arrows', 'aria-hidden': 'true', text: '⇅' })),
    h('p', { class: 'chip-legend', text: t('missions.set') }), setChips);

  // Prérequis : une carte = une pastille (✓ / ✗) ; plusieurs versions = pastille nom + numéros ; n parmi / quantité /
  // texte = ligne pleine largeur.
  const reqItem = (r) => {
    const ok = reqDone(r, cards);
    const state3 = ok === null ? 'unknown' : ok ? 'ok' : 'missing';
    const mark = h('span', { class: 'req-mark', text: ok === null ? '?' : ok ? '✓' : '✗' });
    const has = (id) => (cards[id] || 0) > 0;
    const idBtn = (id, label) => h('button', { type: 'button', class: `req-id${has(id) ? ' owned' : ''}`, title: `${cardName(id)} ${id}`, onclick: () => ctx.openDetail(id), text: label ?? id });
    if (r.kind === 'text') return h('li', { class: `req req-wide req-${state3}` }, mark, h('em', { text: r.text }));
    if (r.kind === 'qty') {
      const have = Math.max(0, ...r.ids.map((id) => cards[id] || 0));
      return h('li', { class: `req req-wide req-${state3}` }, mark, h('span', { text: `${r.qty} × ${cardName(r.ids[0])}` }), idBtn(r.ids[0]), h('span', { class: 'req-note', text: `${have} / ${r.qty}` }));
    }
    if (r.kind === 'count') {
      const n = r.ids.filter(has).length;
      return h('li', { class: `req req-wide req-${state3}` }, mark, h('span', { text: t('missions.countOf', { n: r.n, have: n }) }),
        h('span', { class: 'req-ids' }, r.ids.map((id) => idBtn(id, `${cardName(id)} ${id}`))));
    }
    const name = state.lang === 'en' && r.label ? r.label : cardName(r.ids[0]);
    if (r.ids.length === 1) {
      return h('li', { class: `req req-chip req-${state3}` },
        h('button', { type: 'button', class: 'req-chip-btn', title: r.ids[0], onclick: () => ctx.openDetail(r.ids[0]) }, mark, h('span', { text: name }), h('span', { class: 'req-note', text: r.ids[0] })));
    }
    return h('li', { class: `req req-chip req-${state3}`, title: t('missions.versions', { n: r.ids.length }).trim() },
      h('span', { class: 'req-chip-btn as-label' }, mark, h('span', { text: name })),
      h('span', { class: 'req-ids' }, r.ids.map((id) => idBtn(id))));
  };

  const missionCard = (m, p) => {
    const pct = p.total ? Math.round((100 * p.done) / p.total) : 0;
    const key = missionKey(m);
    const manual = h('label', { class: 'mission-manual' },
      h('input', { type: 'checkbox', checked: p.manual, onchange: (e) => {
        ctx.save(setMissionDone(ctx.state.collection, key, e.target.checked));
        open.add(key); compute(); draw();
      } }),
      h('span', { text: t('missions.manual') }));
    const det = h('details', { class: `mission mission-${p.status}`, open: open.has(key) },
      h('summary', {},
        h('span', { class: 'mission-name' },
          m.secret ? h('span', { class: 'badge mission-secret', title: t('missions.secretHelp'), text: `🔒 ${t('missions.secret')}` }) : null, missionName(m)),
        h('span', { class: 'mission-bar', style: `--p:${pct}%`, title: `${p.done} / ${p.total}` }),
        h('span', { class: 'mission-prog', text: `${p.done} / ${p.total}${p.unknown ? ' + ?' : ''}` }),
        h('span', { class: `badge mission-badge ${p.status}`, text: t(`missions.status.${p.status}`) + (p.manual ? ' ✎' : ''), title: p.manual ? t('missions.manualHelp') : null })),
      h('div', { class: 'mission-body' },
        h('ul', { class: 'reqs' }, m.reqs.map(reqItem)),
        m.rewards.length ? h('p', { class: 'rewards' }, h('strong', { text: `${t('missions.rewards')} : ` }), m.rewards.map(rewardLabel).join(' · ')) : null,
        manual));
    det.addEventListener('toggle', () => { if (det.open) open.add(key); else open.delete(key); });
    return det;
  };

  query.addEventListener('input', () => { prefs.query = query.value; syncReset(); ctx.savePrefs(); draw(); });
  syncReset();
  root.append(
    h('section', { class: 'controls' }, query, statusBox, reset, panel),
    h('p', { class: 'missions-help', text: t('missions.help') }),
    summary, list,
    h('p', { class: 'missions-source' }, h('span', { text: `${t('missions.source')} ` }),
      h('a', { href: data.source, target: '_blank', rel: 'noopener', text: 'Serebii' })),
  );
  draw();
}
