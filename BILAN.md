# Ryblox Studio — bilan (20 décembre 2026)

## Ce que j'avais en main
Seulement 3 modules purs (`model.ts`, `ops.ts`, `rig.ts`), le script `e2e-setup.sh` et l'aperçu `apercu-rig.png`.
Je n'avais PAS : l'application Next.js, le rendu/éditeur Three.js, le code Supabase, `package.json`,
`supabase/migrations`, `supabase/tests/00_supabase_stubs.sql`, `scripts/e2e-rest-proxy.mjs`.
Rien n'a été supprimé ni réécrit de zéro ; aucune donnée ni base touchée.

## Lancer
    npm install        # installe seulement TypeScript
    npm run typecheck
    npm test           # Node 22.6+ (testé avec Node 22.24)

## Corrigé (chaque défaut a d'abord été mis en évidence par un test qui échouait)
- rig.ts : les chaussures étaient entièrement SOUS le sol (y de -0,12 à 0). Elles reposent maintenant sur y = 0.
- rig.ts : ajout de `jointRotationX()` : convention unique « angle positif = vers l'avant » (bras, jambes, tête).
- model.ts : un id de repli (`obj-N`) pouvait entrer en collision avec un id explicite et faire PERDRE un objet valide.
- ops.ts : la grille de placement ne gérait que 15 emplacements (objets superposés ensuite, et après suppressions).
  Elle prend maintenant le premier emplacement libre (60 objets sans superposition).
- ops.ts : `addCharacter`/`addDecor` acceptaient un id en double ou invalide ; refusés (SceneError).
- ops.ts : `setJoint('toString'|'constructor')` levait une TypeError ; maintenant SceneError.
- ops.ts : `rotateObject`/`moveObject`/`setPosition` acceptaient NaN ; refusés (SceneError).

## Ajouté (modules purs, testés)
- `src/core/animation.ts` : animations repos / marche / salut (fonctions temps -> pose, bornées, périodiques).
- `src/core/face.ts` : rectangles des 4 expressions (joyeux, sérieux, surpris, clin), relevés sur `docs/apercu-rig.png`.

## Tests exécutés ici
- `tsc` strict sur `src/core` : OK.
- `node --test` : 29 tests, 29 réussis (0 échec).
- `bash -n scripts/e2e-setup.sh` : syntaxe OK (le script n'a PAS été exécuté).

## NON fait / NON vérifié (à ne pas considérer comme terminé)
- Éditeur 3D Three.js, rendu, outils de création, sélection, interface : non écrits (le dépôt n'était pas fourni
  et Three.js n'est pas installable ici : pas de réseau).
- Intégration Next.js + Supabase (projets, sauvegarde, chargement, scènes) : non faite.
- Build de production : non lancé. Test Android / mobile : non fait.
- `e2e-setup.sh` : non exécuté (PostgreSQL, PostgREST et fichiers supabase/ absents ici).
- Choix à valider : tête positive = hochement vers l'avant. Dans l'aperçu fourni, +30° inclinait la tête vers
  l'arrière ; si c'est voulu, inverser le signe dans `jointRotationX` pour 'head' (et le test de convention).

## Pour continuer sans recommencer
Envoyez le reste du dépôt (ou un zip : `package.json`, `app/` ou `src/`, `supabase/`, `scripts/`). Je brancherai
ces modules corrigés dessus, puis installation, tests, build.
