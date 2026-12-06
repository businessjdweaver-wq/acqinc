# Pan and Rotation Responsiveness Review

**Prepared:** 2026-12-06
**Scope:** Battlemap Studio camera pan and orbit, including Sharp and Performance graphics presets.
**Type:** Source review and recommendations; no runtime profiling or code changes were made.

## Executive assessment

The strongest issue visible in the current implementation is that camera updates are rendered synchronously from input handlers. Orbit calls `draw('Camera rotation')` on every pointer move. Each call enters the standard renderer and rebuilds the camera-dependent battlefield frame. The preview skips selected detail, but it still performs scene geometry, projection, ordering, and canvas painting on the main thread. If input events arrive faster than the browser can finish those draws, the event loop backs up and the camera appears to jump.

Pan has a lighter path: the standard renderer translates the existing canvas bitmap during a fixed-angle drag and schedules a settled redraw afterward. It still invokes the general draw wrapper for every pointer event, and the release redraw is a separate possible hitch. The pan shortcut also has eligibility limits for its retained painted-area cache. This makes pan less expensive than orbit in the normal case, but not necessarily free.

This explains why the report of jumpiness in Performance mode without lights is plausible. Performance quality lowers render detail and disables lighting edge refinement, but it does not change the synchronous input-to-draw structure or eliminate camera-dependent geometry work. Active lights can add cost in Sharp mode, but the symptom is not evidence that lighting is the only bottleneck.

**Likely root cause:** too much main-thread work per camera input event, with orbit’s repeated scene rebuild as the leading code-level suspect.
**Confidence:** medium-high for the code-path diagnosis; low for the exact share of time attributable to geometry, painting, browser compositing, or other activity until measured on the target device and scene.

## Evidence in the current source

