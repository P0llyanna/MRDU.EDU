import React, { useEffect, useRef, useState } from 'react'
import { Sparkles, Wind, Play, Pause, RotateCcw } from 'lucide-react'

export type ConceptType = 'ASSIGNMENT' | 'TASK' | 'DEADLINE'
const CONCEPTS: ConceptType[] = ['ASSIGNMENT', 'TASK', 'DEADLINE']

// Vibrant, contrasting green palette for clean white background
const GREEN_PALETTE = [
  '#059669', // Emerald 600
  '#10b981', // Emerald 500
  '#047857', // Emerald 700
  '#065f46', // Emerald 800
  '#34d399', // Emerald 400
]

// Weighted palette selection reducing #34d399 so contrast on white stays high
const WEIGHTED_COLOR_INDICES = [0, 0, 1, 1, 2, 2, 3, 3, 0, 2, 3, 4]
const getRandomColorIdx = () =>
  WEIGHTED_COLOR_INDICES[Math.floor(Math.random() * WEIGHTED_COLOR_INDICES.length)]

const FONT_FAMILY =
  '"Plus Jakarta Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'

const MAX_DELAY = 0.35
const SPAN = 1 - MAX_DELAY

const SCATTER_VISIBLE_RATIO = 0.18 // 18% of particles remain visible while scattered (tune 0.10-0.25)
const FADE_SPEED = 0.07 // per-frame fade easing

export interface TextLayout {
  word: ConceptType
  fontSize: number
  font: string
  centerX: number
  centerY: number
  bbox: {
    left: number
    top: number
    right: number
    bottom: number
    width: number
    height: number
  }
}

interface Particle {
  x: number
  y: number
  originX: number
  originY: number
  wordX: number
  wordY: number
  scatterX: number
  scatterY: number
  repelX: number
  repelY: number
  size: number
  colorIdx: number
  phase: number
  delay: number
  buoyancy: number
  keep: boolean // true if this particle stays visible while scattered
  alpha: number // current opacity, 0..1
}

// Pre-render antialiased circular sprites for GPU-accelerated blitting (locks 60+ FPS)
const createCircleSprites = (palette: string[]): HTMLCanvasElement[] => {
  return palette.map((color) => {
    const s = 32
    const canvas = document.createElement('canvas')
    canvas.width = s
    canvas.height = s
    const sCtx = canvas.getContext('2d')
    if (sCtx) {
      sCtx.beginPath()
      sCtx.arc(s / 2, s / 2, s / 2 - 1, 0, Math.PI * 2)
      sCtx.fillStyle = color
      sCtx.fill()
    }
    return canvas
  })
}

// Layout computation to ensure text fits gracefully across all screen sizes
const computeTextLayout = (
  word: ConceptType,
  width: number,
  height: number,
  ctx: CanvasRenderingContext2D
): TextLayout => {
  const isMobile = width < 768

  // Maximum typography boundaries (raised limits for bold, prominent display)
  const maxAllowedWidth = isMobile ? width * 0.90 : Math.min(width * 0.9, 1100)
  const maxAllowedHeight = isMobile ? height * 0.26 : Math.min(height * 0.4, 260)

  // Measure base reference at 100px
  ctx.font = `900 100px ${FONT_FAMILY}`
  const baseMetrics = ctx.measureText(word)
  const baseWidth = baseMetrics.width || 600

  // Calculate proportional font size
  const scaleFromWidth = maxAllowedWidth / baseWidth
  const targetFontSize = Math.min(100 * scaleFromWidth, maxAllowedHeight, 220)
  const fontSize = Math.round(Math.max(targetFontSize, isMobile ? 32 : 44))

  const font = `900 ${fontSize}px ${FONT_FAMILY}`
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const finalMetrics = ctx.measureText(word)
  const textWidth = finalMetrics.width
  const ascent = finalMetrics.actualBoundingBoxAscent || fontSize * 0.72
  const descent = finalMetrics.actualBoundingBoxDescent || fontSize * 0.22
  const textHeight = ascent + descent

  const centerX = width / 2
  const centerY = height / 2

  return {
    word,
    fontSize,
    font,
    centerX,
    centerY,
    bbox: {
      left: centerX - textWidth / 2,
      top: centerY - ascent,
      right: centerX + textWidth / 2,
      bottom: centerY + descent,
      width: textWidth,
      height: textHeight,
    },
  }
}

