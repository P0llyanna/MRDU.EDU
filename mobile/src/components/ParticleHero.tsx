import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  Canvas,
  createPicture,
  Picture,
  Skia,
  type SkPaint,
  type SkPicture,
  useFonts,
} from '@shopify/react-native-skia';
import { runOnJS, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import {
  configurePoolForWord,
  createEmptyPool,
  sampleWordPoints,
} from '@/animations/particleEngine';
import {
  type AnimationPhase,
  CONCEPTS,
  type ConceptType,
  CONVERGE_MS,
  FADE_SPEED,
  GREEN_PALETTE,
  HOLD_MS,
  type ParticlePoolState,
  type SampledWordData,
  SCATTER_DWELL_MS,
  SCATTER_MS,
  SPAN,
} from '@/animations/particleTypes';
import { MarqueeBackground } from './MarqueeBackground';

type WordSamplesMap = Record<ConceptType, SampledWordData>;

const createEmptyPicture = (w: number, h: number): SkPicture =>
  createPicture(() => { }, { x: 0, y: 0, width: Math.max(w, 1), height: Math.max(h, 1) });

const createDottedGridPicture = (width: number, height: number): SkPicture => {
  const safeW = Math.max(width, 1);
  const safeH = Math.max(height, 1);
  return createPicture(
    (canvas) => {
      const paint = Skia.Paint();
      paint.setColor(Skia.Color('#10b98115'));
      paint.setAntiAlias(true);

      const step = 24;
      for (let y = step / 2; y < safeH; y += step) {
        for (let x = step / 2; x < safeW; x += step) {
          canvas.drawCircle(x, y, 1, paint);
        }
      }
    },
    { x: 0, y: 0, width: safeW, height: safeH }
  );
};

export const ParticleHero: React.FC = () => {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [activeConcept, setActiveConcept] = useState<ConceptType>('ASSIGNMENT');

  const fontMgr = useFonts({
    'Plus Jakarta Sans': [
      require('@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf'),
    ],
  });

  const prevSizeRef = useRef({ width: 0, height: 0 });

  // Shared values read/written on the UI thread for 60 FPS animation
  const widthSV = useSharedValue(0);
  const heightSV = useSharedValue(0);
  const pointerXSV = useSharedValue(-9999);
  const pointerYSV = useSharedValue(-9999);
  const pointerActiveSV = useSharedValue(false);

  const sampledWordsSV = useSharedValue<WordSamplesMap | null>(null);
  const sampleVersionSV = useSharedValue(0);
  const resizeScaleSV = useSharedValue({ x: 1, y: 1, seq: 0 });
  const initialPicture = useMemo(() => createEmptyPicture(1, 1), []);
  const particlePictureSV = useSharedValue<SkPicture>(initialPicture);

  // Persistent worklet-side state (no allocations per frame)
  const poolSV = useSharedValue<ParticlePoolState>(createEmptyPool());
  const lifecycleSV = useSharedValue({
    conceptIndex: 0,
    phase: 'converging' as AnimationPhase,
    phaseStartMs: -1,
    settledAtMs: 0,
    lastSampleVersion: -1,
    lastResizeSeq: 0,
  });

  const notifyConceptChange = useCallback((word: ConceptType) => {
    setActiveConcept(word);
  }, []);

  // Re-sample all 3 words whenever container dimensions or font manager change
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0 || !fontMgr) return;

    const prev = prevSizeRef.current;
    if (prev.width > 0 && prev.height > 0) {
      resizeScaleSV.value = {
        x: size.width / prev.width,
        y: size.height / prev.height,
        seq: resizeScaleSV.value.seq + 1,
      };
    }
    prevSizeRef.current = size;

    widthSV.value = size.width;
    heightSV.value = size.height;

    const map: WordSamplesMap = {
      ASSIGNMENT: sampleWordPoints('ASSIGNMENT', size.width, size.height, fontMgr),
      TASK: sampleWordPoints('TASK', size.width, size.height, fontMgr),
      DEADLINE: sampleWordPoints('DEADLINE', size.width, size.height, fontMgr),
    };

    sampledWordsSV.value = map;
    sampleVersionSV.value += 1;
  }, [size, fontMgr, widthSV, heightSV, sampledWordsSV, sampleVersionSV, resizeScaleSV]);

  const gridPicture = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) return null;
    return createDottedGridPicture(size.width, size.height);
  }, [size.width, size.height]);

  // Touch-based anti-gravity repulsion gesture
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((e) => {
          pointerXSV.value = e.x;
          pointerYSV.value = e.y;
          pointerActiveSV.value = true;
        })
        .onUpdate((e) => {
          pointerXSV.value = e.x;
          pointerYSV.value = e.y;
          pointerActiveSV.value = true;
        })
        .onFinalize(() => {
          pointerActiveSV.value = false;
          pointerXSV.value = -9999;
          pointerYSV.value = -9999;
        }),
    [pointerXSV, pointerYSV, pointerActiveSV]
  );

  // Pre-created Skia paints on UI thread (lazy initialized once inside worklet)
  const paintsSV = useSharedValue<{ solid: SkPaint[]; fade: SkPaint } | null>(null);

  useFrameCallback((frameInfo) => {
    'worklet';
    const w = widthSV.value;
    const h = heightSV.value;
    const samples = sampledWordsSV.value;
    if (w <= 0 || h <= 0 || !samples) return;

    if (!paintsSV.value) {
      const solid: SkPaint[] = [];
      for (let i = 0; i < GREEN_PALETTE.length; i++) {
        const p = Skia.Paint();
        p.setColor(Skia.Color(GREEN_PALETTE[i]));
        p.setAntiAlias(true);
        solid.push(p);
      }
      const fade = Skia.Paint();
      fade.setAntiAlias(true);
      paintsSV.value = { solid, fade };
    }

    const now = frameInfo.timestamp;
    const pool = poolSV.value;
    const lc = lifecycleSV.value;

    // Handle container resize scaling
    const rs = resizeScaleSV.value;
    if (rs.seq !== lc.lastResizeSeq) {
      lc.lastResizeSeq = rs.seq;
      for (let i = 0; i < pool.count; i++) {
        pool.scatterX[i] *= rs.x;
        pool.scatterY[i] *= rs.y;
      }
    }

    // Handle initial or updated word sampling
    const curSampleVersion = sampleVersionSV.value;
    if (curSampleVersion !== lc.lastSampleVersion) {
      lc.lastSampleVersion = curSampleVersion;
      const word = CONCEPTS[lc.conceptIndex];
      configurePoolForWord(pool, samples[word], w, h);

      for (let i = 0; i < pool.count; i++) {
        pool.originX[i] = pool.x[i] + pool.repelX[i];
        pool.originY[i] = pool.y[i] + pool.repelY[i];
        pool.x[i] = pool.originX[i];
        pool.y[i] = pool.originY[i];
        pool.repelX[i] = 0;
        pool.repelY[i] = 0;
      }
      lc.phase = 'converging';
      lc.phaseStartMs = now;
    }

    if (lc.phaseStartMs < 0) {
      lc.phaseStartMs = now;
    }

    // Advance word lifecycle state machine
    let elapsed = now - lc.phaseStartMs;
    let progress = 0;

    if (lc.phase === 'converging') {
      progress = Math.min(elapsed / CONVERGE_MS, 1);
      if (progress >= 1) {
        lc.phase = 'holding';
        lc.phaseStartMs = now;
        lc.settledAtMs = now;
        elapsed = 0;
      }
    } else if (lc.phase === 'holding') {
      if (elapsed >= HOLD_MS) {
        for (let i = 0; i < pool.count; i++) {
          pool.originX[i] = pool.x[i] + pool.repelX[i];
          pool.originY[i] = pool.y[i] + pool.repelY[i];
          pool.x[i] = pool.originX[i];
          pool.y[i] = pool.originY[i];
          pool.repelX[i] = 0;
          pool.repelY[i] = 0;
        }
        lc.phase = 'scattering';
        lc.phaseStartMs = now;
        elapsed = 0;
        progress = 0;
      }
    } else if (lc.phase === 'scattering') {
      progress = Math.min(elapsed / SCATTER_MS, 1);
      if (progress >= 1) {
        if (SCATTER_DWELL_MS > 0) {
          lc.phase = 'dwelling';
          lc.phaseStartMs = now;
          lc.settledAtMs = now;
        } else {
          lc.conceptIndex = (lc.conceptIndex + 1) % CONCEPTS.length;
          const nextWord = CONCEPTS[lc.conceptIndex];
          configurePoolForWord(pool, samples[nextWord], w, h);
          for (let i = 0; i < pool.count; i++) {
            pool.originX[i] = pool.x[i] + pool.repelX[i];
            pool.originY[i] = pool.y[i] + pool.repelY[i];
            pool.x[i] = pool.originX[i];
            pool.y[i] = pool.originY[i];
            pool.repelX[i] = 0;
            pool.repelY[i] = 0;
          }
          lc.phase = 'converging';
          lc.phaseStartMs = now;
          progress = 0;
          runOnJS(notifyConceptChange)(nextWord);
        }
      }
    } else if (lc.phase === 'dwelling') {
      if (elapsed >= SCATTER_DWELL_MS) {
        lc.conceptIndex = (lc.conceptIndex + 1) % CONCEPTS.length;
        const nextWord = CONCEPTS[lc.conceptIndex];
        configurePoolForWord(pool, samples[nextWord], w, h);
        for (let i = 0; i < pool.count; i++) {
          pool.originX[i] = pool.x[i] + pool.repelX[i];
          pool.originY[i] = pool.y[i] + pool.repelY[i];
          pool.x[i] = pool.originX[i];
          pool.y[i] = pool.originY[i];
          pool.repelX[i] = 0;
          pool.repelY[i] = 0;
        }
        lc.phase = 'converging';
        lc.phaseStartMs = now;
        progress = 0;
        runOnJS(notifyConceptChange)(nextWord);
      }
    }

    const t = now * 0.002;
    const isMobile = w < 768;
    const repelRadius = isMobile ? 90 : 140;
    const repelRadiusSq = repelRadius * repelRadius;
    const isRepelling = pointerActiveSV.value;
    const mouseX = pointerXSV.value;
    const mouseY = pointerYSV.value;
    const isScatteredMode = lc.phase === 'scattering' || lc.phase === 'dwelling';

    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, w, h));
    const { solid, fade } = paintsSV.value;

    const kDriftRaw = Math.min(Math.max((now - lc.settledAtMs) / 1400, 0), 1);
    const drift = kDriftRaw * kDriftRaw * (3 - 2 * kDriftRaw);

    for (let i = 0; i < pool.count; i++) {
      let px = pool.x[i];
      let py = pool.y[i];

      if (lc.phase === 'converging') {
        const localProgress = Math.min(Math.max((progress - pool.delay[i]) / SPAN, 0), 1);
        const ease = localProgress * localProgress * (3 - 2 * localProgress);
        px = pool.originX[i] + (pool.wordX[i] - pool.originX[i]) * ease;
        py = pool.originY[i] + (pool.wordY[i] - pool.originY[i]) * ease;
      } else if (lc.phase === 'scattering') {
        const localProgress = Math.min(Math.max((progress - pool.delay[i]) / SPAN, 0), 1);
        const ease = localProgress * localProgress * (3 - 2 * localProgress);
        const lift = -28 * pool.buoyancy[i] * Math.sin(localProgress * Math.PI);
        px = pool.originX[i] + (pool.scatterX[i] - pool.originX[i]) * ease;
        py = pool.originY[i] + (pool.scatterY[i] - pool.originY[i]) * ease + lift;
      } else if (lc.phase === 'holding') {
        px = pool.wordX[i];
        py = pool.wordY[i];
      } else {
        px = pool.scatterX[i] + Math.cos(t * 0.55 + pool.phase[i]) * 14 * drift;
        py = pool.scatterY[i] + Math.sin(t * 0.75 + pool.phase[i]) * 12 * drift;
      }

      pool.x[i] = px;
      pool.y[i] = py;

      if (isRepelling) {
        const dx = px - mouseX;
        const dy = py - mouseY;
        const distSq = dx * dx + dy * dy;

        if (distSq < repelRadiusSq && distSq > 0.25) {
          const dist = Math.sqrt(distSq);
          const force = Math.pow(1 - dist / repelRadius, 1.7) * 44;
          const nx = dx / dist;
          const ny = dy / dist - 0.35;
          pool.repelX[i] += (nx * force - pool.repelX[i]) * 0.22;
          pool.repelY[i] += (ny * force - pool.repelY[i]) * 0.22;
        } else {
          pool.repelX[i] *= 0.86;
          pool.repelY[i] *= 0.86;
        }
      } else {
        pool.repelX[i] *= 0.86;
        pool.repelY[i] *= 0.86;
      }

      const targetAlpha = isScatteredMode && pool.keep[i] === 0 ? 0 : 1;
      let alpha = pool.alpha[i] + (targetAlpha - pool.alpha[i]) * FADE_SPEED;
      if (Math.abs(targetAlpha - alpha) < 0.01) {
        alpha = targetAlpha;
      }
      pool.alpha[i] = alpha;

      if (alpha <= 0.02) continue;

      const drawX = px + pool.repelX[i];
      const drawY = py + pool.repelY[i];
      const radius = pool.size[i] / 2;
      const cIdx = pool.colorIdx[i];

      if (alpha < 0.99) {
        fade.setColor(Skia.Color(GREEN_PALETTE[cIdx]));
        fade.setAlphaf(alpha);
        canvas.drawCircle(drawX, drawY, radius, fade);
      } else {
        canvas.drawCircle(drawX, drawY, radius, solid[cIdx]);
      }
    }

    particlePictureSV.value = recorder.finishRecordingAsPicture();
  });

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) {
      setSize({ width, height });
    }
  };

  return (
    <GestureDetector gesture={panGesture}>
      <View
        onLayout={handleLayout}
        accessible
        accessibilityLabel={`Interactive green particle typography animation for ${activeConcept} on white background`}
        accessibilityLiveRegion="polite"
        style={styles.container}
      >
        <MarqueeBackground />
        {size.width > 0 && size.height > 0 && gridPicture && (
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Picture picture={gridPicture} />
            <Picture picture={particlePictureSV} />
          </Canvas>
        )}
      </View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
});

export default ParticleHero;
