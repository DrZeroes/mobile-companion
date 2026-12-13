// shared/cloud.mjs - compte Google + Firestore. Le SDK n'est chargé que si l'utilisateur se connecte (ou l'est déjà).
import { syncGame, setOwner, otherOwner, LS_OWNER } from './cloud-sync.mjs';

// Configuration publique par conception : la protection vient de firestore.rules, pas de ces valeurs.
const CONFIG = {
  apiKey: 'AIzaSyBIhIHAkVB2RF1gPZDZahSqC3pcf4zZBY8',
  authDomain: 'mobile-companion-c3f18.firebaseapp.com',
  projectId: 'mobile-companion-c3f18',
  storageBucket: 'mobile-companion-c3f18.firebasestorage.app',
  messagingSenderId: '682526109410',
  appId: '1:682526109410:web:57c895d9c5f2eb3accf8bb',
};
const SDK = 'https://www.gstatic.com/firebasejs/13.5.0';
const LS_ON = 'mc-cloud';

export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  remove(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
export const cloudEnabled = () => store.get(LS_ON) === '1';

let sdk = null;
export function loadSdk() {
  sdk ??= Promise.all(['app', 'auth', 'firestore-lite'].map((m) => import(`${SDK}/firebase-${m}.js`)))
    .then(([app, auth, fs]) => {
      const a = app.initializeApp(CONFIG);
      return { auth, fs, authInst: auth.getAuth(a), db: fs.getFirestore(a) };
    })
    .catch((err) => { sdk = null; throw err; }); // hors ligne : on pourra réessayer
  return sdk;
}

export async function currentUser() {
  const { authInst } = await loadSdk();
  await authInst.authStateReady();
  return authInst.currentUser;
}

// confirmOther() : demandé si l'appareil contient déjà les données d'un autre compte. Renvoie l'utilisateur ou null.
export async function signIn(games, confirmOther) {
  const { auth, authInst } = await loadSdk();
  const provider = new auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const { user } = await auth.signInWithPopup(authInst, provider);
  if (otherOwner(store, user.uid) && !confirmOther()) { await auth.signOut(authInst); return null; }
  setOwner(store, user.uid, games);
  store.set(LS_ON, '1');
  return user;
}

export async function signOut() {
  store.remove(LS_ON);
  const { auth, authInst } = await loadSdk();
  await auth.signOut(authInst);
}

function remoteFor({ fs, db }, uid) {
  return {
    update: (gameId, fn) => fs.runTransaction(db, async (tx) => {
      const ref = fs.doc(db, 'users', uid, 'games', gameId);
      const snap = await tx.get(ref);
      const next = fn(snap.exists() ? snap.data().data : null);
      if (next !== null) tx.set(ref, { data: next, updatedAt: fs.serverTimestamp() });
    }),
  };
}

// Synchronise les jeux donnés ; renvoie la liste de ceux dont la collection locale a changé.
// Lève 'signed-out' si la session a expiré.
export async function syncGames(games) {
  const s = await loadSdk();
  const user = await currentUser();
  if (!user || store.get(LS_OWNER) !== user.uid) throw new Error('signed-out');
  const remote = remoteFor(s, user.uid);
  const run = async () => {
    const changed = [];
    for (const g of games) if (await syncGame(g, { store, remote })) changed.push(g.id);
    return changed;
  };
  // Une seule synchro à la fois, tous onglets confondus.
  return navigator.locks ? navigator.locks.request('mc-cloud-sync', run) : run();
}