export const ParticleHero: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const [activeConcept, setActiveConcept] = useState<ConceptType>('ASSIGNMENT')
  const [isAutoCycle, setIsAutoCycle] = useState<boolean>(false)
  const [particleCount, setParticleCount] = useState<number>(0)
  const [fps, setFps] = useState<number>(60)

  // Mutable control ref for RAF loop and external actions
  const stateRef = useRef({
    activeConcept: 'ASSIGNMENT' as ConceptType,
    isAutoCycle: false,
    triggerAssemble: () => {},
    triggerDisperse: () => {},
    changeWord: (_w: ConceptType) => {},
  })

  useEffect(() => {
    stateRef.current.activeConcept = activeConcept
    stateRef.current.isAutoCycle = isAutoCycle
  }, [activeConcept, isAutoCycle])

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    let animationFrameId: number
    let isDestroyed = false

    let width = container.clientWidth
    let height = container.clientHeight

    const circleSprites = createCircleSprites(GREEN_PALETTE)

    // Interactive mouse / touch state for anti-gravity repulsion
    const mouse = { x: -9999, y: -9999, active: false }

    const onPointerMove = (e: MouseEvent | TouchEvent) => {
      const rect = container.getBoundingClientRect()
      const clientX =
        'touches' in e && e.touches.length > 0
          ? e.touches[0].clientX
          : (e as MouseEvent).clientX
      const clientY =
        'touches' in e && e.touches.length > 0
          ? e.touches[0].clientY
          : (e as MouseEvent).clientY
      mouse.x = clientX - rect.left
      mouse.y = clientY - rect.top
      mouse.active = true
    }

    const onPointerLeave = () => {
      mouse.active = false
      mouse.x = -9999
      mouse.y = -9999
    }

    container.addEventListener('mousemove', onPointerMove)
    container.addEventListener('mouseleave', onPointerLeave)
    container.addEventListener('touchmove', onPointerMove, { passive: true })
    container.addEventListener('touchend', onPointerLeave)

    const updateCanvasResolution = () => {
      width = container.clientWidth
      height = container.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    updateCanvasResolution()

    // Persistent offscreen canvas for text sampling to prevent GC pauses
    const offCanvas = document.createElement('canvas')
    const offCtx = offCanvas.getContext('2d', { willReadFrequently: true })

    // Particles array (persists in memory across word changes)
    let particles: Particle[] = []

    // 1. STRICT GLOBAL GRID LETTERFORM POINT SAMPLING:
    // Sample cells on a strict integer grid anchored at startX = Math.floor(layout.bbox.left) - 4
    // If the sampled count exceeds MAX_PARTICLES (7000 desktop / 3500 mobile),
    // increase stride by 1 and resample (loop until under cap, maximum stride 6). Never use idx % step.
    const sampleWordPoints = (
      layout: TextLayout
    ): { points: { x: number; y: number }[]; stride: number } => {
      if (!offCtx) return { points: [], stride: 3 }

      offCanvas.width = width
      offCanvas.height = height
      offCtx.clearRect(0, 0, width, height)

      offCtx.font = layout.font
      offCtx.textAlign = 'center'
      offCtx.textBaseline = 'middle'
      offCtx.fillStyle = '#000000'
      offCtx.fillText(layout.word, layout.centerX, layout.centerY)

      // Anchor grid at integer origin startX = Math.floor(layout.bbox.left) - 4 so all letters share same rows/columns
      const startX = Math.max(0, Math.floor(layout.bbox.left) - 4)
      const startY = Math.max(0, Math.floor(layout.bbox.top) - 4)
      const scanW = Math.min(width - startX, Math.ceil(layout.bbox.width + 8))
      const scanH = Math.min(height - startY, Math.ceil(layout.bbox.height + 8))

      if (scanW <= 0 || scanH <= 0) return { points: [], stride: 3 }

      const imgData = offCtx.getImageData(startX, startY, scanW, scanH)
      const data = imgData.data

      const isMobile = width < 768
      const MAX_PARTICLES = isMobile ? 3500 : 7000
      let stride = isMobile ? 3 : 3
      let points: { x: number; y: number }[] = []

      while (stride <= 6) {
        points = []
        for (let gy = 0; gy < scanH; gy += stride) {
          const cy = gy + (stride >> 1)
          if (cy >= scanH) continue
          for (let gx = 0; gx < scanW; gx += stride) {
            const cx = gx + (stride >> 1)
            if (cx >= scanW) continue
            const idx = (cy * scanW + cx) * 4
            if (data[idx + 3] > 110) {
              points.push({
                x: startX + gx + stride / 2,
                y: startY + gy + stride / 2,
              })
            }
          }
        }

        if (points.length <= MAX_PARTICLES || stride === 6) {
          break
        }
        stride++
      }

      // Organic Fisher-Yates shuffle so particles fly into letterforms organically
      for (let i = points.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const temp = points[i]
        points[i] = points[j]
        points[j] = temp
      }

      return { points, stride }
    }

    // 2. Anti-Gravity Scatter Coordinates:
    // Uniform sampling over the full container rectangle
    const computeScatterPoint = (): { x: number; y: number } => {
      const pad = 12 // px margin so dots are not clipped at the edges
      return {
        x: pad + Math.random() * Math.max(width - pad * 2, 1),
        y: pad + Math.random() * Math.max(height - pad * 2, 1),
      }
    }

    // 3. Configure Particles for Word:
    // Stable particle pool: keeps maximum size seen so particles never pop out of existence.
    // If pool is larger than points list, extra particles are assigned to random points from the list (stacked invisibly).
    const configureParticlesForWord = (word: ConceptType) => {
      const layout = computeTextLayout(word, width, height, ctx)
      const { points, stride } = sampleWordPoints(layout)

      setParticleCount(points.length)

      if (points.length === 0) return

      // If particle array doesn't exist yet, initialize it once
      if (particles.length === 0) {
        particles = points.map((pt) => {
          const scatter = computeScatterPoint()
          const keep = Math.random() < SCATTER_VISIBLE_RATIO
          return {
            x: scatter.x,
            y: scatter.y,
            originX: scatter.x,
            originY: scatter.y,
            wordX: pt.x,
            wordY: pt.y,
            scatterX: scatter.x,
            scatterY: scatter.y,
            repelX: 0,
            repelY: 0,
            size: stride * 0.95 + Math.random() * 0.2,
            colorIdx: getRandomColorIdx(),
            phase: Math.random() * Math.PI * 2,
            delay: Math.random() * MAX_DELAY,
            buoyancy: 0.25 + Math.random() * 0.45,
            keep,
            alpha: keep ? 1 : 0,
          }
        })
        return
      }

      // Adjust array size seamlessly if point list requires more particles
      if (particles.length < points.length) {
        const diff = points.length - particles.length
        for (let i = 0; i < diff; i++) {
          const scatter = computeScatterPoint()
          const keep = Math.random() < SCATTER_VISIBLE_RATIO
          particles.push({
            x: scatter.x,
            y: scatter.y,
            originX: scatter.x,
            originY: scatter.y,
            wordX: 0,
            wordY: 0,
            scatterX: scatter.x,
            scatterY: scatter.y,
            repelX: 0,
            repelY: 0,
            size: stride * 0.95 + Math.random() * 0.2,
            colorIdx: getRandomColorIdx(),
            phase: Math.random() * Math.PI * 2,
            delay: Math.random() * MAX_DELAY,
            buoyancy: 0.25 + Math.random() * 0.45,
            keep,
            alpha: keep ? 1 : 0,
          })
        }
      }

      // Recompute size for all particles per word based on current stride so strokes read as solid
      for (let i = 0; i < particles.length; i++) {
        particles[i].size = stride * 0.95 + Math.random() * 0.2
      }

      // Assign target word points WITHOUT changing current x, y, scatterX, or scatterY
      for (let i = 0; i < points.length; i++) {
        particles[i].wordX = points[i].x
        particles[i].wordY = points[i].y
      }

      // If pool is larger than points list, assign extra particles to random points from list (stacked invisibly)
      if (particles.length > points.length) {
        for (let i = points.length; i < particles.length; i++) {
          const randomPt = points[Math.floor(Math.random() * points.length)]
          particles[i].wordX = randomPt.x
          particles[i].wordY = randomPt.y
        }
      }
    }

    // Animation transition variables
    let progress = 0
    let transitionStartTime = performance.now()
    let transitionDuration = 1400
    let isTransitioning = false
    let currentMode: 'converged' | 'scattered' = 'converged'
    let settledAt = 0

    // Action: Trigger Assemble (Converge strictly into letterforms from exact visual position)
    const assembleWord = (duration = 1350) => {
      for (let i = 0; i < particles.length; i++) {
        // Capture exact current visual position (including mouse repulsion)
        particles[i].originX = particles[i].x + particles[i].repelX
        particles[i].originY = particles[i].y + particles[i].repelY
        particles[i].x = particles[i].originX
        particles[i].y = particles[i].originY
        particles[i].repelX = 0
        particles[i].repelY = 0
      }
      currentMode = 'converged'
      isTransitioning = true
      progress = 0
      transitionStartTime = performance.now()
      transitionDuration = duration
    }

    // Action: Trigger Disperse (Anti-Gravity Scatter keeping scatterX/scatterY intact)
    const disperseParticles = (duration = 1100) => {
      for (let i = 0; i < particles.length; i++) {
        // Keep scatterX/scatterY intact — capture exact current position as origin
        particles[i].originX = particles[i].x + particles[i].repelX
        particles[i].originY = particles[i].y + particles[i].repelY
        particles[i].x = particles[i].originX
        particles[i].y = particles[i].originY
        particles[i].repelX = 0
        particles[i].repelY = 0
      }
      currentMode = 'scattered'
      isTransitioning = true
      progress = 0
      transitionStartTime = performance.now()
      transitionDuration = duration
    }

    // Action: Change Word & Seamlessly Converge from EXACT current positions (NO teleporting / NO resets)
    const setWord = (newWord: ConceptType) => {
      configureParticlesForWord(newWord)
      assembleWord(1350)
    }

    // Connect handlers to stateRef
    stateRef.current.triggerAssemble = () => assembleWord(1350)
    stateRef.current.triggerDisperse = () => disperseParticles(1200)
    stateRef.current.changeWord = (newWord: ConceptType) => setWord(newWord)

    const wait = (ms: number) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms)
      })

    // Continuous lifecycle controller (runs only if isAutoCycle is active)
    const runLifecycle = async () => {
      let cycleIndex = 0

      while (!isDestroyed) {
        if (!stateRef.current.isAutoCycle) {
          await wait(300)
          continue
        }

        const nextWord = CONCEPTS[cycleIndex]
        setActiveConcept(nextWord)
        stateRef.current.activeConcept = nextWord
        setWord(nextWord)

        // 1. Converge into word
        await wait(1800)
        if (isDestroyed) return

        // 2. Lingered in letters with interactive anti-gravity repulsion
        await wait(2400)
        if (isDestroyed) return

        if (!stateRef.current.isAutoCycle) continue

        // 3. Disperse into organic anti-gravity field
        disperseParticles(1200)
        await wait(1400)
        if (isDestroyed) return

        // 4. Float freely in anti-gravity drift
        await wait(1000)
        if (isDestroyed) return

        // Advance to next word
        cycleIndex = (cycleIndex + 1) % CONCEPTS.length
      }
    }

    // Wait for the custom font before sampling, with safe fallback
    const init = async () => {
      try {
        if (typeof document !== 'undefined' && 'fonts' in document) {
          const fontPromise = Promise.all([
            document.fonts.load('900 100px "Plus Jakarta Sans"'),
            document.fonts.ready,
          ])
          const timeoutPromise = new Promise((resolve) => setTimeout(resolve, 2000))
          await Promise.race([fontPromise, timeoutPromise])
        }
      } catch (err) {
        console.warn('Font loading failed or timed out, continuing with fallback:', err)
      }

      if (isDestroyed) return

      // Initial setup with active concept
      configureParticlesForWord(stateRef.current.activeConcept)

      // Initial entrance: converge smoothly into 'ASSIGNMENT' from initial scatter coordinates
      assembleWord(1500)

      runLifecycle()
    }

    init()

    // FPS calculation tracking
    let frameCount = 0
    let lastFpsTime = performance.now()

    // 60+ FPS Rendering loop
    const render = (now: number) => {
      if (isDestroyed) return

      // FPS update
      frameCount++
      if (now - lastFpsTime >= 1000) {
        setFps(Math.round((frameCount * 1000) / (now - lastFpsTime)))
        frameCount = 0
        lastFpsTime = now
      }

      if (isTransitioning) {
        const elapsed = now - transitionStartTime
        progress = Math.min(elapsed / transitionDuration, 1)
        if (progress >= 1) {
          isTransitioning = false
          settledAt = now
        }
      }

      ctx.clearRect(0, 0, width, height)
      ctx.globalAlpha = 1

      const t = now * 0.002
      const isMobile = width < 768
      const repelRadius = isMobile ? 90 : 140
      const repelRadiusSq = repelRadius * repelRadius
      const isRepelling = mouse.active
      const mouseX = mouse.x
      const mouseY = mouse.y

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]

        if (isTransitioning) {
          if (currentMode === 'converged') {
            // Direct, unbroken straight path from exact instantaneous coordinate to letter target
            const localProgress = Math.min(Math.max((progress - p.delay) / SPAN, 0), 1)
            const ease = localProgress * localProgress * (3 - 2 * localProgress)

            p.x = p.originX + (p.wordX - p.originX) * ease
            p.y = p.originY + (p.wordY - p.originY) * ease
          } else {
            // Dispersion into anti-gravity floating field with upward buoyant arc
            const localProgress = Math.min(Math.max((progress - p.delay) / SPAN, 0), 1)
            const ease = localProgress * localProgress * (3 - 2 * localProgress)
            const lift = -28 * p.buoyancy * Math.sin(localProgress * Math.PI)

            p.x = p.originX + (p.scatterX - p.originX) * ease
            p.y = p.originY + (p.scatterY - p.originY) * ease + lift
          }
        } else {
          if (currentMode === 'converged') {
            // Strictly locked to letterform grid cells with zero jitter
            p.x = p.wordX
            p.y = p.wordY
          } else {
            // Ambient buoyant drift in scattered mode - bounded harmonic anti-gravity oscillation
            // Zero edge wrap-arounds, zero coordinate resets
            const k = Math.min(Math.max((now - settledAt) / 1400, 0), 1)
            const drift = k * k * (3 - 2 * k) // smoothstep 0 -> 1
            p.x = p.scatterX + Math.cos(t * 0.55 + p.phase) * 14 * drift
            p.y = p.scatterY + Math.sin(t * 0.75 + p.phase) * 12 * drift
          }
        }

        // Optimized Anti-Gravity Mouse Repulsion Force Field:
        // Uses squared distance comparison to avoid Math.sqrt / Math.hypot on unreached particles
        if (isRepelling) {
          const dx = p.x - mouseX
          const dy = p.y - mouseY
          const distSq = dx * dx + dy * dy

          if (distSq < repelRadiusSq && distSq > 0.25) {
            const dist = Math.sqrt(distSq)
            const force = Math.pow(1 - dist / repelRadius, 1.7) * 44
            const nx = dx / dist
            // Upward bias in repulsive field simulates anti-gravity lift
            const ny = dy / dist - 0.35
            p.repelX += (nx * force - p.repelX) * 0.22
            p.repelY += (ny * force - p.repelY) * 0.22
          } else {
            p.repelX *= 0.86
            p.repelY *= 0.86
          }
        } else {
          p.repelX *= 0.86
          p.repelY *= 0.86
        }

        // Ease alpha toward target opacity
        const targetAlpha = currentMode === 'scattered' && !p.keep ? 0 : 1
        p.alpha += (targetAlpha - p.alpha) * FADE_SPEED
        if (Math.abs(targetAlpha - p.alpha) < 0.01) p.alpha = targetAlpha

        // Skip drawing nearly invisible particles entirely
        if (p.alpha <= 0.02) continue

        const drawX = p.x + p.repelX
        const drawY = p.y + p.repelY

        const sprite = circleSprites[p.colorIdx]
        if (p.alpha < 0.99) {
          ctx.globalAlpha = p.alpha
          ctx.drawImage(sprite, drawX - p.size / 2, drawY - p.size / 2, p.size, p.size)
          ctx.globalAlpha = 1
        } else {
          ctx.drawImage(sprite, drawX - p.size / 2, drawY - p.size / 2, p.size, p.size)
        }
      }

      animationFrameId = requestAnimationFrame(render)
    }

    animationFrameId = requestAnimationFrame(render)

    const handleResize = () => {
      if (!container || isDestroyed) return
      const oldWidth = width
      const oldHeight = height
      updateCanvasResolution()
      const scaleX = oldWidth > 0 ? width / oldWidth : 1
      const scaleY = oldHeight > 0 ? height / oldHeight : 1
      for (let i = 0; i < particles.length; i++) {
        particles[i].scatterX *= scaleX
        particles[i].scatterY *= scaleY
      }
      if (particles.length > 0) {
        configureParticlesForWord(stateRef.current.activeConcept)
        assembleWord(1200)
      }
    }

    const observer = new ResizeObserver(handleResize)
    observer.observe(container)

    return () => {
      isDestroyed = true
      cancelAnimationFrame(animationFrameId)
      observer.disconnect()
      container.removeEventListener('mousemove', onPointerMove)
      container.removeEventListener('mouseleave', onPointerLeave)
      container.removeEventListener('touchmove', onPointerMove)
      container.removeEventListener('touchend', onPointerLeave)
    }
  }, [])

  // Manual Word Switcher
  const handleSelectWord = (word: ConceptType) => {
    setActiveConcept(word)
    setIsAutoCycle(false)
    stateRef.current.changeWord(word)
  }

  const handleToggleAutoCycle = () => {
    setIsAutoCycle((prev) => !prev)
  }

  const handleReassemble = () => {
    setIsAutoCycle(false)
    stateRef.current.triggerAssemble()
  }

  const handleDisperse = () => {
    setIsAutoCycle(false)
    stateRef.current.triggerDisperse()
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[85vh] min-h-[620px] flex flex-col items-center justify-center overflow-hidden bg-white select-none cursor-default"
    >
      {/* Background Subtle Gradient Grid for Depth */}
      <div className="absolute inset-0 bg-[radial-gradient(#10b98115_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

      {/* Strict Letter-Only Canvas: 100% In-Text Convergence • 0 Outer Field */}
      <canvas
        ref={canvasRef}
        aria-label="Interactive green particle typography animation for ASSIGNMENT on white background"
        className="absolute inset-0 w-full h-full block cursor-crosshair z-10"
      />

      {/* Real-time Status Badge HUD */}
      <div className="absolute top-6 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 px-4 max-w-full">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-emerald-100 shadow-sm text-xs font-semibold text-emerald-800">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Strict Letter-Only Convergence</span>
          <span className="text-emerald-300">•</span>
          <span className="font-mono text-emerald-600">0 Outer Field / Oval</span>
          <span className="text-emerald-300">•</span>
          <span className="font-mono text-emerald-700">{particleCount} Particles</span>
          <span className="text-emerald-300">•</span>
          <span className="font-mono text-emerald-600 font-bold">{fps} FPS</span>
        </div>
      </div>

      {/* Floating Interactive Controls (Word switcher & Physics toggles) */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-2xl shadow-lg">
        {/* Word Selection Tabs with ASSIGNMENT prominent */}
        <div className="flex items-center bg-slate-100/90 p-1 rounded-xl">
          {CONCEPTS.map((concept) => (
            <button
              key={concept}
              onClick={() => handleSelectWord(concept)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeConcept === concept
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {concept}
            </button>
          ))}
        </div>

        <div className="h-4 w-px bg-slate-200 hidden sm:block" />

        {/* Physics Force Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleReassemble}
            title="Converge 100% of particles strictly into letterforms"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs border border-emerald-200/70 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Assemble</span>
          </button>

          <button
            onClick={handleDisperse}
            title="Disperse particles with upward/outward anti-gravity force"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs border border-slate-200 transition-colors cursor-pointer"
          >
            <Wind className="w-3.5 h-3.5 text-slate-500" />
            <span>Anti-Gravity</span>
          </button>

          <button
            onClick={handleToggleAutoCycle}
            title={isAutoCycle ? 'Pause auto-cycle' : 'Start auto-cycle'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs border transition-colors cursor-pointer ${
              isAutoCycle
                ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isAutoCycle ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isAutoCycle ? 'Auto Active' : 'Auto Play'}</span>
          </button>

          <button
            onClick={() => handleSelectWord(activeConcept)}
            title="Reset and re-render particles"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-transparent transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Screen-reader live region for accessibility */}
      <div className="sr-only" aria-live="polite">
        Current concept: {activeConcept}. Strict letter-only particle typography with green and white theme.
      </div>
    </div>
  )
}

export default ParticleHero
