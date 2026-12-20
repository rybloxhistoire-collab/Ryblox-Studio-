import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildRig, jointRotationX, type Box, type Part } from './core/rig';
import { DEFAULT_LOOK, FACES, HATS, type CharacterLook, type Face, type Hat } from './core/model';
import { createActionSegments, createCaptionSegments, createCastFromText, createScript, toSrt } from './shorts-core';
import './style.css';

const icons = {
  cube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v9"/></svg>',
  person: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="7" r="3"/><path d="M5.5 21v-2a6.5 6.5 0 0 1 13 0v2"/></svg>',
  palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3a9 9 0 1 0 0 18h1.5a1.5 1.5 0 0 0 0-3H12a2 2 0 0 1 0-4h4a5 5 0 0 0 5-5c0-3.3-4-6-9-6Z"/><circle cx="7.5" cy="10.5" r=".8" fill="currentColor"/><circle cx="10" cy="7" r=".8" fill="currentColor"/><circle cx="14" cy="7" r=".8" fill="currentColor"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 1.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-2.5V20a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L7.7 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 6.5 14h-.2v-2.5h.2a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1L9.5 6.7l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 12.5 5.5v-.2H15v.2a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.8 1.8-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2V15H21a1.7 1.7 0 0 0-1.6 0Z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 7 5 11l4 4"/><path d="M5 11h8a6 6 0 0 1 6 6v1"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12m0 0 5-5m-5 5L7 10"/><path d="M5 21h14"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m8 5 11 7-11 7V5Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v18M3 12h18m-9-9-3 3m3-3 3 3M3 12l3-3m-3 3 3 3m15-3-3-3m3 3-3 3m-6 6-3-3m3 3 3-3"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg>',
};