- [`studio-engine.js`](studio-engine.js#L11064) updates camera angles and immediately calls the renderer. Orbit drag computes angles from the drag origin, then reaches that path on every pointer move at [`studio-engine.js`](studio-engine.js#L11071) and [`studio-engine.js`](studio-engine.js#L11091).
- The renderer identifies an orbit as a camera preview and marks it simplified, but still calls `drawBattlefield` synchronously at [`studio-engine.js`](studio-engine.js#L7413) and [`studio-engine.js`](studio-engine.js#L7542). The battlefield pass resets the face list, lays out view-dependent rendering state, then proceeds through geometry and paint work at [`studio-engine.js`](studio-engine.js#L7957).
- Camera preview disables progressive Sharp lighting and sets light-edge depth to zero, while retaining the rest of the camera render path at [`studio-engine.js`](studio-engine.js#L7994) and [`studio-engine.js`](studio-engine.js#L8653). This is why disabling lights may reduce cost without removing the underlying orbit workload.
- Pan uses a captured-frame transform in the standard renderer at [`studio-engine.js`](studio-engine.js#L7490) (snapshot selection and transform). Every pan move still calls `draw('Camera pan')` from [`studio-engine.js`](studio-engine.js#L11100). On release, a settled redraw can be queued after 80 ms at [`studio-engine.js`](studio-engine.js#L11210).
- The camera draw wrapper also performs common per-draw work, including session preview synchronization, camera UI updates, map-compass placement, remote movement preview painting, and repaint-ray dispatch at [`studio-engine.js`](studio-engine.js#L7377), [`studio-engine.js`](studio-engine.js#L7400), and [`studio-engine.js`](studio-engine.js#L7574). These may be small individually, but should be measured or moved off the camera hot path if they show up in a trace.
- The existing performance panel records draw duration, geometry and paint phases, face counts, active-light counts, camera draw intervals, and release-to-settle time at [`studio-engine.js`](studio-engine.js#L7022). Its synthetic rendering test exercises orbit and zoom in 3D, but exercises pan only in top-down view at [`studio-engine.js`](studio-engine.js#L7068). It does not record pointer-event arrival-to-next-paint latency.
- The quality selector has separate Performance, Maximum performance, and Sharp presets at [`index.html`](index.html#L161). Graphics quality can reduce textures and lighting refinement; it is not a separate camera scheduling strategy.

## Recommendations

### 1. Coalesce camera input to one render per animation frame

**Priority: P0 — first implementation candidate.** Keep the latest pointer position/camera state, schedule at most one camera update with `requestAnimationFrame`, and render that latest state once. Do this for orbit and pan. Preserve the existing drag-origin math and pointer capture so the final camera position remains the same.

This prevents a burst of pointer events from triggering multiple full draws before a display frame. It is the most direct fix for event-queue backlog and should benefit every graphics preset. Keep scene edits and object-drag behavior on their current path initially; narrow scope lowers regression risk.

### 2. Make orbit preview cheaper than a full scene rebuild

**Priority: P1.** Profile a representative orbit first. If geometry generation dominates, cache camera-independent world geometry/mesh data by scene revision and rebuild only view-dependent projection, visibility, ordering, and paint state. If paint dominates, test a reduced-resolution or separated terrain/overlay preview. Keep a settled full-quality frame after input stops.

The current “simplified” flag is mostly a quality reduction; it does not mean the scene is already cached or merely transformed. Cache invalidation must cover terrain, walls, floor appearance, standees, fog/vision state, and renderer/quality changes.

### 3. Extend the camera-only pan fast path and isolate release cost

**Priority: P1.** Keep camera pan on a compositor-friendly bitmap transform throughout the gesture, and record whether each frame used the snapshot or had to render. On pointer release, render one settled frame and avoid redundant settle work if another camera action begins. Check memory limits and dynamic overlays before broadening reuse; the Sharp retained-pan bitmap is explicitly bounded, and the standard pan snapshot already has scene-dependent fallbacks.

If the video’s apparent jumps occur while the map bitmap itself is moving, inspect input coalescing and browser frame delivery first. If they occur mostly at release, optimize the settled redraw separately.

### 4. Remove unrelated per-draw work from camera frames

**Priority: P2.** Use a browser Performance trace to identify whether compass DOM updates, session preview synchronization, remote movement overlay painting, worker-message setup, or allocations add meaningful time during camera movement. Update DOM controls only when their values change and keep independent overlays on their own frame schedule where visual registration permits.

Do not remove room movement, fog, or visibility semantics based on source inspection alone. First determine whether those tasks are actually on the critical path and whether they can be deferred safely during an active camera gesture.

### 5. Treat the alternate WebGL renderer as an experiment, not an assumed fix

**Priority: P2.** Compare Standard and WebGL on the same scene and device. WebGL may reduce terrain paint cost, but it can retain or move bottlenecks into geometry preparation, fog/visibility processing, upload, or CPU-side overlays. Compare actual input-to-paint latency and frame pacing, not just average draw time.

### 6. Improve the diagnostic before tuning scene content

**Priority: P0 — can proceed alongside item 1.** Extend diagnostics to timestamp pointer events, queued camera updates, draw start/end, and the next presented animation frame. Report dropped/late frames and p50/p95/p99 timings. Add a direct 3D pan phase to the existing synthetic test, since today it benchmarks pan only in top-down view.

## Suggested measurement plan

Use one fixed scene and device/browser session; record build, viewport size, device-pixel ratio, renderer, mode, role, camera angle, terrain/standee counts, active lights, fog/vision state, and preset. Capture both the provided scene and a small control scene.

1. Compare Sharp and Performance with zero lights, then repeat with the several-light setup. Include Standard and WebGL renderer runs where supported.
2. Measure pan and orbit separately, in both Play and Build where the interaction path differs. Include 3D pan as well as top-down pan.
3. Record pointer-event rate, camera draws per display frame, p50/p95/p99 draw duration, p50/p95/p99 input-to-next-paint latency, missed 60 Hz frames, and release-to-settled-frame latency. Inspect a browser Performance trace for long tasks and style/layout/paint/composite cost.
4. Repeat the same scripted gestures at least three times per condition after one warm-up run. Compare medians and tail latency; average draw time alone can hide the visible jumps.

At 60 Hz, a frame has about 16.7 ms available; at 120 Hz, about 8.3 ms. These are useful frame-budget references, not promises that a single draw under those thresholds guarantees smooth motion. Input queueing and missed presentation deadlines matter too.

## Validation and regression checks for a future fix

- Confirm camera movement uses no more than one camera render per animation frame under high-frequency input.
- Verify orbit still keeps its chosen pivot registered to the same map point and preserves angle/tilt limits.
- Verify pan distance and final settled image match current behavior, with no drift across repeated drags.
- Check Sharp lighting and shadows after settling, fog/visibility accuracy, standee labels and paths, and remote movement overlays during camera movement.
- Test Standard and WebGL, no-light and multi-light scenes, and low/high scene complexity.
- Confirm pointer cancel, window blur, and immediate gesture reversal do not leave pending frames or hidden controls behind.

## Limits of this review

The video path and the source description establish the symptom being evaluated, but no frame-by-frame video decode or target-device browser trace was available in this review. The workspace contains an existing rendering benchmark, but it has not been run here because the Battlemap app is not running in a browser session. This document therefore ranks source-level candidates and a measurement plan; it does not claim measured frame rates or prove that a particular function accounts for the majority of the delay.

No project source or settings were changed as part of this review.
