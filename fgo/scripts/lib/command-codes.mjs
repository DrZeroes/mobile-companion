// fgo/scripts/lib/command-codes.mjs - Command Codes depuis les exports Atlas Academy
// (JP nice_command_code_lang_en + NA nice_command_code). Pur : les exports sont passés en argument.
import { effect } from './mystic-codes.mjs';

export const CC_EXPORTS = { jp: 'JP/nice_command_code_lang_en.json', na: 'NA/nice_command_code.json' };

const firstOf = (o) => (o && typeof o === 'object' ? Object.values(o)[0] || null : null);

// Triés par n° de collection (= ordre de sortie). detail : texte anglais, seulement si sorti en NA.
export function buildCommandCodes(jp, na) {
  const naById = new Map((na || []).map((c) => [c.id, c]));
  return (jp || []).map((c) => {
    const n = naById.get(c.id);
    const detail = (n?.skills || []).map((s) => s.detail).filter(Boolean).join(' / ') || null;
    return {
      id: c.id,
      no: c.collectionNo,
      name: n?.name || c.name,
      rarity: c.rarity || 0,
      image: firstOf(c.extraAssets?.faces?.cc),
      art: firstOf(c.extraAssets?.charaGraph?.cc),
      illustrator: c.illustrator || null,
      naAvailable: !!n,
      detail,
      fx: (c.skills || []).flatMap((s) => (s.functions || []).map(effect)),
    };
  }).sort((a, b) => a.no - b.no);
}
