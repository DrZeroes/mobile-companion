// feh/js/banners-view.mjs - onglet Bannières : en cours / à venir, héros possédés ou manquants.
// api (fourni par app.js) : { t, lang, heroById, copies(id), nameFor, epithetFor, openDetail, prefs, savePrefs, nowIso }.
import { summonPanel, canSimulate } from './summon-view.mjs';
import { colorHex, classIconPath } from './hero-media.mjs';
import { bannerGroups, bannerHeroes, daysUntil, gameTab, GAME_TABS, mergeManual, sortByColor, bannerKey, bannerTitle } from './banners.mjs';

let data = null;
export function loadBanners() {
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!data) data = Promise.all([get('data/banners.json'), get('data/banners.manual.json')]).then(([d, m]) => (d || m ? mergeManual(d, m) : null));
  return data;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

const fmt = (iso, lang) => new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'short' });

// Icône arme / couleur du héros (coin de la vignette).
export function classIcon(hero) {
  const p = classIconPath(hero);
  if (!p) return null;
  const i = el('img', 'ban-class');
  i.src = p; i.alt = ''; i.loading = 'lazy';
  return i;
}

// Vignette d'un héros : portrait, nom, ✓ ×n ou « manquant ». Un héros absent du catalogue garde son nom wiki.
function heroTile(id, api) {
  const hero = api.heroById.get(id);
  const n = api.copies(id);
  const tile = el(hero ? 'button' : 'div', `ban-hero ${n ? 'is-owned' : 'is-missing'}`);
  if (hero) {
    tile.type = 'button';
    tile.addEventListener('click', () => api.openDetail(hero));
    const img = el('img', 'ban-portrait');
    img.loading = 'lazy'; img.alt = ''; img.src = hero.image || '';
    tile.style.setProperty('--hero-color', colorHex(hero.color));
    tile.append(img, classIcon(hero), api.bookTag?.(hero) || '', el('b', null, api.nameFor(hero)), el('span', 'ban-epithet', api.epithetFor(hero)));
  } else {
    tile.append(el('b', null, id));
  }
  tile.append(el('span', `ban-mark ${n ? 'ok' : 'ko'}`, n ? (n > 1 ? `✓ ×${n}` : '✓') : api.t('banners.missing')));
  return tile;
}

function bannerCard(b, api, ownedIds, upcoming, redraw) {
  const { t, lang, nowIso } = api;
  const { ids, owned, missing, isPool } = bannerHeroes(b, api.data?.pools, ownedIds);
  const card = el('article', `ban-card${missing.length ? '' : ' is-complete'}`);
  if (b.image) {
    const img = el('img', 'ban-img');
    img.loading = 'lazy'; img.alt = ''; img.src = b.image;
    img.addEventListener('error', () => img.remove(), { once: true });
    card.append(img);
  } else if (b.focus?.length && b.focus.length <= 8) {
    // Pas encore d'image sur le wiki : les visages des héros en focus, pour reconnaître la bannière.
    const faces = el('div', 'ban-faces');
    for (const id of sortByColor(b.focus, api.heroById)) {
      const src = api.heroById.get(id)?.image;
      if (!src) continue;
      const img = el('img');
      img.loading = 'lazy'; img.alt = ''; img.src = src;
      img.addEventListener('error', () => img.remove(), { once: true });
      faces.append(img);
    }
    if (faces.children.length) card.append(faces);
  }
  const head = el('header', 'ban-head');
  const hide = el('button', 'ban-hide', api.isHidden(bannerKey(b)) ? t('banners.unhide') : t('banners.hide'));
  hide.type = 'button';
  hide.title = t('banners.hideHelp');
  hide.addEventListener('click', () => { api.setHidden(bannerKey(b), !api.isHidden(bannerKey(b))); redraw(); });
  const title = el('h3', null, bannerTitle(b, lang));
  if (title.textContent !== b.name) title.title = b.name;
  head.append(hide, title);
  if (b.manual) head.append(el('p', 'ban-manual', t('banners.manual')));
  const when = upcoming
    ? t('banners.from', { date: fmt(b.start, lang), n: daysUntil(b.start, nowIso) })
    : t('banners.until', { date: fmt(b.end, lang), n: daysUntil(b.end, nowIso) });
  const type = t(`banners.type.${b.type}`) === `banners.type.${b.type}` ? b.type : t(`banners.type.${b.type}`);
  head.append(el('p', 'ban-when', [type, when].filter(Boolean).join(' · ')));
  const score = el('p', `ban-score ${missing.length ? 'ko' : 'ok'}`,
    !ids.length ? t('banners.noHeroes') : missing.length ? t('banners.score', { owned: owned.length, total: ids.length }) : t('banners.complete', { total: ids.length }));
  head.append(score);
  card.append(head);
  if (!ids.length) return card;
  if (!isPool) {
    const row = el('div', 'ban-heroes');
    for (const id of sortByColor(ids, api.heroById)) row.append(heroTile(id, api));
    card.append(row);
    // Simulateur : seulement avec des taux connus (pas pour les bannières ajoutées à la main).
    if (canSimulate(b, api.data?.pools)) {
      const det = el('details', 'ban-sim');
      det.append(el('summary', null, t('sim.open')));
      det.addEventListener('toggle', () => { if (det.open && det.children.length === 1) det.append(summonPanel(b, api.data.pools, api)); });
      card.append(det);
    }
    return card;
  }
  // Invocation gratuite : on ne liste que ce qui manque (la liste complète est longue).
  if (missing.length) {
    const det = el('details', 'ban-pool');
    det.open = missing.length <= 30;
    det.append(el('summary', null, t('banners.poolMissing', { n: missing.length })));
    const row = el('div', 'ban-heroes');
    for (const id of sortByColor(missing, api.heroById)) row.append(heroTile(id, api));
    det.append(row);
    card.append(det);
  }
  return card;
}

