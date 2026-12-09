// fgo/js/origins.mjs - œuvre d'origine des servants (collabs et autres œuvres Fate / TYPE-MOON).
// Liste tenue à la main (2026-12) : un servant absent vient de Fate/Grand Order. Les variantes (maillot, Alter, Lily,
// autre classe…) suivent l'œuvre du personnage. Pur, sans DOM.
export const ORIGIN_ORDER = [
  'fgo', 'stayNight', 'zero', 'apocrypha', 'extra', 'prototype', 'kaleid', 'karaNoKyoukai', 'elMelloi',
  'kohaAce', 'requiem', 'strangeFake', 'samuraiRemnant', 'tsukihime', 'mahoyo',
];

const BY_WORK = {
  stayNight: [2, 3, 4, 11, 12, 17, 23, 31, 38, 39, 40, 47, 67, 73, 78, 95, 98, 107, 119, 129, 145, 146, 157, 179, 265, 305, 336, 384], // + hollow ataraxia
  zero: [32, 48, 71, 108, 109, 110, 111, 223],
  apocrypha: [6, 14, 34, 50, 59, 75, 76, 82, 85, 93, 94, 132, 140, 176, 199, 202, 203, 206, 207, 208, 216, 270, 301, 438],
  extra: [5, 13, 18, 33, 49, 52, 61, 62, 65, 74, 90, 102, 123, 128, 138, 163, 164, 165, 166, 167, 175, 220, 235, 244, 266, 285, 326, 387, 421, 424, 425, 445, 457, 458], // EXTRA, CCC, Extella
  prototype: [20, 160],
  kaleid: [136, 137, 236, 286, 388, 449],
  karaNoKyoukai: [91, 92, 200, 448], // 448 Jade Rabbit = Shiki (maillot)
  elMelloi: [37, 241, 242, 243, 472, 473],
  kohaAce: [68, 69, 162, 178, 209, 210, 211, 250, 267, 317],
  requiem: [281, 283, 356],
  strangeFake: [143, 432, 467, 468],
  samuraiRemnant: [404, 405],
  tsukihime: [351, 418],
  mahoyo: [413, 414, 415],
};

export const ORIGINS = Object.fromEntries(Object.entries(BY_WORK).flatMap(([work, ids]) => ids.map((id) => [id, work])));
export const originOf = (id) => ORIGINS[id] || 'fgo';
