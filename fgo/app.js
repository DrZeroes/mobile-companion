// fgo/app.js - appli FGO : état, chargement, routeur par hash, topbar (thème, langue, export, import).
import { resolveLang, makeTranslator, mergeDicts } from '../shared/i18n.mjs';
import { originOf } from './js/origins.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from '../shared/theme.mjs';
import { showDataDate } from '../shared/data-date.mjs';
import { downloadJson, downloadText, readJsonFile, withUpdated } from '../shared/collection-io.mjs';
import { collectionFor } from '../shared/backup.mjs';
import { attachCloud } from '../shared/cloud-game.mjs';
import { toAiMarkdown } from './js/ai-export.mjs';
import { upcomingBanners } from './js/banners.mjs';
import { emptyCollection, migrateFgoCollection } from './js/collection.mjs';
import { toFategc } from './js/fategc.mjs';
import { planImport } from './js/io.mjs';
import { askImportMode } from '../shared/import-dialog.mjs';
import { bindDetailBackdrop } from '../shared/detail-panel.mjs';

const LS_COLLECTION = 'fgo-collection-v1';
const LS_LANG = 'fgo-lang';
const LS_THEME = 'fgo-theme';
const LS_VIEW = 'fgo-view';
const LS_PREFS = 'fgo-prefs';
const SUPPORTED = ['en', 'fr'];
const VIEW_MODULES = {
  catalogue: './js/ui/catalogue.mjs',
  chaldea: './js/ui/chaldea.mjs',
  stats: './js/ui/stats-view.mjs',
  projects: './js/ui/projects.mjs',
  resources: './js/ui/resources.mjs',
  classScore: './js/ui/class-score.mjs',
  wishlist: './js/ui/wishlist.mjs',
  banners: './js/ui/banners.mjs',
  ces: './js/ui/ces.mjs',
  mc: './js/ui/mystic-codes.mjs',
  cc: './js/ui/command-codes.mjs',
  about: './js/ui/about.mjs',
};
const VIEWS = Object.keys(VIEW_MODULES);
const $ = (sel) => document.querySelector(sel);

const listPrefs = (status = 'all') => ({ query: '', filters: {}, traits: [], status, naOnly: true, sort: 'id-desc' });
const defaultPrefs = () => ({
  catalogue: listPrefs(),
  chaldea: listPrefs('owned'),
  ces: { query: '', rarity: null, ceType: null, status: 'all', naOnly: true, effects: [], obtain: null, effectsOpen: false },
  wishlist: { missingOnly: false, view: 'tiers', withOwned: false },
  resources: { show: 'needed', folded: {} },
  classScore: { board: 1 },
  banners: { interestingOnly: false, newOnly: false, tab: 'list', svts: [], svtsAll: false, pick: { open: true, source: null, rarity: '5', cls: null } },
  mc: { status: 'all', naOnly: true, sort: 'new' },
  cc: { status: 'all', naOnly: true, rarity: null, sort: 'new' },
  gssr: { id: null, sort: 'duel' },
  duel: { scope: 'ssr', naOnly: true, rounds: 7 },
  sim: { id: null, pool: 0, target: null, sq: 300, tickets: 0, limit: true },
});

const state = {
  servants: [], ces: [], byId: new Map(), ceById: new Map(), meta: {},
  collection: emptyCollection(), dicts: {}, lang: 'fr', t: (k) => k, view: 'catalogue', prefs: defaultPrefs(),
};

const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, v); } catch { /* quota / navigation privée */ } };

function loadCollection() {
  const raw = readLs(LS_COLLECTION);
  if (!raw) return emptyCollection();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not a collection');
    return migrateFgoCollection(parsed);
  } catch {
    writeLs(`${LS_COLLECTION}.bak`, raw); // §9 : on garde la copie illisible avant de repartir à vide
    return emptyCollection();
  }
}

function loadPrefs() {
  const p = defaultPrefs();
  try {
    const saved = JSON.parse(readLs(LS_PREFS) || '{}');
    for (const k of Object.keys(p)) if (saved[k] && typeof saved[k] === 'object') Object.assign(p[k], saved[k]);
  } catch { /* préférences par défaut */ }
  if (!Array.isArray(p.ces.effects)) p.ces.effects = [];
  p.banners.pick = { open: true, source: null, rarity: '5', cls: null, ...p.banners.pick };
  p.banners.svts = Array.isArray(p.banners.svts) ? p.banners.svts.map(String) : [];
  if (p.gssr.sort !== 'fresh') p.gssr.sort = 'duel'; // l'ancien tri « selon ma wishlist » est retiré
  if (p.duel.v !== 2) { if (p.duel.scope === 'all') p.duel.scope = 'ssr'; p.duel.v = 2; } // « all » voulait dire « tous les 5★ »
  for (const k of ['catalogue', 'chaldea']) {
    const f = p[k].filters;
    if (!f || typeof f !== 'object' || Array.isArray(f)) p[k].filters = {};
  }
  return p;
}

