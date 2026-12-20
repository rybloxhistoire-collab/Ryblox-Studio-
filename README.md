# Ryblox-Studio-
Ryblox Studio : éditeur 3D de personnages cubiques inspiré de Roblox.

## Lancer le site

```bash
npm install
npm run dev
```

Ouvrir `http://localhost:5173`.

## Site publié

Après le déploiement GitHub Pages, le site sera disponible sur
`https://rybloxhistoire-collab.github.io/Ryblox-Studio-/`.

## Commandes

- `npm run dev` : lance l'éditeur en mode développement
- `npm run build` : génère la version de production dans `dist/`
- `npm run preview` : prévisualise la version de production
- `npm run typecheck` : vérifie les modules du cœur TypeScript
- `npm test` : lance les 29 tests du cœur

La scène utilise Three.js. L'interface permet de modifier les couleurs, les cheveux, le couvre-chef, l'expression et l'angle de vue, puis d'exporter une image PNG du personnage.

## Créer un Short

Dans la barre latérale, ouvre **Créer un short** pour :

- générer puis modifier un script à partir d'une idée ;
- créer et télécharger les sous-titres WebVTT ;
- préécouter le texte avec la voix française du navigateur ;
- importer une voix ou une piste audio personnelle ;
- générer une vidéo verticale WebM avec sous-titres intégrés et une musique instrumentale originale, ou avec l'audio importé ;
- télécharger aussi la piste audio séparément si le navigateur le permet.

La génération de texte utilise des modèles locaux simples, pas un service d'IA. La voix du navigateur sert uniquement à l'aperçu ; pour inclure une narration dans la vidéo, importe un fichier audio. Aucun contenu n'est envoyé à un service externe.
