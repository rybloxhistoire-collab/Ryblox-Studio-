// Opérations pures : chaque fonction retourne une NOUVELLE scène, jamais une mutation.
// Toutes les valeurs passent par les bornes de model.ts.
import {
  MAX_OBJECTS,
  JOINT_LIMITS,
  SCALE_MAX,
  SCALE_MIN,
  POSITION_LIMIT,
  DEFAULT_LOOK,
  DEFAULT_POSE,
  clamp,
  normalizeLook,
  normalizeName,
  normalizePose,
  normalizeScene,
  type CharacterLook,
  type DecorPreset,
  type Pose,
  type Scene,
  type SceneObject,
  type Vec3,
  DECOR_PRESETS,
  isValidId,
} from './model.ts';

export class SceneError extends Error {}

export type IdFactory = () => string;

function freshId(scene: Scene, newId: IdFactory): string {
  const id = newId();
  if (!isValidId(id)) throw new SceneError(`Identifiant invalide : ${String(id)}`);
  if (scene.objects.some((o) => o.id === id)) throw new SceneError(`Identifiant déjà utilisé : ${id}`);
  return id;
}

function finite(n: number, label: string): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new SceneError(`${label} invalide`);
  return n;
}

function withObjects(scene: Scene, objects: SceneObject[]): Scene {
  return { ...scene, objects };
}

export function findObject(scene: Scene, id: string): SceneObject | undefined {
  return scene.objects.find((o) => o.id === id);
}

function replaceObject(scene: Scene, id: string, update: (o: SceneObject) => SceneObject): Scene {
  if (!findObject(scene, id)) throw new SceneError(`Objet introuvable : ${id}`);
  return withObjects(scene, scene.objects.map((o) => (o.id === id ? update(o) : o)));
}

export function addCharacter(scene: Scene, newId: IdFactory, name = 'Personnage'): Scene {
  if (scene.objects.length >= MAX_OBJECTS) throw new SceneError(`Limite de ${MAX_OBJECTS} objets atteinte`);
  const obj: SceneObject = {
    id: freshId(scene, newId),
    kind: 'personnage',
    name: normalizeName(name, 'Personnage'),
    position: spawnPosition(scene),
    rotationY: 0,
    scale: 1,
    look: { ...DEFAULT_LOOK },
    pose: { ...DEFAULT_POSE },
  };
  return withObjects(scene, [...scene.objects, obj]);
}

export function addDecor(scene: Scene, newId: IdFactory, preset: DecorPreset): Scene {
  if (!(DECOR_PRESETS as readonly string[]).includes(preset)) throw new SceneError(`Décor inconnu : ${preset}`);
  if (scene.objects.length >= MAX_OBJECTS) throw new SceneError(`Limite de ${MAX_OBJECTS} objets atteinte`);
  const colors: Record<DecorPreset, string> = {
    plateforme: '#5c6b82',
    arbre: '#3f8f5a',
    mur: '#9aa3b2',
    caisse: '#b07a45',
  };
  const obj: SceneObject = {
    id: freshId(scene, newId),
    kind: 'decor',
    name: preset.charAt(0).toUpperCase() + preset.slice(1),
    preset,
    position: spawnPosition(scene),
    rotationY: 0,
    scale: 1,
    color: colors[preset],
  };
  return withObjects(scene, [...scene.objects, obj]);
}

export function removeObject(scene: Scene, id: string): Scene {
  if (!findObject(scene, id)) throw new SceneError(`Objet introuvable : ${id}`);
  return withObjects(scene, scene.objects.filter((o) => o.id !== id));
}

/**
 * Place les nouveaux objets sur une grille (5 colonnes, pas de 1,5), au premier emplacement libre :
 * jamais de superposition au départ, même après suppression d'objets.
 */
export function spawnPosition(scene: Scene): Vec3 {
  const taken = new Set(scene.objects.map((o) => `${o.position[0]},${o.position[1]},${o.position[2]}`));
  for (let k = 0; k <= MAX_OBJECTS; k++) {
    const slot: Vec3 = [((k % 5) - 2) * 1.5, 0, (Math.floor(k / 5) - 1) * 1.5];
    if (!taken.has(slot.join(','))) return slot;
  }
  return [0, 0, 0];
}

