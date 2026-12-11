# Pokémon GO Pokédex (phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `pogo/` game to the mobile-companion hub. It is a Pokédex checklist: about 1410 species and forms, 9 flags per entry, filters, stats, and JSON export/import.

**Architecture:** `pogo/` is a static site with the same structure as `ptcgp/`: vanilla ES modules, no build step, hash router, localStorage collection, and `shared/` helpers for i18n, theme, import dialog, collection I/O and stats bars. A Node script normalizes the pokemon-go-api `pokedex.json` into `pogo/data/pokedex.json`, and a weekly GitHub workflow refreshes it.

**Tech Stack:** Node 20 (`node --test`, global `fetch`), browser ES modules, plain CSS, GitHub Actions.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-12-11-pogo-pokedex-design.md`.
- localStorage keys:
  - `pogo-collection-v1`
  - `pogo-lang`
  - `pogo-theme`
  - `pogo-view`
  - `pogo-prefs`
- Collection shape: `{ version: 1, updated: 'YYYY-MM-DD', dex: { [key]: { [flag]: true } } }`.
- Flags, in this order: `caught`, `shiny`, `lucky`, `shadow`, `purified`, `hundo`, `dynamax`, `gmax`, `mega`.
- Setting any flag also sets `caught`. Clearing `caught` clears every flag. An empty entry is deleted.
- Source URL: `https://pokemon-go-api.github.io/pokemon-go-api/api/pokedex.json`.
- The fetch script refuses to write when there are fewer than 1000 entries, or when the count drops by more than 10% from the previous file.
- Export filename: `ma-collection-pogo.json`. A merge-import combines flags with OR.
- Hub entry: `{ id: 'pogo', path: 'pogo/', lsKey: 'pogo-collection-v1', field: 'dex', ready: true }`.
- After every JS change, run `node scripts/stamp-modules.mjs`. Every test suite runs with `node --test` from the repo root.
- No `innerHTML`. Use the `h()` helper.

---

### Task 1: Normalization + fetch script + workflow

**Files:**
- Create: `pogo/scripts/lib/normalize.mjs`, `pogo/scripts/lib/normalize.test.mjs`, `pogo/scripts/fetch-pogo.mjs`, `pogo/scripts/fetch-pogo.test.mjs`, `pogo/data/pokedex.json` (generated), `.github/workflows/update-pogo.yml`

**Interfaces:**
- Produces: `normalizePokedex(raw) → entries[]`. Each entry is `{ key, dex, gen, form, formKind: 'base'|'regional'|'other', name: { en, fr }, types: [string], image, shinyImage, mega: bool, gmax: bool }`.
- Produces: `run({ fetchImpl, outDir, now, minEntries = 1000, maxDropRatio = 0.9 })`, which writes `pokedex.json` as `{ generatedAt, source, count, entries }`.

Normalization rules:
- `key` is `String(dexNr)` for a species, and `${dexNr}-${suffix}` for a form, where `suffix = formId.replace(`${id}_`, '')`.
- A species whose `assets` is null and which has forms is not emitted (for example Unown). Its forms are emitted.
- A form's image is `form.assets`, or else the `assetForms` entry with `form === formId && !costume`, or else `null`.
- A form's name is the form's own name when it differs from the species name. Otherwise it is `${speciesName} (${prettySuffix})`, where `prettySuffix` is the suffix with `_` replaced by a space, in lowercase with the first letter capitalized. A one-character suffix stays as is.
- `formKind` is `regional` when the suffix matches `/^(ALOLA|GALARIAN|HISUIAN|PALDEA)/`. Otherwise it is `other`.
- `types` are lowercase type keys: `POKEMON_TYPE_FIRE` → `fire`.
- `gen` is `generation`.
- Entries are sorted by dex number, then base before forms, then form suffix.

- [ ] **Step 1: Write the failing test.** Use a fixture of 3 raw species:
  - Charizard (6), with mega and gmax;
  - Rattata (19), with an ALOLA form that has assets;
  - Unown (201), with no assets, forms A and QUESTION_MARK that have no assets, and `assetForms` that includes one costume entry.

  Expected:
  - keys `['6', '19', '19-ALOLA', '201-A', '201-QUESTION_MARK']`;
  - `formKind` values `base, base, regional, other, other`;
  - the Unown A name is `{ en: 'Unown (A)', fr: 'Zarbi (A)' }`;
  - Charizard has `mega: true` and `gmax: true`;
  - Charizard's types are `['fire', 'flying']`;
  - the Unown A image comes from `assetForms`, not from the costume entry.
