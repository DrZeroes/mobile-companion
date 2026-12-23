# FGO · Class Score (plateaux de classe)

Validé avec Thomas le 2026-12-23. Portée choisie : suivi + coût + conseils, et ajout à l'export pour IA.

## But

Suivre les cases débloquées des plateaux Class Score de son compte. Viser des cases et voir leur coût dans les Ressources. Retirer ce coût du stock quand une case est débloquée. Être conseillé sur les prochaines cases. Les bonus obtenus figurent dans l'export pour IA.

## Données

- Source : Atlas Academy, région NA, `https://api.atlasacademy.io/export/NA/nice_class_board.json`. C'est la même source que le reste de la partie FGO.
- Le fichier contient 9 plateaux :

  | Plateau | Classes | Nombre de cases |
  |---|---|---|
  | Saber, Archer, Lancer, Rider, Caster, Assassin, Berserker | une classe chacun | 81 à 87 |
  | Extra I | Shielder, Ruler, Avenger, Moon Cancer | 90 |
  | Extra II | Alter Ego, Foreigner, Pretender, Beast | 91 |

- `fgo/scripts/fetch-fgo.mjs`, via un nouveau `fgo/scripts/lib/class-boards.mjs`, écrit `fgo/data/class-boards.json`, réduit à l'essentiel :
  - par plateau : `id`, `name`, `classes`, `squares`, `lines`.
  - par case :
    - `id`, `x`, `y` (posX/posY), `icon` ;
    - `flags` (`start`, `blank`) ;
    - `effect`, avec la forme `{ kind, name, detail, value }` ;
    - `cost`, avec la forme `[qp, [[itemId, n], …]]`, comme dans servant-mats.json.
  - les cases sans effet ni coût (simples relais) sont gardées, parce qu'elles font partie du chemin.
- `effect.kind` est déduit de l'effet de la case :

  | `kind` | Effet dans les données Atlas |
  |---|---|
  | `np` | NP Strength Up |
  | `card` | Buster / Arts / Quick Card Strength Up |
  | `crit` | Critical Strength Up, en général ou par couleur |
  | `star` | C. Star Drop Rate Up |
  | `extra` | Extra Attack effectiveness |
  | `spell` | targetCommandSpell, l'amélioration d'un sort de commande |
  | `other` | tout le reste |

- La valeur (`value`, en %) est lue depuis le texte de l'effet (« by 2% »). Ce texte reste affiché tel quel.
- Le fichier est ajouté à la MAJ quotidienne : liste `git diff`/`git add` de `.github/workflows/update-fgo.yml`.

## Collection

- Nouvelle section `classScore` : `{ [boardId]: { unlocked: [squareId…], target: [squareId…] } }`. Elle est normalisée dans `collection.mjs` (ids uniques, triés) et vaut `{}` par défaut.
- Elle suit la sauvegarde locale et la synchro cloud existantes, sans rien de plus.
- Les cases `start` comptent toujours comme débloquées.

## Module pur `fgo/js/class-score.mjs` (+ `class-score.test.mjs`)

- `neighbours(board)` : les voisins de chaque case, d'après `lines`. Un trait se parcourt dans les deux sens.
- `unlockable(board, unlocked)` : les cases non débloquées voisines d'une case débloquée.
- `pathTo(board, unlocked, squareId)` : le plus court chemin (parcours en largeur) depuis la zone débloquée jusqu'à la case. Les cases intermédiaires y sont incluses.
- `unlockWithPath(...)` : débloquer une case débloque aussi son chemin. C'est ce qui évite de cocher 80 cases une à une.
- `boardCost(board, squareIds)` : la somme des coûts, au format `{ qp, items }` de `projects.mjs`.
- `bonuses(board, unlocked)` : les totaux par effet (ex. Buster +8 %, NP +5 %) et le nombre de sorts de commande améliorés.
- `advice(board, unlocked, stock, n = 5)` : les n meilleures prochaines cases.
  - Candidates : les cases visables, avec leur chemin.
  - Poids par effet : spell 10, np 9, card 6, crit 4, star 2, extra 1, other 1.
  - Score = poids × valeur relative ÷ nombre de cases du chemin. On privilégie l'effet utile et proche.
  - Une case dont un matériau manque au stock est rétrogradée, et le matériau manquant est indiqué.
  - Le tri est stable : en cas d'égalité, l'id le plus petit passe d'abord.

## Écran : nouvel onglet « Class Score »

- `fgo/index.html` : nouvel onglet. `fgo/js/ui/class-score.mjs` : la vue.
- En haut : le choix du plateau (9 boutons), puis la progression « 34/82 cases ».
- Le résumé des bonus obtenus est en texte.
- Le plateau est un SVG, dessiné à partir de `x`/`y` et `lines`. Une case a trois états :

  | État | Rendu |
  |---|---|
  | débloquée | pleine |
  | visée | contour de couleur |
  | verrouillée | grisée |

  Les cases débloquables sont mises en évidence.
- Un clic sur une case ouvre son panneau : icône, effet, coût (avec les noms FR des objets, comme dans les Ressources), longueur du chemin. Les boutons :
  - « Débloquée (+ chemin) », qui retire aussi le coût du stock (voir plus bas) ;
  - « Viser » / « Ne plus viser » ;
  - « Reverrouiller », en cas d'erreur de saisie, sans rien rendre au stock.
- Le bouton « Prochaines cases conseillées » liste le résultat de `advice()`. Chaque ligne a un bouton « Viser ». Un matériau manquant renvoie à sa fiche « Où farmer », qui existe déjà.
- Le texte passe par i18n (fr/en), avec les clés dans `fgo/i18n/*.json`. Le test des clés i18n doit passer.

## Ressources

- Les cases visées et pas encore débloquées s'ajoutent aux besoins, comme un projet de servant : une ligne par plateau, « Class Score · Saber ».
- Débloquer une case retire du stock le coût de cette case et de son chemin, sans descendre sous 0. C'est la même règle que « retirer du stock » des projets. Une confirmation affiche ce qui sera retiré.

## Export pour IA

- `ai-export.mjs` : nouvelle section `## Class Score`, en anglais comme le reste. Elle a une ligne par plateau commencé :

  ```
  | Board | Classes | Squares | Bonuses | Command spells |
  ```

  Exemple de ligne :

  ```
  | Saber | Saber | 34/82 | Buster +8%, NP damage +5%, Quick crit +18% | 3 upgraded |
  ```

- Une phrase sous le tableau rappelle que ces bonus s'appliquent à tous les servants de la classe.
- La section est omise si aucun plateau n'est commencé.
- Tests dans `ai-export.test.mjs`.

## Hors périmètre

- Les plateaux JP seulement (10001 à 10009, 16 cases), qui ne sont pas encore sur NA.
- L'import automatique depuis le jeu : il n'existe aucune source.
- Rendre les matériaux au stock quand on reverrouille une case.

## Tests

- `node --test` doit passer, avec un petit plateau fixture dans `fgo/js/fixtures/` et ces tests :
  - voisins ;
  - chemin ;
  - déblocage avec chemin ;
  - coût ;
  - bonus ;
  - ordre des conseils ;
  - rétrogradation quand un matériau manque ;
  - normalisation de la collection ;
  - export pour IA.
- Le script de données est testé sur une fixture réduite de `nice_class_board.json`, comme les autres libs de `fgo/scripts`.
