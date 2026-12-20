// Expressions du visage : rectangles à poser sur la face avant (+z) de la tête.
// Repère : centre de chaque rectangle, relatif au pivot du cou ; x vers la droite de l'écran,
// y vers le haut (la tête va de y = 0 à y = 0,6). La zone de visage s'arrête sous les cheveux (y <= 0,54).
import type { Face } from './model.ts';

export type FaceRect = { x: number; y: number; w: number; h: number };

export const FACE_COLOR = '#1b1b20';
/** Distance de la face avant au centre de la tête : à poser à FACE_Z + une fraction pour éviter le z-fighting. */
export const FACE_Z = 0.3;

const EYES: FaceRect[] = [
  { x: -0.11, y: 0.39, w: 0.065, h: 0.08 },
  { x: 0.11, y: 0.39, w: 0.065, h: 0.08 },
];
const SMILE: FaceRect[] = [
  { x: 0, y: 0.2, w: 0.145, h: 0.035 },
  { x: -0.1, y: 0.23, w: 0.03, h: 0.03 },
  { x: 0.1, y: 0.23, w: 0.03, h: 0.03 },
];

export const FACE_RECTS: Record<Face, FaceRect[]> = {
  joyeux: [...EYES, ...SMILE],
  serieux: [...EYES, { x: 0, y: 0.205, w: 0.14, h: 0.03 }],
  surpris: [
    { x: -0.115, y: 0.39, w: 0.085, h: 0.105 },
    { x: 0.115, y: 0.39, w: 0.085, h: 0.105 },
    { x: 0, y: 0.21, w: 0.07, h: 0.09 },
  ],
  clin: [EYES[0], { x: 0.11, y: 0.41, w: 0.09, h: 0.02 }, ...SMILE],
};
