// shared/cloud-game.mjs - synchro en ligne dans la page d'un jeu : pastille ☁ + envoi après chaque changement.
import { GAMES } from './hub-counts.mjs';
import { store, cloudEnabled, syncGames } from './cloud.mjs';

// t() : traducteur courant ; reload() : recharge la collection depuis le localStorage et redessine.
// Renvoie { saved } à appeler après chaque enregistrement local.
export function attachCloud(gameId, { t, reload }) {
  const game = GAMES.find((g) => g.id === gameId);
  let lastRaw = store.get(game.lsKey);
  let timer = 0;
  let running = false;
  let again = false;

  // Un autre onglet (ou l'accueil) a pu changer la collection : sans relecture, on écraserait ses données.
  const refresh = () => {
    const raw = store.get(game.lsKey);
    if (raw === lastRaw) return;
    lastRaw = raw;
    reload();
  };
  window.addEventListener('storage', (e) => { if (e.key === game.lsKey || e.key === null) refresh(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });

  const badge = document.createElement('a');
  badge.id = 'cloud-status';
  badge.className = 'lang';
  badge.href = '../';
  badge.hidden = true;
  document.querySelector('.topbar-right').prepend(badge);
  const show = (status) => {
    badge.hidden = !cloudEnabled();
    badge.textContent = { busy: '☁ …', ok: '☁ ✓', error: '☁ ⚠', out: '☁ ✕' }[status];
    badge.title = t(`cloud.${status}`);
    badge.setAttribute('aria-label', badge.title);
  };

  async function sync() {
    clearTimeout(timer);
    if (!cloudEnabled()) { badge.hidden = true; return; }
    if (running) { again = true; return; }
    running = true;
    show('busy');
    try {
      await syncGames([game]);
      refresh();
      show('ok');
    } catch (err) {
      if (err.message !== 'signed-out') console.error('cloud', err);
      show(err.message === 'signed-out' ? 'out' : 'error');
    }
    running = false;
    if (again) { again = false; sync(); }
  }

  window.addEventListener('online', sync);
  document.addEventListener('visibilitychange', sync); // départ : envoi immédiat ; retour : relecture
  sync();
  return {
    saved() {
      lastRaw = store.get(game.lsKey);
      if (!cloudEnabled()) return;
      clearTimeout(timer);
      timer = setTimeout(sync, 1500);
    },
  };
}
