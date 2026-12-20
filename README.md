# Ryblox-Studio-
Ryblox Studio : éditeur 3D de personnages cubiques et créateur de Shorts verticaux.

## Lancer le site

```bash
npm install
npm run dev
```

Ouvrir `http://localhost:5173`.

## Commandes

- `npm run dev` : lance l'éditeur en mode développement
- `npm run build` : génère la version de production dans `dist/`
- `npm run preview` : prévisualise la version de production
- `npm run typecheck` : vérifie les modules TypeScript
- `npm test` : lance les tests du cœur et du générateur de Shorts

L'éditeur Three.js permet de personnaliser un personnage et d'exporter une image PNG.

## Créer un Short

Dans la barre latérale, ouvre **Créer un short** pour :

- générer et modifier un script, puis choisir le nom du personnage principal ;
- proposer automatiquement des personnages secondaires d'après le texte ;
- animer le personnage selon les verbes d'action reconnus ;
- importer une narration MP3 générée dans ElevenLabs ;
- générer une vidéo WebM verticale 1080×1920, avec une cible de 60 i/s, son et sous-titres intégrés ;
- télécharger les sous-titres SRT pour les modifier dans CapCut.

Le traitement reste dans le navigateur : aucun script n'est envoyé à un serveur et aucune clé ElevenLabs n'est requise par le site. Pour utiliser la voix ElevenLabs, génère la narration dans ton compte, télécharge le MP3 et importe-le. La lecture vocale du navigateur sert uniquement à l'aperçu. La fluidité de l'export dépend du GPU, du navigateur et des performances de l'appareil.
