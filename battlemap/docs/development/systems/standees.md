# Standees, art, minis and identity

**Start:** `studio-engine.js`, `studio-interactions.js`, `studio-miniatures.js`, `studio-miniature-editor.js`, `studio-miniature-scene.js`. See [miniature guide](../../../MINIATURES.md).

| File | Search symbols |
| --- | --- |
| studio-engine.js | `standeeScale`, `standeeLookArt`, `activeStandeeLook`, `drawStandee`, `paintStandee`, `standeeBaseHit`, `openStandeeArt`, `validLooks` |
| studio-engine.js | `foldedHalf`, `foldedRegions`, `alignFoldedViews`, `foldedCropMetadata`, `previewFoldedStandee`, `rebuildFoldedPreviews`, `validFoldedCrop` |
| studio-interactions.js | `standeeCopyTemplate`, `openStandeePaste`, `assignStandeeInitiative`, `inheritStandeeCombat`, `openStandeeHud` |
| studio-miniature-editor.js | `sharedStandeeBaseIdentity`, `sharedStandeeBaseKey`, `standeeBaseWithSharedOverride`, `refreshSharedStandeeBases`, `saveSharedStandeeBase`, `miniatureAssignmentKey` |
| studio-miniatures.js | `studioMiniatureTransform`, `createStudioMiniaturePass`, `renderStudioMiniaturePreview` |

Token data stores authored appearance/look references; folded front/back crop metadata determines rendered views. The preview and engine renderers must apply the same normalized crop. A miniature assignment, a shared appearance/base record, a token's room ID, and an initiative key are separate concepts. Paste logic combines fresh identity or linked behavior with intentional initiative policy; trace the actual mode handler before changing descriptions. Shared assets/base overrides and private combat details have different scopes.

## Preserve

- 3D miniatures stay 3D in top-down view; crop preview matches placed art.
- Copy modes must not accidentally share HP, identity, look overrides, or initiative when the selected mode is intended to be independent.
- Respect player visibility and ownership for selection, stats, look editing, and shared assets.
- Avoid mutating unrelated tokens when loading delayed art or private combat records.

**Verify:** `node battlemap/tools/check.cjs standees rendering targeting`. Manually exercise folded art alignment/re-edit, top-down minis, each copy mode, and independently linked/unlinked initiative and health.