let look: CharacterLook = { ...DEFAULT_LOOK };
let animationEnabled = false;
let activeAnimation = 'Repos';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="app">
    <aside class="rail">
      <div class="brand">R</div>
      <nav class="rail-nav" aria-label="Navigation">
        <button class="rail-button active" data-mode="editor" title="Personnage">${icons.person}</button>
        <button class="rail-button" data-mode="shorts" title="Créer un short">${icons.video}</button>
      </nav>
      <div class="rail-spacer"></div>
      <div class="avatar-mini" title="Profil"></div>
    </aside>

    <aside class="panel">
      <div class="panel-head" id="editor-head">
        <div><div class="eyebrow">Éditeur</div><h1>Personnage</h1></div>
        <button class="icon-button" id="reset" title="Réinitialiser">${icons.undo}</button>
      </div>

      <div id="editor-controls">
      <div class="control-group">
        <div class="control-label"><span>Couleur du visage</span><output id="skin-output">${look.skin}</output></div>
        <div class="swatches" id="skin-swatches"></div>
      </div>
      <div class="control-group">
        <div class="control-label"><span>Teinte des cheveux</span><output id="hair-output">${look.hair}</output></div>
        <div class="swatches" id="hair-swatches"></div>
      </div>
      <div class="control-group">
        <div class="control-label"><span>Couleur du haut</span><output id="shirt-output">${look.shirt}</output></div>
        <div class="swatches" id="shirt-swatches"></div>
      </div>
      <div class="control-group">
        <div class="control-label"><span>Couvre-chef</span></div>
        <div class="segmented" id="hat-controls">
          ${HATS.map((hat) => `<button class="segment ${hat === look.hat ? 'active' : ''}" data-hat="${hat}">${hat === 'aucun' ? 'Aucun' : hat === 'casquette' ? 'Casquette' : 'Bonnet'}</button>`).join('')}
        </div>
      </div>
      <div class="control-group">
        <div class="control-label"><span>Expression</span></div>
        <div class="segmented" id="face-controls" style="grid-template-columns: repeat(2,1fr)">
          ${FACES.map((face) => `<button class="segment ${face === look.face ? 'active' : ''}" data-face="${face}">${face[0].toUpperCase() + face.slice(1)}</button>`).join('')}
        </div>
      </div>
      <div class="control-group">
        <div class="control-label"><span>Angle de vue</span><output id="angle-output">35°</output></div>
        <input class="range" id="angle" type="range" min="-180" max="180" value="35" />
      </div>
      </div>

      <div id="shorts-controls" hidden>
        <div class="panel-head shorts-head">
          <div><div class="eyebrow">Créateur vidéo</div><h1>Short vertical</h1></div>
          <span class="format-chip">9:16</span>
        </div>
        <p class="help-copy">Compose une mini-histoire originale, ses sous-titres et une vidéo avec musique synthétisée.</p>
        <div class="control-group">
          <label class="control-label" for="main-character">Personnage principal</label>
          <input class="text-field" id="main-character" maxlength="32" value="Alex" />
        </div>
        <div class="control-group">
          <label class="control-label" for="short-topic">Idée de la vidéo</label>
          <input class="text-field" id="short-topic" maxlength="100" value="une rue qui se réveille après la pluie" />
        </div>
        <div class="control-group">
          <label class="control-label" for="short-mood">Ambiance du récit</label>
          <select class="text-field" id="short-mood">
            <option value="cinematique">Cinématique urbaine</option>
            <option value="mystere">Mystère</option>
            <option value="nostalgie">Nostalgique</option>
          </select>
        </div>
        <div class="control-group">
          <label class="control-label" for="short-duration">Durée</label>
          <select class="text-field" id="short-duration">
            <option value="15">15 secondes</option>
            <option value="30" selected>30 secondes</option>
            <option value="45">45 secondes</option>
          </select>
        </div>
        <button class="action primary full-action" id="generate-script">Générer le script</button>
        <div class="control-group script-group">
          <label class="control-label" for="short-script">Script modifiable</label>
          <textarea class="text-field script-field" id="short-script" rows="7"></textarea>
        </div>
        <div class="control-group">
          <label class="control-label" for="short-audio">Narration ElevenLabs (MP3, facultatif)</label>
          <input class="text-field file-field" id="short-audio" type="file" accept="audio/*" />
          <span class="field-note">Génère et télécharge la narration dans ElevenLabs, puis importe-la ici. Sans fichier, une musique instrumentale originale est créée. La voix navigateur est un aperçu uniquement.</span>
        </div>
        <div class="creator-buttons">
          <button class="segment" id="preview-voice">Écouter le texte</button>
          <button class="segment" id="download-script">Télécharger le script</button>
          <button class="segment" id="download-captions">Télécharger les sous-titres (.srt)</button>
        </div>
        <button class="action primary full-action export-action" id="export-short">${icons.download}<span>Générer la vidéo avec audio</span></button>
        <button class="segment full-action" id="preview-pillow">Prévisualiser les scènes (moteur local)</button>
        <button class="segment full-action" id="export-pillow">Générer MP4 avec Pillow (local)</button>
        <img id="pillow-preview" class="pillow-preview" alt="Planche de prévisualisation des scènes" hidden />
        <p id="pillow-warnings" class="field-note pillow-warnings" aria-live="polite"></p>
        <p class="field-note">Le rendu navigateur est en 1080×1920, cible 60 i/s. Le moteur Pillow local exporte en 720×1280 à 30 i/s et nécessite Python, Pillow et FFmpeg.</p>
        <div class="export-status" id="export-status" role="status" aria-live="polite"></div>
        <p class="field-note" id="cast-summary"></p>
      </div>
    </aside>

    <section class="stage">
      <canvas id="canvas"></canvas>
      <canvas id="short-canvas" hidden></canvas>
      <video id="short-video" controls playsinline hidden></video>
      <div class="stage-toolbar">
        <button class="tool active" title="Déplacer">${icons.move}</button>
        <button class="tool" title="Tourner">${icons.undo}</button>
        <button class="tool" title="Ajouter">${icons.plus}</button>
      </div>
      <div class="stage-actions">
        <button class="action" id="randomize">${icons.palette}<span>Inspiration</span></button>
        <button class="action primary" id="download">${icons.download}<span>Exporter</span></button>
      </div>
      <div class="stage-footer">
        <div class="animation-card">
          <button class="play" id="play" title="Lire l'animation">${icons.play}</button>
          <div><div class="animation-name" id="animation-name">${activeAnimation}</div><div class="animation-meta">Animation 01</div></div>
        </div>
        <div class="zoom"><button id="zoom-out">−</button><button id="zoom-in">+</button></div>
      </div>
    </section>
  </main>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#canvas')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
camera.position.set(4, 3.2, 6);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.target.set(0, 1.05, 0);
controls.minDistance = 4;
controls.maxDistance = 10;
controls.enablePan = false;

