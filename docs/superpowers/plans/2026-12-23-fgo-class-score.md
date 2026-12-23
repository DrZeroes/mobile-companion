# FGO Class Score Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Suivre, chiffrer et conseiller les cases des plateaux Class Score dans `fgo/`, et les inclure dans l'export pour IA.

**Architecture:** Les données sont générées chaque nuit par `fgo/scripts/fetch-fgo.mjs`, via la lib pure `fgo/scripts/lib/class-boards.mjs`, dans `fgo/data/class-boards.json`. Toute la logique (chemin, coût, bonus, conseils) est dans le module pur `fgo/js/class-score.mjs`. Trois consommateurs l'utilisent : la vue `fgo/js/ui/class-score.mjs`, l'onglet Ressources et `ai-export.mjs`. L'état utilisateur est stocké dans la section `classScore` de la collection.

**Tech Stack:** JS modules (ESM), pas de framework, `node --test`, SVG inline.

## Global Constraints

- Source : `https://api.atlasacademy.io/export/NA/nice_class_board.json`. Seuls les plateaux d'id < 10000 sont gardés.
- Liens orientés (`prevSquareId` → `nextSquareId`). Les cases `start` (1 et 32) sont débloquables sans rien. Elles coûtent quand même.
- Une case sans effet ni coût est un relais gratuit : elle fait partie du chemin, ne se clique pas et n'est pas conseillée.
- Progression : on compte seulement les cases payantes (62 par plateau NA).
- Poids des conseils : spell 10, np 9, card 6, crit 4, star 2, extra 1, other 1.
- Retrait du stock : jamais sous 0 (`spendItems`). Reverrouiller ne rend rien.
- Textes de l'interface en fr/en. `fr.json` et `en.json` doivent avoir les mêmes clés.
- Export pour IA en anglais.

---

### Task 1: Données `class-boards.json`

**Files:**
- Create: `fgo/scripts/lib/class-boards.mjs`, `fgo/scripts/lib/class-boards.test.mjs`
- Modify: `fgo/scripts/fetch-fgo.mjs` (options `loadClassBoards`, `minClassBoards`, bloc d'écriture), `fgo/scripts/fetch-fgo.test.mjs` (`loadClassBoards: async () => null` dans `base`, plus un test d'écriture), `.github/workflows/update-fgo.yml` (ajouter `fgo/data/class-boards.json` aux listes `git diff` / `git add`)

**Interfaces:**
- Produces :
  - `CB_EXPORT` ;
  - `squareEffect(square) → {kind,name,detail,value}|null` ;
  - `buildClassBoards(raw) → { boards, items }`.

  Formats :
  - `board = { id, name, classes: string[], squares: Square[], lines: [prev,next][] }` ;
  - `Square = { id, x, y, icon?, start?, effect?, cost?: [qp, [itemId, n][]] }` ;
  - `items = { [id]: [name, icon] }`.
- Fichier : `{ generatedAt, source, count, boards, items }`, écrit avec `JSON.stringify(out, null, 1)`. `generatedAt` doit rester sur sa propre ligne pour le `git diff -I` du workflow.

Steps :
- [ ] Écrire les tests de la lib, sur une fixture inline :
  - le plateau JP 10001 est filtré ;
  - le QP part dans `cost[0]` ;
  - un sort de commande donne `kind: 'spell'` ;
  - « Increase Buster Cards Strength by 2% » donne `card` / 2 ;
  - une case vide n'a ni `effect` ni `cost` ;
  - `lines` passe en paires.
- [ ] Les lancer : ils échouent (module absent).
- [ ] Implémenter la lib, puis le bloc dans `run()`. L'ancien fichier est gardé si le téléchargement échoue ou s'il y a moins de `minClassBoards` (9) plateaux.
- [ ] Mettre à jour `fetch-fgo.test.mjs`, ajouter un test d'écriture, et lancer `node --test`.
- [ ] Générer le vrai fichier : `node --max-old-space-size=6144 fgo/scripts/fetch-fgo.mjs`, ou un petit script qui n'appelle que la lib, puis vérifier qu'il contient 9 plateaux de 62 cases payantes.
- [ ] Commit.

### Task 2: Module pur `class-score.mjs` + collection

**Files:**
- Create: `fgo/js/class-score.mjs`, `fgo/js/class-score.test.mjs`
- Modify: `fgo/js/collection.mjs` (section `classScore`, `setClassScore`), `fgo/js/io.mjs` (`classScore` dans `mergeSections`), plus les tests de collection et d'import si un `deepEqual` sur la collection vide casse

