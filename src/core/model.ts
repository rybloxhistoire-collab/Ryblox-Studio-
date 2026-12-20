// Modèle de scène Ryblox Studio. Pur TypeScript, sans Three.js : testable seul.
// Toute scène lue depuis la base ou reçue du client passe par normalizeScene().

export const SCENE_VERSION = 1;
export const MAX_OBJECTS = 60;
export const MAX_NAME_LENGTH = 40;
export const POSITION_LIMIT = 50;
export const SCALE_MIN = 0.3;
export const SCALE_MAX = 4;

export type Vec3 = [number, number, number];
export type HexColor = string;

export const FACES = ['joyeux', 'serieux', 'surpris', 'clin'] as const;
export type Face = (typeof FACES)[number];

export const HATS = ['aucun', 'casquette', 'bonnet'] as const;
export type Hat = (typeof HATS)[number];

export const DECOR_PRESETS = ['plateforme', 'arbre', 'mur', 'caisse'] as const;
export type DecorPreset = (typeof DECOR_PRESETS)[number];

export type CharacterLook = {
  skin: HexColor;
  hair: HexColor;
  shirt: HexColor;
  pants: HexColor;
  shoes: HexColor;
  face: Face;
  hat: Hat;
  backpack: boolean;
};

// Angles en degrés, limités par articulation (voir JOINT_LIMITS)
export type Pose = {
  head: number;
  leftArm: number;
  rightArm: number;
  leftLeg: number;
  rightLeg: number;
};

export const JOINT_LIMITS: Record<keyof Pose, [number, number]> = {
  head: [-35, 35],
  leftArm: [-120, 120],
  rightArm: [-120, 120],
  leftLeg: [-70, 70],
  rightLeg: [-70, 70],
};

type BaseObject = {
  id: string;
  name: string;
  position: Vec3;
  rotationY: number; // degrés
  scale: number;
};

export type CharacterObject = BaseObject & {
  kind: 'personnage';
  look: CharacterLook;
  pose: Pose;
};

export type DecorObject = BaseObject & {
  kind: 'decor';
  preset: DecorPreset;
  color: HexColor;
};

export type SceneObject = CharacterObject | DecorObject;

export type Scene = {
  version: typeof SCENE_VERSION;
  background: HexColor;
  objects: SceneObject[];
  camera: { target: Vec3; distance: number; azimuth: number; elevation: number };
};

export const DEFAULT_LOOK: CharacterLook = {
  skin: '#f2c49b',
  hair: '#3b2a1e',
  shirt: '#3d7bff',
  pants: '#2b2f3a',
  shoes: '#111318',
  face: 'joyeux',
  hat: 'aucun',
  backpack: false,
};

export const DEFAULT_POSE: Pose = { head: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };

export function emptyScene(): Scene {
  return {
    version: SCENE_VERSION,
    background: '#1b2230',
    objects: [],
    camera: { target: [0, 1, 0], distance: 12, azimuth: 35, elevation: 22 },
  };
}

// ---------------------------------------------------------------- Validation

const HEX = /^#[0-9a-fA-F]{6}$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function isValidId(v: unknown): v is string {
  return typeof v === 'string' && ID.test(v);
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function hex(v: unknown, fallback: HexColor): HexColor {
  return typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fallback;
}

function oneOf<T extends readonly string[]>(v: unknown, options: T, fallback: T[number]): T[number] {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T[number]) : fallback;
}

function vec3(v: unknown, fallback: Vec3): Vec3 {
  if (!Array.isArray(v) || v.length !== 3) return fallback;
  return [
    clamp(num(v[0], fallback[0]), -POSITION_LIMIT, POSITION_LIMIT),
    clamp(num(v[1], fallback[1]), 0, POSITION_LIMIT),
    clamp(num(v[2], fallback[2]), -POSITION_LIMIT, POSITION_LIMIT),
  ];
}

export function normalizeName(v: unknown, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const t = v.trim().slice(0, MAX_NAME_LENGTH);
  return t.length > 0 ? t : fallback;
}