- [ ] **Step 2:** Run `node --test pogo/scripts/lib/normalize.test.mjs`. It should fail with a module-not-found error.
- [ ] **Step 3:** Implement `normalize.mjs` following the rules above.
- [ ] **Step 4:** Run the test. It should pass.
- [ ] **Step 5:** Write the `fetch-pogo.mjs` test. `run()` gets a fake `fetchImpl` that returns the fixture, `minEntries: 1`, and a temporary `outDir`. Check that:
  - it writes `{ count: 5, entries }`;
  - it rejects with `/refusing to write/` when the count is below `minEntries`;
  - it rejects when the count drops by more than 10% from a previous file that has `count: 100`;
  - an HTTP 500 rejects.
- [ ] **Step 6:** Implement `fetch-pogo.mjs`, modeled on `ptcgp/scripts/fetch-ptcgp.mjs`: `previousCount`, the guards, and `invokedDirectly`. The User-Agent is `DEFAULT_UA` from `fgo/scripts/lib/atlas.mjs`.
- [ ] **Step 7:** Run `node pogo/scripts/fetch-pogo.mjs`. Expect about 1400 entries written.
- [ ] **Step 8:** Write `update-pogo.yml`, copied from `update-ptcgp.yml` with these changes: cron `0 6 * * 4`, run `node pogo/scripts/fetch-pogo.mjs`, diff and add `pogo/data/pokedex.json`, bot name `pogo-bot`.
- [ ] **Step 9:** Commit with `feat(pogo): données Pokédex (pokemon-go-api) + MAJ hebdo`.

### Task 2: Collection + I/O

**Files:**
- Create: `pogo/js/collection.mjs`, `pogo/js/collection.test.mjs`

**Interfaces:**
- Produces:
  - `FLAGS` (array, in the order of Global Constraints);
  - `emptyCollection(today)`;
  - `migratePogoCollection(raw)`, which drops unknown flags and non-`true` values, adds the implicit `caught`, and removes empty entries;
  - `setFlag(col, key, flag, on)`, which applies the caught rules;
  - `planImport(json, current, { merge })`, which throws `import.error` when the JSON has no `dex` object and ORs flags when merging;
  - `flagsOf(col, key)`, which returns `{}` when the key has nothing.

- [ ] **Step 1: Write the failing tests:**
  - `setFlag(empty, '6', 'shiny', true)` gives `dex['6']` equal to `{ caught: true, shiny: true }`;
  - `setFlag(…, '6', 'caught', false)` removes `'6'`;
  - `setFlag(…, '6', 'shiny', false)` keeps `caught`;
  - migrate `{ dex: { a: { shiny: true, bogus: true, lucky: 'x' }, b: {} } }` gives `{ a: { caught: true, shiny: true } }`;
  - a merge-import of `{ a: { lucky: true } }` into `{ a: { shiny: true } }` gives `{ caught, shiny, lucky }`;
  - a replace-import keeps only the incoming entries.
- [ ] **Step 2:** Run the tests. They should fail.
- [ ] **Step 3:** Implement the module.
- [ ] **Step 4:** Run the tests. They should pass.
- [ ] **Step 5:** Commit.

### Task 3: View logic (filters, sort, counts)

**Files:**
- Create: `pogo/js/dex-view.mjs`, `pogo/js/dex-view.test.mjs`

**Interfaces:**
- Consumes: entries from Task 1 and `flagsOf` from Task 2.
- Produces:
  - `filterEntries(entries, dex, { query, status: 'all'|'caught'|'missing', gens: [n], types: [t], formKinds: [k], missing: [flag], lang })`. The query matches the en name, the fr name, or the dex number (`#6` or `6`). `missing` keeps an entry only if every listed flag is absent and applicable: `mega` and `gmax` are applicable only when the entry has `mega` or `gmax` true.
  - `sortEntries(list, sort: 'dex-asc'|'dex-desc'|'name-asc'|'name-desc', lang)`.
  - `applicableFlags(entry) → FLAGS` without `mega` and `gmax` when they do not apply.
  - `progress(entries, dex, flag) → { owned, total }`, counted only over entries where the flag is applicable.
  - `GENS` = `[1..9]`.
  - `TYPES` = the 18 type keys.