**Interfaces (Produces):**
- Valeurs : `WEIGHTS` ; `isFree(square)`.
- Chemin :
  - `pathTo(board, unlocked, id) → number[]|null` : `[]` si la case est déjà débloquée, `null` si elle est injoignable ;
  - `unlockWithPath(board, unlocked, id) → { unlocked, added }|null` ;
  - `relock(board, unlocked, id) → number[]` : enlève aussi ce qui n'est plus relié.
- Coût :
  - `targetPathIds(board, unlocked, target) → number[]` ;
  - `boardCost(board, ids) → { qp, items, exp:0, embers:0, grails:0 }` (forme `sumCosts`) ;
  - `classScoreCosts(collection, boards) → cost[]`, un coût par plateau visé.
- `bonuses(board, unlocked) → { list:[{label,kind,value}], spells, spellTotal, done, total }`.
- `advice(board, unlocked, stock, n=5) → [{ id, square, path, cost, missing:[{id,n}], qpShort, ready, score }]`.
- Collection :
  - `classScore: { [boardId]: { unlocked:number[], target:number[] } }` ;
  - `setClassScore(col, boardId, { unlocked, target })` : normalise, retire de `target` ce qui est débloqué, et supprime le plateau s'il devient vide.

Steps :
- [ ] Écrire les tests sur un plateau fixture : départ A → B(relais) → C ; A → D(spell). Cas à couvrir :
  - `pathTo(C)` vaut `[A, B, C]` ;
  - `relock(A)` vide tout ;
  - coût du chemin ;
  - bonus cumulés ;
  - `advice` met D (spell) devant C ;
  - un matériau manquant rétrograde la case ;
  - normalisation de la collection.
- [ ] Les lancer : ils échouent.
- [ ] Implémenter, puis lancer `node --test` : tout passe.
- [ ] Commit.

### Task 3: Onglet Class Score + Ressources

**Files:**
- Create: `fgo/js/ui/class-score.mjs`
- Modify :
  - `fgo/app.js` : `VIEW_MODULES.classScore`, `defaultPrefs().classScore = { board: 1 }` ;
  - `fgo/index.html` : bouton d'onglet après Ressources ;
  - `fgo/js/ui/resources.mjs` : ajouter `classScoreCosts` aux besoins et donner leur besoin aux lignes `otherItems` (Sable d'étoiles id 50), sans doublon ;
  - `fgo/i18n/fr.json`, `fgo/i18n/en.json` : clés `nav.classScore`, `cs.*` ;
  - `fgo/styles.css`.

La vue contient :
- les boutons des plateaux ;
- la progression `done/total` et les bonus ;
- le SVG (traits orientés, cercles d'état `is-done`, `is-target`, `is-open`, `is-locked`, `is-free`) ;
- le panneau de la case choisie :
  - effet, coût du chemin avec noms et icônes (servant-mats `items`, sinon `boards.items`), et les cases du chemin ;
  - « Débloquée (+ chemin) » : `confirm` du coût, puis `spendItems` et `setClassScore` ;
  - « Viser » / « Ne plus viser » ;
  - « Reverrouiller » ;
- le coût total des cases visées ;
- le bouton « Prochaines cases conseillées » : `advice()`, avec « Viser » et 📍 `ctx.openFarmDetail(id)` pour un matériau manquant.

Steps :
- [ ] Implémenter, puis lancer `node --test` (dont le test des clés i18n).
- [ ] Vérifier dans le navigateur, sur un serveur statique local : choisir Saber, débloquer une case lointaine (le chemin se coche et le stock baisse), viser, consulter les conseils, voir les besoins dans Ressources.
- [ ] Commit.

### Task 4: Export pour IA

**Files:**
- Modify: `fgo/js/ai-export.mjs` (option `classBoards`), `fgo/js/ai-export.test.mjs`, `fgo/app.js` (charge `data/class-boards.json` pour l'export)

Contenu de la section :
- titre `## Class Score (N)` ;
- tableau `| Board | Classes | Squares | Bonuses | Command spells |`, une ligne par plateau commencé ;
- phrase finale : « Class Score bonuses apply to every servant of the board's classes. » ;
- section omise si aucun plateau n'est commencé.

Steps :
- [ ] Écrire le test (section présente et contenu, absente sans plateau), le lancer (échec), implémenter, le relancer (succès).
- [ ] Commit, fusionner dans `main`, pousser.
