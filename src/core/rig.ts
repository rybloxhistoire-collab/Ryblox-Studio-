// Squelette cubique d'un personnage, décrit en données pures (sans Three.js).
// Unité : 1 = 1 cube de base. Le personnage mesure environ 2 unités au total.
// Le rendu Three.js lit ces données ; les tests vérifient la géométrie ici.
import { type CharacterLook, type Vec3, FACES } from './model.ts';

export type Joint = 'head' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';

export type Box = {
  name: string;
  size: Vec3;
  // Position du centre de la boîte, relative au pivot de sa pièce
  offset: Vec3;
  color: string;
};

export type Part = {
  name: string;
  joint: Joint | null; // null = pièce fixe, rattachée au tronc
  pivot: Vec3; // position du pivot, relative au sol de la scène
  boxes: Box[];
  // Pour la tête : texture de visage à appliquer sur la face avant
  face?: { expression: (typeof FACES)[number] };
};

export type Rig = {
  parts: Part[];
  height: number; // hauteur totale au sommet du couvre-chef ou de la tête
};

export const HIP_Y = 0.6;
export const SHOULDER_Y = 1.3;
export const NECK_Y = 1.4;
export const SHOULDER_X = 0.5;
export const HIP_X = 0.16;

export function buildRig(look: CharacterLook): Rig {
  const parts: Part[] = [];

  // Tronc : chemise, et sac à dos optionnel derrière
  const torsoBoxes: Box[] = [{ name: 'chemise', size: [0.7, 0.8, 0.4], offset: [0, 0.4, 0], color: look.shirt }];
  if (look.backpack) {
    torsoBoxes.push({ name: 'sac', size: [0.6, 0.7, 0.2], offset: [0, 0.4, -0.3], color: '#5a3d8f' });
  }
  parts.push({ name: 'tronc', joint: null, pivot: [0, HIP_Y, 0], boxes: torsoBoxes });

  // Jambes : pivot à la hanche, pantalon et chaussure dans la même pièce.
  // La chaussure (0,12 de haut) couvre le bas du pantalon : sa base touche le sol (y = 0).
  for (const side of ['left', 'right'] as const) {
    const x = side === 'left' ? -HIP_X : HIP_X;
    parts.push({
      name: side === 'left' ? 'jambeGauche' : 'jambeDroite',
      joint: side === 'left' ? 'leftLeg' : 'rightLeg',
      pivot: [x, HIP_Y, 0],
      boxes: [
        { name: 'pantalon', size: [0.3, 0.6, 0.3], offset: [0, -0.3, 0], color: look.pants },
        { name: 'chaussure', size: [0.32, 0.12, 0.36], offset: [0, -0.54, 0.03], color: look.shoes },
      ],
    });
  }

  // Bras : pivot à l'épaule, manche puis main
  for (const side of ['left', 'right'] as const) {
    const x = side === 'left' ? -SHOULDER_X : SHOULDER_X;
    parts.push({
      name: side === 'left' ? 'brasGauche' : 'brasDroit',
      joint: side === 'left' ? 'leftArm' : 'rightArm',
      pivot: [x, SHOULDER_Y, 0],
      boxes: [
        { name: 'manche', size: [0.26, 0.4, 0.26], offset: [0, -0.2, 0], color: look.shirt },
        { name: 'main', size: [0.24, 0.3, 0.24], offset: [0, -0.55, 0], color: look.skin },
      ],
    });
  }

  // Tête : pivot au cou. Cube de peau, cheveux, couvre-chef éventuel
  const headBoxes: Box[] = [
    { name: 'tete', size: [0.6, 0.6, 0.6], offset: [0, 0.3, 0], color: look.skin },
    { name: 'cheveux', size: [0.62, 0.16, 0.62], offset: [0, 0.62, 0], color: look.hair },
  ];
  if (look.hat === 'casquette') {
    headBoxes.push({ name: 'casquette', size: [0.64, 0.12, 0.64], offset: [0, 0.74, 0], color: '#c73b3b' });
    headBoxes.push({ name: 'visiere', size: [0.6, 0.05, 0.3], offset: [0, 0.68, 0.45], color: '#a22e2e' });
  } else if (look.hat === 'bonnet') {
    headBoxes.push({ name: 'bonnet', size: [0.66, 0.22, 0.66], offset: [0, 0.7, 0], color: '#2fa37a' });
  }
  parts.push({
    name: 'tete',
    joint: 'head',
    pivot: [0, NECK_Y, 0],
    boxes: headBoxes,
    face: { expression: look.face },
  });

  // Hauteur : sommet de la tête (ou du couvre-chef le plus haut)
  const top = Math.max(...headBoxes.map((b) => b.offset[1] + b.size[1] / 2));
  return { parts, height: NECK_Y + top };
}

/**
 * Convention des angles (identique pour l'éditeur, les animations et le rendu) :
 * un angle POSITIF fait basculer la pièce vers l'AVANT (+z) :
 *   - bras et jambes (pendent vers le bas) : balancement vers l'avant ;
 *   - tête (dépasse vers le haut) : hochement vers l'avant (regarde vers le bas).
 * Renvoie la valeur à affecter à `rotation.x` (radians) d'un objet Three.js, dont la
 * rotation autour de X envoie +y vers +z : il faut donc inverser le signe pour ce qui pend.
 */
export function jointRotationX(joint: Joint, degrees: number): number {
  const rad = (degrees * Math.PI) / 180;
  return joint === 'head' ? rad : -rad;
}
