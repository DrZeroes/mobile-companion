// pogo/app.js - appli Pokémon GO : état, chargement, routeur par hash, topbar (thème, langue, export, import).
import { askImportMode } from '../shared/import-dialog.mjs';
import { bindDetailBackdrop } from '../shared/detail-panel.mjs';
import { resolveLang, makeTranslator, mergeDicts } from '../shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from '../shared/theme.mjs';
import { showDataDate } from '../shared/data-date.mjs';
import { downloadJson, readJsonFile, withUpdated } from '../shared/collection-io.mjs';
import { collectionFor } from '../shared/backup.mjs';
import { attachCloud } from '../shared/cloud-game.mjs';
import { emptyCollection, migratePogoCollection, planImport } from './js/collection.mjs';

const LS_COLLECTION = 'pogo-collection-v1';
const LS_LANG = 'pogo-lang';
const LS_THEME = 'pogo-theme';
const LS_VIEW = 'pogo-view';
const LS_PREFS = 'pogo-prefs';
const SUPPORTED = ['en', 'fr'];
const VIEW_MODULES = {
  dex: './js/ui/dex.mjs',
  stats: './js/ui/stats-view.mjs',
  about: './js/ui/about.mjs',
};
const VIEWS = Object.keys(VIEW_MODULES);
const $ = (sel) => document.querySelector(sel);

const defaultPrefs = () => ({
  dex: { query: '', status: 'all', sort: 'dex-asc', panelOpen: false, gens: [], types: [], formKinds: [], missing: [], releases: [] },
  stats: { open: {} },
});

const state = {
  entries: [], byKey: new Map(), meta: {},
  collection: emptyCollection(), dicts: {}, lang: 'fr', t: (k) => k, view: 'dex', prefs: defaultPrefs(),
};

const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, v); } catch { /* quota / navigation privée */ } };

function loadCollection() {
  const raw = readLs(LS_COLLECTION);
  if (!raw) return emptyCollection();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not a collection');
    return migratePogoCollection(parsed);
  } catch {
    writeLs(`${LS_COLLECTION}.bak`, raw);
    return emptyCollection();
  }
}

function loadPrefs() {
  const p = defaultPrefs();
  try {
    const saved = JSON.parse(readLs(LS_PREFS) || '{}');
    for (const k of Object.keys(p)) if (saved[k] && typeof saved[k] === 'object') Object.assign(p[k], saved[k]);
  } catch { /* défauts */ }
  for (const k of ['gens', 'types', 'formKinds', 'missing', 'releases']) if (!Array.isArray(p.dex[k])) p.dex[k] = [];
  return p;
}

let cloud = null; // synchro en ligne, branchée à la fin de main()
const ctx = {
  state,
  get t() { return state.t; },
  save(collection) { state.collection = collection; writeLs(LS_COLLECTION, JSON.stringify(collection)); cloud?.saved(); },
  savePrefs() { writeLs(LS_PREFS, JSON.stringify(state.prefs)); },
  rerender: () => renderView(),
  async openDetail(key, onChange) {
    try { (await import('./js/ui/detail.mjs')).openDetail(key, ctx, onChange); } catch (err) { console.error(err); }
  },
  async closeDetail() {
    if ($('#detail').hidden) return;
    try { (await import('./js/ui/detail.mjs')).closeDetail(); } catch (err) { console.error(err); }
  },
};

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = state.t(el.dataset.i18n);
  $('#lang-toggle').textContent = state.t(state.lang === 'en' ? 'lang.fr' : 'lang.en');
  showDataDate(state.meta?.generatedAt, state.lang, state.t);
  syncThemeButton($('#theme-toggle'), state.t);
}

let renderToken = 0;
async function renderView() {
  const token = ++renderToken;
  for (const tab of document.querySelectorAll('.tab')) tab.setAttribute('aria-selected', tab.dataset.view === state.view ? 'true' : 'false');
  let mod = null;
  try { mod = await import(VIEW_MODULES[state.view]); } catch (err) { console.error(err); }
  if (token !== renderToken) return;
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
  ctx.closeDetail();
  state.view = VIEWS.includes(v) ? v : 'dex';
  writeLs(LS_VIEW, state.view);
  if (push && location.hash !== `#/${state.view}`) history.replaceState(null, '', `#/${state.view}`);
  renderView();
}
const hashView = () => (location.hash.match(/^#\/(\w+)/) || [])[1] || null;

async function loadJson(url) {
  try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch { return null; }
}

function setLang(lang) {
  ctx.closeDetail();
  state.lang = lang;
  state.t = makeTranslator(state.dicts, lang);
  writeLs(LS_LANG, lang);
  applyStaticI18n();
  renderView();
}

async function onImportFile(file) {
  const t = state.t;
  let json;
  try { json = collectionFor(await readJsonFile(file), 'pogo'); } catch { alert(t('import.error')); return; }
  const mode = await askImportMode(t);
  if (!mode) return;
  let col;
  try { col = planImport(json, state.collection, { merge: mode === 'merge' }); } catch { alert(t('import.error')); return; }
  ctx.save(col);
  const unknown = Object.keys(col.dex).filter((k) => !state.byKey.has(k)).length;
  if (unknown) alert(t('import.unknown', { n: unknown }));
  renderView();
}

async function main() {
  restoreTheme(LS_THEME);
  state.collection = loadCollection();
  state.prefs = loadPrefs();
  $('#theme-toggle').addEventListener('click', () => { toggleTheme(LS_THEME); syncThemeButton($('#theme-toggle'), state.t); });
  $('#lang-toggle').addEventListener('click', () => setLang(state.lang === 'en' ? 'fr' : 'en'));
  for (const tab of document.querySelectorAll('.tab')) tab.addEventListener('click', () => setView(tab.dataset.view));
  window.addEventListener('hashchange', () => setView(hashView() || 'dex', { push: false }));
  $('#detail-close').addEventListener('click', () => ctx.closeDetail());
  bindDetailBackdrop($('#detail'), () => ctx.closeDetail());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ctx.closeDetail(); });
  $('#export-btn').addEventListener('click', () => downloadJson(withUpdated(state.collection), 'ma-collection-pogo.json'));
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) onImportFile(file);
  });

  const [dex, en, fr, cEn, cFr] = await Promise.all([
    loadJson('data/pokedex.json'),
    loadJson('i18n/en.json'), loadJson('i18n/fr.json'),
    loadJson('../shared/i18n/en.json'), loadJson('../shared/i18n/fr.json'),
  ]);
  state.dicts = mergeDicts({ en: cEn || {}, fr: cFr || {} }, { en: en || {}, fr: fr || {} });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  if (!dex) $('#load-error').hidden = false;
  state.entries = dex?.entries || [];
  state.byKey = new Map(state.entries.map((e) => [e.key, e]));
  state.meta = { generatedAt: dex?.generatedAt ?? null, count: state.entries.length, source: dex?.source ?? null };
  applyStaticI18n();
  setView(hashView() || readLs(LS_VIEW) || 'dex', { push: false });
  cloud = attachCloud('pogo', {
    t: (k) => state.t(k),
    reload() { state.collection = loadCollection(); ctx.closeDetail(); renderView(); },
  });
}

main();
