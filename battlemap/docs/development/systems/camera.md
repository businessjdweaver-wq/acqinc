# Camera, grid and input

**Start:** `studio-engine.js`, `studio-player-tools.js`, `index.html`, `studio.css`. See [performance review](../../../PAN-ROTATION-RESPONSIVENESS-REVIEW.md) for the existing investigation; do not assume old proposals have been implemented.

## Entry points and flow

| File | Search symbols |
| --- | --- |
| studio-engine.js | `point`, `inverse`, `gridToWorld`, `worldToGrid`, `sceneGrid`, `activeGridCalibration`, `gridLimit` |
| studio-engine.js | `focusMapAt`, `focusMapObject`, `focusMapTarget`, `queueCameraPaint`, `orbitAround`, `orbitViewport`, `finishCameraPan` |
| studio-engine.js | `toggleDmCameraView`, `saveCameraZoneView`, `applyHomeView`, `focusCameraElevation`, `updateCameraCompass`, `mapShortcutEditing`, `setLocalGridHeld` |
| studio-player-tools.js | `placeRoleTools`, `layoutInitiative`, `releaseGrid`, `validKey`, `updateAreas` |

Camera state is `topDown`, `angle`, `tilt`, `zoom`, `panX`, `panY`, elevation and saved view poses. `queueCameraPaint` coalesces gestures for painting; `draw` may use the pan fast path in renderer. Grid calibration maps world to grid without changing the authored battlefield extent. Input handlers also live in the engine; follow actual pointer/keyboard event registration and editing guards, not only tool button markup.

## Preserve

- DM top-down should keep last focus; player top-down should focus the character. Returning to isometric retains intended pose.
- Gameplay hotkeys do not require prior toolbar focus, but do not capture text-field editing. Held grid is a local display action.
- Camera-only motion may redraw but must not mutate token coordinates, visibility decisions or live revisions. Check mobile/pointer behavior and miniatures when changing projection.

**Verify:** `node battlemap/tools/check.cjs camera rendering`; inspect both role views, top/isometric transitions, keyboard without toolbar focus, typing in inputs, zoom/pan and drag picking. Existing automated coverage is partial; do not claim the browser gestures were tested from Node alone.