- [ ] **Step 1:** Write failing tests for each function, using a 5-entry fixture.
- [ ] **Step 2:** Run the tests. They should fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. They should pass.
- [ ] **Step 5:** Commit.

### Task 4: App shell, Pokédex view, Stats, About, i18n, hub

**Files:**
- Create:
  - `pogo/index.html`, `pogo/app.js`, `pogo/styles.css`
  - `pogo/js/ui/dom.mjs` (copied from `ptcgp/js/ui/dom.mjs`), `pogo/js/ui/dex.mjs`, `pogo/js/ui/stats-view.mjs`, `pogo/js/ui/about.mjs`
  - `pogo/i18n/fr.json`, `pogo/i18n/en.json`, `pogo/i18n/i18n-keys.test.mjs`
  - `shared/icons/pogo.svg`
- Modify:
  - `shared/hub-counts.mjs` (+pogo) and `shared/hub-counts.test.mjs`
  - `shared/i18n/{fr,en}.json` (`game.pogo`) and `shared/i18n/i18n-keys.test.mjs`
  - `shared/i18n/i18n-layers.test.mjs` (+pogo page)
  - `scripts/stamp-modules.mjs` (`PAGES` += `pogo/index.html`)
  - `README.md` (games list)

**Interfaces:**
- Consumes: Tasks 1 to 3.
- `app.js` follows `ptcgp/app.js`:
  - `VIEW_MODULES` = `{ dex, stats, about }`, default view `dex`;
  - `state.entries`, `state.byKey`, `state.meta`;
  - export and import (`planImport` + `askImportMode`);
  - no detail panel.
- `dex.mjs`:
  - controls: search, a status segmented control with counts, sort (N° / Nom), and a `Filtres ⇅` panel with chips for Génération, Type, Forme and Il me manque;
  - a grid of cards rendered with `pagedGrid` (copied into `dom.mjs`);
  - each card shows the image (shiny image when the `shiny` flag is set; fallback `#dex`), the number, the name and type chips;
  - each card has a row of flag toggle buttons (`aria-pressed`, title = flag label). A click calls `setFlag` and saves, then re-renders that card only;
  - caught cards get an `is-caught` outline; uncaught cards are greyed;
  - a counter shows `n affichés · x / y attrapés`.
- `stats-view.mjs`: for each flag, `barBlock` with global and per-generation rows, using `progress`.
- `about.mjs`: source link, date, privacy, fan site.

- [ ] **Step 1:** Update the shared tests first, so they fail:
  - hub GAMES includes pogo;
  - the i18n layers test covers the pogo page;
  - the shared keys include `game.pogo`.
- [ ] **Step 2:** Run `node --test`. The new assertions should fail.
- [ ] **Step 3:** Implement the shell, the views, the i18n files and the hub entry. Run `node scripts/stamp-modules.mjs`.
- [ ] **Step 4:** Run `node --test`. Everything should pass.
- [ ] **Step 5: Check in the browser.**
  - Start `node scripts/serve.mjs 8080`, then load `pogo/index.html` with headless Edge at 1100 px and 400 px wide.
  - Check that cards render, that toggling the shiny flag swaps the image and sets caught, that the filters work, and that the Stats tab renders.
  - Check that the hub page shows the Pokémon GO tile.
- [ ] **Step 6:** Commit with `feat(pogo): Pokédex Pokémon GO (phase 1)`.

## Self-review

- Spec coverage:
  - data and normalization: Task 1;
  - guards and workflow: Task 1;
  - collection rules and export/import: Task 2, plus Task 4 for the buttons;
  - filters, sort and counter: Tasks 3 and 4;
  - stats, about, hub, i18n: Task 4.
- Names are consistent across tasks: `FLAGS`, `setFlag`, `flagsOf`, `planImport`, `filterEntries`, `sortEntries`, `applicableFlags`, `progress`.