scene.add(new THREE.HemisphereLight(0xffffff, 0x252938, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 3.2);
key.position.set(4, 7, 5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
scene.add(key);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(2.5, 64),
  new THREE.MeshStandardMaterial({ color: 0x15171d, roughness: 0.82, metalness: 0.08 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.01;
ground.receiveShadow = true;
scene.add(ground);

const rigRoot = new THREE.Group();
scene.add(rigRoot);

function boxGeometry(box: Box) {
  const geometry = new THREE.BoxGeometry(box.size[0], box.size[1], box.size[2]);
  const material = new THREE.MeshStandardMaterial({ color: box.color, roughness: .72, metalness: .04 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...box.offset);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function clearRig() {
  while (rigRoot.children.length) {
    const child = rigRoot.children.pop()!;
    child.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach((m) => m.dispose());
        else object.material.dispose();
      }
    });
  }
}

function addFace(part: Part, head: THREE.Group) {
  const faceMesh = new THREE.Group();
  const rects = {
    joyeux: [[-.14,.33,.09,.05],[.14,.33,.09,.05],[-.12,.13,.06,.16],[.12,.13,.06,.16],[0,.07,.22,.05]],
    serieux: [[-.14,.33,.09,.05],[.14,.33,.09,.05],[0,.12,.22,.04]],
    surpris: [[-.14,.33,.09,.05],[.14,.33,.09,.05],[0,.16,.07,.12]],
    clin: [[-.14,.33,.09,.05],[.14,.33,.19,.04],[0,.12,.18,.05]],
  }[part.face!.expression] as number[][];

  rects.forEach(([x, y, w, h], index) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: index < 2 ? 0x17151c : 0x272029 }),
    );
    mesh.position.set(x, y - .02, .301);
    faceMesh.add(mesh);
  });
  head.add(faceMesh);
}

function rebuildRig() {
  clearRig();
  const rig = buildRig(look);
  for (const part of rig.parts) {
    const group = new THREE.Group();
    group.position.set(...part.pivot);
    for (const box of part.boxes) group.add(boxGeometry(box));
    if (part.face) addFace(part, group);
    if (part.joint) group.userData.joint = part.joint;
    rigRoot.add(group);
  }
  return rig;
}

rebuildRig();

const skinColors = ['#f2c49b', '#d9a07a', '#b97955', '#7a4d38', '#4b3027', '#eee1cf'];
const hairColors = ['#3b2a1e', '#17130f', '#8a4d2f', '#c18b46', '#9b9b9b', '#f1efe7'];
const shirtColors = ['#3d7bff', '#d64b62', '#5dbb73', '#edb84a', '#9b70d9', '#30343d'];

function createSwatches(containerId: string, outputId: string, colors: string[], key: 'skin' | 'hair' | 'shirt') {
  const container = document.querySelector<HTMLDivElement>(`#${containerId}`)!;
  container.innerHTML = colors.map((color) => `<button class="swatch ${look[key] === color ? 'active' : ''}" data-color="${color}" style="background:${color}" title="${color}"></button>`).join('') +
    '<button class="swatch custom" title="Couleur personnalisée">+</button>';
  container.querySelectorAll<HTMLButtonElement>('[data-color]').forEach((button) => {
    button.addEventListener('click', () => {
      look = { ...look, [key]: button.dataset.color! };
      rebuildRig();
      document.querySelector<HTMLOutputElement>(`#${outputId}`)!.textContent = button.dataset.color!;
      container.querySelectorAll('.swatch').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
    });
  });
  container.querySelector('.custom')!.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = look[key];
    input.addEventListener('input', () => {
      look = { ...look, [key]: input.value };
      rebuildRig();
      document.querySelector<HTMLOutputElement>(`#${outputId}`)!.textContent = input.value;
    });
    input.click();
  });
}

createSwatches('skin-swatches', 'skin-output', skinColors, 'skin');
createSwatches('hair-swatches', 'hair-output', hairColors, 'hair');
createSwatches('shirt-swatches', 'shirt-output', shirtColors, 'shirt');