export async function renderBanners(box, api) {
  box.replaceChildren(el('p', 'empty-note', api.t('banners.loading')));
  const d = await loadBanners();
  api.data = d;
  if (!d?.banners?.length) { box.replaceChildren(el('p', 'empty-note', api.t('banners.none'))); return; }
  const ownedIds = new Set([...api.heroById.keys()].filter((id) => api.copies(id) > 0));
  const draw = () => {
    const { current, upcoming } = bannerGroups(d, api.nowIso);
    const keep = (b) => !api.prefs.missingOnly || bannerHeroes(b, d.pools, ownedIds).missing.length;
    const parts = [];
    const bar = el('label', 'status ban-bar');
    const only = el('input'); only.type = 'checkbox'; only.checked = !!api.prefs.missingOnly;
    only.addEventListener('change', () => { api.prefs.missingOnly = only.checked; api.savePrefs(); draw(); });
    bar.append(only, document.createTextNode(` ${api.t('banners.missingOnly')}`));
    parts.push(bar, el('p', 'ban-hint', api.t('banners.hint')));
    // Onglets comme dans le jeu (Nouveautés / Recommandés / Retours) : en cours, puis à venir.
    const shown = (b) => keep(b) && !api.isHidden(bannerKey(b));
    const now = current.filter(shown);
    const soon = upcoming.filter(shown);
    const hiddenList = [...current, ...upcoming].filter((b) => api.isHidden(bannerKey(b)));
    if (!GAME_TABS.includes(api.prefs.tab)) api.prefs.tab = 'new';
    const tabs = el('div', 'ban-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const tab of GAME_TABS) {
      const n = now.filter((b) => gameTab(b) === tab).length;
      const m = soon.filter((b) => gameTab(b) === tab).length;
      const btn = el('button', 'ban-tabbtn', `${api.t(`banners.tab.${tab}`)} (${n}${m ? ` + ${m}` : ''})`);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(api.prefs.tab === tab));
      if (m) btn.title = api.t('banners.tabHelp', { n, m });
      btn.addEventListener('click', () => { api.prefs.tab = tab; api.savePrefs(); draw(); });
      tabs.append(btn);
    }
    parts.push(tabs);
    const inTab = (list) => list.filter((b) => gameTab(b) === api.prefs.tab);
    const nowTab = inTab(now);
    const soonTab = inTab(soon);
    parts.push(el('h2', 'ban-section', `${api.t('banners.current')} (${nowTab.length})`));
    if (!nowTab.length) parts.push(el('p', 'empty-note', api.t('banners.noneCurrent')));
    for (const b of nowTab) parts.push(bannerCard(b, api, ownedIds, false, draw));
    if (soonTab.length) {
      parts.push(el('h2', 'ban-section', `${api.t('banners.upcoming')} (${soonTab.length})`));
      for (const b of soonTab) parts.push(bannerCard(b, api, ownedIds, true, draw));
    }
    // Bannières masquées (tous onglets) : repliées en bas, chacune peut être réaffichée.
    if (hiddenList.length) {
      const det = el('details', 'ban-hidden');
      det.append(el('summary', null, api.t('banners.hiddenList', { n: hiddenList.length })));
      for (const b of hiddenList) {
        const row = el('div', 'ban-hidden-row');
        const back = el('button', 'ban-hide', api.t('banners.unhide'));
        back.type = 'button';
        back.addEventListener('click', () => { api.setHidden(bannerKey(b), false); draw(); });
        row.append(el('span', null, b.name), back);
        det.append(row);
      }
      parts.push(det);
    }
    parts.push(el('p', 'ban-source', api.t('banners.source', { date: fmt(d.generatedAt, api.lang) })));
    box.replaceChildren(...parts);
  };
  draw();
}
