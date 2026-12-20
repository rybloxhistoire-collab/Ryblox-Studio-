// Animations de pose : fonctions pures (temps -> pose), sans Three.js.
// Convention d'angles : voir jointRotationX() dans rig.ts (positif = vers l'avant).
import { normalizePose, type Pose } from './model.ts';

export const ANIMATIONS = ['repos', 'marche', 'salut'] as const;
export type AnimationName = (typeof ANIMATIONS)[number];

/** Durée (secondes) d'un cycle complet : la pose se répète exactement toutes les `period` secondes. */
export const ANIMATION_PERIOD: Record<AnimationName, number> = { repos: 3, marche: 1, salut: 1 };

export function isAnimation(v: unknown): v is AnimationName {
  return typeof v === 'string' && (ANIMATIONS as readonly string[]).includes(v);
}

const TAU = Math.PI * 2;

export function poseAt(name: AnimationName, seconds: number): Pose {
  if (!isAnimation(name)) throw new Error(`Animation inconnue : ${String(name)}`);
  const t = Number.isFinite(seconds) ? seconds : 0;
  const phase = (t / ANIMATION_PERIOD[name]) * TAU;
  switch (name) {
    case 'repos': // respiration légère
      return normalizePose({ head: 2 * Math.sin(phase), leftArm: 3 * Math.sin(phase), rightArm: -3 * Math.sin(phase) });
    case 'marche': // bras et jambes en opposition
      return normalizePose({
        head: 0,
        leftLeg: 35 * Math.sin(phase),
        rightLeg: -35 * Math.sin(phase),
        leftArm: -30 * Math.sin(phase),
        rightArm: 30 * Math.sin(phase),
      });
    case 'salut': // bras droit levé qui oscille deux fois par cycle
      return normalizePose({ head: 5, rightArm: 105 + 12 * Math.sin(phase * 2) });
  }
}