document.querySelectorAll<HTMLButtonElement>('[data-hat]').forEach((button) => {
  button.addEventListener('click', () => {
    look = { ...look, hat: button.dataset.hat as Hat };
    rebuildRig();
    document.querySelectorAll('[data-hat]').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-face]').forEach((button) => {
  button.addEventListener('click', () => {
    look = { ...look, face: button.dataset.face as Face };
    rebuildRig();
    document.querySelectorAll('[data-face]').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
  });
});

document.querySelector<HTMLInputElement>('#angle')!.addEventListener('input', (event) => {
  const value = Number((event.target as HTMLInputElement).value);
  document.querySelector<HTMLOutputElement>('#angle-output')!.textContent = `${value}°`;
  const radius = camera.position.distanceTo(controls.target);
  const polar = controls.getPolarAngle();
  camera.position.setFromSphericalCoords(radius, polar, THREE.MathUtils.degToRad(value)).add(controls.target);
  controls.update();
});

document.querySelector('#reset')!.addEventListener('click', () => {
  look = { ...DEFAULT_LOOK };
  rebuildRig();
  window.location.reload();
});

document.querySelector('#randomize')!.addEventListener('click', () => {
  const pick = (values: string[]) => values[Math.floor(Math.random() * values.length)];
  look = {
    ...look,
    skin: pick(skinColors),
    hair: pick(hairColors),
    shirt: pick(shirtColors),
  };
  rebuildRig();
  createSwatches('skin-swatches', 'skin-output', skinColors, 'skin');
  createSwatches('hair-swatches', 'hair-output', hairColors, 'hair');
  createSwatches('shirt-swatches', 'shirt-output', shirtColors, 'shirt');
});

document.querySelector('#download')!.addEventListener('click', () => {
  renderer.render(scene, camera);
  const link = document.createElement('a');
  link.download = 'ryblox-personnage.png';
  link.href = renderer.domElement.toDataURL('image/png');
  link.click();
});

document.querySelector('#zoom-in')!.addEventListener('click', () => {
  camera.position.multiplyScalar(.88);
});
document.querySelector('#zoom-out')!.addEventListener('click', () => {
  camera.position.multiplyScalar(1.12);
});

document.querySelector('#play')!.addEventListener('click', (event) => {
  animationEnabled = !animationEnabled;
  activeAnimation = animationEnabled ? 'Marche' : 'Repos';
  document.querySelector<HTMLElement>('#animation-name')!.textContent = activeAnimation;
  (event.currentTarget as HTMLButtonElement).innerHTML = animationEnabled ? icons.pause : icons.play;
});

const shortCanvas = document.querySelector<HTMLCanvasElement>('#short-canvas')!;
shortCanvas.width = 1080;
shortCanvas.height = 1920;
const shortContext = shortCanvas.getContext('2d');
const shortVideo = document.querySelector<HTMLVideoElement>('#short-video')!;
const shortScript = document.querySelector<HTMLTextAreaElement>('#short-script')!;
const shortTopic = document.querySelector<HTMLInputElement>('#short-topic')!;
const shortDuration = document.querySelector<HTMLSelectElement>('#short-duration')!;
const shortMood = document.querySelector<HTMLSelectElement>('#short-mood')!;
const exportStatus = document.querySelector<HTMLElement>('#export-status')!;
const shortAudioInput = document.querySelector<HTMLInputElement>('#short-audio')!;
const mainCharacterInput = document.querySelector<HTMLInputElement>('#main-character')!;
const castSummary = document.querySelector<HTMLElement>('#cast-summary')!;
let creatorMode = false;
let recording = false;
let exportedVideoUrl = '';
let shortElapsed = 0;
shortScript.value = createScript(shortTopic.value, shortMood.value);

function showExportStatus(message: string, isError = false) {
  exportStatus.textContent = message;
  exportStatus.classList.toggle('error', isError);
}

function getCaptionSegments() {
  return createCaptionSegments(shortScript.value, Number(shortDuration.value));
}

function getCast() {
  return createCastFromText(shortScript.value, mainCharacterInput.value);
}

function updateCastSummary() {
  const cast = getCast();
  castSummary.textContent = `Distribution : ${cast.map((character) => `${character.name} (${character.role})`).join(', ') || 'personnage principal uniquement'}.`;
}

function wrapCanvasText(text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  if (!shortContext) return y;
  const words = text.split(/\s+/u);
  let line = '';
  let row = 0;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (shortContext.measureText(candidate).width > maxWidth && line) {
      shortContext.fillText(line, x, y + row * lineHeight);
      line = word;
      row += 1;
    } else {
      line = candidate;
    }
  }
  if (line) shortContext.fillText(line, x, y + row * lineHeight);
  return y + (row + 1) * lineHeight;
}

