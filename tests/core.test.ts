import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeScene, emptyScene, isNormalized, normalizePose, normalizeLook, MAX_OBJECTS,
  JOINT_LIMITS, DEFAULT_LOOK, FACES, HATS, type Scene,
} from '../src/core/model.ts';
import { buildRig, HIP_Y, SHOULDER_Y, NECK_Y, type Box, type Part } from '../src/core/rig.ts';
import * as ops from '../src/core/ops.ts';

let n = 0;
const nid = () => `id-${++n}`;
const absBounds = (p: Part, b: Box) => ({
  minY: p.pivot[1] + b.offset[1] - b.size[1] / 2,
  maxY: p.pivot[1] + b.offset[1] + b.size[1] / 2,
});

test('rig : aucune boîte sous le sol (y >= 0) pour toutes les combinaisons', () => {
  for (const hat of HATS) for (const backpack of [false, true]) {
    const rig = buildRig({ ...DEFAULT_LOOK, hat, backpack });
    for (const p of rig.parts) for (const b of p.boxes) {
      assert.ok(absBounds(p, b).minY >= -1e-9, `${p.name}/${b.name} sous le sol: ${absBounds(p, b).minY}`);
    }
  }
});

test('rig : la hauteur annoncée = sommet réel de la boîte la plus haute', () => {
  for (const hat of HATS) {
    const rig = buildRig({ ...DEFAULT_LOOK, hat });
    let top = 0;
    for (const p of rig.parts) for (const b of p.boxes) top = Math.max(top, absBounds(p, b).maxY);
    assert.ok(Math.abs(rig.height - top) < 1e-9, `${hat}: height=${rig.height} top=${top}`);
  }
});

test('rig : pieds posés exactement sur le sol', () => {
  const rig = buildRig(DEFAULT_LOOK);
  for (const p of rig.parts.filter((x) => x.name.startsWith('jambe'))) {
    const minY = Math.min(...p.boxes.map((b) => absBounds(p, b).minY));
    assert.ok(Math.abs(minY) < 1e-9, `${p.name} minY=${minY}`);
  }
});

test('rig : symétrie gauche/droite des bras et des jambes', () => {
  const rig = buildRig(DEFAULT_LOOK);
  const get = (name: string) => rig.parts.find((p) => p.name === name)!;
  assert.equal(get('jambeGauche').pivot[0], -get('jambeDroite').pivot[0]);
  assert.equal(get('brasGauche').pivot[0], -get('brasDroit').pivot[0]);
});

test('rig : noms de pièces uniques et articulations toutes présentes', () => {
  const rig = buildRig(DEFAULT_LOOK);
  const names = rig.parts.map((p) => p.name);
  assert.equal(new Set(names).size, names.length, `doublons: ${names}`);
  for (const j of Object.keys(JOINT_LIMITS)) assert.ok(rig.parts.some((p) => p.joint === j), `joint ${j} absent`);
});

test('rig : la main du bras ne dépasse pas le sol et reste sous l\'épaule', () => {
  const rig = buildRig(DEFAULT_LOOK);
  const arm = rig.parts.find((p) => p.name === 'brasGauche')!;
  assert.equal(arm.pivot[1], SHOULDER_Y);
  assert.ok(NECK_Y > SHOULDER_Y && SHOULDER_Y > HIP_Y);
});

test('rig : le visage est sur la face avant (+z) et l\'expression suit le look', () => {
  for (const f of FACES) assert.equal(buildRig({ ...DEFAULT_LOOK, face: f }).parts.find((p) => p.joint === 'head')!.face?.expression, f);
});

test('modèle : normalizeScene ne lève jamais et est idempotent', () => {
  const junk: unknown[] = [null, undefined, 42, 'x', [], {}, { objects: 'x' }, { objects: [null, 1, {}, { kind: 'x' }] },
    { camera: { distance: NaN }, background: 'rouge' }, { objects: [{ kind: 'personnage', position: [1e9, -5, 'a'] }] }];
  for (const j of junk) {
    const s = normalizeScene(j);
    assert.deepEqual(normalizeScene(s), s);
    assert.ok(isNormalized(s));
  }
});

test('modèle : limites des objets, ids uniques, doublons écartés', () => {
  const many = Array.from({ length: MAX_OBJECTS + 20 }, (_, i) => ({ kind: 'decor', id: `d${i}` }));
  assert.equal(normalizeScene({ objects: many }).objects.length, MAX_OBJECTS);
  const dup = normalizeScene({ objects: [{ kind: 'decor', id: 'a' }, { kind: 'decor', id: 'a' }] });
  assert.equal(dup.objects.length, 1);
});

