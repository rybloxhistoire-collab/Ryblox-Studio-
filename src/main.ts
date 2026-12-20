import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildRig, jointRotationX, type Box, type Part } from './core/rig';
import { DEFAULT_LOOK, FACES, HATS, type CharacterLook, type Face, type Hat } from './core/model';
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
};

let look: CharacterLook = { ...DEFAULT_LOOK };
let animationEnabled = false;
let activeAnimation = 'Repos';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="app">
    <aside class="rail">
      <div class="brand">R</div>
      <nav class="rail-nav" aria-label="Navigation">
        <button class="rail-button active" title="Personnage">${icons.person}</button>
        <button class="rail-button" title="Objet">${icons.cube}</button>
        <button class="rail-button" title="Couleurs">${icons.palette}</button>
        <button class="rail-button" title="Réglages">${icons.settings}</button>
      </nav>
      <div class="rail-spacer"></div>
      <div class="avatar-mini" title="Profil"></div>
    </aside>

    <aside class="panel">
      <div class="panel-head">
        <div><div class="eyebrow">Éditeur</div><h1>Personnage</h1></div>
        <button class="icon-button" id="reset" title="Réinitialiser">${icons.undo}</button>
      </div>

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
    </aside>

    <section class="stage">
      <canvas id="canvas"></canvas>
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
  controls.setAzimuthalAngle(THREE.MathUtils.degToRad(value));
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

function resize() {
  const rect = canvas.parentElement!.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}

function animate() {
  const elapsed = performance.now() / 1000;
  if (animationEnabled) {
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
    rigRoot.children.forEach((child) => { child.rotation.x = 0; });
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
resize();
animate();