function drawShortFrame(elapsed: number) {
  if (!shortContext) return;
  const ctx = shortContext;
  ctx.setTransform(shortCanvas.width / 720, 0, 0, shortCanvas.height / 1280, 0, 0);
  const width = 720;
  const height = 1280;
  const duration = Number(shortDuration.value) || 30;
  const time = Math.max(0, Math.min(elapsed, duration));
  shortElapsed = time;

  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, '#171b2d');
  background.addColorStop(.52, '#11131d');
  background.addColorStop(1, '#282037');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(111, 130, 255, .16)';
  ctx.beginPath();
  ctx.arc(570, 360, 240 + Math.sin(time * 1.3) * 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#aeb8ff';
  ctx.font = '700 24px Inter, system-ui, sans-serif';
  ctx.fillText('RYBLOX SHORTS · HISTOIRE ORIGINALE', width / 2, 72);
  ctx.fillStyle = '#fff';
  ctx.font = '800 48px Inter, system-ui, sans-serif';
  wrapCanvasText(shortTopic.value.trim() || 'Une histoire en ville', width / 2, 130, width - 84, 58);

  const source = renderer.domElement;
  if (source.width > 0 && source.height > 0) {
    const targetY = 250;
    const targetHeight = 660;
    const cropWidth = Math.min(source.width, source.height * (width / targetHeight));
    const cropX = (source.width - cropWidth) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(32, targetY, width - 64, targetHeight, 30);
    ctx.clip();
    ctx.drawImage(source, cropX, 0, cropWidth, source.height, 32, targetY, width - 64, targetHeight);
    ctx.restore();
  }

  const cast = getCast();
  cast.slice(1).forEach((character, index) => {
    const x = index === 0 ? 105 : width - 105;
    const y = 770;
    const bob = Math.sin(time * 4 + index) * 8;
    ctx.fillStyle = character.shirt;
    ctx.fillRect(x - 30, y - 70 + bob, 60, 90);
    ctx.fillStyle = character.skin;
    ctx.beginPath();
    ctx.arc(x, y - 95 + bob, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = character.hair;
    ctx.beginPath();
    ctx.arc(x, y - 105 + bob, 27, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(7, 8, 12, .72)';
    ctx.beginPath();
    ctx.roundRect(x - 62, y + 28, 124, 34, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 17px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(character.name, x, y + 51);
  });

  const caption = getCaptionSegments().find((segment) => time >= segment.start && time < segment.end);
  if (caption) {
    ctx.fillStyle = 'rgba(7, 8, 12, .78)';
    ctx.beginPath();
    ctx.roundRect(40, 956, width - 80, 190, 24);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 39px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    wrapCanvasText(caption.text, width / 2, 1030, width - 128, 52);
  }

  ctx.fillStyle = 'rgba(255,255,255,.62)';
  ctx.font = '600 19px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FAIS DÉFILER POUR LA SUITE', width / 2, 1200);
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.fillRect(60, 1230, width - 120, 6);
  ctx.fillStyle = '#8394ff';
  ctx.fillRect(60, 1230, (width - 120) * (time / duration), 6);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
  button.addEventListener('click', () => {
    creatorMode = button.dataset.mode === 'shorts';
    document.querySelectorAll('[data-mode]').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
    document.querySelector('#editor-head')!.toggleAttribute('hidden', creatorMode);
    document.querySelector('#editor-controls')!.toggleAttribute('hidden', creatorMode);
    document.querySelector('#shorts-controls')!.toggleAttribute('hidden', !creatorMode);
    document.querySelector('.app')!.classList.toggle('creator-mode', creatorMode);
    shortCanvas.hidden = !creatorMode;
    if (!creatorMode) {
      shortVideo.pause();
      shortVideo.hidden = true;
      shortCanvas.hidden = true;
    }
  });
});

document.querySelector('#generate-script')!.addEventListener('click', () => {
  shortScript.value = createScript(shortTopic.value, shortMood.value);
  shortVideo.hidden = true;
  shortCanvas.hidden = false;
  showExportStatus('Script prêt : modifie le texte si tu veux, puis exporte.');
});

shortScript.addEventListener('input', () => {
  shortVideo.hidden = true;
  shortCanvas.hidden = false;
});
shortTopic.addEventListener('input', () => {
  shortVideo.hidden = true;
  shortCanvas.hidden = false;
});

document.querySelector('#preview-voice')!.addEventListener('click', () => {
  if (!('speechSynthesis' in window)) {
    showExportStatus('La lecture vocale n’est pas prise en charge par ce navigateur.', true);
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(shortScript.value);
  utterance.lang = 'fr-FR';
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
  showExportStatus('Lecture vocale en cours. Pour intégrer ta voix à la vidéo, importe un fichier audio.');
});

document.querySelector('#download-script')!.addEventListener('click', () => {
  downloadBlob(new Blob([shortScript.value], { type: 'text/plain;charset=utf-8' }), 'ryblox-script.txt');
});

document.querySelector('#download-captions')!.addEventListener('click', () => {
  downloadBlob(new Blob([toSrt(getCaptionSegments())], { type: 'text/plain;charset=utf-8' }), 'ryblox-sous-titres.srt');
});

const pillowPreview = document.querySelector<HTMLImageElement>('#pillow-preview')!;
const pillowWarnings = document.querySelector<HTMLElement>('#pillow-warnings')!;
const previewPillowButton = document.querySelector<HTMLButtonElement>('#preview-pillow')!;
const exportPillowButton = document.querySelector<HTMLButtonElement>('#export-pillow')!;

async function pillowPayload() {
  const uploadedAudio = shortAudioInput.files?.[0];
  let audioBase64 = '';
  if (uploadedAudio) {
    if (uploadedAudio.size > 24_000_000) throw new Error('Le fichier audio doit faire moins de 24 Mo.');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(String(reader.result)));
      reader.addEventListener('error', () => reject(new Error('Impossible de lire le fichier audio.')));
      reader.readAsDataURL(uploadedAudio);
    });
    audioBase64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  }
  return {
    title: shortTopic.value.trim() || 'Histoire originale',
    script: shortScript.value,
    duration: Number(shortDuration.value),
    captions: getCaptionSegments(),
    cast: getCast().map((character) => ({
      name: character.name,
      role: character.role,
      look: {
        skin: character.skin,
        hair: character.hair,
        shirt: character.shirt,
        pants: character.pants,
        shoes: character.shoes,
      },
    })),
    audioBase64,
  };
}