let cloud = null; // synchro en ligne, branchée à la fin de main()
const ctx = {
  state,
  get t() { return state.t; },
  save(collection) {
    state.collection = collection;
    writeLs(LS_COLLECTION, JSON.stringify(collection));
    cloud?.saved();
  },
  savePrefs() { writeLs(LS_PREFS, JSON.stringify(state.prefs)); },
  rerender: () => renderView(),
  // Le panneau #detail sert aux fiches servant, CE et Mystic Code : detailKind dit laquelle est ouverte.
  detailKind: 'servant',
  async openDetail(id) { await openKind('servant', id); },
  async openCeDetail(id) { await openKind('ce', id); },
  async openMcDetail(id) { await openKind('mc', id); },
  async openCcDetail(id) { await openKind('cc', id); },
  async openFarmDetail(id) { await openKind('farm', id); },
  async refreshDetail(id) {
    if ($('#detail').hidden) return;
    try { const k = DETAIL[ctx.detailKind]; k.refresh(await import(k.path), id); } catch (err) { console.error(err); }
  },
  async closeDetail() {
    if ($('#detail').hidden) return;
    try { const k = DETAIL[ctx.detailKind]; k.close(await import(k.path), false); } catch (err) { console.error(err); }
  },
};

const DETAIL = {
  servant: { path: './js/ui/detail.mjs', open: (m, id) => m.openDetail(id, ctx), close: (m) => m.closeDetail(ctx), refresh: (m, id) => m.refreshDetail(ctx, id) },
  ce: { path: './js/ui/ce-detail.mjs', open: (m, id) => m.openCeDetail(id, ctx), close: (m, quiet) => m.closeCeDetail(ctx, { quiet }), refresh: (m) => m.refreshCeDetail(ctx) },
  mc: { path: './js/ui/mc-detail.mjs', open: (m, id) => m.openMcDetail(id, ctx), close: (m, quiet) => m.closeMcDetail(ctx, { quiet }), refresh: (m) => m.refreshMcDetail(ctx) },
  farm: { path: './js/ui/farm-detail.mjs', open: (m, id) => m.openFarmDetail(id, ctx), close: (m) => m.closeFarmDetail(ctx), refresh: (m) => m.refreshFarmDetail(ctx) },
  cc: { path: './js/ui/cc-detail.mjs', open: (m, id) => m.openCcDetail(id, ctx), close: (m, quiet) => m.closeCcDetail(ctx, { quiet }), refresh: (m) => m.refreshCcDetail(ctx) },
};
// Ouvre une fiche ; une fiche d'un autre type déjà ouverte est fermée d'abord (sans redessiner l'onglet pour CE / MC).
async function openKind(kind, id) {
  try {
    if (ctx.detailKind !== kind && !$('#detail').hidden) { const k = DETAIL[ctx.detailKind]; k.close(await import(k.path), true); }
    ctx.detailKind = kind;
    DETAIL[kind].open(await import(DETAIL[kind].path), id);
  } catch (err) { console.error(err); }
}

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = state.t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = state.t(el.dataset.i18nTitle);
  $('#lang-toggle').textContent = state.t(state.lang === 'en' ? 'lang.fr' : 'lang.en');
  showDataDate(state.meta?.generatedAt, state.lang, state.t);
  syncThemeButton($('#theme-toggle'), state.t);
}

let renderToken = 0;
async function renderView() {
  const token = ++renderToken;
  for (const tab of document.querySelectorAll('.tab')) {
    tab.setAttribute('aria-selected', tab.dataset.view === state.view ? 'true' : 'false');
  }
  let mod = null;
  try { mod = await import(VIEW_MODULES[state.view]); } catch (err) { console.error(err); }
  if (token !== renderToken) return; // un autre rendu a été demandé entre-temps
  const root = $('#view');
  root.replaceChildren();
  if (mod) mod.render(root, ctx);
  else {
    // Module introuvable ou incompatible : en général un mélange d'anciens et de nouveaux fichiers en cache.
    const p = document.createElement('p');
    p.className = 'load-error';
    p.textContent = state.t('error.view');
    root.append(p);
  }
}

