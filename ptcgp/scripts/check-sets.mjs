// ptcgp/scripts/check-sets.mjs - échoue si une extension déjà sortie manque au catalogue (GitHub prévient alors par e-mail).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fetchSetList, withCodes } from './lib/spare.mjs';

// list : extensions de Serebii ; sets : celles du site.
export function missingSets(list, sets, today) {
  return withCodes(list, sets).filter((s) => !s.code && (!s.releaseDate || s.releaseDate <= today));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { sets } = JSON.parse(await readFile(new URL('../data/sets.json', import.meta.url), 'utf8'));
  const missing = missingSets(await fetchSetList(), sets, new Date().toISOString().slice(0, 10));
  if (missing.length) {
    console.error(`::error::Extensions absentes du site : ${missing.map((s) => s.name).join(', ')}`);
    process.exitCode = 1;
  } else console.log('[check-sets] aucune extension manquante');
}