async function readPillowError(response: Response) {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Le moteur local a répondu avec le code ${response.status}.`);
  return result;
}

function isLocalPillowSite() {
  return ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '8765';
}

previewPillowButton.addEventListener('click', async () => {
  if (!isLocalPillowSite()) {
    showExportStatus('Le rendu Pillow fonctionne uniquement depuis le site local : http://127.0.0.1:8765/. Consulte les étapes dans README.md.', true);
    return;
  }
  previewPillowButton.disabled = true;
  showExportStatus('Création de la planche de prévisualisation…');
  try {
    const response = await fetch('/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await pillowPayload()),
    });
    const result = await readPillowError(response);
    pillowPreview.src = `data:image/png;base64,${result.imageBase64}`;
    pillowPreview.hidden = false;
    pillowWarnings.textContent = result.warnings.length
      ? result.warnings.join('\n')
      : 'Aucun problème de cadrage détecté.';
    showExportStatus(result.warnings.length
      ? `Aperçu prêt avec ${result.warnings.length} avertissement(s) de cadrage.`
      : 'Aperçu prêt : aucun problème de cadrage détecté.');
  } catch (error) {
    showExportStatus(error instanceof Error
      ? `${error.message} Pour le moteur Pillow, ouvre le site local sur http://127.0.0.1:8765/.`
      : 'Impossible de prévisualiser les scènes.', true);
  } finally {
    previewPillowButton.disabled = false;
  }
});

exportPillowButton.addEventListener('click', async () => {
  if (!isLocalPillowSite()) {
    showExportStatus('Le rendu Pillow fonctionne uniquement depuis le site local : http://127.0.0.1:8765/. Consulte les étapes dans README.md.', true);
    return;
  }
  exportPillowButton.disabled = true;
  showExportStatus('Rendu Pillow en cours… les scènes terminées sont sauvegardées pour pouvoir reprendre.');
  try {
    const response = await fetch('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await pillowPayload()),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || `Le moteur local a répondu avec le code ${response.status}.`);
    }
    const warnings = JSON.parse(response.headers.get('X-Render-Warnings') || '[]') as string[];
    pillowWarnings.textContent = warnings.length
      ? warnings.join('\n')
      : 'Aucun problème de cadrage détecté.';
    const blob = await response.blob();
    if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
    exportedVideoUrl = URL.createObjectURL(blob);
    shortVideo.src = exportedVideoUrl;
    shortVideo.hidden = false;
    shortCanvas.hidden = true;
    shortVideo.load();
    downloadBlob(blob, 'ryblox-short.mp4');
    showExportStatus(warnings.length
      ? `MP4 prêt en 720×1280/30 i/s. ${warnings.length} avertissement(s) à vérifier dans la prévisualisation.`
      : 'MP4 prêt en 720×1280/30 i/s. Les scènes sont sauvegardées localement.');
  } catch (error) {
    showExportStatus(error instanceof Error
      ? `${error.message} Vérifie que le moteur local est démarré sur http://127.0.0.1:8765/.`
      : 'Impossible de rendre la vidéo.', true);
  } finally {
    exportPillowButton.disabled = false;
  }
});

