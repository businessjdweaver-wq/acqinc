# Lighting, vision, fog and rendering

**Start:** `studio-engine.js`, `studio-webgl.js`, `studio-vision-height.js`, `studio-fog-worker.js`, `studio-room-sync.js`.

| File | Search symbols |
| --- | --- |
| studio-engine.js | `standeeEyePoint`, `visionBlockers`, `sceneRayBlockerIndex`, `visionRayClear`, `opticalRayClear`, `openingPassesSight`, `sceneVisionCeiling` |
| studio-movement-geometry.js | `standeeVisionBase` |
| studio-engine.js | `activeLights`, `computeLightAt`, `ambientAt`, `visionObservers`, `computePlayerCanSeePoint`, `prepareFogObservers`, `startLightingFrame`, `fogPointVisible`, `cachedFogSightline` |
| studio-engine.js | `standeeHidden`, `standeeIllumination`, `standeeDisplayIllumination`, `drawBattlefield`, `scheduleScenePreparation`, `draw` |
| studio-vision-height.js | `standeeVisibilityHeight`, `standeeVisionEyeOffset`, `visionCeilingUnits`, `constrainedVisionPoint`, `standeeVisibilityTargets` |
| studio-webgl.js | `prepareStudioWebGL`, `studioWebGLView`, `studioGraphicsContextLost`, `studioGraphicsContextRestored`, `toggleStudioWebGL` |
| studio-room-sync.js | `compactAppearanceSettings`, `applyRoomLightingSettings`, `mergeRoomLightingSettings` |

Blockers, light sources and observers feed a per-lighting-frame calculation, then fog visibility and standee/terrain illumination. The worker covers an eligible exact subset; other situations stay on the full renderer path. Fog memory and current visibility are different states; geometry caches should invalidate with walls/doors and relevant scene/lighting changes, not observer motion alone. CPU and WebGL share world rules, but have distinct drawing paths.

## Preserve

- Bright, dim, darkvision and lack-of-vision states; obscured standees and GM/player information boundaries.
- Camera changes must not change world visibility; ceiling constraints and light/door movement must update sight.
- Compact lighting-only updates must preserve unrelated map geometry and count toward room revision.
- Diagnostic topology or cached geometry must not replace authoritative 3D ray tests unless equivalence is demonstrated.

**Verify:** `node battlemap/tools/check.cjs lighting terrain rendering sync`. Check player fog, raised terrain, rotating view, moving carried light, doors, and WebGL context loss/recovery. For SQL lighting changes use `--database`. See [performance review](../../../PAN-ROTATION-RESPONSIVENESS-REVIEW.md).
