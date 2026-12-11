// ptcgp/js/ui/missions.mjs - onglet Missions : missions de collection (secrètes ou non) par extension, avec
// prérequis cochés d'après la collection et récompenses. Données : data/missions.json (Serebii, mis à jour par le script).
import { h, selectEl } from './dom.mjs';
import { reqDone, missionProgress, missionKey, MISSION_STATUSES, statusMatches } from '../missions.mjs';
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
  const prefs = (state.prefs.missions ||= { set: '', status: 'all', query: '' });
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

  let all = [];
  const compute = () => { all = data.missions.map((m) => ({ m, p: missionProgress(m, cards, state.collection.missions || {}) })); };
  compute();
  const codes = [...new Set(data.missions.map((m) => m.set))];

  const query = h('input', { type: 'search', class: 'ctl-search', placeholder: t('missions.search'), value: prefs.query || '' });
  const list = h('div', { class: 'missions' });
  const summary = h('p', { class: 'grid-count' });
  const open = new Set(); // missions dépliées, gardées ouvertes quand on redessine
  const draw = () => {
    const q = (prefs.query || '').trim().toLowerCase();
    const shown = all.filter(({ m, p }) => (!prefs.set || m.set === prefs.set) && statusMatches(prefs.status, p.status)
      && (!q || m.name.toLowerCase().includes(q) || m.reqs.some((r) => (r.ids || []).some((id) => cardName(id).toLowerCase().includes(q)))));
    const done = all.filter(({ m, p }) => (!prefs.set || m.set === prefs.set) && (p.status === 'done' || p.status === 'check')).length;
    const inScope = all.filter(({ m }) => !prefs.set || m.set === prefs.set).length;
    summary.textContent = t('missions.summary', { shown: shown.length, done, total: inScope });
    list.replaceChildren();
    if (!shown.length) { list.append(h('p', { class: 'empty', text: t('missions.empty') })); return; }
    for (const code of codes) {
      const group = shown.filter(({ m }) => m.set === code);
      if (!group.length) continue;
      const setAll = all.filter(({ m }) => m.set === code);
      const setDone = setAll.filter(({ p }) => p.status === 'done' || p.status === 'check').length;
      list.append(h('h3', { class: 'mission-set' }, h('span', { text: `${setName(code)} (${code})` }),
        h('span', { class: 'mission-set-count', text: `${setDone} / ${setAll.length}` })));
      for (const { m, p } of group) list.append(missionCard(m, p));
    }
  };

  const reqItem = (r) => {
    const ok = reqDone(r, cards);
    const mark = h('span', { class: 'req-mark', text: ok === null ? '?' : ok ? '✓' : '✗' });
    const cls = `req req-${ok === null ? 'unknown' : ok ? 'ok' : 'missing'}`;
    if (r.kind === 'text') return h('li', { class: cls }, mark, h('em', { text: r.text }));
    const owned = r.ids.filter((id) => (cards[id] || 0) > 0);
    const link = (id) => h('button', { type: 'button', class: `req-card${(cards[id] || 0) > 0 ? ' owned' : ''}`, onclick: () => ctx.openDetail(id), text: `${cardName(id)} ${id}` });
    if (r.kind === 'qty') {
      const have = Math.max(0, ...r.ids.map((id) => cards[id] || 0));
      return h('li', { class: cls }, mark, h('span', { text: `${r.qty} × ` }), link(r.ids[0]), h('span', { class: 'req-note', text: ` (${have} / ${r.qty})` }));
    }
    if (r.kind === 'count') {
      return h('li', { class: cls }, mark, h('span', { text: t('missions.countOf', { n: r.n, have: owned.length }) }), h('span', { class: 'req-cards' }, r.ids.map(link)));
    }
    const head = r.label ? h('strong', { text: state.lang === 'en' ? r.label : cardName(r.ids[0]) }) : null;
    const versions = r.ids.length > 1 ? h('span', { class: 'req-note', text: t('missions.versions', { n: r.ids.length }) }) : null;
    return h('li', { class: cls }, mark, head, versions, h('span', { class: 'req-cards' }, (r.label ? r.ids : r.ids).map(link)));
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
        h('span', { class: 'mission-name', text: m.name }),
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

  query.addEventListener('input', () => { prefs.query = query.value; ctx.savePrefs(); draw(); });
  const setSel = selectEl([{ value: '', label: t('missions.allSets') }, ...codes.map((c) => ({ value: c, label: `${setName(c)} (${c})` }))],
    prefs.set || '', (v) => { prefs.set = v; ctx.savePrefs(); draw(); }, { 'aria-label': t('missions.set') });
  const statusSel = selectEl(MISSION_STATUSES.map((s) => ({ value: s, label: t(`missions.filter.${s}`) })),
    prefs.status || 'all', (v) => { prefs.status = v; ctx.savePrefs(); draw(); }, { 'aria-label': t('missions.statusLabel') });
  root.append(
    h('section', { class: 'controls' }, query, setSel, statusSel),
    h('p', { class: 'missions-help', text: t('missions.help') }),
    summary, list,
    h('p', { class: 'missions-source' }, h('span', { text: `${t('missions.source')} ` }),
      h('a', { href: data.source, target: '_blank', rel: 'noopener', text: 'Serebii' })),
  );
  draw();
}