test('modèle : un id de repli ne doit pas entrer en collision avec un id explicite', () => {
  const s = normalizeScene({ objects: [{ kind: 'decor' }, { kind: 'decor', id: 'obj-0' }] });
  assert.equal(s.objects.length, 2, 'un objet valide a été perdu à cause d\'une collision d\'id de repli');
});

test('modèle : pose bornée par articulation', () => {
  const p = normalizePose({ head: 999, leftArm: -999, leftLeg: 'x' });
  assert.equal(p.head, 35); assert.equal(p.leftArm, -120); assert.equal(p.leftLeg, 0);
});

test('modèle : look invalide -> valeurs par défaut', () => {
  assert.deepEqual(normalizeLook({ skin: 'zzz', face: 'colere', hat: 3 }), DEFAULT_LOOK);
});

test('modèle : __proto__ / champs inconnus ne polluent rien', () => {
  const s = normalizeScene(JSON.parse('{"__proto__":{"x":1},"objects":[{"kind":"decor","__proto__":{"y":2}}]}'));
  assert.equal(({} as any).x, undefined); assert.equal((s.objects[0] as any).y, undefined);
});

test('ops : pures (la scène d\'origine n\'est jamais modifiée)', () => {
  const s0 = emptyScene();
  const frozen = JSON.stringify(s0);
  const s1 = ops.addCharacter(s0, nid);
  assert.equal(JSON.stringify(s0), frozen);
  const id = s1.objects[0].id;
  const before = JSON.stringify(s1);
  ops.setJoint(s1, id, 'head', 10); ops.moveObject(s1, id, { x: 1 }); ops.rotateObject(s1, id, 90);
  assert.equal(JSON.stringify(s1), before);
});

test('ops : addCharacter/addDecor respectent la limite et les presets', () => {
  let s: Scene = emptyScene();
  for (let i = 0; i < MAX_OBJECTS; i++) s = ops.addDecor(s, nid, 'caisse');
  assert.throws(() => ops.addCharacter(s, nid), ops.SceneError);
  assert.throws(() => ops.addDecor(emptyScene(), nid, 'nimporte' as any), ops.SceneError);
});

test('ops : les objets ajoutés ne se superposent pas (60 objets)', () => {
  let s: Scene = emptyScene();
  for (let i = 0; i < MAX_OBJECTS; i++) s = ops.addDecor(s, nid, 'caisse');
  const keys = s.objects.map((o) => o.position.join(','));
  assert.equal(new Set(keys).size, keys.length, 'positions de départ en double');
});

test('ops : ids générés en double refusés', () => {
  const s = ops.addCharacter(emptyScene(), () => 'same');
  assert.throws(() => ops.addCharacter(s, () => 'same'), ops.SceneError);
});

test('ops : id fabriqué invalide refusé', () => {
  assert.throws(() => ops.addCharacter(emptyScene(), () => 'a b/../'), ops.SceneError);
});

test('ops : setJoint borne, refuse NaN, refuse les décors et les articulations inconnues', () => {
  const s = ops.addDecor(ops.addCharacter(emptyScene(), nid), nid, 'mur');
  const [c, d] = s.objects;
  assert.equal((ops.setJoint(s, c.id, 'head', 500).objects[0] as any).pose.head, 35);
  assert.throws(() => ops.setJoint(s, c.id, 'head', NaN), ops.SceneError);
  assert.throws(() => ops.setJoint(s, d.id, 'head', 1), ops.SceneError);
  assert.throws(() => ops.setJoint(s, c.id, 'toString' as any, 1), ops.SceneError);
  assert.throws(() => ops.setJoint(s, c.id, 'constructor' as any, 1), ops.SceneError);
});

test('ops : rotateObject reste dans [0,360[ et gère NaN', () => {
  const s = ops.addCharacter(emptyScene(), nid); const id = s.objects[0].id;
  assert.equal(ops.rotateObject(s, id, -90).objects[0].rotationY, 270);
  assert.equal(ops.rotateObject(s, id, 360).objects[0].rotationY, 0);
  assert.throws(() => ops.rotateObject(s, id, NaN), ops.SceneError);
});

test('ops : moveObject/setPosition refusent NaN et bornent', () => {
  const s = ops.addCharacter(emptyScene(), nid); const id = s.objects[0].id;
  assert.throws(() => ops.moveObject(s, id, { x: NaN }), ops.SceneError);
  assert.throws(() => ops.setPosition(s, id, [NaN, 0, 0]), ops.SceneError);
  assert.deepEqual(ops.setPosition(s, id, [999, -9, -999]).objects[0].position, [50, 0, -50]);
});

