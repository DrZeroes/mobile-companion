// shared/cloud-sync.mjs - synchronise la collection d'un jeu avec la copie en ligne. Sans DOM ni Firebase :
// store = { get, set } (localStorage), remote.update(gameId, fn) = lecture + écriture atomiques.
import { merge3, parseCollection, same } from './cloud-merge.mjs';

export const LS_OWNER = 'mc-cloud-owner'; // compte auquel correspondent les copies de base
export const baseKey = (id) => `mc-cloud-base-${id}`;

// Renvoie true si la collection locale a été modifiée par la copie en ligne.
export async function syncGame(game, { store, remote }) {
  const local = parseCollection(store.get(game.lsKey));
  const base = local === undefined ? undefined : parseCollection(store.get(baseKey(game.id)));
  let merged;
  // fn peut être rejouée si un autre appareil écrit en même temps : elle ne touche pas au stockage local.
  await remote.update(game.id, (onlineRaw) => {
    const online = parseCollection(onlineRaw);
    merged = online === undefined ? local : merge3(base, local, online);
    return merged === undefined || same(merged, online) ? null : JSON.stringify(merged);
  });
  if (merged === undefined) return false;
  // L'utilisateur a pu cocher quelque chose pendant l'échange : ses changements sont reportés par-dessus.
  const now = parseCollection(store.get(game.lsKey));
  const final = same(now, local) ? merged : merge3(local, now, merged);
  const changed = !same(final, now);
  if (changed && store.set(game.lsKey, JSON.stringify(final)) === false) throw new Error('local storage full');
  store.set(baseKey(game.id), JSON.stringify(merged));
  return changed;
}

// Un autre compte a déjà été synchronisé sur cet appareil : il faut demander avant de mélanger.
export const otherOwner = (store, uid) => { const o = store.get(LS_OWNER); return !!o && o !== uid; };

export function setOwner(store, uid, games) {
  if (store.get(LS_OWNER) === uid) return;
  for (const g of games) {
    store.remove(baseKey(g.id));
    const raw = store.get(g.lsKey);
    if (raw) store.set(`${g.lsKey}.before-cloud`, raw); // copie de sécurité avant la première fusion
  }
  store.set(LS_OWNER, uid);
}
