# Map Composer and imported floor imagery

**Start:** `map-composer.js`, `map-composer-crop.js`, `map-composer-editor.js`, `map-composer-renderer.js`; engine integration and mount in `studio-interactions.js`.

| File | Search symbols |
| --- | --- |
| map-composer.js | `normalizeCrop`, `normalizeCalibration`, `normalizePiece`, `worldFromLocal`, `localFromWorld`, `createStore`, `deserialize` |
| map-composer-editor.js | `mount`, `fittedDimensions`, `cropToSurface`, `openCropEditor` |
| map-composer-renderer.js | `quad`, `projectQuad`, `clippedImage`, `texture`, `paint` |
| studio-engine.js | `mapComposerPiecesForView`, `mapComposerQuad`, `composerPointerDown`, `moveMapComposerPointer`, `finishMapComposerPointer`, `prepareFloorImage`, `alignFloorGrid` |

Composer normalization, coordinate conversion, crop and drawing are reusable separate concerns. Integration uses appearance-area pieces so ordinary autosave/room patches can see edits. Screen/crop coordinates, world projection and calibrated scene grid are different spaces; preserve round-trip transforms. Existing floor-image editing and map composer are related but not identical paths.

## Preserve

- Crop changes must not unexpectedly move calibrated world placement or change the physical terrain grid.
- Preserve serialized piece metadata, editing selection and placement preview without accidental live writes.
- Preview deployments may share production Supabase configuration; see [preview setup](../../../MAP-COMPOSER-PREVIEW.md). Use disposable scenes.

**Verify:** `node battlemap/tools/check.cjs composer camera scenes`. Manual crop/calibration, zoom/rotation, import/save/reload and edit of placed image; verify appropriate map role and version.
