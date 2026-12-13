// shared/cloud-merge.mjs - fusion à trois voies de deux copies d'une collection (locale / en ligne). Pur.
// base = dernière version synchronisée. Elle permet de distinguer « ajouté ici » de « supprimé là-bas ».

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Égalité profonde, sans tenir compte de l'ordre des clés.
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
}

// undefined = absent. Une modification l'emporte sur une suppression. Même champ modifié des deux côtés :
// la copie locale gagne, sauf à la première synchro (pas de base) où la copie en ligne fait référence.
export function merge3(base, local, remote) {
  if (same(local, remote)) return local;
  if (base !== undefined) {
    if (same(local, base)) return remote;
    if (same(remote, base)) return local;
  }
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const get = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
    const out = {};
    for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const v = merge3(get(b, k), get(local, k), get(remote, k));
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return base === undefined ? remote : local;
}

// Texte JSON → collection, ou undefined si absente ou illisible.
export function parseCollection(raw) {
  if (!raw) return undefined;
  try {
    const v = JSON.parse(raw);
    return isObj(v) ? v : undefined;
  } catch { return undefined; }
}