test('ops : le résultat de toute opération est une scène normalisée', () => {
  let s = ops.addCharacter(emptyScene(), nid); const id = s.objects[0].id;
  s = ops.setLook(s, id, { shirt: '#FF0000', hat: 'bonnet', face: 'clin' });
  s = ops.setCamera(s, { distance: 1e6 });
  s = ops.setScale(s, id, 99);
  assert.ok(isNormalized(s));
});

test('ops : setCamera n\'écrase pas les objets', () => {
  const s = ops.addCharacter(emptyScene(), nid);
  assert.equal(ops.setCamera(s, { distance: 20 }).objects.length, 1);
});

test('ops : opérations sur id inconnu -> SceneError', () => {
  const s = emptyScene();
  for (const f of [() => ops.removeObject(s, 'x'), () => ops.moveObject(s, 'x', {}), () => ops.renameObject(s, 'x', 'a'), () => ops.resetPose(s, 'x')])
    assert.throws(f, ops.SceneError);
});

// ------------------------------------------------------------ animations, visage, convention d'angles
import { poseAt, ANIMATIONS, ANIMATION_PERIOD, isAnimation } from '../src/core/animation.ts';
import { FACE_RECTS, FACE_Z } from '../src/core/face.ts';
import { jointRotationX } from '../src/core/rig.ts';

// Rotation d'Three.js autour de X (main droite) appliquée au point (0, y, 0).
const rotX = (rad: number, y: number) => ({ y: y * Math.cos(rad), z: y * Math.sin(rad) });

test('convention : angle positif = vers l\'avant (+z) pour bras, jambes ET tête', () => {
  assert.ok(rotX(jointRotationX('leftArm', 30), -1).z > 0.4, 'un bras qui pend doit partir vers l\'avant');
  assert.ok(rotX(jointRotationX('rightLeg', 30), -1).z > 0.4, 'une jambe doit partir vers l\'avant');
  assert.ok(rotX(jointRotationX('head', 30), +1).z > 0.4, 'le haut de la tête doit partir vers l\'avant');
  assert.ok(rotX(jointRotationX('leftArm', -30), -1).z < -0.4);
  assert.equal(Math.abs(jointRotationX('head', 0)), 0);
});

test('animations : toujours dans les limites, finies, et périodiques', () => {
  for (const a of ANIMATIONS) {
    for (let t = -2; t <= 5; t += 0.07) {
      const p = poseAt(a, t);
      for (const [k, v] of Object.entries(p)) {
        const [min, max] = JOINT_LIMITS[k as keyof typeof JOINT_LIMITS];
        assert.ok(Number.isFinite(v) && v >= min && v <= max, `${a} t=${t} ${k}=${v}`);
      }
      const q = poseAt(a, t + ANIMATION_PERIOD[a]);
      for (const k of Object.keys(p) as (keyof typeof p)[]) assert.ok(Math.abs(p[k] - q[k]) < 1e-9, `${a} non périodique`);
    }
  }
});

test('animations : marche en opposition, salut lève le bras droit, nom inconnu et NaN gérés', () => {
  const w = poseAt('marche', 0.25);
  assert.ok(w.leftLeg > 0 && w.rightLeg < 0 && w.leftArm < 0 && w.rightArm > 0);
  assert.ok(poseAt('salut', 0).rightArm > 90);
  assert.deepEqual(poseAt('marche', NaN), poseAt('marche', 0));
  assert.throws(() => poseAt('vol' as any, 0));
  assert.equal(isAnimation('marche'), true); assert.equal(isAnimation('toString'), false);
});

test('visage : chaque expression existe, reste dans la zone de visage et sans chevauchement', () => {
  for (const f of FACES) {
    const rects = FACE_RECTS[f];
    assert.ok(rects.length >= 3, `${f} trop pauvre`);
    for (const r of rects) {
      assert.ok(r.x - r.w / 2 >= -0.3 && r.x + r.w / 2 <= 0.3, `${f} déborde en x`);
      assert.ok(r.y - r.h / 2 >= 0 && r.y + r.h / 2 <= 0.54, `${f} déborde en y (cheveux ou menton)`);
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const overlap = Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1e-9 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 1e-9;
      assert.ok(!overlap, `${f}: rectangles ${i} et ${j} se chevauchent`);
    }
  }
  assert.equal(FACE_Z, 0.3);
  assert.notDeepEqual(FACE_RECTS.joyeux, FACE_RECTS.serieux);
  assert.notDeepEqual(FACE_RECTS.joyeux, FACE_RECTS.clin);
});

test('visage : FACE_Z correspond bien à la face avant de la boîte de tête du rig', () => {
  const head = buildRig(DEFAULT_LOOK).parts.find((p) => p.joint === 'head')!;
  const box = head.boxes.find((b) => b.name === 'tete')!;
  assert.ok(Math.abs(box.offset[2] + box.size[2] / 2 - FACE_Z) < 1e-9);
});