function setView(v, { push = true } = {}) {
  state.view = VIEWS.includes(v) ? v : 'catalogue';
  writeLs(LS_VIEW, state.view);
  if (push && location.hash !== `#/${state.view}`) history.replaceState(null, '', `#/${state.view}`);
  renderView();
}
const hashView = () => (location.hash.match(/^#\/(\w+)/) || [])[1] || null;

async function loadJson(url) {
  try {
    const r = await fetch(url);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

function setLang(lang) {
  state.lang = lang;
  state.t = makeTranslator(state.dicts, lang);
  writeLs(LS_LANG, lang);
  applyStaticI18n();
  renderView();
  ctx.refreshDetail();
}

async function onImport(file) {
  const t = state.t;
  let json;
  try { json = collectionFor(await readJsonFile(file), 'fgo'); } catch { alert(t('import.error')); return; }
  const mode = await askImportMode(t);
  if (!mode) return; // annulé : rien n'est importé
  const merge = mode === 'merge';
  let res;
  try {
    res = planImport(json, state.collection, {
      merge,
      servantIds: new Set(state.servants.map((s) => String(s.id))),
      ceIds: new Set(state.ces.map((c) => String(c.id))),
    });
  } catch { alert(t('import.error')); return; }
  ctx.save(res.collection);
  const msgs = res.warnings.map((w) => t(w));
  if (res.unknown) msgs.push(t('import.unknown', { n: res.unknown }));
  if (msgs.length) alert(msgs.join('\n'));
  renderView();
  ctx.refreshDetail();
}

async function main() {
  restoreTheme(LS_THEME);
  state.collection = loadCollection();
  state.prefs = loadPrefs();
  $('#theme-toggle').addEventListener('click', () => { toggleTheme(LS_THEME); syncThemeButton($('#theme-toggle'), state.t); });
  $('#lang-toggle').addEventListener('click', () => setLang(state.lang === 'en' ? 'fr' : 'en'));
  for (const tab of document.querySelectorAll('.tab')) tab.addEventListener('click', () => setView(tab.dataset.view));
  window.addEventListener('hashchange', () => setView(hashView() || 'catalogue', { push: false }));
  $('#detail-close').addEventListener('click', () => ctx.closeDetail());
  bindDetailBackdrop($('#detail'), () => ctx.closeDetail());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ctx.closeDetail(); });
  $('#export-btn').addEventListener('click', () => downloadJson(withUpdated(state.collection), 'ma-collection-fgo.json'));
  $('#export-fategc-btn').addEventListener('click', () => downloadJson(toFategc(state.collection), 'fategc-user-data.json'));
  $('#export-ai-btn').addEventListener('click', async () => {
    const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [d, mc, cc, cb, mats, bj, roadmap] = await Promise.all(['ce-details', 'mystic-codes', 'command-codes', 'class-boards', 'servant-mats', 'banners', 'roadmap'].map((f) => get(`data/${f}.json`)));
    const lag = Number.isFinite(roadmap?.lagDays) ? roadmap.lagDays : state.meta.naLagDays;
    const upcoming = upcomingBanners(bj?.banners || [], lag, new Date().toISOString(), state.collection, state.byId, roadmap?.events || []);
    downloadText(toAiMarkdown(state.collection, state.servants, state.ces, {
      details: d?.details || {}, mysticCodes: mc?.mysticCodes || [], commandCodes: cc?.commandCodes || [], classBoards: cb?.boards || [], mats, upcoming,
    }), 'ma-collection-fgo-ia.md', 'text/markdown');
  });
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) onImport(file);
  });

  const [servants, ces, tierlists, roadmap, en, fr, cEn, cFr] = await Promise.all([
    loadJson('data/servants.json'), loadJson('data/ces.json'), loadJson('data/tierlists.json'), loadJson('data/roadmap.json'),
    loadJson('i18n/en.json'), loadJson('i18n/fr.json'),
    loadJson('../shared/i18n/en.json'), loadJson('../shared/i18n/fr.json'),
  ]);
  state.dicts = mergeDicts({ en: cEn || {}, fr: cFr || {} }, { en: en || {}, fr: fr || {} });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  if (!servants || !ces) $('#load-error').hidden = false;
  // Œuvre d'origine (liste tenue à la main dans js/origins.mjs).
  state.servants = (servants?.servants || []).map((s) => ({ ...s, origin: originOf(s.id) }));
  state.ces = ces?.ces || [];
  state.tiers = tierlists?.ranks || {};
  state.tierDate = tierlists?.generatedAt?.slice(0, 10) || null;
  state.byId = new Map(state.servants.map((s) => [String(s.id), s]));
  state.ceById = new Map(state.ces.map((c) => [String(c.id), c]));
  state.roadmap = roadmap; // calendrier NA du wiki : dates des Grands
  state.meta = {
    generatedAt: servants?.generatedAt ?? null, servantsCount: state.servants.length, cesCount: state.ces.length,
    naLagDays: servants?.naLagDays ?? null,
  };
  applyStaticI18n();
  setView(hashView() || readLs(LS_VIEW) || 'catalogue', { push: false });
  cloud = attachCloud('fgo', {
    t: (k) => state.t(k),
    reload() { state.collection = loadCollection(); ctx.closeDetail(); renderView(); },
  });
}

main();