export function normalizeLook(v: unknown): CharacterLook {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_LOOK;
  return {
    skin: hex(o.skin, d.skin),
    hair: hex(o.hair, d.hair),
    shirt: hex(o.shirt, d.shirt),
    pants: hex(o.pants, d.pants),
    shoes: hex(o.shoes, d.shoes),
    face: oneOf(o.face, FACES, d.face),
    hat: oneOf(o.hat, HATS, d.hat),
    backpack: typeof o.backpack === 'boolean' ? o.backpack : d.backpack,
  };
}

export function normalizePose(v: unknown): Pose {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_POSE };
  for (const key of Object.keys(JOINT_LIMITS) as (keyof Pose)[]) {
    const [min, max] = JOINT_LIMITS[key];
    out[key] = clamp(num(o[key], 0), min, max);
  }
  return out;
}

function normalizeBase(o: Record<string, unknown>, fallbackId: () => string): BaseObject {
  return {
    id: isValidId(o.id) ? o.id : fallbackId(),
    name: normalizeName(o.name, 'Objet'),
    position: vec3(o.position, [0, 0, 0]),
    rotationY: clamp(num(o.rotationY, 0), -360, 360),
    scale: clamp(num(o.scale, 1), SCALE_MIN, SCALE_MAX),
  };
}

function normalizeObject(raw: unknown, fallbackId: () => string): SceneObject | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const base = normalizeBase(o, fallbackId);
  if (o.kind === 'personnage') {
    return { ...base, kind: 'personnage', look: normalizeLook(o.look), pose: normalizePose(o.pose) };
  }
  if (o.kind === 'decor') {
    return {
      ...base,
      kind: 'decor',
      preset: oneOf(o.preset, DECOR_PRESETS, 'caisse'),
      color: hex(o.color, '#8a6a4a'),
    };
  }
  return null; // type inconnu : écarté, jamais interprété
}

/**
 * Transforme n'importe quelle valeur reçue en scène valide.
 * Les champs inconnus sont ignorés, les valeurs hors limites sont ramenées dans les bornes,
 * les objets invalides sont supprimés. Ne lève jamais d'exception.
 */
export function normalizeScene(raw: unknown): Scene {
  if (typeof raw !== 'object' || raw === null) return emptyScene();
  const o = raw as Record<string, unknown>;
  const base = emptyScene();

  const cam = (typeof o.camera === 'object' && o.camera !== null ? o.camera : {}) as Record<string, unknown>;
  const rawObjects = Array.isArray(o.objects) ? o.objects.slice(0, MAX_OBJECTS) : [];
  // Ids explicites réservés d'avance : un id de repli ne doit jamais entrer en collision avec eux.
  const reserved = new Set<string>();
  for (const item of rawObjects) {
    const id = typeof item === 'object' && item !== null ? (item as Record<string, unknown>).id : undefined;
    if (isValidId(id)) reserved.add(id);
  }
  const seen = new Set<string>();
  const objects: SceneObject[] = [];
  rawObjects.forEach((item, index) => {
    const fallback = () => {
      let id = `obj-${index}`;
      for (let k = 1; reserved.has(id) || seen.has(id); k++) id = `obj-${index}-${k}`;
      return id;
    };
    const obj = normalizeObject(item, fallback);
    if (!obj || seen.has(obj.id)) return;
    seen.add(obj.id);
    objects.push(obj);
  });

  return {
    version: SCENE_VERSION,
    background: hex(o.background, base.background),
    objects,
    camera: {
      target: vec3(cam.target, base.camera.target),
      distance: clamp(num(cam.distance, base.camera.distance), 3, 80),
      azimuth: clamp(num(cam.azimuth, base.camera.azimuth), -360, 360),
      elevation: clamp(num(cam.elevation, base.camera.elevation), 2, 85),
    },
  };
}

/** Vrai si normalizeScene ne change rien : la scène est déjà dans les règles. */
export function isNormalized(raw: unknown): boolean {
  return JSON.stringify(normalizeScene(raw)) === JSON.stringify(raw);
}
