# Pokémon GO — Pokédex (phase 1)

Date : 2026-12-11. Quatrième jeu du hub « Mes jeux mobile companion », après FEH, FGO et PTCGP.

## But

Une checklist de Pokédex Pokémon GO : pour chaque espèce ou forme, cocher ce que l'on a obtenu (attrapé, chromatique, chanceux, obscur, purifié, 100 %, Dynamax, Gigamax, Méga). La collection reste dans le navigateur, avec export et import JSON, comme les autres jeux.

Hors périmètre de la phase 1 :
- « Mes Pokémon » (Pokémon individuels avec PC, IV et niveau) : phase 2, avec saisie rapide et niveau calculé. Le Pokédex se cochera alors aussi automatiquement d'après ces Pokémon. Les cases cochées à la main en phase 1 restent valables.
- PvP, raids, événements.

## Données

Source : pokemon-go-api (`https://pokemon-go-api.github.io/pokemon-go-api/api/pokedex.json`). Elle est reconstruite à partir des données du jeu, mise à jour en continu, et donne les noms en anglais et en français, les types, les formes régionales, les Méga, les Gigamax et les images normale et chromatique.

Le script `pogo/scripts/fetch-pogo.mjs` télécharge ce fichier (environ 15 Mo) et écrit `pogo/data/pokedex.json` (quelques centaines de Ko) :

```json
{ "generatedAt": "…", "source": "…", "count": 1410,
  "entries": [ { "key": "6", "dex": 6, "gen": 1, "form": null, "formKind": "base",
                 "name": { "en": "Charizard", "fr": "Dracaufeu" }, "types": ["fire", "flying"],
                 "image": "…pm6.icon.png", "shinyImage": "…pm6.s.icon.png",
                 "mega": true, "gmax": true } ] }
```

- Une entrée par espèce (1024), plus une par forme listée par la source (386), soit environ 1410 entrées. Clé : `"19-ALOLA"`, `"201-A"`.
- `formKind` vaut `base` pour l'espèce, `regional` pour Alola, Galar, Hisui et Paldea (environ 55 entrées), et `other` pour les autres formes : lettres de Zarbi, motifs de Prismillon, Spinda, Deoxys, saisons… Les costumes d'événement ne figurent pas dans la source.
- Méga et Gigamax sont des cases de l'espèce, affichées seulement si `mega` ou `gmax` vaut `true`. Une espèce à deux Méga (X et Y) n'a qu'une case « Méga ».
- La source ne dit pas quels chromatiques, obscurs ou Dynamax sont déjà sortis dans le jeu. Ces cases sont donc proposées pour toutes les espèces.
- Le script refuse d'écrire moins de 1000 entrées, ou une chute de plus de 10 % par rapport au fichier précédent, comme pour les autres jeux.
- Mise à jour automatique : workflow `update-pogo.yml`, chaque jeudi. Il commit seulement si les données changent, en ignorant `generatedAt`.
- Images : liens directs vers le dépôt d'images de pokemon-go-api. Si une image manque, une vignette avec le numéro s'affiche à la place.

## Collection

Clé localStorage : `pogo-collection-v1`.

```json
{ "version": 1, "updated": "2026-12-11",
  "dex": { "6": { "caught": true, "shiny": true }, "19-ALOLA": { "caught": true } } }
```

- Les drapeaux sont `caught`, `shiny`, `lucky`, `shadow`, `purified`, `hundo`, `dynamax`, `gmax` et `mega`. Seuls les drapeaux à `true` sont stockés, et une entrée vide est supprimée.
- Cocher n'importe quel drapeau coche aussi « Attrapé ». Décocher « Attrapé » décoche tout.
- Export : `ma-collection-pogo.json`. L'import propose de remplacer ou de fusionner, avec le dialogue partagé `shared/import-dialog.mjs`. En fusion, les drapeaux sont combinés par OU.
- Hub : entrée `{ id: 'pogo', path: 'pogo/', lsKey: 'pogo-collection-v1', field: 'dex', ready: true }` dans `GAMES`. La carte de l'accueil affiche le nombre d'entrées cochées.

## Interface

Même barre du haut que PTCGP : ← Jeux, Exporter, Importer, thème, FR/EN. Trois onglets.

**Pokédex** (onglet par défaut)
- Une grille de cartes. Chaque carte montre l'image (chromatique si « Chromatique » est cochée), le numéro, le nom dans la langue choisie, les types, et une rangée de petits boutons, un par drapeau. Ces boutons s'allument quand la case est cochée et ont une info-bulle. Ils servent à cocher et décocher.
- Une carte attrapée a un contour vert. Une carte non attrapée est grisée, comme dans le Catalogue FGO.
- Une recherche par nom (français ou anglais) ou par numéro.
- Statut : Tous, Attrapés, Manquants.
- Un panneau « Filtres ⇅ » en boutons, comme les cartes PTCGP :
  - Génération (1 à 9) ;
  - Type ;
  - Forme (normale, régionale, autre) ;
  - « Il me manque » (chromatique, chanceux, obscur, purifié, 100 %, Dynamax, Gigamax, Méga) : affiche les entrées où cette case n'est pas cochée.
- Tri par numéro ou par nom.
- Un compteur « n affichés · x / y attrapés ».

**Stats**
- L'avancement global et par génération, en barres partagées (`shared/stats-bars.mjs`), pour chaque drapeau : attrapés, chromatiques, chanceux, etc.

**À propos**
- La source des données, la date de génération, le fait que la collection reste dans le navigateur, et la mention « site de fan ».

FR/EN suivent le même système i18n que PTCGP : `pogo/i18n/fr.json`, `pogo/i18n/en.json` et le dictionnaire partagé.

## Architecture

Le découpage suit `ptcgp/` :

| Fichier | Rôle |
|---|---|
| `pogo/index.html`, `app.js`, `styles.css` | Coquille, routeur par hash, barre du haut, import map estampillée (`scripts/stamp-modules.mjs`) |
| `pogo/scripts/fetch-pogo.mjs` + `lib/normalize.mjs` | Téléchargement et normalisation, sans DOM, testés avec un extrait de fixture |
| `pogo/js/collection.mjs` | Collection pure et immuable : `emptyCollection`, `migrate`, `setFlag`, `merge` |
| `pogo/js/dex-view.mjs` | Filtres, tri et compteurs, purs |
| `pogo/js/ui/dex.mjs`, `stats-view.mjs`, `about.mjs`, `dom.mjs`, `filters.mjs` | Vues |

## Tests

- Normalisation : espèces, formes (`formKind`), Méga et Gigamax, noms FR.
- Garde-fous du script : nombre minimal d'entrées, chute de plus de 10 %, source en erreur.
- Collection : drapeaux, « Attrapé » implicite, migration tolérante, fusion par OU.
- Filtres et tri : génération, type, « il me manque », recherche FR/EN/numéro.
- Clés i18n présentes dans les deux langues, et import map à jour, comme pour les autres jeux.
