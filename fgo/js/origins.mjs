// fgo/js/origins.mjs - œuvre d'origine des servants (collabs et autres œuvres Fate / TYPE-MOON).
// Liste tenue à la main (2026-12) : un servant absent vient de Fate/Grand Order. Pur, sans DOM.
export const ORIGIN_ORDER = [
  'fgo', 'stayNight', 'zero', 'apocrypha', 'extra', 'prototype', 'kaleid', 'karaNoKyoukai', 'elMelloi',
  'kohaAce', 'requiem', 'strangeFake', 'samuraiRemnant', 'tsukihime', 'mahoyo',
];

const BY_WORK = {
  stayNight: [2, 3, 11, 12, 17, 23, 31, 39, 40, 47, 95, 107, 305, 336], // + hollow ataraxia
  zero: [32, 48, 71, 108, 109, 110, 111],
  apocrypha: [6, 14, 34, 50, 59, 75, 76, 82, 85, 93, 94, 140, 199, 203, 206, 207, 208],
  extra: [5, 13, 18, 33, 49, 52, 62, 65, 74, 123, 163, 164, 165, 166, 167, 235, 244, 424, 425], // EXTRA, CCC, Extella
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
