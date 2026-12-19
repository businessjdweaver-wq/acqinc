# Scatter, natural terrain and components

**Start:** `studio-engine.js`, `studio-biological.js`, `studio-tunnels-mines.js`, `art/`. Existing [natural terrain](../../../NATURAL-TERRAIN.md) and sample scenes describe supported fields.

| File | Search symbols |
| --- | --- |
| studio-engine.js | `newPiece`, `updateComponentOptions`, `writeComponentTemplates`, `saveComponentTemplate`, `drawFurniture`, `drawBiomeColumn`, `drawSpecialTerrain`, `drawTerrainVolume`, `naturalTerrainSettings` |
| studio-biological.js | `biologicalMesh`, `biologicalTheme`, `biologicalPatternCanvas`, `biologicalWebGLFaces` |
| studio-tunnels-mines.js | `tunnelsMinesRootMesh`, `tunnelsMinesGeologyMesh`, `tunnelsMinesMineralMesh`, `tunnelsMinesPodMesh` |

Component placement produces authored pieces/settings; deterministic generation of mesh/pattern material and derived CPU/WebGL faces is separate. Existing component registries/templates, art assets, appearance, and scene samples should be reused. Collision and support remain geometry concerns; a purely decorative landmark should not unexpectedly block movement or vision. Mesh variety must remain deterministic for saved scene reloads.

## Preserve

- New component kinds should be discoverable and usable in build/play, survive save/import and render consistently at different detail levels.
- Keep asset references valid; do not inline huge image data into scene state.
- Check whether a component is decorative, solid, walkable or light-blocking and ensure that both renderers and movement/visibility consumers agree.

**Verify:** `node battlemap/tools/check.cjs scatter terrain rendering`; validate/showcase `tunnels-mines-test-scene.json` and relevant examples in a disposable room. Check seeded appearance, picking, rotation, collision and visibility on representative components.
