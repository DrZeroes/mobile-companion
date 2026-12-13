// hub.js - page d'accueil : une tuile par jeu + compteur de collection locale.
import { resolveLang, makeTranslator, mergeDicts } from './shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from './shared/theme.mjs';
import { GAMES, ownedCount } from './shared/hub-counts.mjs';
import { buildBackup, restorePlan } from './shared/backup.mjs';
import { downloadJson, readJsonFile } from './shared/collection-io.mjs';
import { cloudEnabled, loadSdk, currentUser, signIn, signOut, syncGames } from './shared/cloud.mjs';

const LS_LANG = 'mc-lang';
const LS_THEME = 'mc-theme';
const SUPPORTED = ['en', 'fr'];
const $ = (sel) => document.querySelector(sel);
const state = { dicts: {}, lang: 'fr', t: (k) => k };

function readLs(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// Traduction avec repli : si la clé n'est pas résolue, on garde le texte de repli.
const themeLabel = (k) => tr(k, k === 'theme.toLight' ? 'Mode clair' : 'Mode sombre');
function tr(key, fallback, params) {
  const v = state.t(key, params);
  return v === key ? fallback : v;
}

// Charge un dictionnaire ; en cas d'échec, journalise une fois et renvoie {}.
async function loadDict(lang) {
  try {
    const r = await fetch(`shared/i18n/${lang}.json`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (err) {
    console.error(`hub: impossible de charger ${lang}.json`, err);
    return {};
  }
}

function tile(game) {
  const el = document.createElement(game.ready ? 'a' : 'div');
  el.className = `game-tile${game.ready ? '' : ' is-soon'}`;
  if (game.ready) el.href = game.path;
  const img = document.createElement('img');
  img.src = `shared/icons/${game.id}.svg`;
  img.alt = '';
  const name = document.createElement('strong');
  name.textContent = tr(`game.${game.id}`, game.id.toUpperCase());
  const sub = document.createElement('span');
  sub.className = 'game-sub';
  const n = ownedCount(readLs(game.lsKey), game.field);
  if (!game.ready) sub.textContent = tr('hub.soon', 'Bientôt');
  else sub.textContent = n == null ? tr('hub.start', 'Commencer') : tr('hub.owned', String(n), { n });
  el.append(img, name, sub);
  return el;
}

function render() {
  document.documentElement.lang = state.lang;
  // Sans traduction résolue, le texte statique de index.html est conservé.
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = tr(el.dataset.i18n, el.textContent);
  document.title = tr('hub.title', document.title);
  $('#lang-toggle').textContent = tr(state.lang === 'en' ? 'lang.fr' : 'lang.en', state.lang === 'en' ? 'FR' : 'EN');
  syncThemeButton($('#theme-toggle'), themeLabel);
  $('#games').replaceChildren(...GAMES.map(tile));
  renderCloud();
}

// --- Synchronisation en ligne ---
const cloud = { status: null, email: '', at: null }; // status : clé cloud.* ou null
function renderCloud() {
  const on = cloudEnabled();
  $('#cloud-in').hidden = on && cloud.status !== 'out';
  $('#cloud-sync').hidden = !on || cloud.status === 'out';
  $('#cloud-out').hidden = !on;
  for (const id of ['#cloud-in', '#cloud-sync', '#cloud-out']) $(id).disabled = cloud.status === 'busy';
  const parts = [];
  if (on && cloud.email) parts.push(cloud.email);
  if (cloud.status) parts.push(tr(`cloud.${cloud.status}`, cloud.status));
  if (cloud.status === 'ok') parts.push(cloud.at.toLocaleTimeString(state.lang, { hour: '2-digit', minute: '2-digit' }));
  $('#cloud-state').textContent = parts.join(' · ');
  $('#cloud-state').hidden = !parts.length;
}
function setCloud(status) { cloud.status = status; renderCloud(); }

async function syncAll() {
  if (!cloudEnabled() || cloud.status === 'busy') return;
  setCloud('busy');
  try {
    cloud.email = (await currentUser())?.email || '';
    await syncGames(GAMES);
    cloud.at = new Date();
    cloud.status = 'ok';
  } catch (err) {
    if (err.message !== 'signed-out') console.error('hub: synchro', err);
    cloud.status = err.message === 'signed-out' ? 'out' : 'error';
  }
  render();
}

async function cloudSignIn() {
  try {
    const user = await signIn(GAMES, () => confirm(tr('cloud.otherAccount', 'Autre compte : fusionner ?')));
    if (!user) return;
    cloud.status = null;
    await syncAll();
  } catch (err) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code)) return;
    console.error('hub: connexion', err);
    setCloud(err.code === 'auth/popup-blocked' ? 'popup' : 'signInError');
  }
}

async function cloudSignOut() {
  try { await signOut(); } catch (err) { console.error('hub: déconnexion', err); }
  cloud.email = '';
  setCloud(null);
}

const gameNames = (ids) => ids.map((id) => tr(`game.${id}`, id.toUpperCase())).join(', ');

function backupAll() {
  const b = buildBackup(GAMES, readLs);
  if (!Object.keys(b.games).length) { alert(tr('hub.backupEmpty', 'Aucune collection à sauvegarder.')); return; }
  downloadJson(b, `mobile-companion-sauvegarde-${b.created}.json`);
}

async function restoreAll(file) {
  let plan;
  try { plan = restorePlan(await readJsonFile(file), GAMES); } catch {
    alert(tr('hub.restoreError', 'Ce fichier n’est pas une sauvegarde complète.'));
    return;
  }
  if (!plan.length) { alert(tr('hub.backupEmpty', 'Aucune collection à sauvegarder.')); return; }
  const games = gameNames(plan.map((p) => p.id));
  if (!confirm(tr('hub.restoreConfirm', games, { games }))) return;
  try {
    for (const p of plan) localStorage.setItem(p.lsKey, JSON.stringify(p.collection));
  } catch {
    alert(tr('hub.restoreError', 'Restauration impossible.'));
    return;
  }
  render();
  syncAll();
  alert(tr('hub.restoreDone', games, { games }));
}

async function main() {
  // Listeners et thème d'abord : ils fonctionnent même si les dictionnaires échouent.
  restoreTheme(LS_THEME);
  $('#lang-toggle').addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'fr' : 'en';
    state.t = makeTranslator(state.dicts, state.lang);
    try { localStorage.setItem(LS_LANG, state.lang); } catch { /* ignore */ }
    render();
  });
  $('#theme-toggle').addEventListener('click', () => {
    toggleTheme(LS_THEME);
    syncThemeButton($('#theme-toggle'), themeLabel);
  });

  // SDK chargé dès l'appui : la fenêtre Google doit s'ouvrir dans la foulée du clic, sinon elle est bloquée.
  for (const ev of ['pointerenter', 'pointerdown', 'focus']) $('#cloud-in').addEventListener(ev, () => loadSdk().catch(() => {}));
  $('#cloud-in').addEventListener('click', cloudSignIn);
  $('#cloud-sync').addEventListener('click', syncAll);
  $('#cloud-out').addEventListener('click', cloudSignOut);
  window.addEventListener('online', syncAll);
  window.addEventListener('pageshow', (e) => { if (e.persisted) { render(); syncAll(); } });
  window.addEventListener('storage', () => render());

  $('#backup-btn').addEventListener('click', backupAll);
  $('#restore-btn').addEventListener('click', () => $('#restore-file').click());
  $('#restore-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) restoreAll(file);
  });

  const [en, fr] = await Promise.all(['en', 'fr'].map(loadDict));
  state.dicts = mergeDicts({ en, fr });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  render();
  syncAll();
}

main();
