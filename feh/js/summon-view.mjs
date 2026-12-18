// feh/js/summon-view.mjs - simulateur sous une bannière : tirage pour de faux (sessions de 5 pierres) et
// « mes chances » (Monte-Carlo). Ne touche jamais à la collection.
import { colorHex, classIconPath } from './hero-media.mjs';
import { sortByColor } from './banners.mjs';
import { classesFor, newState, currentRates, newSession, openStone, chanceStats, COSTS, SPARK } from './summon.mjs';

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const pct = (x, lang) => `${x.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 })} %`;

export const canSimulate = (b, pools) => !!b.rates && classesFor(b, pools).some((c) => c.focus);

// api : { t, lang, heroById, copies(id), nameFor, epithetFor, openDetail }
export function summonPanel(b, pools, api) {
  const { t, lang } = api;
  const classes = classesFor(b, pools);
  const colorOf = (id) => api.heroById.get(id)?.color || 'g'; // r rouge, b bleu, v vert, g incolore
  const name = (id) => { const h = api.heroById.get(id); return h ? `${api.nameFor(h)} · ${api.epithetFor(h)}` : id; };
  const box = el('div', 'sum-panel');

  // --- Tirage pour de faux ---
  let st = newState();
  let ses = null;
  const pulled = []; // { id, stars, focus, spark }
  const status = el('p', 'sum-status');
  const stones = el('div', 'sum-stones');
  const log = el('div', 'sum-log');
  const actions = el('div', 'sum-actions');
  const sparkBox = el('div', 'sum-spark');
  const tile = (p) => {
    const h = api.heroById.get(p.id);
    const n = api.copies(p.id);
    const d = el(h ? 'button' : 'div', `sum-hero s${p.stars}${p.focus ? ' is-focus' : ''}`);
    if (h) {
      d.type = 'button';
      d.addEventListener('click', () => api.openDetail(h));
      const img = el('img'); img.loading = 'lazy'; img.alt = ''; img.src = h.image || '';
      d.style.setProperty('--hero-color', colorHex(h.color));
      d.append(img);
      const p = classIconPath(h);
      if (p) { const i = el('img', 'ban-class'); i.src = p; i.alt = ''; i.loading = 'lazy'; d.append(i); }
      const bk = api.bookTag?.(h);
      if (bk) d.append(bk);
    }
    d.append(el('b', null, h ? api.nameFor(h) : p.id), el('span', 'sum-stars', `${p.stars}★${p.focus ? ` · ${t('sim.focus')}` : ''}${p.spark ? ` · ${t('sim.sparkTag')}` : ''}`),
      el('span', `sum-mark ${n ? 'ok' : 'new'}`, n ? t('sim.owned') : t('sim.new')));
    return d;
  };
  const draw = () => {
    const r = currentRates(classes, st);
    const focusRate = r[classes.findIndex((c) => c.focus)] || 0;
    const fiveRate = r.reduce((a, x, i) => a + (classes[i].stars === 5 ? x : 0), 0);
    const fives = pulled.filter((p) => p.stars === 5);
    status.textContent = t('sim.status', { pulls: st.pulls, orbs: st.orbs, five: pct(fiveRate, lang), focus: pct(focusRate, lang), n5: fives.length });
    stones.replaceChildren(...(ses ? ses.stones.map((s, i) => {
      const btn = el('button', `sum-stone c-${s.color}${s.open ? ' is-open' : ''}`);
      btn.type = 'button';
      if (s.open) btn.append(tile(s));
      else {
        btn.textContent = t('sim.stone', { cost: COSTS[ses.opened] });
        btn.addEventListener('click', () => { const o = openStone(st, ses, i); if (o) pulled.unshift({ ...o }); draw(); });
      }
      return btn;
    }) : []));
    const next = el('button', 'sum-btn', ses ? t('sim.next') : t('sim.start'));
    next.type = 'button';
    next.disabled = !!ses && ses.opened === 0; // le jeu oblige à ouvrir au moins une pierre
    next.title = next.disabled ? t('sim.openOne') : '';
    next.addEventListener('click', () => { ses = newSession(classes, st, Math.random, colorOf); draw(); });
    const reset = el('button', 'sum-btn ghost', t('sim.reset'));
    reset.type = 'button';
    reset.addEventListener('click', () => { st = newState(); ses = null; pulled.length = 0; draw(); });
    actions.replaceChildren(next, reset);
    // Choix gratuit (toutes les 40 invocations)
    const left = st.sparks - st.sparkUsed;
    sparkBox.replaceChildren(el('span', null, left > 0 ? t('sim.sparkReady', { n: left }) : t('sim.sparkIn', { n: SPARK - (st.pulls % SPARK) })));
    if (left > 0) {
      for (const id of sortByColor(b.focus, api.heroById)) {
        const pick = el('button', 'sum-btn', name(id));
        pick.type = 'button';
        pick.addEventListener('click', () => { st.sparkUsed += 1; pulled.unshift({ id, stars: 5, focus: true, spark: true }); draw(); });
        sparkBox.append(pick);
      }
    }
    log.replaceChildren(...(pulled.length ? [el('h5', null, t('sim.log', { n: pulled.length })), ...(pulled.some((p) => p.stars === 5) ? pulled.filter((p) => p.stars === 5).map(tile) : [el('p', 'ban-hint', t('sim.none5'))])] : []));
  };

  // --- Mes chances ---
  const ownedFocus = sortByColor(b.focus.filter((id) => api.heroById.has(id)), api.heroById);
  const target = el('select', 'sum-select');
  for (const id of ownedFocus) {
    const o = el('option', null, `${name(id)}${api.copies(id) ? ' ✓' : ''}`);
    o.value = id;
    target.append(o);
  }
  target.value = ownedFocus.find((id) => !api.copies(id)) || ownedFocus[0] || '';
  const orbs = el('input', 'sum-orbs'); orbs.type = 'number'; orbs.min = '0'; orbs.step = '1'; orbs.value = '100';
  const spark = el('input'); spark.type = 'checkbox'; spark.checked = true;
  const out = el('p', 'sum-out');
  const run = () => {
    if (!target.value) return;
    out.textContent = t('sim.computing');
    setTimeout(() => {
      const s = chanceStats(classes, target.value, colorOf, { budget: Math.max(0, Number(orbs.value) || 0), runs: 3000, rng: Math.random, useSpark: spark.checked });
      out.textContent = t('sim.result', { p: pct(s.chance * 100, lang), orbs: Number(orbs.value) || 0, median: s.median, p90: Number.isFinite(s.p90) ? s.p90 : '—', color: t(`sim.color.${colorOf(target.value)}`) });
    }, 20);
  };
  for (const x of [target, orbs, spark]) x.addEventListener('change', run);
  const go = el('button', 'sum-btn', t('sim.compute')); go.type = 'button'; go.addEventListener('click', run);
  const lab = (text, input) => { const l = el('label', 'sum-field'); l.append(el('span', null, text), input); return l; };
  const sparkLab = el('label', 'sum-field'); sparkLab.append(spark, el('span', null, ` ${t('sim.useSpark')}`));

  const rates = classes.map((c) => `${t(`sim.cls.${c.key}`)} ${pct(c.rate, lang)}`).join(' · ');
  box.append(
    el('p', 'sum-rates', rates),
    el('h4', null, t('sim.chanceTitle')),
    el('div', 'sum-form'), out,
    el('h4', null, t('sim.playTitle')),
    el('p', 'ban-hint', t('sim.playHint')),
    status, actions, stones, sparkBox, log,
    el('p', 'ban-hint', t('sim.rules')),
  );
  box.querySelector('.sum-form').append(lab(t('sim.target'), target), lab(t('sim.orbs'), orbs), sparkLab, go);
  draw();
  run();
  return box;
}
