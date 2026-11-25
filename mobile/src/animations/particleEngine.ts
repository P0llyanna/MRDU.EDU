import {
  AlphaType,
  ColorType,
  FontSlant,
  FontWeight,
  Skia,
  type SkParagraph,
  type SkTypefaceFontProvider,
  TextAlign,
} from '@shopify/react-native-skia';

import {
  type ConceptType,
  MAX_DELAY,
  type ParticlePoolState,
  type Point2D,
  SCATTER_VISIBLE_RATIO,
  type SampledWordData,
  type TextLayout,
  WEIGHTED_COLOR_INDICES,
} from './particleTypes';

const createBoldParagraph = (
  word: string,
  fontSize: number,
  maxWidth: number,
  fontMgr?: SkTypefaceFontProvider | null
): SkParagraph => {
  const builder = Skia.ParagraphBuilder.Make(
    {
      textAlign: TextAlign.Center,
    },
    fontMgr ?? undefined
  );
  builder.pushStyle({
    color: Skia.Color('#000000'),
    fontFamilies: ['Plus Jakarta Sans'],
    fontSize,
    fontStyle: {
      weight: FontWeight.Black,
      slant: FontSlant.Upright,
    },
  });
  builder.addText(word);
  builder.pop();

  const paragraph = builder.build();
  paragraph.layout(maxWidth);
  return paragraph;
};

/**
 * Computes responsive typography layout matching the web ParticleHero proportions.
 */
export const computeTextLayout = (
  word: ConceptType,
  width: number,
  height: number,
  fontMgr?: SkTypefaceFontProvider | null
): TextLayout => {
  const isMobile = width < 768;
  const maxAllowedWidth = isMobile ? width * 0.9 : Math.min(width * 0.9, 1100);
  const maxAllowedHeight = isMobile ? height * 0.26 : Math.min(height * 0.4, 260);

  const refParagraph = createBoldParagraph(word, 100, Math.max(width * 2, 1200), fontMgr);
  const refMetrics = refParagraph.getLineMetrics();
  const baseWidth =
    refMetrics.length > 0 && refMetrics[0].width > 0
      ? refMetrics[0].width
      : refParagraph.getLongestLine() || 600;

  const scaleFromWidth = maxAllowedWidth / baseWidth;
  const targetFontSize = Math.min(100 * scaleFromWidth, maxAllowedHeight, 220);
  const fontSize = Math.round(Math.max(targetFontSize, isMobile ? 32 : 44));

  const paragraph = createBoldParagraph(word, fontSize, width, fontMgr);
  const metrics = paragraph.getLineMetrics();
  const line = metrics[0];

  const textWidth = line ? line.width : paragraph.getLongestLine();
  const textHeight = line ? line.height : fontSize * 1.1;

  const centerX = width / 2;
  const centerY = height / 2;

  return {
    word,
    fontSize,
    centerX,
    centerY,
    bbox: {
      left: centerX - textWidth / 2,
      top: centerY - textHeight / 2,
      right: centerX + textWidth / 2,
      bottom: centerY + textHeight / 2,
      width: textWidth,
      height: textHeight,
    },
  };
};

/**
 * Renders the word onto an offscreen CPU SkSurface and samples letterform points
 * on a strict integer grid, matching the web ParticleHero sampling algorithm.
 */
