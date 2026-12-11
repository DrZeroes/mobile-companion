// shared/collection-io.mjs - export / import de collection JSON. Pur + helpers DOM.

export function mergeSections(base, incoming, sections) {
  const out = { ...base };
  for (const s of sections) out[s] = { ...(base[s] || {}), ...(incoming[s] || {}) };
  return out;
}

// Les ids sont des clés JSON → chaînes. catalogIds doit contenir des chaînes.
export function unknownIds(collection, sections, catalogIds) {
  const out = new Set();
  for (const s of sections) {
    for (const id of Object.keys(collection[s] || {})) if (!catalogIds.has(id)) out.add(id);
  }
  return out;
}

export function withUpdated(collection, date = new Date()) {
  return { ...collection, updated: date.toISOString().slice(0, 10) };
}

// Fichiers à proposer au menu de partage, dans l'ordre : Android refuse le .json, d'où le repli en .txt
// (le contenu reste du JSON, l'import accepte les deux).
export function shareCandidates(filename, type) {
  const out = [{ name: filename, type }];
  if (type !== 'text/plain') out.push({ name: filename.replace(/\.[^.]+$/, '') + '.txt', type: 'text/plain' });
  return out;
}

// --- DOM ---
export function downloadJson(obj, filename) {
  downloadText(`${JSON.stringify(obj, null, 2)}\n`, filename, 'application/json');
}

// Sur téléphone/tablette : menu de partage (Drive, mail…). Sinon, ou si le partage est impossible : téléchargement.
function tryShare(text, filename, type) {
  const nav = globalThis.navigator;
  if (!nav?.share || !nav.canShare || !globalThis.matchMedia?.('(pointer: coarse)').matches) return false;
  for (const c of shareCandidates(filename, type)) {
    const file = new File([text], c.name, { type: c.type });
    let ok = false;
    try { ok = nav.canShare({ files: [file] }); } catch { ok = false; }
    if (!ok) continue;
    // Appel synchrone dans le clic (geste utilisateur requis). Annulation = rien ; autre échec = téléchargement.
    nav.share({ files: [file], title: c.name }).catch((err) => {
      if (err?.name !== 'AbortError') saveFile(text, filename, type);
    });
    return true;
  }
  return false;
}

export function downloadText(text, filename, type = 'text/plain') {
  if (!tryShare(text, filename, type)) saveFile(text, filename, type);
}

function saveFile(text, filename, type) {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}
export async function readJsonFile(file) {
  return JSON.parse(await file.text());
}
