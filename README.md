# Mes jeux mobile companion

Suivi de collection de mes jeux mobile — site statique (GitHub Pages), sans compte :
la collection reste dans le navigateur, export / import JSON, synchronisation en ligne facultative (Firebase, règles dans `firestore.rules`).

| Jeu | Dossier | Catalogue |
|---|---|---|
| Fire Emblem Heroes | `feh/` | wiki Fandom (Cargo API), MAJ quotidienne (`update-feh.yml`) |
| Fate/Grand Order | `fgo/` | Atlas Academy, MAJ quotidienne (`update-fgo.yml`) ; export/import compatible fategc.com |
| Pokémon GO | `pogo/` | pokemon-go-api (Pokédex), MAJ quotidienne (`update-pogo.yml`) ; cases Attrapé, Chromatique, Chanceux, Obscur, Purifié, 100 %, Dynamax, Gigamax, Méga |
| Pokémon TCG Pocket | `ptcgp/` | flibustier/pokemon-tcg-pocket-database (MIT), MAJ quotidienne (`update-ptcgp.yml`) ; import du Google Sheet « PTCGP Tracking » |

Code commun : `shared/` (i18n, thème, export/import, jauges de stats, CSS de base).

## Développement

    node scripts/serve.mjs 8080     # http://localhost:8080/ (hub), /feh/
    node --test                      # tous les tests

## FEH

    node feh/scripts/fetch-heroes.mjs   # régénère feh/data/heroes.json

Spec FEH : `feh-collection-tracker-design.md`. Spec du hub : `docs/superpowers/specs/2026-12-01-mobile-companion-design.md`.

## FGO

    node --max-old-space-size=4096 fgo/scripts/fetch-fgo.mjs   # régénère fgo/data/servants.json + ces.json

Ouvrir `http://localhost:8080/fgo/` après `node scripts/serve.mjs 8080`.

## PTCGP

    node ptcgp/scripts/fetch-ptcgp.mjs   # régénère ptcgp/data/cards.json + sets.json