export const sampleWordPoints = (
  word: ConceptType,
  width: number,
  height: number,
  fontMgr?: SkTypefaceFontProvider | null
): SampledWordData => {
  const surfaceW = Math.max(1, Math.ceil(width));
  const surfaceH = Math.max(1, Math.ceil(height));

  const layout = computeTextLayout(word, surfaceW, surfaceH, fontMgr);
  const surface = Skia.Surface.Make(surfaceW, surfaceH);
  if (!surface) {
    return { word, xs: [], ys: [], stride: 3 };
  }

  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color('transparent'));

  const paragraph = createBoldParagraph(word, layout.fontSize, surfaceW, fontMgr);
  const metrics = paragraph.getLineMetrics();
  const paragraphHeight = metrics.length > 0 ? metrics[0].height : paragraph.getHeight();
  const drawY = layout.centerY - paragraphHeight / 2;

  paragraph.paint(canvas, 0, drawY);
  surface.flush();

  const image = surface.makeImageSnapshot();
  const startX = Math.max(0, Math.floor(layout.bbox.left) - 4);
  const startY = Math.max(0, Math.floor(layout.bbox.top) - 4);
  const scanW = Math.min(surfaceW - startX, Math.ceil(layout.bbox.width + 8));
  const scanH = Math.min(surfaceH - startY, Math.ceil(layout.bbox.height + 8));

  if (scanW <= 0 || scanH <= 0) {
    return { word, xs: [], ys: [], stride: 3 };
  }

  const pixels = image.readPixels(startX, startY, {
    width: scanW,
    height: scanH,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });

  if (!pixels) {
    return { word, xs: [], ys: [], stride: 3 };
  }

  const isMobile = surfaceW < 768;
  const maxParticles = isMobile ? 3500 : 7000;
  let stride = 3;
  let points: Point2D[] = [];

  while (stride <= 6) {
    points = [];
    for (let gy = 0; gy < scanH; gy += stride) {
      const cy = gy + (stride >> 1);
      if (cy >= scanH) continue;
      for (let gx = 0; gx < scanW; gx += stride) {
        const cx = gx + (stride >> 1);
        if (cx >= scanW) continue;
        const idx = (cy * scanW + cx) * 4;
        if (pixels[idx + 3] > 110) {
          points.push({
            x: startX + gx + stride / 2,
            y: startY + gy + stride / 2,
          });
        }
      }
    }

    if (points.length <= maxParticles || stride === 6) {
      break;
    }
    stride++;
  }

  // Organic Fisher-Yates shuffle so particles fly into letterforms organically
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = points[i];
    points[i] = points[j];
    points[j] = temp;
  }

  const xs = new Array<number>(points.length);
  const ys = new Array<number>(points.length);
  for (let i = 0; i < points.length; i++) {
    xs[i] = points[i].x;
    ys[i] = points[i].y;
  }

  return { word, xs, ys, stride };
};

export const createEmptyPool = (): ParticlePoolState => ({
  count: 0,
  x: [],
  y: [],
  originX: [],
  originY: [],
  wordX: [],
  wordY: [],
  scatterX: [],
  scatterY: [],
  repelX: [],
  repelY: [],
  size: [],
  colorIdx: [],
  phase: [],
  delay: [],
  buoyancy: [],
  keep: [],
  alpha: [],
});

/**
 * Configures the stable particle pool for a sampled word without resetting
 * existing particle positions or scatter coordinates (prevents teleportation).
 */
export const configurePoolForWord = (
  pool: ParticlePoolState,
  sampled: SampledWordData,
  width: number,
  height: number
): void => {
  'worklet';
  const pointCount = sampled.xs.length;
  if (pointCount === 0) return;

  const pad = 12;
  const spanW = Math.max(width - pad * 2, 1);
  const spanH = Math.max(height - pad * 2, 1);

  if (pool.count < pointCount) {
    const prevCount = pool.count;
    for (let i = prevCount; i < pointCount; i++) {
      const sx = pad + Math.random() * spanW;
      const sy = pad + Math.random() * spanH;
      const keep = Math.random() < SCATTER_VISIBLE_RATIO ? 1 : 0;
      const colorIdx =
        WEIGHTED_COLOR_INDICES[Math.floor(Math.random() * WEIGHTED_COLOR_INDICES.length)];

      pool.x.push(sx);
      pool.y.push(sy);
      pool.originX.push(sx);
      pool.originY.push(sy);
      pool.wordX.push(0);
      pool.wordY.push(0);
      pool.scatterX.push(sx);
      pool.scatterY.push(sy);
      pool.repelX.push(0);
      pool.repelY.push(0);
      pool.size.push(sampled.stride * 0.95 + Math.random() * 0.2);
      pool.colorIdx.push(colorIdx);
      pool.phase.push(Math.random() * Math.PI * 2);
      pool.delay.push(Math.random() * MAX_DELAY);
      pool.buoyancy.push(0.25 + Math.random() * 0.45);
      pool.keep.push(keep);
      pool.alpha.push(keep ? 1 : 0);
    }
    pool.count = pointCount;
  }

  for (let i = 0; i < pool.count; i++) {
    pool.size[i] = sampled.stride * 0.95 + Math.random() * 0.2;
  }

  for (let i = 0; i < pointCount; i++) {
    pool.wordX[i] = sampled.xs[i];
    pool.wordY[i] = sampled.ys[i];
  }

  if (pool.count > pointCount) {
    for (let i = pointCount; i < pool.count; i++) {
      const randomIdx = Math.floor(Math.random() * pointCount);
      pool.wordX[i] = sampled.xs[randomIdx];
      pool.wordY[i] = sampled.ys[randomIdx];
    }
  }
};
