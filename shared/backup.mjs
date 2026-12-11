// shared/backup.mjs - sauvegarde globale : les collections des 4 jeux dans un seul fichier. Pur.
export const BACKUP_KIND = 'mobile-companion-backup';

// games : [{ id, lsKey }] ; read(key) → chaîne brute ou null.
export function buildBackup(games, read, date = new Date()) {
  const out = { kind: BACKUP_KIND, version: 1, created: date.toISOString().slice(0, 10), games: {} };
  for (const g of games) {
    const raw = read(g.lsKey);
    if (!raw) continue;
    try {
      const col = JSON.parse(raw);
      if (col && typeof col === 'object') out.games[g.id] = col;
    } catch { /* collection illisible : ignorée */ }
  }
  return out;
}

export const isBackup = (obj) => obj?.kind === BACKUP_KIND && !!obj.games && typeof obj.games === 'object';

// Entrées à restaurer, dans l'ordre des jeux connus : [{ id, lsKey, collection }]. Lève une erreur si ce n'est pas une sauvegarde.
export function restorePlan(obj, games) {
  if (!isBackup(obj)) throw new Error('not a backup');
  return games
    .filter((g) => obj.games[g.id] && typeof obj.games[g.id] === 'object' && !Array.isArray(obj.games[g.id]))
    .map((g) => ({ id: g.id, lsKey: g.lsKey, collection: obj.games[g.id] }));
}

// Import dans un jeu : une sauvegarde globale donne la collection du jeu, sinon le fichier tel quel.
export function collectionFor(obj, gameId) {
  if (!isBackup(obj)) return obj;
  const col = obj.games[gameId];
  if (!col) throw new Error(`no ${gameId} in backup`);
  return col;
}