export function moveObject(scene: Scene, id: string, delta: { x?: number; z?: number; y?: number }): Scene {
  finite(delta.x ?? 0, 'Déplacement X');
  finite(delta.y ?? 0, 'Déplacement Y');
  finite(delta.z ?? 0, 'Déplacement Z');
  return replaceObject(scene, id, (o) => ({
    ...o,
    position: [
      clamp(o.position[0] + (delta.x ?? 0), -POSITION_LIMIT, POSITION_LIMIT),
      clamp(o.position[1] + (delta.y ?? 0), 0, POSITION_LIMIT),
      clamp(o.position[2] + (delta.z ?? 0), -POSITION_LIMIT, POSITION_LIMIT),
    ],
  }));
}

export function setPosition(scene: Scene, id: string, position: Vec3): Scene {
  finite(position[0], 'Position X');
  finite(position[1], 'Position Y');
  finite(position[2], 'Position Z');
  return replaceObject(scene, id, (o) => ({
    ...o,
    position: [
      clamp(position[0], -POSITION_LIMIT, POSITION_LIMIT),
      clamp(position[1], 0, POSITION_LIMIT),
      clamp(position[2], -POSITION_LIMIT, POSITION_LIMIT),
    ],
  }));
}

export function rotateObject(scene: Scene, id: string, degrees: number): Scene {
  finite(degrees, 'Angle');
  return replaceObject(scene, id, (o) => {
    let r = (o.rotationY + degrees) % 360;
    if (r < 0) r += 360;
    return { ...o, rotationY: r };
  });
}

export function setScale(scene: Scene, id: string, scale: number): Scene {
  if (!Number.isFinite(scale)) throw new SceneError('Échelle invalide');
  return replaceObject(scene, id, (o) => ({ ...o, scale: clamp(scale, SCALE_MIN, SCALE_MAX) }));
}

export function renameObject(scene: Scene, id: string, name: string): Scene {
  return replaceObject(scene, id, (o) => ({ ...o, name: normalizeName(name, o.name) }));
}

/** Pose d'un personnage. Chaque articulation est bornée individuellement. */
export function setJoint(scene: Scene, id: string, joint: keyof Pose, degrees: number): Scene {
  if (!Object.hasOwn(JOINT_LIMITS, joint)) throw new SceneError(`Articulation inconnue : ${joint}`);
  if (!Number.isFinite(degrees)) throw new SceneError('Angle invalide');
  return replaceObject(scene, id, (o) => {
    if (o.kind !== 'personnage') throw new SceneError('Seuls les personnages ont des articulations');
    const [min, max] = JOINT_LIMITS[joint];
    return { ...o, pose: { ...o.pose, [joint]: clamp(degrees, min, max) } };
  });
}

export function resetPose(scene: Scene, id: string): Scene {
  return replaceObject(scene, id, (o) => {
    if (o.kind !== 'personnage') throw new SceneError('Seuls les personnages ont une pose');
    return { ...o, pose: normalizePose({}) };
  });
}

export function setLook(scene: Scene, id: string, patch: Partial<CharacterLook>): Scene {
  return replaceObject(scene, id, (o) => {
    if (o.kind !== 'personnage') throw new SceneError('Seuls les personnages ont une apparence');
    return { ...o, look: normalizeLook({ ...o.look, ...patch }) };
  });
}

export function setDecorColor(scene: Scene, id: string, color: string): Scene {
  return replaceObject(scene, id, (o) => {
    if (o.kind !== 'decor') throw new SceneError('Seuls les décors ont une couleur de décor');
    return { ...o, color: /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : o.color };
  });
}

export function setCamera(scene: Scene, camera: Partial<Scene['camera']>): Scene {
  return normalizeScene({ ...scene, camera: { ...scene.camera, ...camera } });
}
