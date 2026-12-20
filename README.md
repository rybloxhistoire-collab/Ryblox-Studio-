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
- `python3 -m unittest server.test_script server.test_renderer` : teste le script et le moteur Pillow

L'éditeur Three.js permet de personnaliser un personnage et d'exporter une image PNG.

## Créer un Short

Dans la barre latérale, ouvre **Créer un short** pour :

- générer et modifier un script, puis choisir le nom du personnage principal ;
- proposer automatiquement des personnages secondaires d'après le texte ;
- animer le personnage selon les verbes d'action reconnus ;
- importer une narration MP3 générée dans ElevenLabs ;
- générer une vidéo WebM verticale 1080×1920, avec une cible de 60 i/s, son et sous-titres intégrés ;
- prévisualiser les scènes et rendre un MP4 local 720×1280 à 30 i/s avec le moteur Pillow ;
- télécharger les sous-titres SRT pour les modifier dans CapCut.

Le rendu WebM reste dans le navigateur. Le rendu Pillow nécessite le petit serveur local ci-dessous; les scripts et l'audio ne quittent alors pas ton ordinateur. Aucun rendu Pillow n'est disponible sur GitHub Pages seul.

### Activer le moteur Pillow local

Installe Python 3.10+, Node.js et FFmpeg (avec `ffmpeg` accessible dans le terminal). Depuis la racine du dépôt :

```bash
npm install
python3 -m pip install -r server/requirements.txt
npm run local:build
npm run local:serve
```

Ouvre ensuite **http://127.0.0.1:8765/**, et garde le terminal ouvert. Le bouton **Prévisualiser les scènes** crée une planche de trois images par scène et signale les problèmes de cadrage. **Générer MP4 avec Pillow** rend chaque scène séparément dans `out/segments/`, enregistre l'avancement dans `out/save.json` et assemble le MP4 final. Relancer le rendu réutilise les segments inchangés. Les fichiers de rendu restent dans `out/` (ignoré par Git).

Pour la narration ElevenLabs, télécharge le MP3 depuis ton compte et importe-le dans le créateur. La lecture vocale du navigateur sert uniquement à l'aperçu. Le MP4 Pillow utilise le fichier audio importé; sans audio importé, il est muet.
