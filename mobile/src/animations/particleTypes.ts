export type ConceptType = 'ASSIGNMENT' | 'TASK' | 'DEADLINE';

export const CONCEPTS: ConceptType[] = ['ASSIGNMENT', 'TASK', 'DEADLINE'];

// Vibrant, contrasting green palette for clean white background
export const GREEN_PALETTE = [
  '#059669', // Emerald 600
  '#10b981', // Emerald 500
  '#047857', // Emerald 700
  '#065f46', // Emerald 800
  '#34d399', // Emerald 400
] as const;

// Weighted palette selection reducing #34d399 so contrast on white stays high
export const WEIGHTED_COLOR_INDICES = [0, 0, 1, 1, 2, 2, 3, 3, 0, 2, 3, 4] as const;

export const MAX_DELAY = 0.35;
export const SPAN = 1 - MAX_DELAY;

export const SCATTER_VISIBLE_RATIO = 0.18;
export const FADE_SPEED = 0.07;

export const CONVERGE_MS = 500;
export const SCATTER_MS = 500;
export const HOLD_MS = 3500;
export const SCATTER_DWELL_MS = 0;

export interface Point2D {
  x: number;
  y: number;
}

export interface TextBBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface TextLayout {
  word: ConceptType;
  fontSize: number;
  centerX: number;
  centerY: number;
  bbox: TextBBox;
}

export interface SampledWordData {
  word: ConceptType;
  xs: number[];
  ys: number[];
  stride: number;
}

export type AnimationPhase = 'converging' | 'holding' | 'scattering' | 'dwelling';

export interface ParticlePoolState {
  count: number;
  x: number[];
  y: number[];
  originX: number[];
  originY: number[];
  wordX: number[];
  wordY: number[];
  scatterX: number[];
  scatterY: number[];
  repelX: number[];
  repelY: number[];
  size: number[];
  colorIdx: number[];
  phase: number[];
  delay: number[];
  buoyancy: number[];
  keep: number[]; // 1 if visible while scattered, 0 otherwise
  alpha: number[];
}
