Description
Build a hero-section canvas animation where a large field of particles scatters, then assembles into the words "deadlines", "assignments", and "tasks" in sequence. Use when asked to build or modify this hero animation.

Particle Text Hero
Goal
A full-viewport hero background where particles cycle through this sequence:

Scatter: particles drift loosely across the whole stage.
Form "deadlines": particles converge into the word.
Scatter: particles disperse again.
Form "assignments".
Scatter.
Form "tasks": final state, particles hold the word (subtle idle motion only).
Stack (use exactly this)
three/webgpu (WebGPURenderer; it falls back to WebGL2 automatically)
three/tsl for the GPU vertex graph (attribute, uniform, mix, time, sin, cos, positionLocal, vec3)
motion (animate, motionValue, frame) and motion/three (threeEffect) to drive uniforms
Vanilla HTML/JS module. No framework required.
Reference
The Motion "particle globe" example is the structural template. Reuse these ideas and do NOT copy the photo or globe logic:

InstancedBufferGeometry built from a PlaneGeometry(1,1) with instanceCount = N.
Per-instance attributes for positions, colour, phase and speed.
MeshBasicNodeMaterial whose positionNode is mix(fromPos, toPos, progress) plus turbulence and positionLocal.xy * particleSize.
One uniform linked to a motionValue via threeEffect.
frame.render(() => renderer.render(scene, camera), true) as the render loop.
OrthographicCamera with left/right set from the stage aspect ratio, top/bottom at ±1.
Core technique
1. Text to target points
For each word, build an array of N target positions:

Draw the word on an offscreen 2D canvas (centered, bold sans-serif, white on black). await document.fonts.ready first.
Size the font so the word fits about 80% of the stage width, and re-measure on resize.
getImageData, then collect every pixel with alpha/brightness above a threshold, on a grid stride of 2 to 3 px.
Convert pixel coordinates to scene coordinates (x in [-aspect, aspect], y in [-1, 1], z = 0), preserving the text's aspect ratio.
Shuffle the points, then assign them to the N particles.
Fewer text points than particles: reuse random text points with a tiny jitter.
More text points than particles: random subsample.
Keep N constant across all words so each particle always has a target.
2. Scatter targets
Generate a fresh random position per particle for each scatter phase: x in [-aspect, aspect], y in [-1, 1], z in [-0.5, 0.5]. Regenerate every phase so the dispersal looks different each time.

3. Morphing between phases
Use two vertex attributes, fromPosition and toPosition, and one progress uniform in [0, 1].
Position: mix(fromPosition, toPosition, easedProgress), plus small turbulence (sine/cosine on time, phase, speed) that fades out as progress reaches 1 on a text phase.
Add a per-particle delay attribute (random 0 to 0.35) and compute local progress as clamp((progress - delay) / (1 - 0.35)) so particles arrive staggered rather than as a rigid sheet.
On each phase change: copy toPosition into fromPosition, write the new targets into toPosition, set needsUpdate = true, reset progress to 0, then animate it to 1.
4. Timeline (Motion)
Run phases sequentially with await animate(progress, 1, {...}):

Phase	Type	Duration	Hold after
Initial scatter	immediate	0	0.6 s
to "deadlines"	spring (stiffness ~55, damping ~16)	~1.6 s	1.2 s
to scatter	ease-out	~1.0 s	0.3 s
to "assignments"	spring	~1.6 s	1.2 s
to scatter	ease-out	~1.0 s	0.3 s
to "tasks"	spring	~1.6 s	stays
Put all timing values in one CONFIG object at the top of the file.

Particle settings (in CONFIG)
Particle count: 20,000 to 30,000 on desktop, about 8,000 to 12,000 on mobile (detect via viewport width or devicePixelRatio).
Particle size: small quads, roughly 0.004 to 0.008 scene units, sized relative to text point spacing.
Colour: configurable. Default to a dark particle on a white stage, or white on near-black. Allow a subtle per-particle brightness variation.
Turbulence amplitude about 0.03 to 0.05, matching the reference.
Accessibility & robustness
If prefers-reduced-motion: reduce, skip the sequence and render the static final word "tasks".
Add a visually hidden text element, or aria-label on the canvas, that reads "deadlines, assignments, tasks".
Cap setPixelRatio at 2.
Use a ResizeObserver on the stage. On resize, re-sample the current and upcoming word targets and rebuild the buffers.
Pause rendering when the tab is hidden (document.visibilitychange).
Catch renderer init failures and show a static fallback heading.
Layout
The .stage is position: fixed; inset: 0 (or absolute inside the hero container).
The canvas is display: block; width: 100%; height: 100%.
Hero copy and CTA sit above the canvas with a higher z-index. The canvas must not block pointer events unless interaction is enabled.
Optional enhancements (only if requested)
Pointer repulsion: pass the cursor position as a uniform and push nearby particles away.
Press-and-hold to re-scatter, as in the reference's press() handler.
Loop the sequence instead of resting on "tasks".
Acceptance criteria
 The three words are clearly legible at the held state on desktop and mobile.
 Particles are never fully rigid: idle turbulence stays visible.
 Constant particle count; no allocations per frame.
 Holds 60 fps on a mid-range laptop at the default count.
 Phase timings and words are editable from CONFIG alone (words as an array, so more can be added).
 Reduced-motion and WebGPU-failure fallbacks work.
Deliverables
index.html containing the stage, canvas, styles and module script (or split into index.html + main.js + style.css).
A short README comment at the top of the script explaining CONFIG.