document.querySelector('#export-short')!.addEventListener('click', async (event) => {
  const exportButton = event.currentTarget as HTMLButtonElement;
  if (recording) return;
  if (!shortContext || !shortCanvas.captureStream || !('MediaRecorder' in window)) {
    showExportStatus('L’export vidéo n’est pas pris en charge par ce navigateur. Essaie avec Chrome ou Edge.', true);
    return;
  }

  const duration = Number(shortDuration.value);
  const videoStream = shortCanvas.captureStream(60);
  const audioContext = new AudioContext();
  const audioDestination = audioContext.createMediaStreamDestination();
  let audioElement: HTMLAudioElement | undefined;
  let audioUrl = '';
  let musicTimer = 0;
  let step = 0;

  const playTone = (frequency: number, length: number, volume: number, type: OscillatorType) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + .025);
    gain.gain.exponentialRampToValueAtTime(.0001, now + length);
    oscillator.connect(gain);
    gain.connect(audioDestination);
    oscillator.start(now);
    oscillator.stop(now + length + .03);
  };

  try {
    await audioContext.resume();
    const uploadedAudio = shortAudioInput.files?.[0];
    if (uploadedAudio) {
      audioUrl = URL.createObjectURL(uploadedAudio);
      audioElement = new Audio(audioUrl);
      audioElement.loop = true;
      const source = audioContext.createMediaElementSource(audioElement);
      source.connect(audioDestination);
      await audioElement.play();
    } else {
      const notes = [220, 261.63, 293.66, 349.23, 392, 440, 392, 329.63];
      musicTimer = window.setInterval(() => {
        const note = notes[(step * 3 + Math.floor(step / 4)) % notes.length];
        playTone(note, .38, .08, 'sine');
        if (step % 2 === 0) playTone(note / 2, .5, .08, 'triangle');
        if (step % 4 === 0) playTone(55, .14, .12, 'sine');
        step += 1;
      }, 430);
    }

    const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find((candidate) => MediaRecorder.isTypeSupported(candidate));
    if (!mimeType) throw new Error('Ce navigateur ne propose pas de format vidéo WebM compatible.');
    const audioMimeType = ['audio/webm;codecs=opus', 'audio/webm']
      .find((candidate) => MediaRecorder.isTypeSupported(candidate));

    const stream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...audioDestination.stream.getAudioTracks(),
    ]);
    const recorder = new MediaRecorder(stream, { mimeType });
    const audioRecorder = audioMimeType
      ? new MediaRecorder(audioDestination.stream, { mimeType: audioMimeType })
      : undefined;
    const chunks: BlobPart[] = [];
    const audioChunks: BlobPart[] = [];
    recorder.addEventListener('dataavailable', (dataEvent) => {
      if (dataEvent.data.size) chunks.push(dataEvent.data);
    });
    audioRecorder?.addEventListener('dataavailable', (dataEvent) => {
      if (dataEvent.data.size) audioChunks.push(dataEvent.data);
    });

    const cleanupExport = () => {
      if (musicTimer) window.clearInterval(musicTimer);
      audioElement?.pause();
      void audioContext.close();
      videoStream.getTracks().forEach((track) => track.stop());
      audioDestination.stream.getTracks().forEach((track) => track.stop());
      stream.getTracks().forEach((track) => track.stop());
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    audioRecorder?.addEventListener('stop', () => {
      if (audioMimeType && audioChunks.length) {
        downloadBlob(new Blob(audioChunks, { type: audioMimeType }), 'ryblox-audio.webm');
      }
      cleanupExport();
    }, { once: true });

    recording = true;
    exportButton.disabled = true;
    shortVideo.pause();
    shortVideo.hidden = true;
    shortCanvas.hidden = false;
    const started = performance.now();
    showExportStatus('Enregistrement en cours… garde cette page ouverte jusqu’à la fin.');
    recorder.addEventListener('stop', () => {
      const blob = new Blob(chunks, { type: mimeType });
      if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
      exportedVideoUrl = URL.createObjectURL(blob);
      shortVideo.src = exportedVideoUrl;
      shortVideo.hidden = false;
      shortCanvas.hidden = true;
      shortVideo.load();
      downloadBlob(blob, 'ryblox-short.webm');
      showExportStatus(audioRecorder
        ? 'Vidéo 1080×1920 prête (cible 60 i/s), piste audio séparée et sous-titres intégrés.'
        : 'Vidéo 1080×1920 prête (cible 60 i/s) avec son et sous-titres intégrés. Ce navigateur ne permet pas de télécharger la piste audio séparément.');
      recording = false;
      exportButton.disabled = false;
      if (audioRecorder?.state === 'recording') audioRecorder.stop();
      else cleanupExport();
    }, { once: true });

    recorder.start(250);
    audioRecorder?.start(250);
    const renderExport = () => {
      if (!recording) return;
      drawShortFrame((performance.now() - started) / 1000);
      if ((performance.now() - started) / 1000 < duration) requestAnimationFrame(renderExport);
      else recorder.stop();
    };
    renderExport();
  } catch (error) {
    if (musicTimer) window.clearInterval(musicTimer);
    audioElement?.pause();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    await audioContext.close();
    recording = false;
    exportButton.disabled = false;
    videoStream.getTracks().forEach((track) => track.stop());
    showExportStatus(error instanceof Error ? error.message : 'Impossible de créer la vidéo.', true);
  }
});

mainCharacterInput.addEventListener('input', updateCastSummary);
shortScript.addEventListener('input', updateCastSummary);
updateCastSummary();

function drawLivePreview() {
  if (creatorMode && !recording && !shortVideo.hidden) {
    requestAnimationFrame(drawLivePreview);
    return;
  }
  if (creatorMode && !recording && !shortCanvas.hidden) {
    const duration = Number(shortDuration.value) || 30;
    drawShortFrame((performance.now() / 1000) % duration);
  }
  requestAnimationFrame(drawLivePreview);
}
drawLivePreview();

function resize() {
  const rect = canvas.parentElement!.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}

function animate() {
  const elapsed = performance.now() / 1000;
  if (creatorMode) {
    const action = createActionSegments(shortScript.value, Number(shortDuration.value))
      .find((segment) => shortElapsed >= segment.start && shortElapsed < segment.end)?.action ?? 'idle';
    const phase = shortElapsed * (action === 'run' ? 13 : 7);
    rigRoot.position.y = action === 'jump' ? Math.max(0, Math.sin(phase) * .5) : action === 'fall' ? -.15 : 0;
    rigRoot.rotation.y = action === 'turn' ? Math.sin(phase) * .7 : action === 'dance' ? Math.sin(phase) * .25 : 0;
    rigRoot.children.forEach((child) => {
      const joint = child.userData.joint;
      if (!joint) return;
      const side = joint.startsWith('left') ? 1 : -1;
      const leg = joint.endsWith('Leg');
      const walking = action === 'walk' || action === 'run';
      const degrees = walking
        ? Math.sin(phase) * (action === 'run' ? 34 : 24) * (leg ? side : -side)
        : action === 'wave' && joint === 'rightArm'
          ? -72 + Math.sin(phase) * 15
          : action === 'point' && joint === 'rightArm'
            ? -62
            : action === 'dance' && !leg
              ? Math.sin(phase) * 55 * side
              : 0;
      child.rotation.x = jointRotationX(joint, degrees) * Math.PI / 180;
    });
  } else if (animationEnabled) {
    rigRoot.children.forEach((child) => {
      const joint = child.userData.joint;
      if (joint === 'leftArm' || joint === 'rightArm' || joint === 'leftLeg' || joint === 'rightLeg') {
        const side = joint.startsWith('left') ? 1 : -1;
        const leg = joint.endsWith('Leg');
        const degrees = Math.sin(elapsed * 3) * (leg ? 28 : 18) * side;
        child.rotation.x = jointRotationX(joint, degrees) * Math.PI / 180;
      }
    });
  } else {
    rigRoot.position.y = 0;
    rigRoot.rotation.y = 0;
    rigRoot.children.forEach((child) => { child.rotation.x = 0; });
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
resize();
animate();
